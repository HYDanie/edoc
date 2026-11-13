// ============================================================
// services/documents.service.js — Règles métier partagées sur les stocks
// ============================================================

/**
 * recalculerDispo : recompte les exemplaires "Disponible" d'un document et
 * met à jour DOCUMENT.nb_exemplaires_dispo. À appeler après toute modification
 * d'un exemplaire (ajout, suppression, changement d'état, début/fin de lecture).
 */
async function recalculerDispo(client, idDoc) {
  await client.query(
    `UPDATE document SET nb_exemplaires_dispo =
       (SELECT COUNT(*) FROM exemplaire WHERE id_doc = $1 AND etat_ex = 'Disponible')
     WHERE id_doc = $1`,
    [idDoc]
  );
}

/**
 * creerExemplaires : ajoute `nombre` exemplaires "Disponible" à un document.
 * Le code de chaque exemplaire est généré à partir de son numéro unique (id_ex) :
 * EX000001, EX000002... Il est donc toujours unique, même après des suppressions.
 * (nextval = prochain numéro de la séquence SERIAL de la table EXEMPLAIRE.)
 */
async function creerExemplaires(client, idDoc, nombre, idEmplacement, emplacementTexte) {
  const crees = [];
  for (let i = 0; i < nombre; i++) {
    const { rows } = await client.query(
      `WITH n AS (SELECT nextval(pg_get_serial_sequence('exemplaire', 'id_ex')) AS id)
       INSERT INTO exemplaire (id_ex, id_doc, id_emplacement, code_ex, etat_ex, emplacement_ex)
       SELECT id, $1::int, $2::int, 'EX' || LPAD(id::text, 6, '0'), 'Disponible', $3::text FROM n
       RETURNING *`,
      [idDoc, idEmplacement || null, emplacementTexte || null]
    );
    crees.push(rows[0]);
  }
  return crees;
}

/** États possibles d'un exemplaire (cahier des charges : disponible, en prêt, perdu, usure). */
const ETATS_EXEMPLAIRE = ['Disponible', 'En lecture', 'Perdu', 'Usé'];

module.exports = { recalculerDispo, creerExemplaires, ETATS_EXEMPLAIRE };
