// ============================================================
// config/tarifs.js — Tarifs annuels de cotisation par type de membre
// Le schéma de la base n'a pas de table "tarif" : les montants sont donc
// dans la configuration (.env). Pour les modifier : changer le .env puis
// redémarrer le serveur.
// ============================================================
require('dotenv').config();

const n = (v, defaut) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : defaut);

const TARIFS = {
  Etudiant: n(process.env.TARIF_ETUDIANT, 10000),
  Interne: n(process.env.TARIF_INTERNE, 20000),
  Silver: n(process.env.TARIF_SILVER, 30000),
  Gold: n(process.env.TARIF_GOLD, 60000),
  VIP: n(process.env.TARIF_VIP, 120000),
  Institut: n(process.env.TARIF_INSTITUT, 150000),
  Etablissement: n(process.env.TARIF_ETABLISSEMENT, 200000),
};

/** Retourne le montant de la cotisation pour un type de membre (null si inconnu). */
const montantPour = (type) => (type in TARIFS ? TARIFS[type] : null);

module.exports = { TARIFS, montantPour };
