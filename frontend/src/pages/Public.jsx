// ============================================================
// pages/Public.jsx — Espace PUBLIC (sans connexion)
//   Accueil | Catalogue | Devenir membre | À propos
// Les 4 entrées de la barre de navigation sont cliquables.
// ============================================================
import { useState } from 'react';
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import http, { messageErreur } from '../api/http.js';
import useApi from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Carte, Champ, Icon, Logo } from '../components/ui.jsx';
import CatalogueExplorer from '../modules/CatalogueExplorer.jsx';
import { ar } from '../utils/format.js';

export function PublicLayout() {
  const { user, cheminAccueil, logout } = useAuth();
  return (
    <>
      <header className="pub-nav">
        <Link to="/" className="marque"><Logo taille={46} /><div><b>CEDII</b><small>DOCUMENTATION & INFORMATION</small></div></Link>
        <nav>
          <NavLink to="/" end>Accueil</NavLink>
          <NavLink to="/catalogue">Catalogue</NavLink>
          <NavLink to="/devenir-membre">Devenir membre</NavLink>
          <NavLink to="/a-propos">À propos</NavLink>
        </nav>
        {user ? (
          <div className="actions">
            <Link className="btn primaire" to={cheminAccueil()}>Mon espace</Link>
            <button className="btn" onClick={logout}>Se déconnecter</button>
          </div>
        ) : <Link className="btn primaire" to="/connexion">Connexion</Link>}
      </header>
      <Outlet />
      <footer className="pied-pub">© CEDII — Centre d'Échange, de Documentation et d'Information Inter-Institutionnelles</footer>
    </>
  );
}

export function Accueil() {
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  return (
    <>
      <section className="hero">
        <h1>Le savoir, mieux partagé.</h1>
        <p>Recherchez les documents du CEDII, vérifiez leur disponibilité 24h/24 et rejoignez le centre en quelques minutes.</p>
        <form className="recherche" onSubmit={(e) => { e.preventDefault(); navigate(`/catalogue?q=${encodeURIComponent(q)}`); }}>
          <Icon nom="search" taille={16} /><input placeholder="Titre, auteur, mot-clé…" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
      </section>
      <section className="section-pub">
        <h2>Ce que vous pouvez faire</h2>
        <div className="fonctions">
          <Carte titre="Consulter le catalogue"><p>Recherche multicritère et disponibilité en temps réel. <Link to="/catalogue">Explorer →</Link></p></Carte>
          <Carte titre="Devenir membre"><p>Inscription en ligne avec justificatif et paiement MVola. <Link to="/devenir-membre">S'inscrire →</Link></p></Carte>
          <Carte titre="Votre espace membre"><p>Carte QR, historique de lecture, réservations. <Link to="/connexion">Se connecter →</Link></p></Carte>
        </div>
      </section>
    </>
  );
}

export function CataloguePublic() {
  return (
    <section className="section-pub">
      <div className="entete-page"><div><h1>Catalogue</h1><p>Consultation sur place : aucun emprunt à domicile.</p></div></div>
      <CatalogueExplorer />
    </section>
  );
}

export function APropos() {
  return (
    <section className="section-pub" style={{ maxWidth: 820 }}>
      <h1>À propos du CEDII</h1>
      <p>Le Centre d'Échange, de Documentation et d'Information Inter-Institutionnelles met des ressources documentaires à la disposition des chercheurs, des étudiants et des citoyens.</p>
      <p>Cette plateforme digitalise la gestion du fonds documentaire, des membres, de la fréquentation et des cotisations, et offre un accès en ligne 24h/24 au catalogue.</p>
      <Carte titre="Types de membres"><TarifsPublics /></Carte>
    </section>
  );
}

function TarifsPublics() {
  const { data } = useApi('/public/tarifs');
  return data ? <ul className="liste-simple">{Object.entries(data).map(([t, m]) => <li key={t}><b>{t}</b><span>{ar(m)} / an</span></li>)}</ul> : null;
}

