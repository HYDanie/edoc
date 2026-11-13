// ============================================================
// routes/utilisateurs.routes.js — Gestion du PERSONNEL du back-office (Admin)
//   GET    /api/utilisateurs        liste du personnel
//   GET    /api/utilisateurs/roles  liste des rôles
//   POST   /api/utilisateurs        créer un compte
//   PUT    /api/utilisateurs/:id    modifier (rôle, nom, mot de passe)
//   DELETE /api/utilisateurs/:id    supprimer
// ============================================================
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { query } = require('../config/db');
const { verifierToken, autoriser } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errors');
const { exiger, txt } = require('../utils/helpers');
const ROLES = require('../config/roles');

router.use(verifierToken, autoriser(ROLES.ADMIN));

/** Liste des rôles (pour remplir le menu déroulant du formulaire). */
router.get('/roles', asyncHandler(async (req, res) => {
  const { rows } = await query('SELECT id_role, nom_role FROM role ORDER BY id_role');
  res.json(rows);
}));

/** Liste du personnel : tous les comptes sauf ceux des membres. */
router.get('/', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT u.id_util, u.nom_uti, u.id_role, r.nom_role
       FROM utilisateur u JOIN role r ON r.id_role = u.id_role
      WHERE r.nom_role <> $1
      ORDER BY r.nom_role, u.nom_uti`,
    [ROLES.MEMBRE]
  );
  res.json(rows);
}));

/** Création d'un compte du personnel (mot de passe haché avec bcrypt, jamais en clair). */
router.post('/', asyncHandler(async (req, res) => {
  exiger(req.body, ['nom_uti', 'mot_de_passe', 'id_role']);
  if (String(req.body.mot_de_passe).length < 8) throw new HttpError(400, 'Mot de passe : 8 caractères minimum.');
  const hash = await bcrypt.hash(String(req.body.mot_de_passe), 10);
  const { rows } = await query(
    'INSERT INTO utilisateur (id_role, nom_uti, mot_de_passe) VALUES ($1, $2, $3) RETURNING id_util, nom_uti, id_role',
    [req.body.id_role, txt(req.body.nom_uti), hash]
  );
  res.status(201).json(rows[0]);
}));

/** Modification : le mot de passe n'est changé que s'il est fourni. */
router.put('/:id', asyncHandler(async (req, res) => {
  exiger(req.body, ['nom_uti', 'id_role']);
  let hash = null;
  if (txt(req.body.mot_de_passe)) {
    if (String(req.body.mot_de_passe).length < 8) throw new HttpError(400, 'Mot de passe : 8 caractères minimum.');
    hash = await bcrypt.hash(String(req.body.mot_de_passe), 10);
  }
  const { rows } = await query(
    `UPDATE utilisateur SET nom_uti = $1, id_role = $2, mot_de_passe = COALESCE($3, mot_de_passe)
      WHERE id_util = $4 RETURNING id_util, nom_uti, id_role`,
    [txt(req.body.nom_uti), req.body.id_role, hash, req.params.id]
  );
  if (!rows[0]) throw new HttpError(404, 'Utilisateur introuvable.');
  res.json(rows[0]);
}));

/** Suppression : on interdit de supprimer son propre compte. */
router.delete('/:id', asyncHandler(async (req, res) => {
  if (Number(req.params.id) === req.user.id_util) throw new HttpError(400, 'Vous ne pouvez pas supprimer votre propre compte.');
  const { rowCount } = await query('DELETE FROM utilisateur WHERE id_util = $1', [req.params.id]);
  if (!rowCount) throw new HttpError(404, 'Utilisateur introuvable.');
  res.json({ message: 'Utilisateur supprimé.' });
}));

module.exports = router;
