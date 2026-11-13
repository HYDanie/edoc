// ============================================================
// middleware/errors.js — Gestion centralisée des erreurs
// ============================================================

/**
 * asyncHandler : enveloppe une route "async" pour que toute erreur levée
 * (await qui échoue) soit transmise automatiquement au gestionnaire d'erreurs,
 * sans écrire try/catch dans chaque route.
 */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Erreur "métier" avec un code HTTP : throw new HttpError(404, 'Introuvable') */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Route inconnue -> 404 */
const introuvable = (req, res) => res.status(404).json({ message: 'Route introuvable.' });

/**
 * gestionnaireErreurs : dernier maillon. Traduit les erreurs PostgreSQL
 * courantes en messages clairs pour l'utilisateur.
 */
// eslint-disable-next-line no-unused-vars
function gestionnaireErreurs(err, req, res, next) {
  if (err.status) return res.status(err.status).json({ message: err.message });

  if (err.code === '23505') {
    return res.status(409).json({ message: 'Cette valeur existe déjà (doublon).', detail: err.detail });
  }
  if (err.code === '23503') {
    return res.status(409).json({ message: "Action impossible : cet élément est lié à d'autres données." });
  }
  if (['22P02', '22007', '22008', '22003'].includes(err.code)) {
    return res.status(400).json({ message: 'Format de donnée invalide.' });
  }
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'Fichier trop volumineux (5 Mo maximum).' });
  }

  console.error(err);
  res.status(500).json({ message: 'Erreur interne du serveur.' });
}

module.exports = { asyncHandler, HttpError, introuvable, gestionnaireErreurs };
