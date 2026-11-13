// ============================================================
// routes/transactions.routes.js — Cotisations / paiements (Gestionnaire, Admin)
//   GET  /api/transactions           liste + filtres
//   GET  /api/transactions/resume    cartes : reçu du mois, payées, en attente
//   POST /api/transactions           enregistrer un paiement (guichet)
//   PUT  /api/transactions/:id/valider   valider -> active le compte du membre
//   PUT  /api/transactions/:id/rejeter   rejeter
// ============================================================
const router = require('express').Router();
const { query, withTransaction } = require('../config/db');
const { verifierToken, autoriser } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errors');
const { exiger, txt, pagination } = require('../utils/helpers');
const ROLES = require('../config/roles');

router.use(verifierToken, autoriser(ROLES.GESTION, ROLES.ADMIN));

const STATUTS = ['En attente', 'Validé', 'Rejeté'];

/** GET / : liste des transactions avec le nom du membre. */
router.get('/', asyncHandler(async (req, res) => {
  const { status, mode, q } = req.query;
  const { limit, page, offset } = pagination(req.query, 100);
  const params = [];
  const cond = [];
  if (txt(status)) { params.push(status); cond.push(`t.status = $${params.length}`); }
  if (txt(mode)) { params.push(mode); cond.push(`t.mode = $${params.length}`); }
  if (txt(q)) {
    params.push(`%${q}%`);
    cond.push(`(t.ref_transaction ILIKE $${params.length} OR m.nom ILIKE $${params.length} OR m.prenom ILIKE $${params.length} OR m.num_adhesion ILIKE $${params.length})`);
  }
  const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT t.*, m.nom, m.prenom, m.num_adhesion, m.type_membre, COUNT(*) OVER()::int AS total
       FROM transaction t JOIN membre m ON m.id_membre = t.id_membre
       ${where} ORDER BY t.date_pay DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  res.json({ total: rows[0]?.total || 0, page, limit, items: rows });
}));

/** GET /resume : alimente les 3 cartes de la page Cotisations. Tout vaut 0 tant qu'il n'y a rien. */
router.get('/resume', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT
       COALESCE(SUM(montant) FILTER (WHERE status = 'Validé' AND date_trunc('month', date_pay) = date_trunc('month', CURRENT_DATE)), 0)::float AS recu_mois,
       COALESCE(SUM(montant) FILTER (WHERE status = 'Validé'), 0)::float AS recu_total,
       COUNT(*) FILTER (WHERE status = 'Validé')::int AS payees,
       COUNT(*) FILTER (WHERE status = 'En attente')::int AS en_attente,
       COUNT(*) FILTER (WHERE status = 'Rejeté')::int AS rejetees
     FROM transaction`
  );
  res.json(rows[0]);
}));

/**
 * POST / : enregistrement d'un paiement au guichet.
 * Si le statut choisi est "Validé" et que c'est une cotisation, le compte du
 * membre passe à "Actif" immédiatement.
 */
router.post('/', asyncHandler(async (req, res) => {
  exiger(req.body, ['id_membre', 'montant', 'mode', 'status']);
  const type = txt(req.body.type) || 'Cotisation';
  if (!STATUTS.includes(req.body.status)) throw new HttpError(400, 'Statut invalide.');
  if (Number(req.body.montant) <= 0) throw new HttpError(400, 'Le montant doit être supérieur à 0.');
  if (req.body.mode === 'MVola' && !txt(req.body.ref_transaction)) throw new HttpError(400, 'La référence MVola est obligatoire.');

  const t = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO transaction (id_membre, type, montant, ref_transaction, mode, status)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [req.body.id_membre, type, req.body.montant, txt(req.body.ref_transaction), req.body.mode, req.body.status]
    );
    if (req.body.status === 'Validé' && type === 'Cotisation') {
      await c.query(`UPDATE membre SET status_compte = 'Actif' WHERE id_membre = $1`, [req.body.id_membre]);
    }
    return rows[0];
  });
  res.status(201).json(t);
}));

/** PUT /:id/valider : confirme le paiement et ACTIVE le compte membre. */
router.put('/:id(\\d+)/valider', asyncHandler(async (req, res) => {
  const t = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `UPDATE transaction SET status = 'Validé', date_pay = CURRENT_TIMESTAMP
        WHERE id_pay = $1 AND status = 'En attente' RETURNING *`, [req.params.id]);
    if (!rows[0]) throw new HttpError(404, 'Transaction introuvable ou déjà traitée.');
    if (rows[0].type === 'Cotisation') {
      await c.query(`UPDATE membre SET status_compte = 'Actif' WHERE id_membre = $1`, [rows[0].id_membre]);
    }
    return rows[0];
  });
  res.json(t);
}));

router.put('/:id(\\d+)/rejeter', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `UPDATE transaction SET status = 'Rejeté' WHERE id_pay = $1 AND status = 'En attente' RETURNING *`, [req.params.id]);
  if (!rows[0]) throw new HttpError(404, 'Transaction introuvable ou déjà traitée.');
  res.json(rows[0]);
}));

/** GET /inscriptions : demandes en ligne en attente (membre Inactif + paiement "En attente"). */
router.get('/inscriptions/liste', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT t.id_pay, t.ref_transaction, t.montant, t.date_pay, t.mode,
            m.id_membre, m.nom, m.prenom, m.num_adhesion, m.type_membre, m.email, m.tel, m.date_inscription
       FROM transaction t JOIN membre m ON m.id_membre = t.id_membre
      WHERE t.status = 'En attente' AND t.type = 'Cotisation'
      ORDER BY t.date_pay`
  );
  res.json(rows);
}));

module.exports = router;
