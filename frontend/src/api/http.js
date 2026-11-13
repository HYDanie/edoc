// ============================================================
// api/http.js — Client HTTP (axios) configuré une seule fois
//  - baseURL : adresse de l'API
//  - intercepteur de requête : ajoute automatiquement le token JWT de la session
//  - intercepteur de réponse : si le token est expiré (401) -> retour à la connexion
// ============================================================
import axios from 'axios';
import { lireToken, effacerSession } from './session.js';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

const http = axios.create({ baseURL: API_URL });

http.interceptors.request.use((config) => {
  const token = lireToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  (r) => r,
  (err) => {
    // Token expiré/invalide sur une route protégée : on déconnecte.
    if (err.response?.status === 401 && !err.config.url.includes('/auth/login')) {
      effacerSession();
      if (!window.location.pathname.startsWith('/connexion')) window.location.href = '/connexion';
    }
    return Promise.reject(err);
  }
);

/** Extrait un message lisible d'une erreur axios. */
export const messageErreur = (err) =>
  err.response?.data?.message || (err.request ? "Impossible de joindre le serveur. Vérifiez que l'API est démarrée." : err.message);

export default http;
