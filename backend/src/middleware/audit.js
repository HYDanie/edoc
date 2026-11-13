// ============================================================
// middleware/audit.js — Suivi des actions (cahier des charges IV.4)
// Chaque action qui MODIFIE des données (POST/PUT/DELETE) est écrite dans
// logs/actions.log : date, utilisateur, rôle, méthode, URL, code HTTP.
// (Amélioration possible : une table LOG_ACTION en base — voir le README.)
// ============================================================
const fs = require('fs');
const path = require('path');

const fichier = path.join(__dirname, '../../logs/actions.log');

function audit(req, res, next) {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    res.on('finish', () => {
      // On ne note jamais les mots de passe : seulement qui / quoi / quand.
      const ligne = [
        new Date().toISOString(),
        req.user ? `${req.user.nom_uti} (${req.user.role})` : 'anonyme',
        req.method,
        req.originalUrl,
        res.statusCode,
      ].join(' | ');
      fs.appendFile(fichier, ligne + '\n', () => {});
    });
  }
  next();
}

module.exports = audit;
