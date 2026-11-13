// ============================================================
// server.js — Point d'entrée : démarre le serveur HTTP + les tâches planifiées
// Lancer avec :  npm run dev   (développement)  ou  npm start
// ============================================================
require('dotenv').config();
const app = require('./app');
const { pool } = require('./config/db');
const { demarrerTaches } = require('./services/jobs');

const PORT = process.env.PORT || 4000;

async function demarrer() {
  if (!process.env.JWT_SECRET) {
    console.error('❌ JWT_SECRET manquant dans le fichier .env');
    process.exit(1);
  }
  try {
    await pool.query('SELECT 1'); // teste la connexion à PostgreSQL
    console.log('✅ PostgreSQL connecté');
  } catch (e) {
    console.error('❌ Connexion PostgreSQL impossible :', e.message);
    process.exit(1);
  }
  app.listen(PORT, () => {
    console.log(`🚀 API eDoc CEDII sur http://localhost:${PORT}/api  (docs : /api/docs)`);
    demarrerTaches();
  });
}
demarrer();
