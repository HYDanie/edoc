// ============================================================
// routes/membres.routes.js — Gestion des membres (Gestionnaire / Admin)
//   GET    /api/membres               liste + filtres
//   GET    /api/membres/types         types de membres + tarifs
//   GET    /api/membres/cache         copie légère des membres pour le mobile (hors-ligne)
//   GET    /api/membres/qr/:code      un membre à partir de son QR code (scan mobile)
//   GET    /api/membres/:id           fiche complète + historiques
//   POST   /api/membres               ajouter (inscription au guichet)
//   PUT    /api/membres/:id           modifier
//   DELETE /api/membres/:id           supprimer
//   GET    /api/membres/:id/carte     carte d'adhérent (données + QR code)
//   GET    /api/membres/:id/justificatif   pièce jointe de l'inscription en ligne
// ============================================================
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const QRCode = require('qrcode');
const fs = require('fs');
const path = require('path');
const { query, withTransaction } = require('../config/db');
const { verifierToken, autoriser } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errors');
const { exiger, txt, pagination, genererNumAdhesion, genererQrCode, SQL_COTISATION } = require('../utils/helpers');
const { TARIFS, montantPour } = require('../config/tarifs');
const ROLES = require('../config/roles');

router.use(verifierToken);
const gestion = autoriser(ROLES.GESTION, ROLES.ADMIN);
// Le bibliothécaire a seulement besoin de CHERCHER un membre (pour enregistrer une lecture).
const lectureSeule = autoriser(ROLES.GESTION, ROLES.ADMIN, ROLES.BIBLIO);

/** GET / : liste paginée, filtrable par mot-clé (nom, n° adhésion, e-mail), type et statut. */
router.get('/', lectureSeule, asyncHandler(async (req, res) => {
  const { q, type, status } = req.query;
  const { limit, page, offset } = pagination(req.query, 100);
  const params = [];
  const cond = [];
  if (txt(q)) {
    params.push(`%${q}%`);
    const n = params.length;
    cond.push(`(m.nom ILIKE $${n} OR m.prenom ILIKE $${n} OR m.num_adhesion ILIKE $${n} OR m.email ILIKE $${n} OR m.tel ILIKE $${n} OR m.num_cin ILIKE $${n})`);
  }
  if (txt(type)) { params.push(type); cond.push(`m.type_membre = $${params.length}`); }
  if (txt(status)) { params.push(status); cond.push(`m.status_compte = $${params.length}`); }
  const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT m.*, ${SQL_COTISATION}, COUNT(*) OVER()::int AS total
       FROM membre m ${where}
      ORDER BY m.id_membre DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  res.json({ total: rows[0]?.total || 0, page, limit, items: rows });
}));

/** GET /types : types de membres + tarifs (pour les formulaires). */
router.get('/types', lectureSeule, (req, res) => res.json(TARIFS));

/**
 * GET /cache : copie légère de tous les membres pour la base locale du mobile (MEMBRES_CACHE).
 * Elle permet d'afficher le nom du propriétaire d'un QR code quand le téléphone est hors-ligne.
 * Volontairement minimale : ni téléphone, ni e-mail, ni CIN.
 * IMPORTANT : placée AVANT les routes /:id, sinon « cache » serait pris pour un identifiant.
 */
router.get('/cache', lectureSeule, asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT qr_code AS code_qr, nom, prenom, status_compte AS statut
       FROM membre
      WHERE qr_code IS NOT NULL
      ORDER BY id_membre`
  );
  res.json(rows);
}));

/**
 * GET /qr/:code : retrouve un membre à partir du code de sa carte (scan mobile).
 * Renvoie 404 « Membre inconnu » si le code ne correspond à aucun membre.
 */
router.get('/qr/:code', lectureSeule, asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT id_membre AS id, num_adhesion, nom, prenom, type_membre,
            status_compte AS statut, qr_code AS code_qr
       FROM membre
      WHERE qr_code = $1`,
    [req.params.code]
  );
  if (!rows[0]) throw new HttpError(404, 'Membre inconnu pour ce QR code.');
  res.json(rows[0]);
}));

router.get('/cache', lectureSeule, asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT qr_code AS code_qr, nom, prenom, status_compte AS statut FROM membre WHERE qr_code IS NOT NULL ORDER BY id_membre`
  );
  res.json(rows);
}));

router.get('/qr/:code', lectureSeule, asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT id_membre, nom, prenom, num_adhesion, qr_code AS code_qr, status_compte AS statut
       FROM membre WHERE qr_code = $1 OR UPPER(num_adhesion) = UPPER($1)`, [req.params.code]);
  if (!rows[0]) throw new HttpError(404, 'Aucun membre ne correspond à ce code.');
  res.json(rows[0]);
}));

