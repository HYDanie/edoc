// ============================================================
// docs/openapi.js — Documentation Swagger/OpenAPI (cahier VII)
// Visible sur http://localhost:4000/api/docs
// Le tableau ci-dessous décrit chaque route en une ligne :
// [méthode, chemin, résumé, rôles autorisés]
// ============================================================
const ROUTES = [
  ['post', '/auth/login', 'Connexion (identifiant + mot de passe)', 'Public'],
  ['get', '/auth/me', 'Utilisateur connecté', 'Tous'],
  ['put', '/auth/mot-de-passe', 'Changer son mot de passe', 'Tous'],
  ['get', '/public/tarifs', 'Tarifs des cotisations', 'Public'],
  ['post', '/public/inscription', 'Inscription en ligne (multipart + justificatif)', 'Public'],
  ['get', '/documents', 'Catalogue : recherche multicritère', 'Public'],
  ['get', '/documents/{id}', 'Fiche document + exemplaires', 'Public'],
  ['post', '/documents', 'Ajouter un document', 'Bibliothécaire, Admin'],
  ['put', '/documents/{id}', 'Modifier un document', 'Bibliothécaire, Admin'],
  ['delete', '/documents/{id}', 'Supprimer un document', 'Bibliothécaire, Admin'],
  ['post', '/documents/{id}/exemplaires', 'Ajouter des exemplaires', 'Bibliothécaire, Admin'],
  ['get', '/documents/categories', 'Catégories', 'Public'],
  ['get', '/documents/emplacements', 'Emplacements', 'Connecté'],
  ['get', '/documents/inventaire/resume', "Résumé d'inventaire", 'Bibliothécaire, Admin'],
  ['get', '/documents/inventaire/exemplaires', 'Liste des exemplaires', 'Bibliothécaire, Admin'],
  ['put', '/documents/exemplaires/{id}', "Changer l'état d'un exemplaire", 'Bibliothécaire, Admin'],
  ['get', '/membres', 'Liste des membres', 'Gestionnaire, Admin, Bibliothécaire'],
  ['get', '/membres/{id}', 'Fiche membre + historiques', 'Gestionnaire, Admin'],
  ['post', '/membres', 'Ajouter un membre', 'Gestionnaire, Admin'],
  ['put', '/membres/{id}', 'Modifier un membre', 'Gestionnaire, Admin'],
  ['delete', '/membres/{id}', 'Supprimer un membre', 'Gestionnaire, Admin'],
  ['get', '/membres/{id}/carte', "Carte d'adhérent + QR", 'Gestionnaire, Admin'],
  ['get', '/transactions', 'Liste des paiements', 'Gestionnaire, Admin'],
  ['get', '/transactions/resume', 'Résumé financier', 'Gestionnaire, Admin'],
  ['post', '/transactions', 'Enregistrer un paiement', 'Gestionnaire, Admin'],
  ['put', '/transactions/{id}/valider', 'Valider un paiement (active le compte)', 'Gestionnaire, Admin'],
  ['put', '/transactions/{id}/rejeter', 'Rejeter un paiement', 'Gestionnaire, Admin'],
  ['get', '/relances', 'Cotisations à relancer', 'Gestionnaire, Admin'],
  ['post', '/relances/envoyer', 'Envoyer les rappels e-mail', 'Gestionnaire, Admin'],
  ['post', '/visites/pointage', 'Pointage entrée/sortie', 'Bibliothécaire, Admin'],
  ['get', '/visites', 'Visites du jour', 'Bibliothécaire, Admin'],
  ['get', '/lectures', 'Lectures sur place', 'Bibliothécaire, Admin'],
  ['post', '/lectures', 'Démarrer une lecture', 'Bibliothécaire, Admin'],
  ['put', '/lectures/{id}/terminer', 'Terminer une lecture', 'Bibliothécaire, Admin'],
  ['get', '/reservations', 'Réservations', 'Bibliothécaire, Admin'],
  ['get', '/stats/apercu', "Compteurs de la vue d'ensemble", 'Personnel'],
  ['get', '/stats/frequentation', 'Rapport de fréquentation', 'Admin'],
  ['get', '/stats/documents', 'Rapport documents', 'Admin'],
  ['get', '/stats/membres', 'Rapport membres', 'Admin'],
  ['get', '/stats/finances', 'Rapport financier', 'Admin, Gestionnaire'],
  ['get', '/utilisateurs', 'Personnel du back-office', 'Admin'],
  ['post', '/utilisateurs', 'Créer un compte du personnel', 'Admin'],
  ['get', '/moi/profil', 'Mon profil membre', 'Membre'],
  ['get', '/moi/carte', 'Ma carte QR', 'Membre'],
  ['get', '/moi/historique', 'Mon historique', 'Membre'],
  ['post', '/moi/reservations', 'Réserver un document', 'Membre'],
  ['post', '/moi/cotisation', 'Payer ma cotisation (MVola)', 'Membre'],
];

const paths = {};
for (const [methode, chemin, resume, roles] of ROUTES) {
  paths[chemin] = paths[chemin] || {};
  paths[chemin][methode] = {
    summary: resume,
    description: `Rôles autorisés : ${roles}`,
    security: roles === 'Public' ? [] : [{ bearerAuth: [] }],
    responses: { 200: { description: 'Succès' }, 401: { description: 'Non connecté' }, 403: { description: 'Accès interdit' } },
  };
}

module.exports = {
  openapi: '3.0.3',
  info: { title: 'API eDoc CEDII', version: '1.0.0', description: 'Plateforme de gestion du centre de documentation du CEDII' },
  servers: [{ url: '/api' }],
  components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
  paths,
};
