// ============================================================
// utils/helpers.js — Petites fonctions utilitaires réutilisées partout
// ============================================================
const crypto = require('crypto');
const { HttpError } = require('../middleware/errors');

/** Nettoie une valeur texte : retire les espaces, "" devient null. */
const txt = (v) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
};

/** Exige que des champs soient remplis, sinon erreur 400. */
function exiger(body, champs) {
  const manquants = champs.filter((c) => txt(body[c]) === null);
  if (manquants.length) throw new HttpError(400, `Champs obligatoires manquants : ${manquants.join(', ')}`);
}

/**
 * genererNumAdhesion : produit un numéro du type CEDII-2026-0007.
 * On prend le plus grand id_membre + 1 pour avoir un compteur croissant.
 * `client` = la connexion de la transaction en cours.
 */
async function genererNumAdhesion(client) {
  const { rows } = await client.query('SELECT COALESCE(MAX(id_membre), 0) + 1 AS n FROM membre');
  return `CEDII-${new Date().getFullYear()}-${String(rows[0].n).padStart(4, '0')}`;
}

/** genererQrCode : texte unique encodé dans le QR de la carte d'adhérent. */
const genererQrCode = () => 'QR-' + crypto.randomBytes(8).toString('hex').toUpperCase();

/** "978-2-07-036822-8" -> "9782070368228" (ISBN stocké sans tirets ni espaces). */
const normaliserIsbn = (v) => (txt(v) ? String(v).replace(/[\s-]/g, '').toUpperCase() : null);

/** Un ISBN valide : 10 caractères (le dernier peut être X) ou 13 chiffres. */
function verifierIsbn(isbn) {
  if (!/^(\d{9}[\dX]|\d{13})$/.test(isbn || '')) {
    throw new HttpError(400, 'ISBN invalide : 10 ou 13 chiffres (les tirets sont acceptés).');
  }
}

/** Pagination : lit ?page= et ?limit= et calcule le décalage SQL (OFFSET). */
function pagination(query, limiteMax = 100) {
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), limiteMax);
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  return { limit, page, offset: (page - 1) * limit };
}

/**
 * Fragment SQL réutilisé : calcule pour chaque membre (alias "m") la date de
 * fin de sa cotisation = dernière cotisation VALIDÉE + 1 an.
 * (La base n'a pas de colonne "date_fin" : on la déduit des transactions.)
 */
const SQL_COTISATION = `
  (SELECT MAX(t.date_pay) FROM transaction t
    WHERE t.id_membre = m.id_membre AND t.type = 'Cotisation' AND t.status = 'Validé') AS derniere_cotisation,
  (SELECT (MAX(t.date_pay) + INTERVAL '1 year')::date FROM transaction t
    WHERE t.id_membre = m.id_membre AND t.type = 'Cotisation' AND t.status = 'Validé') AS date_fin_cotisation,
  (SELECT (MAX(t.date_pay) + INTERVAL '1 year')::date - CURRENT_DATE FROM transaction t
    WHERE t.id_membre = m.id_membre AND t.type = 'Cotisation' AND t.status = 'Validé') AS jours_restants
`;

module.exports = { txt, exiger, genererNumAdhesion, genererQrCode, pagination, SQL_COTISATION, normaliserIsbn, verifierIsbn };
