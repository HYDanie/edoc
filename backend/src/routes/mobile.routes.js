// ============================================================
// routes/mobile.routes.js — Routes dédiées à l'application mobile (agent d'accueil)
//   GET  /api/mobile/membre/:code        nom du propriétaire d'une carte (QR ou n° d'adhésion)
//   POST /api/mobile/visites             enregistrer une ENTRÉE ou une SORTIE
//   GET  /api/mobile/visites/historique  journal du jour (visites + livres lus)
//   GET  /api/mobile/visites/jour        compteurs + présents (ancienne route, conservée)
//   GET  /api/mobile/livres/isbn/:isbn   fiche d'un livre à partir de son ISBN
//   POST /api/mobile/lectures            démarrer la lecture sur place d'un membre PRÉSENT
//   POST /api/mobile/retours             rendre un livre (fin de lecture) — obligatoire avant la sortie
//
// Le mobile et le web écrivent dans les MÊMES tables (visite, lectureplace, exemplaire) :
// ce que fait l'agent au téléphone apparaît donc tout de suite sur le site.
// ============================================================
const router = require('express').Router();
const { query, withTransaction } = require('../config/db');
const { verifierToken, autoriser } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errors');
const { exiger, txt } = require('../utils/helpers');
const { recalculerDispo } = require('../services/documents.service');
const ROLES = require('../config/roles');

router.use(verifierToken);
// Rôles autorisés à utiliser le mobile (l'agent d'accueil est « Gestionnaire »).
const agents = autoriser(ROLES.GESTION, ROLES.ADMIN, ROLES.BIBLIO);

const FUSEAU = 'Indian/Antananarivo';     // fuseau utilisé pour la date et l'heure des visites
const REFUSER_MEMBRES_INACTIFS = false;   // true = refuser l'entrée si la cotisation n'est pas payée

// Retrouve un membre par son QR code OU par son n° d'adhésion (saisie manuelle).
const SQL_MEMBRE = `
  SELECT id_membre, nom, prenom, num_adhesion, qr_code, status_compte
    FROM membre
   WHERE qr_code = $1 OR UPPER(num_adhesion) = UPPER($1)
   LIMIT 1`;

/**
 * Convertit l'heure du scan (envoyée par le téléphone, ou « maintenant »)
 * en date et heure locales : { d: 'AAAA-MM-JJ', t: 'HH:MM:SS' }.
 * Important pour la synchronisation hors-ligne : la visite garde l'heure du scan,
 * pas l'heure de l'envoi.
 */
async function dateHeureLocales(horodatage) {
  const valide = horodatage && !isNaN(Date.parse(horodatage));
  const iso = valide ? new Date(horodatage).toISOString() : new Date().toISOString();
  const { rows } = await query(
    `SELECT ((($1::timestamptz) AT TIME ZONE $2)::date)::text AS d,
            ((($1::timestamptz) AT TIME ZONE $2)::time(0))::text AS t`,
    [iso, FUSEAU]
  );
  return rows[0];
}

/**
 * Remet un exemplaire du document « Disponible » (fin d'une lecture) et recalcule le stock.
 * Même logique que PUT /api/lectures/:id/terminer du web.
 */
async function remettreExemplaireEnRayon(c, idDoc) {
  await c.query(
    `UPDATE exemplaire SET etat_ex = 'Disponible'
      WHERE id_ex = (SELECT id_ex FROM exemplaire WHERE id_doc = $1 AND etat_ex = 'En lecture' LIMIT 1)`,
    [idDoc]
  );
  await recalculerDispo(c, Number(idDoc));
}

// ------------------------------------------------------------------ MEMBRE

/** GET /membre/:code : « à qui appartient cette carte ? » (utilisé pour afficher le nom avant de valider). */
router.get('/membre/:code', agents, asyncHandler(async (req, res) => {
  const { rows } = await query(SQL_MEMBRE, [txt(req.params.code)]);
  if (!rows[0]) throw new HttpError(404, 'Membre inconnu pour ce code.');
  const m = rows[0];
  res.json({
    id: m.id_membre, nom: m.nom, prenom: m.prenom,
    num_adhesion: m.num_adhesion, code_qr: m.qr_code, statut: m.status_compte,
  });
}));

// ------------------------------------------------------------------ VISITES

/**
 * POST /visites : { code_qr, type: 'entree' | 'sortie', horodatage?, uid? }
 * - ENTRÉE : crée une ligne dans `visite` (pas de doublon si le membre est déjà présent).
 * - SORTIE : renseigne l'heure de sortie. Refusée (422) si le membre a encore un livre en
 *            lecture : il faut d'abord rendre le livre (POST /retours avec l'ISBN).
 * `uid` = identifiant unique du scan : évite d'enregistrer deux fois le même scan
 * si le téléphone réessaie après une coupure réseau (réponse 409 = déjà reçu).
 */
