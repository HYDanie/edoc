// ============================================================
// api/session.js — UNIQUE endroit où la session (token + profil) est lue/écrite
// Avant, http.js et AuthContext.jsx lisaient chacun leur stockage : si l'un
// utilisait encore un ancien token, l'API répondait avec le mauvais compte
// (ex. le bibliothécaire qui devient "admin" au F5). Maintenant tout passe ici.
//
// sessionStorage = une session PAR ONGLET : deux onglets ouverts en tapant
// l'adresse restent indépendants. (Attention : "Dupliquer l'onglet" ou
// Ctrl+clic sur un lien COPIE la session de l'onglet d'origine.)
// ============================================================
export const TOKEN_KEY = 'cedii_token';
export const USER_KEY = 'cedii_user';

export const lireToken = () => sessionStorage.getItem(TOKEN_KEY);

export function lireUser() {
  try { return JSON.parse(sessionStorage.getItem(USER_KEY)); } catch { return null; }
}

export function sauverSession(token, user) {
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function sauverUser(user) {
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));
}

/** Efface la session ET les restes de l'ancienne version (localStorage). */
export function effacerSession() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

// Au démarrage de l'application : on supprime tout ancien token resté dans localStorage.
localStorage.removeItem(TOKEN_KEY);
localStorage.removeItem(USER_KEY);
