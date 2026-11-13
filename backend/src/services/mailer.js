// ============================================================
// services/mailer.js — Envoi d'e-mails (rappels de cotisation)
// Si SMTP_HOST n'est pas renseigné dans le .env, l'e-mail est seulement
// AFFICHÉ dans la console (mode simulation) : pratique pour le développement.
// ============================================================
const nodemailer = require('nodemailer');

let transporteur = null;
if (process.env.SMTP_HOST) {
  transporteur = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
}

/** envoyerMail({to, subject, text}) -> { simule: true|false } */
async function envoyerMail({ to, subject, text }) {
  if (!transporteur) {
    console.log(`[MAIL SIMULÉ] À: ${to} | Objet: ${subject}\n${text}\n`);
    return { simule: true };
  }
  await transporteur.sendMail({ from: process.env.SMTP_FROM, to, subject, text });
  return { simule: false };
}

/** Rédige le message de rappel selon le nombre de jours restants. */
function messageRappel(membre) {
  const j = membre.jours_restants;
  const prenom = membre.prenom || '';
  let sujet;
  let corps;
  if (j === null || j === undefined) {
    sujet = 'CEDII — Activez votre adhésion';
    corps = `Bonjour ${prenom},\n\nVotre adhésion au CEDII n'est pas encore active. Merci de régler votre cotisation.`;
  } else if (j < 0) {
    sujet = 'CEDII — Votre cotisation a expiré';
    corps = `Bonjour ${prenom},\n\nVotre cotisation a expiré depuis ${Math.abs(j)} jour(s). Renouvelez-la pour continuer à accéder au centre.`;
  } else if (j === 0) {
    sujet = "CEDII — Votre cotisation expire aujourd'hui";
    corps = `Bonjour ${prenom},\n\nVotre cotisation expire aujourd'hui. Pensez à la renouveler.`;
  } else {
    sujet = `CEDII — Votre cotisation expire dans ${j} jour(s)`;
    corps = `Bonjour ${prenom},\n\nVotre cotisation arrive à échéance dans ${j} jour(s). Vous pouvez la renouveler depuis votre espace membre (paiement MVola).`;
  }
  return { subject: sujet, text: `${corps}\n\nCordialement,\nL'équipe du CEDII` };
}

module.exports = { envoyerMail, messageRappel };
