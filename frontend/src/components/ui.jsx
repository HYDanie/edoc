// ============================================================
// components/ui.jsx — Petits composants réutilisables dans toute l'application
//   Icon, Carte, StatCard, Badge, Modal, Champ, Vide, Chargement,
//   SectionTabs (onglets cliquables), Pagination, MembrePicker, Toast
// ============================================================
import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import http from '../api/http.js';

// ---------- Icônes (SVG intégrés, aucune dépendance) ----------
const CHEMINS = {
  home: 'M3 11l9-8 9 8M5 10v10h14V10',
  chart: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
  users: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8M22 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8',
  book: 'M4 19.5A2.5 2.5 0 016.5 17H20V3H6.5A2.5 2.5 0 004 5.5v14zM20 17v4H6.5',
  card: 'M2 6h20v12H2zM2 10h20',
  cog: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z',
  search: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3',
  bell: 'M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0',
  logout: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9',
  menu: 'M3 6h18M3 12h18M3 18h18',
  qr: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v7M14 20h3',
  clock: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2',
  mail: 'M3 5h18v14H3zM3 7l9 6 9-6',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  box: 'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  user: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8',
  coins: 'M12 6c4.4 0 8 1 8 2.5S16.4 11 12 11 4 10 4 8.5 7.6 6 12 6zM4 8.5v4C4 14 7.6 15 12 15s8-1 8-2.5v-4M4 12.5v4C4 18 7.6 19 12 19s8-1 8-2.5v-4',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
  plus: 'M12 5v14M5 12h14',
  check: 'M20 6L9 17l-5-5',
};
export function Icon({ nom, taille = 18 }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={CHEMINS[nom] || CHEMINS.list} />
    </svg>
  );
}

// ---------- Logo du CEDII ----------
/**
 * Logo : affiche le vrai logo du CEDII (fichier public/logo-cedii.png).
 * Il est posé sur une pastille blanche pour rester lisible sur les fonds sombres
 * (menu latéral, page de connexion). `taille` = hauteur en pixels.
 */
export function Logo({ taille = 44 }) {
  return (
    <span className="logo-img" style={{ width: taille, height: taille }}>
      <img src="/logo-cedii.png" alt="Logo CEDII" />
    </span>
  );
}

// ---------- Cartes ----------
export const Carte = ({ titre, sous, droite, children }) => (
  <section className="carte">
    {(titre || droite) && (
      <div className="entete-page" style={{ marginBottom: 8 }}>
        <div>{titre && <h3>{titre}</h3>}{sous && <div className="sous-titre">{sous}</div>}</div>
        {droite}
      </div>
    )}
    {children}
  </section>
);

/** StatCard : carte chiffrée. Si `to` est fourni, la carte est CLIQUABLE (navigation). */
export function StatCard({ label, valeur, icone, to }) {
  const contenu = (
    <>
      <div className="ico"><Icon nom={icone || 'chart'} /></div>
      <div className="lib">{label}</div>
      <div className="val">{valeur}</div>
    </>
  );
  return to ? <Link to={to} className="stat lien">{contenu}</Link> : <div className="stat">{contenu}</div>;
}

const COULEURS = {
  Actif: 'ok', Validé: 'ok', Disponible: 'ok', Terminée: 'ok', Honorée: 'ok',
  Inactif: 'warn', 'En attente': 'warn', 'En cours': 'info', 'En lecture': 'info', Active: 'info',
  Expiré: 'danger', Rejeté: 'danger', Perdu: 'danger', Annulée: 'danger', Expirée: 'danger', Usé: 'warn',
};
export const Badge = ({ children, type }) => <span className={`badge ${type || COULEURS[children] || ''}`}>{children}</span>;

export const Vide = ({ children = 'Aucune donnée pour le moment.' }) => <div className="vide">{children}</div>;
export const Chargement = () => <div className="chargement">Chargement…</div>;

/** Champ de formulaire : étiquette + contrôle. */
export const Champ = ({ label, aide, children }) => (
  <div className="champ">
    {label && <label>{label}</label>}
    {children}
    {aide && <span className="aide">{aide}</span>}
  </div>
);

