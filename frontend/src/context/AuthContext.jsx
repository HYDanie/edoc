// ============================================================
// context/AuthContext.jsx — État de connexion partagé par toute l'application
// Fournit : user (id, nom_affiche, role...), login(), logout(), cheminAccueil().
// Le rôle vient de l'API (base de données) : l'utilisateur ne le choisit pas.
//
// Au chargement (et au F5), on demande à l'API "qui suis-je ?" (/auth/me) avec
// le token de CET onglet : l'identité affichée est donc toujours celle du token,
// jamais une copie périmée. Pendant cette vérification, rien n'est affiché
// (évite de voir brièvement le mauvais espace).
// ============================================================
import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import http from '../api/http.js';
import { lireToken, lireUser, sauverSession, sauverUser, effacerSession } from '../api/session.js';

const AuthContext = createContext(null);

/** Page d'accueil de chaque rôle après la connexion. */
export const ESPACES = {
  Administrateur: '/admin',
  Bibliothécaire: '/biblio',
  Gestionnaire: '/gestion',
  Membre: '/membre',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (lireToken() ? lireUser() : null));
  const [verifie, setVerifie] = useState(!lireToken()); // false tant que /auth/me n'a pas répondu

  // Vérification de la session au démarrage / au F5.
  useEffect(() => {
    if (!lireToken()) return;
    http.get('/auth/me')
      .then(({ data }) => {
        sauverUser(data);   // le profil est REMPLACÉ par celui de la base
        setUser(data);
      })
      .catch((e) => {
        if (e.response?.status === 401) { effacerSession(); setUser(null); }
        // autre erreur (serveur éteint...) : on garde le profil de la session
      })
      .finally(() => setVerifie(true));
  }, []);

  /** login : appelle l'API, sauvegarde token + profil, retourne le profil. */
  const login = useCallback(async (identifiant, mot_de_passe) => {
    const { data } = await http.post('/auth/login', { identifiant, mot_de_passe });
    sauverSession(data.token, data.user);
    setUser(data.user);
    return data.user;
  }, []);

  /** logout : efface la session de cet onglet. */
  const logout = useCallback(() => {
    effacerSession();
    setUser(null);
  }, []);

  const cheminAccueil = (u = user) => (u ? ESPACES[u.role] || '/' : '/connexion');

  if (!verifie) return <div className="chargement" style={{ padding: 60 }}>Chargement…</div>;
  return <AuthContext.Provider value={{ user, login, logout, cheminAccueil }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