export function DevenirMembre() {
  const tarifs = useApi('/public/tarifs');
  const [f, setF] = useState({ nom: '', prenom: '', date_naissance: '', type_membre: 'Etudiant', email: '', tel: '', adresse: '', num_cin: '', date_delivrance_cin: '', lieu_delivrance_cin: '', mot_de_passe: '', ref_mvola: '' });
  const [fichier, setFichier] = useState(null);
  const [erreur, setErreur] = useState('');
  const [ok, setOk] = useState(null);
  const [attente, setAttente] = useState(false);
  const maj = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const envoyer = async (e) => {
    e.preventDefault();
    setErreur(''); setAttente(true);
    // FormData = format "multipart" nécessaire pour envoyer un fichier avec les champs texte.
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => fd.append(k, v));
    if (fichier) fd.append('justificatif', fichier);
    try { setOk((await http.post('/public/inscription', fd)).data); } catch (err) { setErreur(messageErreur(err)); } finally { setAttente(false); }
  };

  if (ok) return <section className="section-pub" style={{ maxWidth: 640 }}><Carte titre="Demande envoyée ✔"><div className="succes">{ok.message}</div><p>Votre numéro d'adhésion : <b>{ok.num_adhesion}</b></p><p>Identifiant de connexion : votre adresse e-mail.</p><Link className="btn primaire" to="/connexion">Aller à la connexion</Link></Carte></section>;

  return (
    <section className="section-pub" style={{ maxWidth: 820 }}>
      <div className="entete-page"><div><h1>Devenir membre</h1><p>Remplissez le formulaire, joignez votre pièce justificative et envoyez la référence MVola.</p></div></div>
      <Carte>
        <form onSubmit={envoyer}>
          <div className="grille2">
            <Champ label="Nom *"><input required value={f.nom} onChange={maj('nom')} /></Champ>
            <Champ label="Prénom *"><input required value={f.prenom} onChange={maj('prenom')} /></Champ>
            <Champ label="Date de naissance"><input type="date" value={f.date_naissance} onChange={maj('date_naissance')} /></Champ>
            <Champ label="Type de membre *"><select value={f.type_membre} onChange={maj('type_membre')}>{Object.keys(tarifs.data || { Etudiant: 0 }).map((t) => <option key={t}>{t}</option>)}</select></Champ>
            <Champ label="E-mail * (sert d'identifiant)"><input type="email" required value={f.email} onChange={maj('email')} /></Champ>
            <Champ label="Téléphone"><input value={f.tel} onChange={maj('tel')} /></Champ>
          </div>
          <Champ label="Adresse"><textarea rows={2} value={f.adresse} onChange={maj('adresse')} /></Champ>
          <div className="grille3">
            <Champ label="N° CIN"><input value={f.num_cin} onChange={maj('num_cin')} /></Champ>
            <Champ label="Délivré le"><input type="date" value={f.date_delivrance_cin} onChange={maj('date_delivrance_cin')} /></Champ>
            <Champ label="À"><input value={f.lieu_delivrance_cin} onChange={maj('lieu_delivrance_cin')} /></Champ>
          </div>
          <Champ label="Mot de passe * (8 caractères min.)"><input type="password" required minLength={8} value={f.mot_de_passe} onChange={maj('mot_de_passe')} /></Champ>
          <Champ label="Pièce justificative * (PDF, JPG, PNG — 5 Mo max)"><input type="file" required accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFichier(e.target.files[0])} /></Champ>
          <Carte titre={`Paiement : ${tarifs.data ? ar(tarifs.data[f.type_membre]) : '…'}`} sous="Envoyez ce montant par MVola au numéro du CEDII, puis saisissez la référence de la transaction.">
            <Champ label="Référence MVola *"><input required value={f.ref_mvola} onChange={maj('ref_mvola')} /></Champ>
          </Carte>
          {erreur && <div className="erreur" style={{ marginTop: 14 }}>{erreur}</div>}
          <div className="modale-pied"><button className="btn primaire" disabled={attente}>{attente ? 'Envoi…' : 'Envoyer ma demande'}</button></div>
        </form>
      </Carte>
    </section>
  );
}
