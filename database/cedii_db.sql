-- 1. Table des Rôles
CREATE TABLE ROLE (
    id_role SERIAL PRIMARY KEY,
    nom_role VARCHAR(50) NOT NULL
);

-- 2. Table des Utilisateurs (Personnel du Back-office)
CREATE TABLE UTILISATEUR (
    id_util SERIAL PRIMARY KEY,
    id_role INTEGER NOT NULL,
    nom_uti VARCHAR(50) NOT NULL UNIQUE,
    mot_de_passe VARCHAR(255) NOT NULL,
    CONSTRAINT fk_utilisateur_role FOREIGN KEY (id_role) REFERENCES ROLE(id_role) ON DELETE CASCADE
);

-- 3. Table des Membres (Usagers / Étudiants / VIP)
CREATE TABLE MEMBRE (
    id_membre SERIAL PRIMARY KEY,
    id_util INTEGER, -- Optionnel si le membre possède un compte de connexion
    num_adhesion VARCHAR(50) NOT NULL UNIQUE,
    nom VARCHAR(50) NOT NULL,
    prenom VARCHAR(100) NOT NULL,
    date_naissance DATE,
    type_membre VARCHAR(50) NOT NULL,
    email VARCHAR(100) UNIQUE,
    tel VARCHAR(20),
    adresse TEXT,
    num_cin VARCHAR(50),
    date_delivrance_cin DATE,
    lieu_delivrance_cin VARCHAR(100),
    date_inscription DATE DEFAULT CURRENT_DATE,
    status_compte VARCHAR(20) DEFAULT 'Inactif',
    qr_code VARCHAR(255) UNIQUE,
    CONSTRAINT fk_membre_utilisateur FOREIGN KEY (id_util) REFERENCES UTILISATEUR(id_util) ON DELETE SET NULL
);

-- 4. Table des Transactions (Paiements des abonnements/cotisations via Mvola, etc.)
CREATE TABLE TRANSACTION (
    id_pay SERIAL PRIMARY KEY,
    id_membre INTEGER NOT NULL,
    type VARCHAR(50) NOT NULL,
    montant DECIMAL(10, 2) NOT NULL,
    date_pay TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ref_transaction VARCHAR(100) UNIQUE,
    mode VARCHAR(50) NOT NULL, -- Ex: MVola, Espèces, etc.
    status VARCHAR(30) NOT NULL,
    CONSTRAINT fk_transaction_membre FOREIGN KEY (id_membre) REFERENCES MEMBRE(id_membre) ON DELETE CASCADE
);

-- 5. Table des Visites (Pointage à l'entrée par badge / QR code)
CREATE TABLE VISITE (
    id_vis SERIAL PRIMARY KEY,
    id_membre INTEGER,
    date_visite DATE DEFAULT CURRENT_DATE,
    heure_entree TIME,
    heure_sortie TIME,
    mode_pointage VARCHAR(50),
    pseudo_identifiant VARCHAR(100),
    CONSTRAINT fk_visite_membre FOREIGN KEY (id_membre) REFERENCES MEMBRE(id_membre) ON DELETE SET NULL
);

-- 6. Table des Catégories de documents
CREATE TABLE CATEGORIE (
    id_cat SERIAL PRIMARY KEY,
    libelle VARCHAR(100) NOT NULL
);

-- 7. Table des Emplacements physiques (Rayonnages)
CREATE TABLE EMPLACEMENT (
    id_emplacement SERIAL PRIMARY KEY,
    description TEXT NOT NULL
);

-- 8. Table des Documents (Fonds documentaire de référence)
CREATE TABLE DOCUMENT (
    id_doc SERIAL PRIMARY KEY,
    id_cat INTEGER NOT NULL,
    isbn VARCHAR(50) UNIQUE,
    titre VARCHAR(255) NOT NULL,
    auteur VARCHAR(150) NOT NULL,
    editeur VARCHAR(100),
    annee INTEGER,
    nb_exemplaires_dispo INTEGER DEFAULT 0,
    etat VARCHAR(50),
    resume TEXT,
    nb_pages INTEGER,
    emplacement VARCHAR(100),
    code_barre VARCHAR(100) UNIQUE,
    CONSTRAINT fk_document_categorie FOREIGN KEY (id_cat) REFERENCES CATEGORIE(id_cat) ON DELETE RESTRICT
);

-- 9. Table des Exemplaires physiques liés aux documents
CREATE TABLE EXEMPLAIRE (
    id_ex SERIAL PRIMARY KEY,
    id_doc INTEGER NOT NULL,
    id_emplacement INTEGER,
    code_ex VARCHAR(100) NOT NULL UNIQUE,
    etat_ex VARCHAR(50) NOT NULL,
    emplacement_ex VARCHAR(100),
    CONSTRAINT fk_exemplaire_document FOREIGN KEY (id_doc) REFERENCES DOCUMENT(id_doc) ON DELETE CASCADE,
    CONSTRAINT fk_exemplaire_emplacement FOREIGN KEY (id_emplacement) REFERENCES EMPLACEMENT(id_emplacement) ON DELETE SET NULL
);

-- 10. Table des Réservations en ligne
CREATE TABLE RESERVATION (
    id_res SERIAL PRIMARY KEY,
    id_membre INTEGER NOT NULL,
    id_doc INTEGER NOT NULL,
    date_res DATE DEFAULT CURRENT_DATE,
    date_expiration DATE NOT NULL,
    status VARCHAR(30) NOT NULL,
    CONSTRAINT fk_reservation_membre FOREIGN KEY (id_membre) REFERENCES MEMBRE(id_membre) ON DELETE CASCADE,
    CONSTRAINT fk_reservation_document FOREIGN KEY (id_doc) REFERENCES DOCUMENT(id_doc) ON DELETE CASCADE
);

-- 11. Table de Lecture sur Place (Remplace l'emprunt externe)
CREATE TABLE LECTUREPLACE (
    id_lect SERIAL PRIMARY KEY,
    id_doc INTEGER NOT NULL,
    id_membre INTEGER NOT NULL,
    date_lecture DATE DEFAULT CURRENT_DATE,
    heure_entree TIME NOT NULL,
    heure_sortie TIME,
    status VARCHAR(30) DEFAULT 'En cours',
    CONSTRAINT fk_lecture_document FOREIGN KEY (id_doc) REFERENCES DOCUMENT(id_doc) ON DELETE CASCADE,
    CONSTRAINT fk_lecture_membre FOREIGN KEY (id_membre) REFERENCES MEMBRE(id_membre) ON DELETE CASCADE
);