// ---------- Fenêtre modale ----------
export function Modal({ titre, onClose, children, etroite }) {
  useEffect(() => {
    const fermer = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', fermer);
    return () => window.removeEventListener('keydown', fermer);
  }, [onClose]);
  return (
    <div className="fond-modale" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modale ${etroite ? 'etroite' : ''}`}>
        <div className="modale-tete"><h3>{titre}</h3><button className="croix" onClick={onClose} aria-label="Fermer">×</button></div>
        {children}
      </div>
    </div>
  );
}

// ---------- Onglets cliquables (sections d'une page) ----------
/**
 * SectionTabs : affiche des onglets et le contenu de l'onglet choisi.
 * L'onglet actif est gardé dans l'URL (?tab=... ; `param` permet un 2e niveau : ?sous=...) : on peut donc revenir en
 * arrière, recharger la page ou partager le lien. Tous les onglets sont cliquables.
 * onglets = [{ cle, label, element }]
 */
export function SectionTabs({ onglets, param = 'tab' }) {
  const [params, setParams] = useSearchParams();
  const actif = onglets.find((o) => o.cle === params.get(param)) || onglets[0];
  const choisir = (cle) => {
    const p = new URLSearchParams(params);
    p.set(param, cle);
    p.delete('q'); // la recherche de la barre du haut ne doit pas suivre d'un onglet à l'autre
    if (param === 'tab') p.delete('sous'); // changer d'onglet principal remet les sous-onglets à zéro
    setParams(p);
  };
  return (
    <>
      <div className="onglets" role="tablist">
        {onglets.map((o) => (
          <button key={o.cle} role="tab" className={`onglet ${o.cle === actif.cle ? 'actif' : ''}`} onClick={() => choisir(o.cle)}>{o.label}</button>
        ))}
      </div>
      <div key={actif.cle}>{actif.element}</div>
    </>
  );
}

export function Pagination({ page, limit, total, onChange }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (total <= limit) return null;
  return (
    <div className="pagination">
      <button className="btn petit" disabled={page <= 1} onClick={() => onChange(page - 1)}>Précédent</button>
      <span>Page {page} / {pages}</span>
      <button className="btn petit" disabled={page >= pages} onClick={() => onChange(page + 1)}>Suivant</button>
    </div>
  );
}

/** useDebounce : attend que l'utilisateur arrête de taper avant de lancer la recherche. */
export function useDebounce(valeur, delai = 350) {
  const [v, setV] = useState(valeur);
  useEffect(() => { const t = setTimeout(() => setV(valeur), delai); return () => clearTimeout(t); }, [valeur, delai]);
  return v;
}

/** MembrePicker : champ de recherche d'un membre (nom, n° d'adhésion...) avec liste de choix. */
export function MembrePicker({ onChoisir, defaut }) {
  const [q, setQ] = useState(defaut || '');
  const [liste, setListe] = useState([]);
  const [ouvert, setOuvert] = useState(false);
  const qd = useDebounce(q);
  const bloque = useRef(false);
  useEffect(() => {
    if (bloque.current) { bloque.current = false; return; }
    if (qd.trim().length < 2) { setListe([]); return; }
    http.get('/membres', { params: { q: qd, limit: 8 } }).then((r) => { setListe(r.data.items); setOuvert(true); }).catch(() => {});
  }, [qd]);
  return (
    <div style={{ position: 'relative' }}>
      <input value={q} placeholder="Nom, prénom ou n° d'adhésion…" onChange={(e) => { setQ(e.target.value); onChoisir(null); }} />
      {ouvert && liste.length > 0 && (
        <ul className="liste-simple carte" style={{ position: 'absolute', zIndex: 5, width: '100%', margin: '4px 0 0', padding: '4px 12px', maxHeight: 220, overflow: 'auto' }}>
          {liste.map((m) => (
            <li key={m.id_membre} style={{ cursor: 'pointer' }} onClick={() => { bloque.current = true; setQ(`${m.prenom} ${m.nom} — ${m.num_adhesion}`); setOuvert(false); onChoisir(m); }}>
              <span>{m.prenom} {m.nom} <span className="aide">{m.num_adhesion}</span></span>
              <Badge>{m.status_compte}</Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------- Notifications (toasts) ----------
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const afficher = useCallback((message, type = 'ok') => {
    const id = Math.random();
    setItems((x) => [...x, { id, message, type }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={afficher}>
      {children}
      <div className="toasts">{items.map((t) => <div key={t.id} className={`toast ${t.type === 'erreur' ? 'erreur' : ''}`}>{t.message}</div>)}</div>
    </ToastCtx.Provider>
  );
}
