-- À exécuter UNE fois dans pgAdmin (sans danger si la colonne est déjà supprimée)
ALTER TABLE document DROP COLUMN IF EXISTS code_barre;