/** GET /:id : fiche d'un membre avec visites, lectures et paiements (cahier IV.1 "historique"). */
router.get('/:id(\\d+)', gestion, asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT m.*, ${SQL_COTISATION} FROM membre m WHERE m.id_membre = $1`, [req.params.id]);
  if (!rows[0]) throw new HttpError(404, 'Membre introuvable.');
  const [visites, lectures, paiements] = await Promise.all([
    query('SELECT * FROM visite WHERE id_membre = $1 ORDER BY date_visite DESC, heure_entree DESC LIMIT 50', [req.params.id]),
    query(
      `SELECT l.*, d.titre, d.auteur FROM lectureplace l JOIN document d ON d.id_doc = l.id_doc
        WHERE l.id_membre = $1 ORDER BY l.date_lecture DESC, l.heure_entree DESC LIMIT 50`, [req.params.id]),
    query('SELECT * FROM transaction WHERE id_membre = $1 ORDER BY date_pay DESC', [req.params.id]),
  ]);
  res.json({ ...rows[0], visites: visites.rows, lectures: lectures.rows, paiements: paiements.rows });
}));

/**
 * POST / : inscription au guichet par le Gestionnaire.
 * - Crée le membre (compte "Inactif" tant que la cotisation n'est pas payée).
 * - Si `nom_uti` + `mot_de_passe` sont fournis : crée aussi son compte de connexion (rôle Membre).
 */
router.post('/', gestion, asyncHandler(async (req, res) => {
  exiger(req.body, ['nom', 'prenom', 'type_membre']);
  if (montantPour(req.body.type_membre) === null) throw new HttpError(400, 'Type de membre inconnu.');
  const b = req.body;
  const membre = await withTransaction(async (c) => {
    let idUtil = null;
    if (txt(b.nom_uti) && txt(b.mot_de_passe)) {
      if (String(b.mot_de_passe).length < 8) throw new HttpError(400, 'Mot de passe : 8 caractères minimum.');
      const role = await c.query('SELECT id_role FROM role WHERE nom_role = $1', [ROLES.MEMBRE]);
      const u = await c.query(
        'INSERT INTO utilisateur (id_role, nom_uti, mot_de_passe) VALUES ($1,$2,$3) RETURNING id_util',
        [role.rows[0].id_role, txt(b.nom_uti), await bcrypt.hash(String(b.mot_de_passe), 10)]
      );
      idUtil = u.rows[0].id_util;
    }
    const num = await genererNumAdhesion(c);
    const { rows } = await c.query(
      `INSERT INTO membre (id_util, num_adhesion, nom, prenom, date_naissance, type_membre, email, tel, adresse,
                           num_cin, date_delivrance_cin, lieu_delivrance_cin, status_compte, qr_code)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'Inactif',$13) RETURNING *`,
      [idUtil, num, txt(b.nom), txt(b.prenom), txt(b.date_naissance), b.type_membre, txt(b.email), txt(b.tel),
       txt(b.adresse), txt(b.num_cin), txt(b.date_delivrance_cin), txt(b.lieu_delivrance_cin), genererQrCode()]
    );
    return rows[0];
  });
  res.status(201).json(membre);
}));

/** PUT /:id : modifie les informations d'un membre (le statut du compte n'est changé que s'il est fourni). */
router.put('/:id(\\d+)', gestion, asyncHandler(async (req, res) => {
  exiger(req.body, ['nom', 'prenom', 'type_membre']);
  const b = req.body;
  const { rows } = await query(
    `UPDATE membre SET nom=$1, prenom=$2, date_naissance=$3, type_membre=$4, email=$5, tel=$6, adresse=$7,
            num_cin=$8, date_delivrance_cin=$9, lieu_delivrance_cin=$10, status_compte=COALESCE($11, status_compte)
      WHERE id_membre=$12 RETURNING *`,
    [txt(b.nom), txt(b.prenom), txt(b.date_naissance), b.type_membre, txt(b.email), txt(b.tel), txt(b.adresse),
     txt(b.num_cin), txt(b.date_delivrance_cin), txt(b.lieu_delivrance_cin), txt(b.status_compte), req.params.id]
  );
  if (!rows[0]) throw new HttpError(404, 'Membre introuvable.');
  res.json(rows[0]);
}));

/** DELETE : supprime le membre ET son compte de connexion (s'il existe). */
router.delete('/:id(\\d+)', gestion, asyncHandler(async (req, res) => {
  await withTransaction(async (c) => {
    const { rows } = await c.query('DELETE FROM membre WHERE id_membre = $1 RETURNING id_util', [req.params.id]);
    if (!rows[0]) throw new HttpError(404, 'Membre introuvable.');
    if (rows[0].id_util) await c.query('DELETE FROM utilisateur WHERE id_util = $1', [rows[0].id_util]);
  });
  res.json({ message: 'Membre supprimé.' });
}));

/** GET /:id/carte : renvoie les infos de la carte + le QR code en image (data URL). */
router.get('/:id(\\d+)/carte', gestion, asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT m.*, ${SQL_COTISATION} FROM membre m WHERE m.id_membre = $1`, [req.params.id]);
  if (!rows[0]) throw new HttpError(404, 'Membre introuvable.');
  const m = rows[0];
  const qr = await QRCode.toDataURL(m.qr_code, { margin: 1, width: 220 });
  res.json({ ...m, qr_image: qr });
}));

/** GET /:id/justificatif : retourne le fichier envoyé lors de l'inscription en ligne. */
router.get('/:id(\\d+)/justificatif', gestion, asyncHandler(async (req, res) => {
  const dossier = path.join(__dirname, '../../uploads/justificatifs');
  const fichier = fs.readdirSync(dossier).find((f) => f.startsWith(`membre-${req.params.id}.`));
  if (!fichier) throw new HttpError(404, 'Aucun justificatif pour ce membre.');
  res.sendFile(path.join(dossier, fichier));
}));

module.exports = router;