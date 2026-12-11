// ============================================================
// services/lecture.service.js — Règles de la LECTURE SUR PLACE
// Un membre doit d'abord être PRÉSENT (entrée scannée), puis l'agent
// d'accueil lui attribue le livre dont il donne l'ISBN.
// ============================================================
const { HttpError } = require('../middleware/errors');
const { recalculerDispo } = require('./documents.service');

/**
 * terminerLecturesEnCours : clôt toutes les lectures "En cours" d'un membre
 * et remet l'exemplaire correspondant "Disponible". Retourne le nombre de lectures clôturées.
 * `heure` (optionnelle, 'HH:MM:SS') sert aux sorties synchronisées après coup (hors-ligne).
 */
async function terminerLecturesEnCours(c, idMembre, heure = null) {
  const { rows } = await c.query(
    `UPDATE lectureplace SET heure_sortie = COALESCE($2::time, CURRENT_TIME), status = 'Terminée'
      WHERE id_membre = $1 AND status = 'En cours' RETURNING id_lect, id_doc`,
    [idMembre, heure]
  );
  for (const l of rows) {
    await c.query(
      `UPDATE exemplaire SET etat_ex = 'Disponible'
        WHERE id_ex = (SELECT id_ex FROM exemplaire WHERE id_doc = $1 AND etat_ex = 'En lecture' LIMIT 1)`,
      [l.id_doc]
    );
    await recalculerDispo(c, l.id_doc);
  }
  return rows.length;
}

/**
 * demarrerLecture : attribue un livre (idDoc) à un membre présent.
 * - refuse si le membre n'a pas scanné son entrée aujourd'hui (ou est déjà sorti)
 * - refuse si le membre lit déjà ce même livre
 * - s'il lisait un AUTRE livre, celui-ci est clôturé automatiquement (il l'a rendu)
 * - prend un exemplaire "Disponible" -> "En lecture" et recalcule le stock
 * Retourne { lecture, precedent } (precedent = titre du livre clôturé, ou null).
 */
async function demarrerLecture(c, idMembre, idDoc) {
  const presence = await c.query(
    `SELECT 1 FROM visite WHERE id_membre = $1 AND date_visite = CURRENT_DATE AND heure_sortie IS NULL LIMIT 1`,
    [idMembre]
  );
  if (!presence.rows[0]) {
    throw new HttpError(409, "Ce membre n'est pas présent : il doit d'abord scanner sa carte à l'entrée.");
  }

  const enCours = await c.query(
    `SELECT l.id_doc, d.titre FROM lectureplace l JOIN document d ON d.id_doc = l.id_doc
      WHERE l.id_membre = $1 AND l.status = 'En cours'`,
    [idMembre]
  );
  if (enCours.rows.some((l) => l.id_doc === Number(idDoc))) {
    throw new HttpError(409, 'Ce membre est déjà en train de lire ce livre.');
  }
  let precedent = null;
  if (enCours.rows[0]) {
    precedent = enCours.rows[0].titre;
    await terminerLecturesEnCours(c, idMembre); // l'exemplaire rendu redevient disponible
  }

  // FOR UPDATE SKIP LOCKED : deux agents ne peuvent pas prendre le même exemplaire.
  const ex = await c.query(
    `SELECT id_ex FROM exemplaire WHERE id_doc = $1 AND etat_ex = 'Disponible' LIMIT 1 FOR UPDATE SKIP LOCKED`,
    [idDoc]
  );
  if (!ex.rows[0]) throw new HttpError(409, 'Aucun exemplaire disponible pour ce livre.');

  await c.query(`UPDATE exemplaire SET etat_ex = 'En lecture' WHERE id_ex = $1`, [ex.rows[0].id_ex]);
  await recalculerDispo(c, Number(idDoc));
  await c.query(
    `UPDATE reservation SET status = 'Honorée' WHERE id_membre = $1 AND id_doc = $2 AND status = 'Active'`,
    [idMembre, idDoc]
  );
  const l = await c.query(
    `INSERT INTO lectureplace (id_doc, id_membre, heure_entree, status)
     VALUES ($1, $2, CURRENT_TIME, 'En cours') RETURNING *`,
    [idDoc, idMembre]
  );
  return { lecture: l.rows[0], precedent };
}

module.exports = { terminerLecturesEnCours, demarrerLecture };
