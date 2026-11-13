// ============================================================
// spaces/cartes.js — Définition des cartes chiffrées partagées
// (utilisées par l'espace Admin ET par les espaces Bibliothécaire / Gestionnaire).
// Chaque carte est CLIQUABLE : `to` est la page cible.
// BIBLIO_CARTES(liens) reçoit les adresses des pages concernées (elles diffèrent
// entre l'espace Admin, où tout est en onglets, et l'espace Bibliothécaire).
// ============================================================
export const BIBLIO_CARTES = ({ catalogue, inventaire, pointage, lectures, reservations }) => [
  { cle: 'documents', label: 'Titres au catalogue', icone: 'book', to: catalogue },
  { cle: 'exemplaires_dispo', label: 'Exemplaires disponibles', icone: 'check', to: inventaire },
  { cle: 'visites_jour', label: "Visites aujourd'hui", icone: 'users', to: pointage },
  { cle: 'presents', label: 'Présents actuellement', icone: 'user', to: pointage },
  { cle: 'lectures_en_cours', label: 'Lectures en cours', icone: 'eye', to: lectures },
  { cle: 'reservations_actives', label: 'Réservations actives', icone: 'clock', to: reservations },
];

export const FINANCE_CARTES = ({ membres, cotisations, inscriptions, relances }) => [
  { cle: 'membres_total', label: 'Membres inscrits', icone: 'users', to: membres },
  { cle: 'membres_actifs', label: 'Membres actifs', icone: 'check', to: membres },
  { cle: 'inscriptions_attente', label: 'Paiements en attente', icone: 'mail', to: inscriptions },
  { cle: 'membres_expires', label: 'Cotisations expirées', icone: 'clock', to: relances },
  { cle: 'recettes_mois', label: 'Recettes du mois', icone: 'coins', format: 'ar', to: cotisations },
];
