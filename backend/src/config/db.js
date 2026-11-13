// ============================================================
// config/db.js — Connexion PostgreSQL (pool de connexions)
// ------------------------------------------------------------
// Un "pool" garde plusieurs connexions ouvertes et les réutilise :
// c'est beaucoup plus rapide que d'ouvrir une connexion à chaque requête.
// ============================================================
require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'cedii_db',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
});

// À chaque nouvelle connexion, on fixe le fuseau horaire : ainsi CURRENT_DATE
// et CURRENT_TIME (pointage, lectures) correspondent à l'heure locale du CEDII.
pool.on('connect', (client) => {
  client.query(`SET TIME ZONE '${process.env.DB_TIMEZONE || 'Indian/Antananarivo'}'`);
});

pool.on('error', (err) => console.error('Erreur inattendue PostgreSQL :', err.message));

/**
 * query(sql, params) : raccourci pour exécuter une requête simple.
 * Les valeurs sont passées dans `params` ($1, $2...) pour éviter l'injection SQL.
 */
const query = (sql, params) => pool.query(sql, params);

/**
 * withTransaction(fn) : exécute plusieurs requêtes "tout ou rien".
 * Si une requête échoue, TOUT est annulé (ROLLBACK). Sinon COMMIT.
 * Exemple : inscription = créer utilisateur + membre + paiement ensemble.
 */
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTransaction };
