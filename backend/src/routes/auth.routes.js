// ============================================================
// routes/auth.routes.js — Connexion et compte connecté
//   POST /api/auth/login           -> connexion (identifiant + mot de passe)
//   GET  /api/auth/me              -> infos de l'utilisateur connecté
//   PUT  /api/auth/mot-de-passe    -> changer son mot de passe
// Le RÔLE n'est jamais choisi par l'utilisateur : il vient de la base de
// données (table UTILISATEUR -> ROLE). C'est lui qui décide de l'espace affiché.
// ============================================================
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { query } = require('../config/db');
const { verifierToken, signerToken } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errors');
const { exiger } = require('../utils/helpers');

/**
 * POST /login
 * L'identifiant peut être : le nom d'utilisateur (nom_uti), l'e-mail du membre
 * ou son numéro d'adhésion. Retourne un token JWT + le profil (dont le rôle).
 */
router.post('/login', asyncHandler(async (req, res) => {
  exiger(req.body, ['identifiant', 'mot_de_passe']);
  const identifiant = String(req.body.identifiant).trim();

  const { rows } = await query(
    `SELECT u.id_util, u.nom_uti, u.mot_de_passe, r.nom_role,
            m.id_membre, m.nom, m.prenom, m.status_compte
       FROM utilisateur u
       JOIN role r ON r.id_role = u.id_role
  LEFT JOIN membre m ON m.id_util = u.id_util
      WHERE LOWER(u.nom_uti) = LOWER($1)
         OR LOWER(m.email) = LOWER($1)
         OR UPPER(m.num_adhesion) = UPPER($1)
      LIMIT 1`,
    [identifiant]
  );
  const u = rows[0];

  // Même message si l'identifiant OU le mot de passe est faux (sécurité).
  const ok = u && (await bcrypt.compare(String(req.body.mot_de_passe), u.mot_de_passe));
  if (!ok) throw new HttpError(401, 'Identifiant ou mot de passe incorrect.');

  const payload = { id_util: u.id_util, nom_uti: u.nom_uti, role: u.nom_role, id_membre: u.id_membre || null };
  const affichage = u.id_membre ? `${u.prenom} ${u.nom}`.trim() : u.nom_uti;
  res.json({ token: signerToken(payload), user: { ...payload, nom_affiche: affichage, status_compte: u.status_compte || null } });
}));

/** GET /me : permet au frontend de retrouver l'utilisateur après un rechargement de page. */
router.get('/me', verifierToken, asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT u.id_util, u.nom_uti, r.nom_role AS role, m.id_membre, m.nom, m.prenom, m.status_compte
       FROM utilisateur u JOIN role r ON r.id_role = u.id_role
  LEFT JOIN membre m ON m.id_util = u.id_util
      WHERE u.id_util = $1`,
    [req.user.id_util]
  );
  if (!rows[0]) throw new HttpError(404, 'Compte introuvable.');
  const u = rows[0];
  res.json({ ...u, nom_affiche: u.id_membre ? `${u.prenom} ${u.nom}`.trim() : u.nom_uti });
}));

/** PUT /mot-de-passe : vérifie l'ancien mot de passe puis enregistre le nouveau (haché). */
router.put('/mot-de-passe', verifierToken, asyncHandler(async (req, res) => {
  exiger(req.body, ['ancien', 'nouveau']);
  if (String(req.body.nouveau).length < 8) throw new HttpError(400, 'Le nouveau mot de passe doit contenir au moins 8 caractères.');
  const { rows } = await query('SELECT mot_de_passe FROM utilisateur WHERE id_util = $1', [req.user.id_util]);
  if (!rows[0] || !(await bcrypt.compare(String(req.body.ancien), rows[0].mot_de_passe))) {
    throw new HttpError(400, 'Ancien mot de passe incorrect.');
  }
  const hash = await bcrypt.hash(String(req.body.nouveau), 10);
  await query('UPDATE utilisateur SET mot_de_passe = $1 WHERE id_util = $2', [hash, req.user.id_util]);
  res.json({ message: 'Mot de passe modifié.' });
}));

module.exports = router;
