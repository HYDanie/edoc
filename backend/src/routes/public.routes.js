// ============================================================
// routes/public.routes.js — Espace PUBLIC (aucune connexion requise)
//   GET  /api/public/tarifs       tarifs des cotisations
//   POST /api/public/inscription  demande d'adhésion en ligne + justificatif + réf. MVola
// ============================================================
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { withTransaction } = require('../config/db');
const { asyncHandler, HttpError } = require('../middleware/errors');
const { exiger, txt, genererNumAdhesion, genererQrCode } = require('../utils/helpers');
const { TARIFS, montantPour } = require('../config/tarifs');
const ROLES = require('../config/roles');

// Les fichiers sont reçus en mémoire (5 Mo max) puis écrits sur disque après validation.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = ['application/pdf', 'image/jpeg', 'image/png'].includes(file.mimetype);
    cb(ok ? null : new HttpError(400, 'Justificatif accepté : PDF, JPG ou PNG.'), ok);
  },
});

router.get('/tarifs', (req, res) => res.json(TARIFS));

/**
 * POST /inscription (multipart/form-data)
 * Étapes (en UNE transaction : tout ou rien) :
 *  1. créer le compte de connexion (rôle Membre) — identifiant = e-mail
 *  2. créer le membre avec statut "Inactif"
 *  3. enregistrer le paiement MVola "En attente" (le Gestionnaire le vérifiera)
 *  4. sauvegarder le justificatif : uploads/justificatifs/membre-<id>.<ext>
 */
router.post('/inscription', upload.single('justificatif'), asyncHandler(async (req, res) => {
  const b = req.body;
  exiger(b, ['nom', 'prenom', 'type_membre', 'email', 'mot_de_passe', 'ref_mvola']);
  if (montantPour(b.type_membre) === null) throw new HttpError(400, 'Type de membre inconnu.');
  if (String(b.mot_de_passe).length < 8) throw new HttpError(400, 'Mot de passe : 8 caractères minimum.');
  if (String(b.email).length > 50) throw new HttpError(400, "L'adresse e-mail est trop longue (50 caractères max).");
  if (!req.file) throw new HttpError(400, 'Le justificatif est obligatoire.');

  const result = await withTransaction(async (c) => {
    const role = await c.query('SELECT id_role FROM role WHERE nom_role = $1', [ROLES.MEMBRE]);
    if (!role.rows[0]) throw new HttpError(500, "Le rôle 'Membre' n'existe pas : lancez `npm run seed`.");
    const email = String(b.email).trim().toLowerCase();

    const u = await c.query(
      'INSERT INTO utilisateur (id_role, nom_uti, mot_de_passe) VALUES ($1,$2,$3) RETURNING id_util',
      [role.rows[0].id_role, email, await bcrypt.hash(String(b.mot_de_passe), 10)]
    );
    const num = await genererNumAdhesion(c);
    const m = await c.query(
      `INSERT INTO membre (id_util, num_adhesion, nom, prenom, date_naissance, type_membre, email, tel, adresse,
                           num_cin, date_delivrance_cin, lieu_delivrance_cin, status_compte, qr_code)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'Inactif',$13) RETURNING id_membre, num_adhesion`,
      [u.rows[0].id_util, num, txt(b.nom), txt(b.prenom), txt(b.date_naissance), b.type_membre, email, txt(b.tel),
       txt(b.adresse), txt(b.num_cin), txt(b.date_delivrance_cin), txt(b.lieu_delivrance_cin), genererQrCode()]
    );
    await c.query(
      `INSERT INTO transaction (id_membre, type, montant, ref_transaction, mode, status)
       VALUES ($1,'Cotisation',$2,$3,'MVola','En attente')`,
      [m.rows[0].id_membre, montantPour(b.type_membre), txt(b.ref_mvola)]
    );
    return m.rows[0];
  });

  // Le fichier n'est écrit qu'APRÈS la réussite de la transaction.
  const ext = req.file.mimetype === 'application/pdf' ? 'pdf' : req.file.mimetype === 'image/png' ? 'png' : 'jpg';
  fs.writeFileSync(path.join(__dirname, '../../uploads/justificatifs', `membre-${result.id_membre}.${ext}`), req.file.buffer);

  res.status(201).json({
    message: "Demande envoyée. Votre compte sera activé après vérification du paiement MVola.",
    num_adhesion: result.num_adhesion,
  });
}));

module.exports = router;
