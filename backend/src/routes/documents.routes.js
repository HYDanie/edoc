// ============================================================
// routes/documents.routes.js — Fonds documentaire
//   Catalogue (public) : GET /api/documents , GET /api/documents/:id
//   Gestion (Biblio/Admin) : POST/PUT/DELETE documents, exemplaires,
//   catégories, emplacements, inventaire.
// ============================================================
const router = require('express').Router();
const { query, withTransaction } = require('../config/db');
const { verifierToken, autoriser } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errors');
const { exiger, txt, pagination } = require('../utils/helpers');
const { recalculerDispo, creerExemplaires, ETATS_EXEMPLAIRE } = require('../services/documents.service');
const ROLES = require('../config/roles');

const gestionStock = [verifierToken, autoriser(ROLES.BIBLIO, ROLES.ADMIN)];

/**
 * normaliserIsbn : "978-2-07-036822-8" ou "978 2 07 036822 8" -> "9782070368228".
 * L'ISBN est la SEULE référence du livre (il n'y a plus de code-barres) : on le
 * stocke toujours sans tirets ni espaces, pour que la recherche (web ou mobile) soit fiable.
 */
const normaliserIsbn = (v) => (txt(v) ? String(v).replace(/[\s-]/g, '').toUpperCase() : null);

/** Un ISBN valide a 10 caractères (le dernier peut être X) ou 13 chiffres. */
function verifierIsbn(isbn) {
  if (!/^(\d{9}[\dX]|\d{13})$/.test(isbn || '')) {
    throw new HttpError(400, 'ISBN invalide : 10 ou 13 chiffres (les tirets sont acceptés).');
  }
}

/**
 * chargerFiche : lit UN document (avec sa catégorie, ses lectures et ses exemplaires).
 * `condition` = clause WHERE (ex. 'd.id_doc = $1'). Utilisée par la fiche ET par la recherche par ISBN.
 */
async function chargerFiche(condition, valeur) {
  const { rows } = await query(
    `SELECT d.*, c.libelle AS categorie,
            (SELECT COUNT(*) FROM lectureplace l WHERE l.id_doc = d.id_doc)::int AS nb_lectures
       FROM document d JOIN categorie c ON c.id_cat = d.id_cat WHERE ${condition}`,
    [valeur]
  );
  if (!rows[0]) throw new HttpError(404, 'Document introuvable.');
  const ex = await query(
    `SELECT x.id_ex, x.code_ex, x.etat_ex, x.emplacement_ex, e.description AS emplacement
       FROM exemplaire x LEFT JOIN emplacement e ON e.id_emplacement = x.id_emplacement
      WHERE x.id_doc = $1 ORDER BY x.code_ex`,
    [rows[0].id_doc]
  );
  return { ...rows[0], exemplaires: ex.rows };
}

// ---------------- CATÉGORIES ----------------
/** GET /categories : public (sert aux filtres du catalogue). */
router.get('/categories', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT c.id_cat, c.libelle, COUNT(d.id_doc)::int AS nb_documents
       FROM categorie c LEFT JOIN document d ON d.id_cat = c.id_cat
      GROUP BY c.id_cat ORDER BY c.libelle`
  );
  res.json(rows);
}));
router.post('/categories', ...gestionStock, asyncHandler(async (req, res) => {
  exiger(req.body, ['libelle']);
  const { rows } = await query('INSERT INTO categorie (libelle) VALUES ($1) RETURNING *', [txt(req.body.libelle)]);
  res.status(201).json(rows[0]);
}));
router.put('/categories/:id', ...gestionStock, asyncHandler(async (req, res) => {
  exiger(req.body, ['libelle']);
  const { rows } = await query('UPDATE categorie SET libelle = $1 WHERE id_cat = $2 RETURNING *', [txt(req.body.libelle), req.params.id]);
  if (!rows[0]) throw new HttpError(404, 'Catégorie introuvable.');
  res.json(rows[0]);
}));
router.delete('/categories/:id', ...gestionStock, asyncHandler(async (req, res) => {
  // La base refuse (ON DELETE RESTRICT) si des documents utilisent la catégorie -> message 409.
  await query('DELETE FROM categorie WHERE id_cat = $1', [req.params.id]);
  res.json({ message: 'Catégorie supprimée.' });
}));

// ---------------- EMPLACEMENTS ----------------
router.get('/emplacements', verifierToken, asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT e.id_emplacement, e.description, COUNT(x.id_ex)::int AS nb_exemplaires
       FROM emplacement e LEFT JOIN exemplaire x ON x.id_emplacement = e.id_emplacement
      GROUP BY e.id_emplacement ORDER BY e.description`
  );
  res.json(rows);
}));
router.post('/emplacements', ...gestionStock, asyncHandler(async (req, res) => {
  exiger(req.body, ['description']);
  const { rows } = await query('INSERT INTO emplacement (description) VALUES ($1) RETURNING *', [txt(req.body.description)]);
  res.status(201).json(rows[0]);
}));
router.put('/emplacements/:id', ...gestionStock, asyncHandler(async (req, res) => {
  exiger(req.body, ['description']);
  const { rows } = await query('UPDATE emplacement SET description = $1 WHERE id_emplacement = $2 RETURNING *', [txt(req.body.description), req.params.id]);
  if (!rows[0]) throw new HttpError(404, 'Emplacement introuvable.');
  res.json(rows[0]);
}));
router.delete('/emplacements/:id', ...gestionStock, asyncHandler(async (req, res) => {
  await query('DELETE FROM emplacement WHERE id_emplacement = $1', [req.params.id]);
  res.json({ message: 'Emplacement supprimé.' });
}));

