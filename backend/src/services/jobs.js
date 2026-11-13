// ============================================================
// services/jobs.js — Tâches automatiques (cron) — "rappels automatiques par e-mail"
// Tous les jours à 08:00 :
//   1. les réservations dépassées passent à "Expirée"
//   2. les membres dont la cotisation a plus d'un an passent à "Expiré"
//   3. un e-mail de rappel part à J-30, J-7, J-1, J0 (expiration) pour éviter les doublons
// ============================================================
const cron = require('node-cron');
const { query } = require('../config/db');
const { SQL_COTISATION } = require('../utils/helpers');
const { envoyerMail, messageRappel } = require('./mailer');

/** Exécute les trois tâches. Exportée pour pouvoir la lancer manuellement aussi. */
async function tacheQuotidienne() {
  const r1 = await query(`UPDATE reservation SET status = 'Expirée' WHERE status = 'Active' AND date_expiration < CURRENT_DATE`);

  const r2 = await query(
    `UPDATE membre m SET status_compte = 'Expiré'
      WHERE m.status_compte = 'Actif'
        AND (SELECT (MAX(t.date_pay) + INTERVAL '1 year')::date FROM transaction t
              WHERE t.id_membre = m.id_membre AND t.type = 'Cotisation' AND t.status = 'Validé') < CURRENT_DATE`);

  const { rows } = await query(
    `SELECT * FROM (SELECT m.id_membre, m.prenom, m.email, ${SQL_COTISATION} FROM membre m) x
      WHERE x.email IS NOT NULL AND x.jours_restants IN (30, 7, 1, 0)`);
  for (const m of rows) {
    try { await envoyerMail({ to: m.email, ...messageRappel(m) }); } catch (e) { console.error('Rappel non envoyé :', e.message); }
  }
  console.log(`[CRON] réservations expirées: ${r1.rowCount} | membres expirés: ${r2.rowCount} | rappels: ${rows.length}`);
}

/** Planifie la tâche tous les jours à 08:00 (heure du fuseau configuré). */
function demarrerTaches() {
  cron.schedule('0 8 * * *', () => tacheQuotidienne().catch((e) => console.error('[CRON]', e.message)), {
    timezone: process.env.DB_TIMEZONE || 'Indian/Antananarivo',
  });
  // Au démarrage du serveur on rattrape aussi les expirations éventuelles.
  tacheQuotidienne().catch((e) => console.error('[CRON]', e.message));
}

module.exports = { demarrerTaches, tacheQuotidienne };
