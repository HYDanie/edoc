// ============================================================
// scripts/seed.js — Crée les RÔLES et les comptes de départ
// Lancer UNE FOIS après avoir exécuté cedii_db.sql dans pgAdmin :
//     npm run seed
// Le script peut être relancé sans danger (il ne duplique rien).
// Il ne crée AUCUN document, visite ni paiement : les compteurs démarrent à 0.
// Les mots de passe sont hachés (bcrypt) : on ne peut donc pas les écrire
// directement en SQL, d'où ce script.
// ============================================================
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool } = require('../src/config/db');
const ROLES = require('../src/config/roles');

const MOT_DE_PASSE = process.env.SEED_PASSWORD || 'Cedii@2026';

// [identifiant, rôle]
const COMPTES = [
  ['admin@cedii.mg', ROLES.ADMIN],
  ['biblio@cedii.mg', ROLES.BIBLIO],
  ['gestion@cedii.mg', ROLES.GESTION],
];

(async () => {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');

    // 1. Les 4 rôles (le rôle "Public" n'a pas de compte)
    const ids = {};
    for (const nom of Object.values(ROLES)) {
      const ex = await c.query('SELECT id_role FROM role WHERE nom_role = $1', [nom]);
      ids[nom] = ex.rows[0]
        ? ex.rows[0].id_role
        : (await c.query('INSERT INTO role (nom_role) VALUES ($1) RETURNING id_role', [nom])).rows[0].id_role;
    }

    // 2. Un compte par rôle du personnel
    const hash = await bcrypt.hash(MOT_DE_PASSE, 10);
    for (const [nom, role] of COMPTES) {
      await c.query(
        `INSERT INTO utilisateur (id_role, nom_uti, mot_de_passe) VALUES ($1,$2,$3)
         ON CONFLICT (nom_uti) DO NOTHING`, [ids[role], nom, hash]);
    }

    // 3. (OPTIONNEL) Un membre de test ACTIF pour essayer l'espace Membre.
    //    Désactivé par défaut pour que tous les compteurs restent à 0 :
    //    activez-le avec SEED_MEMBRE_TEST=oui dans le .env, puis relancez le seed.
    //    Sinon, créez un membre via "Devenir membre" ou le Gestionnaire.
    const u = process.env.SEED_MEMBRE_TEST !== 'oui' ? { rows: [] } : await c.query(
      `INSERT INTO utilisateur (id_role, nom_uti, mot_de_passe) VALUES ($1,'membre@cedii.mg',$2)
       ON CONFLICT (nom_uti) DO NOTHING RETURNING id_util`, [ids[ROLES.MEMBRE], hash]);
    if (u.rows[0]) {
      const m = await c.query(
        `INSERT INTO membre (id_util, num_adhesion, nom, prenom, type_membre, email, status_compte, qr_code)
         VALUES ($1, 'CEDII-TEST-0001', 'Test', 'Membre', 'Etudiant', 'membre@cedii.mg', 'Actif', 'QR-TEST0001') RETURNING id_membre`,
        [u.rows[0].id_util]);
      await c.query(
        `INSERT INTO transaction (id_membre, type, montant, ref_transaction, mode, status)
         VALUES ($1,'Cotisation',10000,'SEED-0001','Espèces','Validé')`, [m.rows[0].id_membre]);
    }

    await c.query('COMMIT');
    console.log('✅ Rôles et comptes créés. Mot de passe initial :', MOT_DE_PASSE);
    console.log('   Comptes : admin@cedii.mg | biblio@cedii.mg | gestion@cedii.mg' + (process.env.SEED_MEMBRE_TEST === 'oui' ? ' | membre@cedii.mg' : ''));
  } catch (e) {
    await c.query('ROLLBACK');
    console.error('❌ Seed échoué :', e.message);
    process.exitCode = 1;
  } finally {
    c.release();
    await pool.end();
  }
})();
