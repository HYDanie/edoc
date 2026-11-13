// ============================================================
// routes/reservations.routes.js — Réservations en ligne (vue du personnel)
//   GET /api/reservations              liste
//   PUT /api/reservations/:id/statut   Honorée / Annulée
// (Le membre crée ses réservations via /api/moi/reservations.)
// ============================================================
const router = require('express').Router();
const { query } = require('../config/db');
const { verifierToken, autoriser } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errors');
const { txt } = require('../utils/helpers');
const ROLES = require('../config/roles');

router.use(verifierToken, autoriser(ROLES.BIBLIO, ROLES.ADMIN));

router.get('/', asyncHandler(async (req, res) => {
  const params = [];
  let where = '';
  if (txt(req.query.status)) { params.push(req.query.status); where = 'WHERE r.status = $1'; }
  const { rows } = await query(
    `SELECT r.*, d.titre, d.auteur, d.nb_exemplaires_dispo, m.nom, m.prenom, m.num_adhesion
       FROM reservation r JOIN document d ON d.id_doc = r.id_doc JOIN membre m ON m.id_membre = r.id_membre
       ${where} ORDER BY r.date_res DESC, r.id_res DESC LIMIT 200`, params);
  res.json(rows);
}));

router.put('/:id(\\d+)/statut', asyncHandler(async (req, res) => {
  if (!['Honorée', 'Annulée'].includes(req.body.status)) throw new HttpError(400, 'Statut invalide.');
  const { rows } = await query(
    `UPDATE reservation SET status = $1 WHERE id_res = $2 AND status = 'Active' RETURNING *`, [req.body.status, req.params.id]);
  if (!rows[0]) throw new HttpError(404, 'Réservation introuvable ou déjà traitée.');
  res.json(rows[0]);
}));

module.exports = router;