// ---------------- INVENTAIRE ----------------
/** GET /inventaire/resume : nombre d'exemplaires par état + totaux (cartes de la page Inventaire). */
router.get('/inventaire/resume', ...gestionStock, asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT
       (SELECT COUNT(*) FROM document)::int AS titres,
       COUNT(*)::int AS exemplaires,
       COUNT(*) FILTER (WHERE etat_ex = 'Disponible')::int AS disponibles,
       COUNT(*) FILTER (WHERE etat_ex = 'En lecture')::int AS en_lecture,
       COUNT(*) FILTER (WHERE etat_ex = 'Perdu')::int AS perdus,
       COUNT(*) FILTER (WHERE etat_ex = 'Usé')::int AS uses
     FROM exemplaire`
  );
  res.json(rows[0]);
}));

/** GET /inventaire/exemplaires?etat=&q= : liste des exemplaires avec le titre du document. */
router.get('/inventaire/exemplaires', ...gestionStock, asyncHandler(async (req, res) => {
  const { etat, q } = req.query;
  const { limit, offset } = pagination(req.query, 200);
  const params = [];
  const cond = [];
  if (txt(etat)) { params.push(etat); cond.push(`x.etat_ex = $${params.length}`); }
  if (txt(q)) {
    params.push(`%${q}%`);
    cond.push(`(x.code_ex ILIKE $${params.length} OR d.titre ILIKE $${params.length} OR d.auteur ILIKE $${params.length})`);
  }
  const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT x.id_ex, x.code_ex, x.etat_ex, x.emplacement_ex, x.id_doc, d.titre, d.auteur,
            e.description AS emplacement, COUNT(*) OVER()::int AS total
       FROM exemplaire x JOIN document d ON d.id_doc = x.id_doc
  LEFT JOIN emplacement e ON e.id_emplacement = x.id_emplacement
       ${where} ORDER BY d.titre, x.code_ex
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  res.json({ total: rows[0]?.total || 0, items: rows });
}));

// ---------------- EXEMPLAIRES ----------------
/** PUT /exemplaires/:id : changer l'état / l'emplacement d'un exemplaire. */
router.put('/exemplaires/:id', ...gestionStock, asyncHandler(async (req, res) => {
  exiger(req.body, ['etat_ex']);
  if (!ETATS_EXEMPLAIRE.includes(req.body.etat_ex)) throw new HttpError(400, 'État invalide.');
  const ex = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `UPDATE exemplaire SET etat_ex = $1, id_emplacement = COALESCE($2, id_emplacement),
              emplacement_ex = COALESCE($3, emplacement_ex)
        WHERE id_ex = $4 RETURNING *`,
      [req.body.etat_ex, req.body.id_emplacement || null, txt(req.body.emplacement_ex), req.params.id]
    );
    if (!rows[0]) throw new HttpError(404, 'Exemplaire introuvable.');
    await recalculerDispo(c, rows[0].id_doc);
    return rows[0];
  });
  res.json(ex);
}));

router.delete('/exemplaires/:id', ...gestionStock, asyncHandler(async (req, res) => {
  await withTransaction(async (c) => {
    const { rows } = await c.query('DELETE FROM exemplaire WHERE id_ex = $1 RETURNING id_doc', [req.params.id]);
    if (!rows[0]) throw new HttpError(404, 'Exemplaire introuvable.');
    await recalculerDispo(c, rows[0].id_doc);
  });
  res.json({ message: 'Exemplaire supprimé.' });
}));

// ---------------- DOCUMENTS ----------------
/**
 * GET /  — Recherche MULTICRITÈRE (cahier IV.2) : mot-clé, auteur, éditeur,
 * catégorie, état, disponibilité. Public (sert au catalogue en ligne 24/7).
 */
router.get('/', asyncHandler(async (req, res) => {
  const { q, auteur, editeur, id_cat, etat, disponible } = req.query;
  const { limit, page, offset } = pagination(req.query, 100);
  const params = [];
  const cond = [];
  const ajouter = (sql, val) => { params.push(val); cond.push(sql.replace('?', `$${params.length}`)); };

  if (txt(q)) {
    params.push(`%${q}%`);
    const n = params.length; // même paramètre pour titre, auteur, éditeur, résumé
    params.push(`%${String(q).replace(/[\s-]/g, '')}%`);
    const m = params.length; // version sans tirets : permet de chercher un ISBN tapé avec des tirets
    cond.push(`(d.titre ILIKE $${n} OR d.auteur ILIKE $${n} OR d.editeur ILIKE $${n} OR d.resume ILIKE $${n} OR d.isbn ILIKE $${m})`);
  }
  if (txt(auteur)) ajouter('d.auteur ILIKE ?', `%${auteur}%`);
  if (txt(editeur)) ajouter('d.editeur ILIKE ?', `%${editeur}%`);
  if (txt(id_cat)) ajouter('d.id_cat = ?', id_cat);
  if (txt(etat)) ajouter('d.etat = ?', etat);
  if (disponible === 'true') cond.push('d.nb_exemplaires_dispo > 0');

  const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT d.*, c.libelle AS categorie,
            (SELECT COUNT(*) FROM exemplaire x WHERE x.id_doc = d.id_doc)::int AS nb_exemplaires,
            (SELECT COUNT(*) FROM lectureplace l WHERE l.id_doc = d.id_doc)::int AS nb_lectures,
            COUNT(*) OVER()::int AS total
       FROM document d JOIN categorie c ON c.id_cat = d.id_cat
       ${where} ORDER BY d.titre
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  res.json({ total: rows[0]?.total || 0, page, limit, items: rows });
}));

/**
 * GET /isbn/:isbn — Trouver un livre par son ISBN.
 * C'est cette route que l'application MOBILE appelle quand on saisit/scanne un ISBN :
 * elle renvoie la fiche complète (titre, auteur, disponibilité, exemplaires...).
 * Doit rester AVANT la route /:id.
 */
router.get('/isbn/:isbn', asyncHandler(async (req, res) => {
  const isbn = normaliserIsbn(req.params.isbn);
  verifierIsbn(isbn);
  res.json(await chargerFiche('d.isbn = $1', isbn));
}));

/** GET /:id — Fiche détaillée d'un document + ses exemplaires. */
router.get('/:id(\\d+)', asyncHandler(async (req, res) => {
  res.json(await chargerFiche('d.id_doc = $1', req.params.id));
}));

/** Champs d'un document acceptés depuis le formulaire (l'ISBN est normalisé et vérifié). */
const champsDoc = (b) => {
  const isbn = normaliserIsbn(b.isbn);
  verifierIsbn(isbn);
  return [
    b.id_cat, isbn, txt(b.titre), txt(b.auteur), txt(b.editeur),
    b.annee ? Number(b.annee) : null, txt(b.etat), txt(b.resume),
    b.nb_pages ? Number(b.nb_pages) : null, txt(b.emplacement),
  ];
};

/**
 * POST / — Ajouter un document. L'ISBN est obligatoire et unique.
 * Option `nb_exemplaires` : crée directement N exemplaires "Disponible".
 */
router.post('/', ...gestionStock, asyncHandler(async (req, res) => {
  exiger(req.body, ['id_cat', 'isbn', 'titre', 'auteur']);
  const nb = Math.max(0, parseInt(req.body.nb_exemplaires, 10) || 0);
  const valeurs = champsDoc(req.body);
  const doc = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO document (id_cat, isbn, titre, auteur, editeur, annee, etat, resume, nb_pages, emplacement)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      valeurs
    );
    await creerExemplaires(c, rows[0].id_doc, nb, req.body.id_emplacement, rows[0].emplacement);
    await recalculerDispo(c, rows[0].id_doc);
    return rows[0];
  });
  res.status(201).json(doc);
}));

router.put('/:id(\\d+)', ...gestionStock, asyncHandler(async (req, res) => {
  exiger(req.body, ['id_cat', 'isbn', 'titre', 'auteur']);
  const { rows } = await query(
    `UPDATE document SET id_cat=$1, isbn=$2, titre=$3, auteur=$4, editeur=$5, annee=$6, etat=$7,
            resume=$8, nb_pages=$9, emplacement=$10
      WHERE id_doc = $11 RETURNING *`,
    [...champsDoc(req.body), req.params.id]
  );
  if (!rows[0]) throw new HttpError(404, 'Document introuvable.');
  res.json(rows[0]);
}));

router.delete('/:id(\\d+)', ...gestionStock, asyncHandler(async (req, res) => {
  const { rowCount } = await query('DELETE FROM document WHERE id_doc = $1', [req.params.id]);
  if (!rowCount) throw new HttpError(404, 'Document introuvable.');
  res.json({ message: 'Document supprimé.' });
}));

/** POST /:id/exemplaires — Ajouter N exemplaires à un document existant. */
router.post('/:id(\\d+)/exemplaires', ...gestionStock, asyncHandler(async (req, res) => {
  const nb = Math.min(Math.max(parseInt(req.body.nombre, 10) || 1, 1), 100);
  const crees = await withTransaction(async (c) => {
    const d = await c.query('SELECT id_doc, emplacement FROM document WHERE id_doc = $1', [req.params.id]);
    if (!d.rows[0]) throw new HttpError(404, 'Document introuvable.');
    const out = await creerExemplaires(c, d.rows[0].id_doc, nb, req.body.id_emplacement, d.rows[0].emplacement);
    await recalculerDispo(c, d.rows[0].id_doc);
    return out;
  });
  res.status(201).json(crees);
}));

module.exports = router;