router.post('/visites', agents, asyncHandler(async (req, res) => {
  exiger(req.body, ['code_qr', 'type']);
  const { type } = req.body;
  const uid = txt(req.body.uid) || null;
  if (!['entree', 'sortie'].includes(type)) throw new HttpError(400, "Type invalide : 'entree' ou 'sortie'.");

  const m = await query(SQL_MEMBRE, [txt(req.body.code_qr)]);
  const membre = m.rows[0];
  if (!membre) throw new HttpError(404, 'Membre inconnu pour ce QR code.');
  if (REFUSER_MEMBRES_INACTIFS && membre.status_compte === 'Inactif') {
    // 422 volontairement : le mobile réessaie à l'infini sur 401/403
    throw new HttpError(422, 'Cotisation non payée : membre inactif.');
  }

  const { d, t } = await dateHeureLocales(req.body.horodatage);
  const identite = { nom: membre.nom, prenom: membre.prenom };

  // ---- ENTRÉE
  if (type === 'entree') {
    const present = await query(
      'SELECT 1 FROM visite WHERE id_membre = $1 AND date_visite = $2::date AND heure_sortie IS NULL LIMIT 1',
      [membre.id_membre, d]
    );
    if (present.rowCount) return res.json({ deja_present: true, membre: identite });

    const ins = await query(
      `INSERT INTO visite (id_membre, date_visite, heure_entree, mode_pointage, uid_mobile)
       VALUES ($1, $2::date, $3::time, 'Mobile', $4)
       ON CONFLICT (uid_mobile) DO NOTHING
       RETURNING id_membre`,
      [membre.id_membre, d, t, uid]
    );
    if (!ins.rowCount) throw new HttpError(409, 'Visite déjà enregistrée.');
    return res.status(201).json({ visite: { type, date: d, heure: t }, membre: identite });
  }

  // ---- SORTIE
  if (uid) {
    const doublon = await query('SELECT 1 FROM visite WHERE uid_sortie = $1', [uid]);
    if (doublon.rowCount) throw new HttpError(409, 'Sortie déjà enregistrée.');
  }
  await withTransaction(async (c) => {
    // Tous les livres doivent avoir été rendus avant la sortie
    const enCours = await c.query(
      `SELECT d.titre FROM lectureplace l JOIN document d ON d.id_doc = l.id_doc
        WHERE l.id_membre = $1 AND l.status = 'En cours'`,
      [membre.id_membre]
    );
    if (enCours.rowCount) {
      const titres = enCours.rows.map((r) => `« ${r.titre} »`).join(', ');
      // 422 volontairement (et non 409, réservé aux doublons) : le mobile ne réessaie pas
      throw new HttpError(422, `Livre(s) à rendre avant la sortie : ${titres}. Saisissez l'ISBN du livre rendu.`);
    }
    // Ferme la dernière visite ouverte du jour pour ce membre
    const up = await c.query(
      `UPDATE visite SET heure_sortie = $3::time, uid_sortie = $4
        WHERE ctid = (SELECT ctid FROM visite
                       WHERE id_membre = $1 AND date_visite = $2::date AND heure_sortie IS NULL
                       ORDER BY heure_entree DESC LIMIT 1)
        RETURNING id_membre`,
      [membre.id_membre, d, t, uid]
    );
    if (!up.rowCount) throw new HttpError(400, "Aucune entrée en cours pour ce membre aujourd'hui.");
  });
  res.status(201).json({ visite: { type, date: d, heure: t }, membre: identite });
}));

/**
 * GET /visites/historique : journal du jour = toutes les visites d'aujourd'hui,
 * avec heure d'entrée, heure de sortie et livres lus pendant la visite.
 * C'est l'unique source des écrans « Visite » et « Historique du jour » du mobile
 * (les compteurs Total / Présents / Sorties sont calculés à partir de cette liste).
 */
