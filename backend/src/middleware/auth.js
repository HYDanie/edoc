// ============================================================
// middleware/auth.js — Authentification (JWT) et autorisation (rôles)
// ============================================================
const jwt = require('jsonwebtoken');

/**
 * verifierToken : lit l'en-tête "Authorization: Bearer <token>", vérifie la
 * signature du JWT et place les infos de l'utilisateur dans req.user.
 * Sans token valide -> erreur 401 (non connecté).
 */
function verifierToken(req, res, next) {
  const entete = req.headers.authorization || '';
  const token = entete.startsWith('Bearer ') ? entete.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Connexion requise.' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (e) {
    return res.status(401).json({ message: 'Session expirée, veuillez vous reconnecter.' });
  }
}

/**
 * autoriser(...roles) : fabrique un middleware qui laisse passer uniquement
 * les utilisateurs dont le rôle fait partie de la liste. Sinon -> 403 (interdit).
 * Exemple : router.post('/', verifierToken, autoriser('Administrateur'), handler)
 */
const autoriser = (...rolesAutorises) => (req, res, next) => {
  if (!req.user || !rolesAutorises.includes(req.user.role)) {
    return res.status(403).json({ message: "Vous n'avez pas accès à cette ressource." });
  }
  next();
};

/** signerToken : crée le JWT remis à l'utilisateur après un login réussi. */
const signerToken = (payload) =>
  jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '8h' });

module.exports = { verifierToken, autoriser, signerToken };
