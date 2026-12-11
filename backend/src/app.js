// ============================================================
// app.js — Assemblage de l'application Express
// L'ordre est important : sécurité -> parsing -> routes -> erreurs.
// ============================================================
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const swaggerUi = require('swagger-ui-express');

const audit = require('./middleware/audit');
const { introuvable, gestionnaireErreurs } = require('./middleware/errors');
const openapi = require('./docs/openapi');

const app = express();

app.use(helmet());                                   // en-têtes HTTP de sécurité
app.use(cors({
  origin: (process.env.FRONTEND_URL || 'http://localhost:5173').split(',').map((s) => s.trim()),
}));
app.use(express.json({ limit: '1mb' }));             // lit le JSON des requêtes
// Journal des requêtes reçues : heure, méthode, route, statut, durée et IP de l'appareil.
// Sert à vérifier que le mobile (192.168.137.x) atteint bien le backend.
app.use((req, res, next) => {
  const debut = Date.now();
  res.on('finish', () => {
    console.log(
      `[${new Date().toLocaleTimeString()}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - debut} ms) depuis ${req.ip}`
    );
  });
  next();
});

// Anti force-brute : 20 tentatives de connexion / 15 min / adresse IP.
app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: { message: 'Trop de tentatives, réessayez plus tard.' } }));

// Les lignes ci-dessous ajoutent le journal d'actions APRÈS l'identification (voir routes).
app.use((req, res, next) => {
  // Décodage "souple" du token pour le journal (sans bloquer la requête).
  try {
    const t = (req.headers.authorization || '').slice(7);
    if (t) req.user = require('jsonwebtoken').verify(t, process.env.JWT_SECRET);
  } catch (e) { /* le contrôle strict est fait par verifierToken dans chaque route */ }
  next();
});
app.use(audit);

app.get('/api/sante', (req, res) => res.json({ ok: true, heure: new Date().toISOString() }));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi));

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/public', require('./routes/public.routes'));
app.use('/api/documents', require('./routes/documents.routes'));
app.use('/api/membres', require('./routes/membres.routes'));
app.use('/api/transactions', require('./routes/transactions.routes'));
app.use('/api/relances', require('./routes/relances.routes'));
app.use('/api/visites', require('./routes/visites.routes'));
app.use('/api/lectures', require('./routes/lectures.routes'));
app.use('/api/reservations', require('./routes/reservations.routes'));
app.use('/api/stats', require('./routes/stats.routes'));
app.use('/api/utilisateurs', require('./routes/utilisateurs.routes'));
app.use('/api/tableau', require('./routes/tableau.routes'));
app.use('/api/moi', require('./routes/moi.routes'));
// Routes de l'application mobile (scan des cartes, visites du jour)
app.use('/api/mobile', require('./routes/mobile.routes'));
app.use(introuvable);
app.use(gestionnaireErreurs);

module.exports = app;
