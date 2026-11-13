// ============================================================
// pages/Login.jsx — Page de connexion UNIQUE pour tous les rôles
// Aucun choix de rôle : l'API le renvoie après vérification de l'identifiant
// et du mot de passe, puis on redirige vers l'espace correspondant.
// ============================================================
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { messageErreur } from '../api/http.js';
import { Champ, Logo } from '../components/ui.jsx';

export default function Login() {
  const { user, login, cheminAccueil } = useAuth();
  const navigate = useNavigate();
  const [identifiant, setIdentifiant] = useState('');
  const [mdp, setMdp] = useState('');
  const [voir, setVoir] = useState(false);
  const [erreur, setErreur] = useState('');
  const [attente, setAttente] = useState(false);

  const envoyer = async (e) => {
    e.preventDefault();
    setErreur(''); setAttente(true);
    try {
      const u = await login(identifiant, mdp);
      navigate(cheminAccueil(u), { replace: true });
    } catch (err) {
      setErreur(messageErreur(err));
    } finally { setAttente(false); }
  };

  return (
    <div className="connexion">
      <div className="connexion-gauche">
        <div className="marque"><Logo taille={64} /><div><b>CEDII</b><small>DOCUMENTATION & INFORMATION</small></div></div>
        <div>
          <div className="sur">— CENTRE DE RESSOURCES</div>
          <h1>Le savoir,<br />mieux partagé.</h1>
          <p>Un espace unique pour explorer, gérer et valoriser les ressources documentaires du CEDII.</p>
        </div>
        <div className="signifie"><b>CEDII SIGNIFIE</b><br />Centre d'Échange, de Documentation et d'Information Inter-Institutionnelles</div>
      </div>
      <div className="connexion-droite">
        <form onSubmit={envoyer}>
          <div className="sur" style={{ color: 'var(--violet)', fontWeight: 800, letterSpacing: '.12em', fontSize: 11 }}>— PORTAIL SÉCURISÉ</div>
          <h2>Heureux de vous revoir.</h2>
          <p className="sous-titre">Connectez-vous à votre espace CEDII.</p>
          {/* Déjà connecté dans cet onglet : on propose de continuer OU de changer de compte. */}
          {user && (
            <div className="succes">
              Connecté en tant que <b>{user.nom_affiche}</b> ({user.role}). <Link to={cheminAccueil()}><b>Continuer</b></Link> ou connectez-vous avec un autre compte ci-dessous.
            </div>
          )}
          <Champ label="Identifiant ou adresse e-mail"><input autoFocus required value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} autoComplete="username" /></Champ>
          <Champ label="Mot de passe">
            <div className="mdp"><input type={voir ? 'text' : 'password'} required value={mdp} onChange={(e) => setMdp(e.target.value)} autoComplete="current-password" /><button type="button" onClick={() => setVoir(!voir)}>{voir ? 'Masquer' : 'Voir'}</button></div>
          </Champ>
          <div className="ligne-options"><span className="aide">Mot de passe oublié ? Contactez un administrateur.</span></div>
          {erreur && <div className="erreur">{erreur}</div>}
          <button className="btn primaire bloc" disabled={attente}>{attente ? 'Connexion…' : 'Accéder à mon espace →'}</button>
          <p style={{ textAlign: 'center', marginTop: 16 }} className="aide">Pas encore membre ? <Link to="/devenir-membre"><b>Faire une demande d'adhésion</b></Link></p>
          <div className="sceau">✓ CONNEXION CHIFFRÉE ET SÉCURISÉE</div>
        </form>
      </div>
    </div>
  );
}
