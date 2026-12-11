// ============================================================
// routes/tableau.routes.js — Statistiques des "Vue d'ensemble" (graphiques)
//   GET /api/tableau/biblio    Bibliothécaire (+ Admin)
//   GET /api/tableau/gestion   Gestionnaire (+ Admin)
//   GET /api/tableau/admin     Administrateur
//   GET /api/tableau/membre    Membre (ses propres chiffres)
// Tout est calculé depuis la base. Les jours / mois sans activité valent 0
// (generate_series fabrique chaque jour ou mois, même vide) : au départ tout est à 0.
// ============================================================
const router = require('express').Router();
const { query } = require('../config/db');
const { verifierToken, autoriser } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errors');
const { SQL_COTISATION } = require('../utils/helpers');
const ROLES = require('../config/roles');

router.use(verifierToken);

/** Visites des `nb` derniers jours (aujourd'hui compris), séparées membres / visiteurs. */
async function visitesParJour(nb) {
  const { rows } = await query(
    `SELECT to_char(j, 'DD/MM') AS label,
            COUNT(v.id_vis)::int AS total,
            COUNT(v.id_vis) FILTER (WHERE v.id_membre IS NOT NULL)::int AS membres,
            COUNT(v.id_vis) FILTER (WHERE v.id_membre IS NULL)::int AS visiteurs
       FROM generate_series((CURRENT_DATE - ($1::int - 1))::timestamp, CURRENT_DATE::timestamp, interval '1 day') AS j
       LEFT JOIN visite v ON v.date_visite = j::date
      GROUP BY j ORDER BY j`, [nb]);
  return rows;
}

/** Recettes (cotisations validées) des `nb` derniers mois. */
async function recettesParMois(nb) {
  const { rows } = await query(
    `SELECT to_char(m, 'MM/YYYY') AS label,
            COALESCE(SUM(t.montant), 0)::float AS montant,
            COUNT(t.id_pay)::int AS nombre
       FROM generate_series(date_trunc('month', CURRENT_DATE::timestamp) - (($1::int - 1) * interval '1 month'),
                            date_trunc('month', CURRENT_DATE::timestamp), interval '1 month') AS m
       LEFT JOIN transaction t ON t.status = 'Validé' AND date_trunc('month', t.date_pay) = m
      GROUP BY m ORDER BY m`, [nb]);
  return rows;
}

// ---------------------------------------------------------------- BIBLIOTHÉCAIRE
router.get('/biblio', autoriser(ROLES.BIBLIO, ROLES.ADMIN), asyncHandler(async (req, res) => {
  const [visites, plusLus, exemplaires, reservations] = await Promise.all([
    visitesParJour(7),
    query(`SELECT d.titre, d.auteur, COUNT(l.id_lect)::int AS nb_lectures
             FROM document d JOIN lectureplace l ON l.id_doc = d.id_doc
            GROUP BY d.id_doc ORDER BY nb_lectures DESC, d.titre LIMIT 5`),
    // Les 4 états sont toujours présents (même à 0) pour un graphique stable
    query(`SELECT e.etat AS label, COUNT(x.id_ex)::int AS nombre
             FROM (VALUES ('Disponible'), ('En lecture'), ('Perdu'), ('Usé')) e(etat)
             LEFT JOIN exemplaire x ON x.etat_ex = e.etat
            GROUP BY e.etat ORDER BY array_position(ARRAY['Disponible','En lecture','Perdu','Usé'], e.etat)`),
    // Réservations actives qui expirent aujourd'hui ou demain
    query(`SELECT r.id_res, d.titre, m.prenom, m.nom, r.date_expiration, (r.date_expiration - CURRENT_DATE)::int AS jours
             FROM reservation r JOIN document d ON d.id_doc = r.id_doc JOIN membre m ON m.id_membre = r.id_membre
            WHERE r.status = 'Active' AND r.date_expiration <= CURRENT_DATE + 1
            ORDER BY r.date_expiration, r.id_res LIMIT 8`),
  ]);
  res.json({ visites, plus_lus: plusLus.rows, exemplaires: exemplaires.rows, reservations: reservations.rows });
}));

// ---------------------------------------------------------------- GESTIONNAIRE
router.get('/gestion', autoriser(ROLES.GESTION, ROLES.ADMIN), asyncHandler(async (req, res) => {
  const [recettes, statuts, expirant] = await Promise.all([
    recettesParMois(12),
    query(`SELECT s.statut AS label, COUNT(m.id_membre)::int AS nombre
             FROM (VALUES ('Actif'), ('Inactif'), ('Expiré')) s(statut)
             LEFT JOIN membre m ON m.status_compte = s.statut
            GROUP BY s.statut ORDER BY array_position(ARRAY['Actif','Inactif','Expiré'], s.statut)`),
    // Membres actifs dont la cotisation se termine dans 30 jours ou moins
    query(`SELECT * FROM (SELECT m.id_membre, m.nom, m.prenom, ${SQL_COTISATION} FROM membre m WHERE m.status_compte = 'Actif') x
            WHERE x.jours_restants BETWEEN 0 AND 30 ORDER BY x.jours_restants, x.nom`),
  ]);
  res.json({
    recettes,
    statuts: statuts.rows,
    expirant_30j: { nombre: expirant.rows.length, liste: expirant.rows.slice(0, 8) },
  });
}));

// ---------------------------------------------------------------- ADMINISTRATEUR (mini-version sur l'accueil)
router.get('/admin', autoriser(ROLES.ADMIN), asyncHandler(async (req, res) => {
  const [frequentation, recettes] = await Promise.all([visitesParJour(14), recettesParMois(6)]);
  res.json({ frequentation, recettes });
}));

// ---------------------------------------------------------------- MEMBRE
router.get('/membre', autoriser(ROLES.MEMBRE), asyncHandler(async (req, res) => {
  const idm = req.user.id_membre;
  if (!idm) throw new HttpError(403, 'Aucune fiche membre liée à ce compte.');
  const [mois, cotisation] = await Promise.all([
    query(`SELECT to_char(mois, 'MM/YYYY') AS label,
                  (SELECT COUNT(*) FROM visite v WHERE v.id_membre = $1 AND date_trunc('month', v.date_visite::timestamp) = mois)::int AS visites,
                  (SELECT COUNT(*) FROM lectureplace l WHERE l.id_membre = $1 AND date_trunc('month', l.date_lecture::timestamp) = mois)::int AS lectures
             FROM generate_series(date_trunc('month', CURRENT_DATE::timestamp) - interval '5 months',
                                  date_trunc('month', CURRENT_DATE::timestamp), interval '1 month') AS mois
            ORDER BY mois`, [idm]),
    query(`SELECT m.status_compte, ${SQL_COTISATION} FROM membre m WHERE m.id_membre = $1`, [idm]),
  ]);
  res.json({ mois: mois.rows, cotisation: cotisation.rows[0] });
}));

module.exports = router;
