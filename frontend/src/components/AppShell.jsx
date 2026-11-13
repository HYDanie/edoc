// ============================================================
// components/AppShell.jsx — "Coque" commune aux 4 espaces connectés
//   Menu latéral sombre + barre du haut (recherche, rôle, cloche, profil).
//   Chaque entrée du menu est un lien cliquable (NavLink).
// Props : menu, recherchePath (où envoyer la recherche), cloche {cle, to, label}
// ============================================================
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import useApi from '../hooks/useApi.js';
import { Icon, Logo } from './ui.jsx';
import { initiales } from '../utils/format.js';

export default function AppShell({ menu, recherchePath, cloche, base }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [ouvert, setOuvert] = useState(false); // menu mobile
  const [q, setQ] = useState('');

  // Compteur de la cloche (ex. inscriptions en attente) : lu depuis l'API, 0 par défaut.
  const apercu = useApi('/stats/apercu', {}, !!cloche);
  const compteur = cloche && apercu.data ? apercu.data[cloche.cle] || 0 : 0;

  const chercher = (e) => {
    e.preventDefault();
    if (q.trim()) navigate(`${recherchePath}${recherchePath.includes('?') ? '&' : '?'}q=${encodeURIComponent(q.trim())}`);
  };
  const quitter = () => { logout(); navigate('/connexion'); };

  return (
    <div className="coque">
      <aside className={`menu ${ouvert ? 'ouvert' : ''}`} onClick={() => setOuvert(false)}>
        <div className="marque">
          <Logo taille={46} />
          <div><b>CEDII</b><small>DOCUMENTATION & INFORMATION</small></div>
        </div>
        <div className="menu-titre">MENU PRINCIPAL</div>
        <nav>
          {menu.map((m) => (
            <NavLink key={m.to} to={m.to} end={m.end} className={({ isActive }) => `item ${isActive ? 'active' : ''}`}>
              <Icon nom={m.icone} /> {m.label}
            </NavLink>
          ))}
        </nav>
        <div className="aide-carte"><b>Besoin d'aide ?</b>Notre équipe vous accompagne.<br /><a href="mailto:support@cedii.mg">Contacter le support</a></div>
        <button className="deconnexion" onClick={quitter}><Icon nom="logout" /> Se déconnecter</button>
      </aside>

      <div className="principal">
        <header className="barre">
          <button className="burger" onClick={() => setOuvert(true)} aria-label="Menu"><Icon nom="menu" /></button>
          {recherchePath && (
            <form className="recherche" onSubmit={chercher}>
              <Icon nom="search" taille={16} />
              <input placeholder={recherchePath.includes('membres') ? 'Rechercher un membre…' : 'Rechercher un document…'} value={q} onChange={(e) => setQ(e.target.value)} />
            </form>
          )}
          <div className="espace" />
          <span className="role-pastille">{user.role}</span>
          {cloche && (
            <button className="cloche" title={cloche.label} onClick={() => navigate(cloche.to)}>
              <Icon nom="bell" />
              {compteur > 0 && <span className="pt">{compteur}</span>}
            </button>
          )}
          <div className="profil">
            <div className="avatar">{initiales(user.nom_affiche)}</div>
            <div><b>{user.nom_affiche}</b><small>{user.role}</small></div>
          </div>
        </header>
        <main className="contenu"><Outlet /></main>
      </div>
    </div>
  );
}
