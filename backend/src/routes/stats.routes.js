// ============================================================
// routes/stats.routes.js — Tableaux de bord et rapports
//   GET /api/stats/apercu                 compteurs "Vue d'ensemble" (tous les rôles du personnel)
//   GET /api/stats/frequentation?periode= jour | mois | annee   (Admin)
//   GET /api/stats/documents              livres les plus lus + répartition par catégorie (Admin)
//   GET /api/stats/membres                membres les plus actifs + répartition (Admin)
//   GET /api/stats/finances               recettes par mois / type / mode (Admin, Gestionnaire)
// Aucune valeur n'est écrite en dur : tout est calculé depuis la base,
// donc tout vaut 0 au départ et évolue au fil des actions.
// ============================================================
const router = require('express').Router();
const { query } = require('../config/db');
const { verifierToken, autoriser } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errors');
const ROLES = require('../config/roles');

router.use(verifierToken);
const personnel = autoriser(ROLES.ADMIN, ROLES.BIBLIO, ROLES.GESTION);

router.get('/apercu', personnel, asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT
      (SELECT COUNT(*) FROM membre)::int                                              AS membres_total,
      (SELECT COUNT(*) FROM membre WHERE status_compte = 'Actif')::int                AS membres_actifs,
      (SELECT COUNT(*) FROM membre WHERE status_compte = 'Inactif')::int              AS membres_inactifs,
      (SELECT COUNT(*) FROM membre WHERE status_compte = 'Expiré')::int               AS membres_expires,
      (SELECT COUNT(*) FROM document)::int                                            AS documents,
      (SELECT COUNT(*) FROM exemplaire)::int                                          AS exemplaires,
      (SELECT COUNT(*) FROM exemplaire WHERE etat_ex = 'Disponible')::int             AS exemplaires_dispo,
      (SELECT COUNT(*) FROM visite WHERE date_visite = CURRENT_DATE)::int             AS visites_jour,
      (SELECT COUNT(*) FROM visite WHERE date_visite = CURRENT_DATE AND heure_sortie IS NULL)::int AS presents,
      (SELECT COUNT(*) FROM visite WHERE date_trunc('month', date_visite) = date_trunc('month', CURRENT_DATE))::int AS visites_mois,
      (SELECT COUNT(*) FROM lectureplace WHERE status = 'En cours')::int              AS lectures_en_cours,
      (SELECT COUNT(*) FROM lectureplace WHERE date_lecture = CURRENT_DATE)::int      AS lectures_jour,
      (SELECT COUNT(*) FROM reservation WHERE status = 'Active')::int                 AS reservations_actives,
      (SELECT COUNT(*) FROM transaction WHERE status = 'En attente')::int             AS inscriptions_attente,
      (SELECT COALESCE(SUM(montant),0)::float FROM transaction
        WHERE status = 'Validé' AND date_trunc('month', date_pay) = date_trunc('month', CURRENT_DATE)) AS recettes_mois`
  );
  const s = rows[0];
  // Taux d'adhésion = part des membres dont le compte est actif (0 s'il n'y a aucun membre).
  s.taux_adhesion = s.membres_total ? Math.round((s.membres_actifs / s.membres_total) * 100) : 0;
  // Les chiffres financiers ne sont pas montrés au bibliothécaire.
  if (req.user.role === ROLES.BIBLIO) s.recettes_mois = null;
  res.json(s);
}));

/** Fréquentation : séries pour le graphique (membres vs visiteurs anonymes). */
router.get('/frequentation', autoriser(ROLES.ADMIN), asyncHandler(async (req, res) => {
  const periode = ['jour', 'mois', 'annee'].includes(req.query.periode) ? req.query.periode : 'mois';
  const cfg = {
    jour:  { trunc: 'day',   fmt: 'DD/MM',    depuis: `CURRENT_DATE - 29` },
    mois:  { trunc: 'month', fmt: 'MM/YYYY',  depuis: `date_trunc('month', CURRENT_DATE) - INTERVAL '11 months'` },
    annee: { trunc: 'year',  fmt: 'YYYY',     depuis: `date_trunc('year', CURRENT_DATE) - INTERVAL '4 years'` },
  }[periode];
  const { rows } = await query(
    `SELECT to_char(date_trunc('${cfg.trunc}', date_visite), '${cfg.fmt}') AS label,
            date_trunc('${cfg.trunc}', date_visite) AS ordre,
            COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE id_membre IS NOT NULL)::int AS membres,
            COUNT(*) FILTER (WHERE id_membre IS NULL)::int AS visiteurs
       FROM visite WHERE date_visite >= ${cfg.depuis}
      GROUP BY 1, 2 ORDER BY 2`
  );
  res.json({ periode, serie: rows, total: rows.reduce((a, r) => a + r.total, 0) });
}));

router.get('/documents', autoriser(ROLES.ADMIN), asyncHandler(async (req, res) => {
  const [top, parCat, etat] = await Promise.all([
    query(`SELECT d.id_doc, d.titre, d.auteur, COUNT(l.id_lect)::int AS nb_lectures
             FROM document d JOIN lectureplace l ON l.id_doc = d.id_doc
            GROUP BY d.id_doc ORDER BY nb_lectures DESC, d.titre LIMIT 10`),
    query(`SELECT c.libelle, COUNT(d.id_doc)::int AS nb_documents
             FROM categorie c LEFT JOIN document d ON d.id_cat = c.id_cat GROUP BY c.id_cat ORDER BY nb_documents DESC`),
    query(`SELECT etat_ex AS etat, COUNT(*)::int AS nombre FROM exemplaire GROUP BY etat_ex ORDER BY nombre DESC`),
  ]);
  res.json({ plus_lus: top.rows, par_categorie: parCat.rows, etat_exemplaires: etat.rows });
}));

router.get('/membres', autoriser(ROLES.ADMIN), asyncHandler(async (req, res) => {
  const [actifs, parType, parStatut] = await Promise.all([
    query(`SELECT m.id_membre, m.nom, m.prenom, m.num_adhesion,
                  (SELECT COUNT(*) FROM visite v WHERE v.id_membre = m.id_membre)::int AS nb_visites,
                  (SELECT COUNT(*) FROM lectureplace l WHERE l.id_membre = m.id_membre)::int AS nb_lectures
             FROM membre m
         ORDER BY (SELECT COUNT(*) FROM visite v WHERE v.id_membre = m.id_membre)
                + (SELECT COUNT(*) FROM lectureplace l WHERE l.id_membre = m.id_membre) DESC LIMIT 10`),
    query(`SELECT type_membre AS libelle, COUNT(*)::int AS nombre FROM membre GROUP BY type_membre ORDER BY nombre DESC`),
    query(`SELECT status_compte AS libelle, COUNT(*)::int AS nombre FROM membre GROUP BY status_compte ORDER BY nombre DESC`),
  ]);
  // On masque les membres sans aucune activité dans le classement.
  res.json({ plus_actifs: actifs.rows.filter((m) => m.nb_visites + m.nb_lectures > 0), par_type: parType.rows, par_statut: parStatut.rows });
}));

router.get('/finances', autoriser(ROLES.ADMIN, ROLES.GESTION), asyncHandler(async (req, res) => {
  const [mois, type, mode, total] = await Promise.all([
    query(`SELECT to_char(date_trunc('month', date_pay), 'MM/YYYY') AS label, date_trunc('month', date_pay) AS ordre,
                  SUM(montant)::float AS montant, COUNT(*)::int AS nombre
             FROM transaction WHERE status = 'Validé' AND date_pay >= date_trunc('month', CURRENT_DATE) - INTERVAL '11 months'
            GROUP BY 1, 2 ORDER BY 2`),
    query(`SELECT m.type_membre AS libelle, SUM(t.montant)::float AS montant, COUNT(*)::int AS nombre
             FROM transaction t JOIN membre m ON m.id_membre = t.id_membre WHERE t.status = 'Validé'
            GROUP BY m.type_membre ORDER BY montant DESC`),
    query(`SELECT mode AS libelle, SUM(montant)::float AS montant, COUNT(*)::int AS nombre
             FROM transaction WHERE status = 'Validé' GROUP BY mode ORDER BY montant DESC`),
    query(`SELECT COALESCE(SUM(montant),0)::float AS total FROM transaction WHERE status = 'Validé'`),
  ]);
  res.json({ par_mois: mois.rows, par_type: type.rows, par_mode: mode.rows, total: total.rows[0].total });
}));

module.exports = router;
