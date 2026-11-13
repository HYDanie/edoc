// ============================================================
// routes/lectures.routes.js — Lecture sur place (remplace l'emprunt)
//   GET /api/lectures              liste (filtres status / date)
//   POST /api/lectures             démarrer une lecture
//   PUT /api/lectures/:id/terminer terminer (le document revient en rayon)
// ============================================================
const router = require('express').Router();
const { query, withTransaction } = require('../config/db');
const { verifierToken, autoriser } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errors');
const { exiger, txt } = require('../utils/helpers');
const { recalculerDispo } = require('../services/documents.service');
const ROLES = require('../config/roles');

router.use(verifierToken, autoriser(ROLES.BIBLIO, ROLES.ADMIN));

router.get('/', asyncHandler(async (req, res) => {
  const { status, date } = req.query;
  const params = [];
  const cond = [];
  if (txt(status)) { params.push(status); cond.push(`l.status = $${params.length}`); }
  if (txt(date)) { params.push(date); cond.push(`l.date_lecture = $${params.length}`); }
  const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';
  const { rows } = await query(
    `SELECT l.*, d.titre, d.auteur, m.nom, m.prenom, m.num_adhesion
       FROM lectureplace l JOIN document d ON d.id_doc = l.id_doc JOIN membre m ON m.id_membre = l.id_membre
       ${where} ORDER BY l.date_lecture DESC, l.heure_entree DESC LIMIT 200`, params);
  res.json(rows);
}));

/**
 * POST / : démarre une lecture.
 * Corps : { code (n° adhésion ou QR) , id_doc }
 * Vérifications : membre actif, exemplaire disponible, pas déjà en lecture du même titre.
 * Effets : un exemplaire passe "En lecture", le stock affiché est recalculé,
 *          et une éventuelle réservation du membre pour ce titre devient "Honorée".
 */
router.post('/', asyncHandler(async (req, res) => {
  exiger(req.body, ['code', 'id_doc']);
  const lecture = await withTransaction(async (c) => {
    const m = await c.query(
      `SELECT id_membre, status_compte FROM membre WHERE qr_code = $1 OR UPPER(num_adhesion) = UPPER($1)`, [txt(req.body.code)]);
    if (!m.rows[0]) throw new HttpError(404, 'Membre introuvable (vérifiez le n° d’adhésion).');
    if (m.rows[0].status_compte !== 'Actif') throw new HttpError(403, 'Le compte du membre n’est pas actif.');
    const idMembre = m.rows[0].id_membre;

    const deja = await c.query(
      `SELECT 1 FROM lectureplace WHERE id_membre = $1 AND id_doc = $2 AND status = 'En cours'`, [idMembre, req.body.id_doc]);
    if (deja.rows[0]) throw new HttpError(409, 'Ce membre est déjà en train de lire ce document.');

    // FOR UPDATE SKIP LOCKED : deux bibliothécaires ne peuvent pas prendre le même exemplaire.
    const ex = await c.query(
      `SELECT id_ex FROM exemplaire WHERE id_doc = $1 AND etat_ex = 'Disponible' LIMIT 1 FOR UPDATE SKIP LOCKED`, [req.body.id_doc]);
    if (!ex.rows[0]) throw new HttpError(409, 'Aucun exemplaire disponible pour ce document.');

    await c.query(`UPDATE exemplaire SET etat_ex = 'En lecture' WHERE id_ex = $1`, [ex.rows[0].id_ex]);
    await recalculerDispo(c, Number(req.body.id_doc));
    await c.query(
      `UPDATE reservation SET status = 'Honorée'
        WHERE id_membre = $1 AND id_doc = $2 AND status = 'Active'`, [idMembre, req.body.id_doc]);
    const l = await c.query(
      `INSERT INTO lectureplace (id_doc, id_membre, heure_entree, status) VALUES ($1,$2,CURRENT_TIME,'En cours') RETURNING *`,
      [req.body.id_doc, idMembre]);
    return l.rows[0];
  });
  res.status(201).json(lecture);
}));

/** PUT /:id/terminer : enregistre l'heure de sortie et remet un exemplaire "Disponible". */
router.put('/:id(\\d+)/terminer', asyncHandler(async (req, res) => {
  const l = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `UPDATE lectureplace SET heure_sortie = CURRENT_TIME, status = 'Terminée'
        WHERE id_lect = $1 AND status = 'En cours' RETURNING *`, [req.params.id]);
    if (!rows[0]) throw new HttpError(404, 'Lecture introuvable ou déjà terminée.');
    await c.query(
      `UPDATE exemplaire SET etat_ex = 'Disponible'
        WHERE id_ex = (SELECT id_ex FROM exemplaire WHERE id_doc = $1 AND etat_ex = 'En lecture' LIMIT 1)`, [rows[0].id_doc]);
    await recalculerDispo(c, rows[0].id_doc);
    return rows[0];
  });
  res.json(l);
}));

module.exports = router;