router.get('/visites/historique', agents, asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT v.id_vis AS id,
            m.qr_code AS code_qr,
            COALESCE(m.nom, 'Visiteur') AS nom,
            COALESCE(m.prenom, '') AS prenom,
            to_char(v.heure_entree, 'HH24:MI') AS heure_entree,
            to_char(v.heure_sortie, 'HH24:MI') AS heure_sortie,
            COALESCE((
              SELECT json_agg(json_build_object(
                       'titre', d.titre,
                       'auteur', d.auteur,
                       'debut', to_char(l.heure_entree, 'HH24:MI'),
                       'fin',   to_char(l.heure_sortie, 'HH24:MI')
                     ) ORDER BY l.heure_entree)
                FROM lectureplace l
                JOIN document d ON d.id_doc = l.id_doc
               WHERE l.id_membre = v.id_membre
                 AND l.date_lecture = v.date_visite
                 AND l.heure_entree >= v.heure_entree
                 AND (v.heure_sortie IS NULL OR l.heure_entree <= v.heure_sortie)
            ), '[]'::json) AS livres
       FROM visite v
       LEFT JOIN membre m ON m.id_membre = v.id_membre
      WHERE v.date_visite = ((NOW() AT TIME ZONE $1)::date)
      ORDER BY v.heure_entree DESC`,
    [FUSEAU]
  );
  res.json({ evenements: rows });
}));

/** GET /visites/jour : { total, presents, sorties, liste } (ancienne route, conservée pour compatibilité). */
router.get('/visites/jour', agents, asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT m.id_membre AS id, m.qr_code AS code_qr, m.nom, m.prenom,
            v.heure_entree::text AS heure_entree, v.heure_sortie::text AS heure_sortie
       FROM visite v
       JOIN membre m ON m.id_membre = v.id_membre
      WHERE v.date_visite = ((NOW() AT TIME ZONE $1)::date)
      ORDER BY v.heure_entree DESC`,
    [FUSEAU]
  );
  const presents = rows.filter((r) => !r.heure_sortie);
  res.json({
    total: rows.length,
    presents: presents.length,
    sorties: rows.length - presents.length,
    liste: presents.map((r) => ({
      id: r.id, code_qr: r.code_qr, nom: r.nom, prenom: r.prenom,
      heure_entree: r.heure_entree.slice(0, 5),
    })),
  });
}));

// ------------------------------------------------------------------ LIVRES ET LECTURES

