// ============================================================
// routes/visites.routes.js — Fréquentation (pointage à l'entrée)
//   POST /api/visites/pointage        scan QR / n° d'adhésion / visiteur anonyme
//   GET  /api/visites                 visites d'un jour (défaut : aujourd'hui), avec le livre en cours
//   PUT  /api/visites/:id/terminer    terminer la visite d'une personne présente (avec ou sans lecture)
// ============================================================
const router = require('express').Router();
const { query, withTransaction } = require('../config/db');
const { verifierToken, autoriser } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errors');
const { txt } = require('../utils/helpers');
const { terminerLecturesEnCours } = require('../services/lecture.service');
const ROLES = require('../config/roles');

router.use(verifierToken, autoriser(ROLES.BIBLIO, ROLES.ADMIN));

router.post('/pointage', asyncHandler(async (req, res) => {
  const code = txt(req.body.code);
  const pseudo = txt(req.body.pseudo_identifiant);
  if (!code && !pseudo) throw new HttpError(400, 'Saisissez un code (QR / n° adhésion) ou un nom de visiteur.');

  const resultat = await withTransaction(async (c) => {
    // --- Visiteur non membre : toujours une nouvelle entrée ---
    if (!code) {
      const v = await c.query(
        `INSERT INTO visite (id_membre, heure_entree, mode_pointage, pseudo_identifiant)
         VALUES (NULL, CURRENT_TIME, 'Manuel', $1) RETURNING *`, [pseudo]);
      return { action: 'entree', visite: v.rows[0], membre: null };
    }

    // --- Membre : retrouvé par QR code ou numéro d'adhésion ---
    const m = await c.query(
      `SELECT id_membre, nom, prenom, num_adhesion, status_compte FROM membre
        WHERE qr_code = $1 OR UPPER(num_adhesion) = UPPER($1)`, [code]);
    if (!m.rows[0]) throw new HttpError(404, 'Aucun membre ne correspond à ce code.');
    const membre = m.rows[0];
    if (membre.status_compte !== 'Actif') throw new HttpError(403, `Compte ${membre.status_compte.toLowerCase()} : cotisation à régulariser.`);

    const mode = txt(req.body.mode_pointage) || (code.startsWith('QR-') ? 'QR Code' : 'Manuel');
    const ouverte = await c.query(
      `SELECT id_vis FROM visite WHERE id_membre = $1 AND date_visite = CURRENT_DATE AND heure_sortie IS NULL
        ORDER BY id_vis DESC LIMIT 1`, [membre.id_membre]);

    if (ouverte.rows[0]) {
      const v = await c.query('UPDATE visite SET heure_sortie = CURRENT_TIME WHERE id_vis = $1 RETURNING *', [ouverte.rows[0].id_vis]);
      return { action: 'sortie', visite: v.rows[0], membre };
    }
    const v = await c.query(
      `INSERT INTO visite (id_membre, heure_entree, mode_pointage) VALUES ($1, CURRENT_TIME, $2) RETURNING *`,
      [membre.id_membre, mode]);
    return { action: 'entree', visite: v.rows[0], membre };
  });
  res.status(201).json(resultat);
}));

/**
 * GET / : visites d'une date (?date=AAAA-MM-JJ), avec le nom du membre
 * et le titre du livre qu'il lit en ce moment (null s'il ne lit rien).
 */
router.get('/', asyncHandler(async (req, res) => {
  const date = txt(req.query.date);
  const { rows } = await query(
    `SELECT v.*, m.nom, m.prenom, m.num_adhesion,
            (SELECT d.titre FROM lectureplace l JOIN document d ON d.id_doc = l.id_doc
              WHERE l.id_membre = v.id_membre AND l.status = 'En cours'
              ORDER BY l.id_lect DESC LIMIT 1) AS livre
       FROM visite v LEFT JOIN membre m ON m.id_membre = v.id_membre
      WHERE v.date_visite = COALESCE($1::date, CURRENT_DATE)
      ORDER BY v.heure_entree DESC, v.id_vis DESC`, [date]);
  res.json(rows);
}));

/**
 * PUT /:id/terminer : le bibliothécaire clôt la visite d'une personne présente
 * (bouton « Terminer » dans « Visites du jour »).
 * - enregistre l'heure de sortie ;
 * - si le membre était en train de lire, sa lecture est clôturée aussi
 *   (le livre revient en rayon), comme sur le mobile.
 */
router.put('/:id(\\d+)/terminer', asyncHandler(async (req, res) => {
  const resultat = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `UPDATE visite SET heure_sortie = CURRENT_TIME
        WHERE id_vis = $1 AND heure_sortie IS NULL RETURNING *`, [req.params.id]);
    if (!rows[0]) throw new HttpError(404, 'Visite introuvable ou déjà terminée.');
    const lectures = rows[0].id_membre ? await terminerLecturesEnCours(c, rows[0].id_membre) : 0;
    return { visite: rows[0], lectures_cloturees: lectures };
  });
  res.json(resultat);
}));

module.exports = router;