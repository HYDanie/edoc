// ============================================================
// routes/moi.routes.js — ESPACE MEMBRE ("moi" = le membre connecté)
//   GET  /api/moi/profil          profil + état de la cotisation
//   GET  /api/moi/carte           carte d'adhérent + QR code
//   GET  /api/moi/lectures        mes lectures sur place
//   GET  /api/moi/historique      mes visites + lectures (chronologie)
//   GET  /api/moi/reservations    mes réservations
//   POST /api/moi/reservations    réserver un document
//   PUT  /api/moi/reservations/:id/annuler
//   GET  /api/moi/transactions    mes paiements
//   POST /api/moi/cotisation      payer / renouveler (référence MVola)
// L'identité vient du TOKEN (req.user.id_membre) : un membre ne peut donc
// jamais voir les données d'un autre membre.
// ============================================================
const router = require('express').Router();
const QRCode = require('qrcode');
const { query } = require('../config/db');
const { verifierToken, autoriser } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errors');
const { exiger, txt, SQL_COTISATION } = require('../utils/helpers');
const { montantPour } = require('../config/tarifs');
const ROLES = require('../config/roles');

router.use(verifierToken, autoriser(ROLES.MEMBRE));
// Vérifie que le compte est bien rattaché à une fiche MEMBRE.
router.use((req, res, next) => (req.user.id_membre ? next() : res.status(403).json({ message: 'Aucune fiche membre liée à ce compte.' })));

router.get('/profil', asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT m.*, ${SQL_COTISATION} FROM membre m WHERE m.id_membre = $1`, [req.user.id_membre]);
  const m = rows[0];
  const stats = await query(
    `SELECT (SELECT COUNT(*) FROM visite WHERE id_membre = $1)::int AS nb_visites,
            (SELECT COUNT(*) FROM lectureplace WHERE id_membre = $1)::int AS nb_lectures,
            (SELECT COUNT(*) FROM reservation WHERE id_membre = $1 AND status = 'Active')::int AS reservations_actives`,
    [req.user.id_membre]);
  res.json({ ...m, ...stats.rows[0], tarif: montantPour(m.type_membre) });
}));

router.get('/carte', asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT m.*, ${SQL_COTISATION} FROM membre m WHERE m.id_membre = $1`, [req.user.id_membre]);
  const qr = await QRCode.toDataURL(rows[0].qr_code, { margin: 1, width: 220 });
  res.json({ ...rows[0], qr_image: qr });
}));

router.get('/lectures', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT l.*, d.titre, d.auteur FROM lectureplace l JOIN document d ON d.id_doc = l.id_doc
      WHERE l.id_membre = $1 ORDER BY l.date_lecture DESC, l.heure_entree DESC`, [req.user.id_membre]);
  res.json(rows);
}));

/** Historique unifié : visites + lectures triées de la plus récente à la plus ancienne. */
router.get('/historique', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT * FROM (
        SELECT 'visite' AS type, v.date_visite AS date, v.heure_entree, v.heure_sortie,
               'Entrée au centre enregistrée' AS libelle, v.mode_pointage AS detail
          FROM visite v WHERE v.id_membre = $1
        UNION ALL
        SELECT 'lecture', l.date_lecture, l.heure_entree, l.heure_sortie, d.titre, d.auteur
          FROM lectureplace l JOIN document d ON d.id_doc = l.id_doc WHERE l.id_membre = $1
     ) h ORDER BY date DESC, heure_entree DESC NULLS LAST LIMIT 200`, [req.user.id_membre]);
  res.json(rows);
}));

router.get('/reservations', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT r.*, d.titre, d.auteur FROM reservation r JOIN document d ON d.id_doc = r.id_doc
      WHERE r.id_membre = $1 ORDER BY r.date_res DESC, r.id_res DESC`, [req.user.id_membre]);
  res.json(rows);
}));

/** Réserver : compte actif obligatoire, une seule réservation active par document, valable 3 jours. */
router.post('/reservations', asyncHandler(async (req, res) => {
  exiger(req.body, ['id_doc']);
  const m = await query('SELECT status_compte FROM membre WHERE id_membre = $1', [req.user.id_membre]);
  if (m.rows[0].status_compte !== 'Actif') throw new HttpError(403, 'Votre cotisation doit être à jour pour réserver.');
  const deja = await query(`SELECT 1 FROM reservation WHERE id_membre = $1 AND id_doc = $2 AND status = 'Active'`, [req.user.id_membre, req.body.id_doc]);
  if (deja.rows[0]) throw new HttpError(409, 'Vous avez déjà réservé ce document.');
  const { rows } = await query(
    `INSERT INTO reservation (id_membre, id_doc, date_expiration, status)
     VALUES ($1, $2, CURRENT_DATE + 3, 'Active') RETURNING *`, [req.user.id_membre, req.body.id_doc]);
  res.status(201).json(rows[0]);
}));

router.put('/reservations/:id(\\d+)/annuler', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `UPDATE reservation SET status = 'Annulée' WHERE id_res = $1 AND id_membre = $2 AND status = 'Active' RETURNING *`,
    [req.params.id, req.user.id_membre]);
  if (!rows[0]) throw new HttpError(404, 'Réservation introuvable.');
  res.json(rows[0]);
}));

router.get('/transactions', asyncHandler(async (req, res) => {
  const { rows } = await query('SELECT * FROM transaction WHERE id_membre = $1 ORDER BY date_pay DESC', [req.user.id_membre]);
  res.json(rows);
}));

/** POST /cotisation : le membre envoie sa référence MVola ; le Gestionnaire la validera. */
router.post('/cotisation', asyncHandler(async (req, res) => {
  exiger(req.body, ['ref_transaction']);
  const m = await query('SELECT type_membre FROM membre WHERE id_membre = $1', [req.user.id_membre]);
  const attente = await query(`SELECT 1 FROM transaction WHERE id_membre = $1 AND status = 'En attente'`, [req.user.id_membre]);
  if (attente.rows[0]) throw new HttpError(409, 'Un paiement est déjà en attente de vérification.');
  const { rows } = await query(
    `INSERT INTO transaction (id_membre, type, montant, ref_transaction, mode, status)
     VALUES ($1,'Cotisation',$2,$3,'MVola','En attente') RETURNING *`,
    [req.user.id_membre, montantPour(m.rows[0].type_membre), txt(req.body.ref_transaction)]);
  res.status(201).json(rows[0]);
}));

module.exports = router;