/** GET /livres/isbn/:isbn : fiche du livre + exemplaires disponibles (les tirets et espaces de l'ISBN sont ignorés). */
router.get('/livres/isbn/:isbn', agents, asyncHandler(async (req, res) => {
  const isbn = String(req.params.isbn || '').replace(/[\s-]/g, '');
  if (!isbn) throw new HttpError(400, 'ISBN requis.');

  const doc = await query(
    `SELECT id_doc, isbn, titre, auteur, editeur, annee, emplacement
       FROM document
      WHERE UPPER(REPLACE(REPLACE(isbn, '-', ''), ' ', '')) = UPPER($1)
      LIMIT 1`,
    [isbn]
  );
  if (!doc.rows[0]) throw new HttpError(404, 'Livre introuvable pour cet ISBN.');

  const ex = await query(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE etat_ex = 'Disponible')::int AS disponibles
       FROM exemplaire WHERE id_doc = $1`,
    [doc.rows[0].id_doc]
  );
  res.json({
    ...doc.rows[0],
    exemplaires_total: ex.rows[0].total,
    exemplaires_disponibles: ex.rows[0].disponibles,
  });
}));

/**
 * POST /lectures : { isbn, code_qr } — démarre la lecture sur place d'un membre PRÉSENT.
 * Mêmes règles que le web (POST /api/lectures) :
 *  - le compte du membre doit être « Actif » ;
 *  - un exemplaire doit être disponible (il passe « En lecture », le stock est recalculé) ;
 *  - le membre ne lit pas déjà ce document ;
 *  - une réservation « Active » du membre pour ce titre devient « Honorée ».
 * En plus (règle mobile) : le membre doit avoir une entrée en cours aujourd'hui.
 */
router.post('/lectures', agents, asyncHandler(async (req, res) => {
  exiger(req.body, ['isbn', 'code_qr']);
  const isbn = String(req.body.isbn).replace(/[\s-]/g, '');
  const { d, t } = await dateHeureLocales();

  const resultat = await withTransaction(async (c) => {
    const m = await c.query(SQL_MEMBRE, [txt(req.body.code_qr)]);
    const membre = m.rows[0];
    if (!membre) throw new HttpError(404, 'Membre introuvable.');
    if (membre.status_compte !== 'Actif') throw new HttpError(403, "Le compte du membre n'est pas actif.");

    const present = await c.query(
      'SELECT 1 FROM visite WHERE id_membre = $1 AND date_visite = $2::date AND heure_sortie IS NULL LIMIT 1',
      [membre.id_membre, d]
    );
    if (!present.rows[0]) throw new HttpError(409, "Ce membre n'est pas présent : enregistrez d'abord son entrée.");

    const doc = await c.query(
      `SELECT id_doc, titre, auteur FROM document
        WHERE UPPER(REPLACE(REPLACE(isbn, '-', ''), ' ', '')) = UPPER($1) LIMIT 1`,
      [isbn]
    );
    if (!doc.rows[0]) throw new HttpError(404, 'Livre introuvable pour cet ISBN.');
    const idDoc = doc.rows[0].id_doc;

    const deja = await c.query(
      `SELECT 1 FROM lectureplace WHERE id_membre = $1 AND id_doc = $2 AND status = 'En cours'`,
      [membre.id_membre, idDoc]
    );
    if (deja.rows[0]) throw new HttpError(409, 'Ce membre est déjà en train de lire ce document.');

    // FOR UPDATE SKIP LOCKED : deux agents ne peuvent pas prendre le même exemplaire.
    const ex = await c.query(
      `SELECT id_ex FROM exemplaire WHERE id_doc = $1 AND etat_ex = 'Disponible' LIMIT 1 FOR UPDATE SKIP LOCKED`,
      [idDoc]
    );
    if (!ex.rows[0]) throw new HttpError(409, 'Aucun exemplaire disponible pour ce document.');

    await c.query(`UPDATE exemplaire SET etat_ex = 'En lecture' WHERE id_ex = $1`, [ex.rows[0].id_ex]);
    await recalculerDispo(c, Number(idDoc));
    await c.query(
      `UPDATE reservation SET status = 'Honorée'
        WHERE id_membre = $1 AND id_doc = $2 AND status = 'Active'`,
      [membre.id_membre, idDoc]
    );
    const l = await c.query(
      `INSERT INTO lectureplace (id_doc, id_membre, date_lecture, heure_entree, status)
       VALUES ($1, $2, $3::date, $4::time, 'En cours') RETURNING id_lect`,
      [idDoc, membre.id_membre, d, t]
    );
    return {
      lecture: { id: l.rows[0].id_lect, date: d, heure: t },
      livre: { titre: doc.rows[0].titre, auteur: doc.rows[0].auteur },
      membre: { nom: membre.nom, prenom: membre.prenom },
    };
  });
  res.status(201).json(resultat);
}));

/**
 * POST /retours : { isbn, code_qr, horodatage? } — le membre rend le livre qu'il lisait.
 * Termine sa lecture « En cours » de ce livre : l'heure de fin est l'heure du retour
 * (c'est elle qui apparaît dans « Historique du jour »), et l'exemplaire est remis en rayon.
 * Renvoie aussi le nombre de livres qu'il lui reste à rendre.
 */
router.post('/retours', agents, asyncHandler(async (req, res) => {
  exiger(req.body, ['isbn', 'code_qr']);
  const isbn = String(req.body.isbn).replace(/[\s-]/g, '');
  const { t } = await dateHeureLocales(req.body.horodatage);

  const resultat = await withTransaction(async (c) => {
    const m = await c.query(SQL_MEMBRE, [txt(req.body.code_qr)]);
    const membre = m.rows[0];
    if (!membre) throw new HttpError(404, 'Membre introuvable.');

    const doc = await c.query(
      `SELECT id_doc, titre, auteur FROM document
        WHERE UPPER(REPLACE(REPLACE(isbn, '-', ''), ' ', '')) = UPPER($1) LIMIT 1`,
      [isbn]
    );
    if (!doc.rows[0]) throw new HttpError(404, 'Livre introuvable pour cet ISBN.');
    const idDoc = doc.rows[0].id_doc;

    // Termine la lecture en cours de CE livre pour CE membre
    const l = await c.query(
      `UPDATE lectureplace SET heure_sortie = $3::time, status = 'Terminée'
        WHERE id_lect = (SELECT id_lect FROM lectureplace
                          WHERE id_membre = $1 AND id_doc = $2 AND status = 'En cours'
                          ORDER BY heure_entree LIMIT 1)
        RETURNING id_lect`,
      [membre.id_membre, idDoc, t]
    );
    if (!l.rowCount) throw new HttpError(404, "Ce membre n'a pas ce livre en lecture.");
    await remettreExemplaireEnRayon(c, idDoc);

    const reste = await c.query(
      `SELECT COUNT(*)::int AS n FROM lectureplace WHERE id_membre = $1 AND status = 'En cours'`,
      [membre.id_membre]
    );
    return {
      livre: { titre: doc.rows[0].titre, auteur: doc.rows[0].auteur },
      membre: { nom: membre.nom, prenom: membre.prenom },
      heure: t,
      livres_restants: reste.rows[0].n,
    };
  });
  res.json(resultat);
}));

module.exports = router;