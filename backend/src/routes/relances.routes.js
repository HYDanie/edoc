// ============================================================
// routes/relances.routes.js — Relances & rappels par e-mail
//   GET  /api/relances          membres dont la cotisation expire bientôt / est expirée
//   POST /api/relances/envoyer  envoie un rappel aux membres choisis (ids)
// ============================================================
const router = require('express').Router();
const { query } = require('../config/db');
const { verifierToken, autoriser } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errors');
const { SQL_COTISATION } = require('../utils/helpers');
const { envoyerMail, messageRappel } = require('../services/mailer');
const ROLES = require('../config/roles');

router.use(verifierToken, autoriser(ROLES.GESTION, ROLES.ADMIN));

/** Requête commune : membres ayant déjà payé une fois et échéance dans <= 30 jours. */
const SQL_A_RELANCER = `
  SELECT * FROM (
    SELECT m.id_membre, m.nom, m.prenom, m.email, m.num_adhesion, m.type_membre, m.status_compte, ${SQL_COTISATION}
      FROM membre m
  ) x WHERE x.jours_restants IS NOT NULL AND x.jours_restants <= $1
  ORDER BY x.jours_restants`;

router.get('/', asyncHandler(async (req, res) => {
  const jours = Number(req.query.jours) || 30;
  const { rows } = await query(SQL_A_RELANCER, [jours]);
  res.json(rows);
}));

router.post('/envoyer', asyncHandler(async (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids.map(Number) : [];
  const { rows } = await query(SQL_A_RELANCER, [3650]);
  const cibles = rows.filter((m) => ids.includes(m.id_membre) && m.email);
  let envoyes = 0;
  let simules = false;
  for (const m of cibles) {
    const r = await envoyerMail({ to: m.email, ...messageRappel(m) });
    simules = simules || r.simule;
    envoyes++;
  }
  res.json({ envoyes, ignores: ids.length - envoyes, simule: simules });
}));

module.exports = router;
