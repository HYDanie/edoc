# eDoc CEDII — Plateforme de gestion du centre de documentation

Stack : **PostgreSQL** (pgAdmin) · **Node.js + Express** (API) · **React + Vite** (interface) · IDE : VS Code.

## 1. Installation (dans l'ordre)

1. **Base de données** : dans pgAdmin, créer la base `cedii_db`, puis exécuter `database/cedii_db.sql` (ton script, inchangé).
2. **Backend** :
   ```bash
   cd backend
   copy .env.example .env      # puis renseigner DB_PASSWORD et JWT_SECRET
   npm install
   npm run seed                # crée les 4 rôles + comptes de départ
   npm run dev                 # API sur http://localhost:4000/api  (Swagger : /api/docs)
   ```
3. **Frontend** :
   ```bash
   cd frontend
   copy .env.example .env
   npm install
   npm run dev                 # http://localhost:5173
   ```

## 2. Comptes créés par `npm run seed` (mot de passe : valeur de SEED_PASSWORD, défaut `Cedii@2026`)

| Identifiant | Rôle | Espace |
|---|---|---|
| admin@cedii.mg | Administrateur | /admin |
| biblio@cedii.mg | Bibliothécaire | /biblio |
| gestion@cedii.mg | Gestionnaire | /gestion |
| membre@cedii.mg (si `SEED_MEMBRE_TEST=oui`) | Membre | /membre |

Le rôle n'est **jamais** choisi sur la page de connexion : il vient de la base (UTILISATEUR → ROLE).
Aucune donnée fictive : documents, visites, paiements = 0 au départ. Les compteurs évoluent avec l'usage.

## 3. Structure

```
backend/src
  server.js            démarrage (HTTP + tâches cron)
  app.js               assemblage Express (sécurité, routes, erreurs)
  config/              db (pool PostgreSQL), roles, tarifs
  middleware/          auth (JWT + rôles), audit (journal), errors
  utils/helpers.js     fonctions communes + calcul de fin de cotisation
  services/            mailer (e-mails), jobs (cron quotidien), documents.service (stock)
  routes/              une fichier par domaine : auth, public, documents, membres,
                       transactions, relances, visites, lectures, reservations, stats, utilisateurs, moi
  docs/openapi.js      documentation Swagger
backend/scripts/seed.js    rôles + comptes
frontend/src
  main.jsx / App.jsx   entrée + routes
  api/http.js          axios + token
  context/AuthContext  utilisateur connecté
  hooks/               useApi (lecture), useAction (écriture + erreurs)
  components/          ui.jsx (composants communs), AppShell (menu + barre du haut)
  modules/             écrans réutilisables (Membres, Cotisations, Catalogue, Inventaire, Rapports...)
  spaces/              Admin, Biblio, Gestion, Membre (assemblent les modules)
  pages/               Login, Public
```

## 4. Règles métier implémentées
- Compte membre **Inactif** tant qu'une cotisation n'est pas **Validée** ; validation => **Actif**.
- Fin de cotisation = dernière cotisation validée + 1 an (déduite des transactions, aucune colonne ajoutée).
- Inscription en ligne : justificatif + référence MVola → paiement « En attente » → vérifié par le Gestionnaire.
- Lecture sur place : un exemplaire passe « En lecture », le stock se recalcule ; fin de lecture → « Disponible ».
- Pointage : 1er scan = entrée, 2e scan le même jour = sortie ; visiteurs non membres possibles.
- Cron quotidien 08:00 : réservations expirées, membres expirés, rappels e-mail à J-30/J-7/J-1/J0.
- Admin : « Bibliothèque » et « Finances » ouvrent les écrans du bibliothécaire et du gestionnaire en onglets, sans quitter l'espace Admin.

## 5. Améliorations possibles (nécessitent de modifier le MCD, donc non faites)
- Table `LOG_ACTION` pour l'audit en base (actuellement `backend/logs/actions.log`).
- Colonnes `couverture` (document) et `chemin_justificatif` (membre) ; table `TARIF` modifiable depuis Paramètres.
- Lien `id_ex` dans LECTUREPLACE pour savoir exactement quel exemplaire est lu.
