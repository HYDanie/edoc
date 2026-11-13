// ============================================================
// modules/Membres.jsx — Gestion des membres (Gestionnaire + Admin)
// Fonctions : liste/recherche/filtre, ajouter, modifier, supprimer,
// fiche détaillée (historiques), carte d'adhérent imprimable avec QR code.
// ============================================================
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import http from '../api/http.js';
import useApi from '../hooks/useApi.js';
import useAction from '../hooks/useAction.js';
import { Carte, Badge, Modal, Champ, Vide, Chargement, Pagination, useDebounce } from '../components/ui.jsx';
import { date, heure, ar } from '../utils/format.js';

const TYPES = ['Etudiant', 'Interne', 'Silver', 'Gold', 'VIP', 'Institut', 'Etablissement'];
const VIDE = { nom: '', prenom: '', date_naissance: '', type_membre: 'Etudiant', email: '', tel: '', adresse: '', num_cin: '', date_delivrance_cin: '', lieu_delivrance_cin: '', nom_uti: '', mot_de_passe: '' };

export default function Membres() {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');       // la recherche de la barre du haut arrive via ?q=
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [edition, setEdition] = useState(null);   // null | objet membre (formulaire ouvert)
  const [fiche, setFiche] = useState(null);       // id du membre dont on voit la fiche
  const [carte, setCarte] = useState(null);       // id du membre dont on voit la carte
  const qd = useDebounce(q);
  const agir = useAction();
  const { data, loading, error, reload } = useApi('/membres', { q: qd, type, status, page, limit: 15 });

  const supprimer = async (m) => {
    if (!window.confirm(`Supprimer ${m.prenom} ${m.nom} ? Son compte et ses données seront supprimés.`)) return;
    if (await agir(() => http.delete(`/membres/${m.id_membre}`), 'Membre supprimé')) reload();
  };

  return (
    <>
      <div className="entete-page">
        <div><h1>Membres</h1><p>Inscriptions, cotisations et cartes d'adhérent.</p></div>
        <button className="btn primaire" onClick={() => setEdition({ ...VIDE })}>+ Ajouter un membre</button>
      </div>

      <Carte>
        <div className="barre-outils">
          <div className="recherche"><input placeholder="Nom, n° d'adhésion, e-mail, CIN…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
          <select className="filtre" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
            <option value="">Tous les types</option>{TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
          <select className="filtre" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">Tous les statuts</option>{['Actif', 'Inactif', 'Expiré'].map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        {loading && <Chargement />}
        {error && <div className="erreur">{error}</div>}
        {data && (data.items.length === 0 ? <Vide>Aucun membre pour le moment.</Vide> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>N° adhésion</th><th>Nom</th><th>Type</th><th>Contact</th><th>Fin de cotisation</th><th>Statut</th><th /></tr></thead>
              <tbody>
                {data.items.map((m) => (
                  <tr key={m.id_membre}>
                    <td><b>{m.num_adhesion}</b></td>
                    <td>{m.prenom} {m.nom}</td>
                    <td>{m.type_membre}</td>
                    <td>{m.email || '—'}<br /><span className="aide">{m.tel || ''}</span></td>
                    <td>{date(m.date_fin_cotisation)}</td>
                    <td><Badge>{m.status_compte}</Badge></td>
                    <td className="actions">
                      <button className="btn petit" onClick={() => setFiche(m.id_membre)}>Fiche</button>
                      <button className="btn petit" onClick={() => setCarte(m.id_membre)}>Carte</button>
                      <button className="btn petit" onClick={() => setEdition(m)}>Modifier</button>
                      <button className="btn petit danger" onClick={() => supprimer(m)}>Supprimer</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {data && <Pagination page={page} limit={15} total={data.total} onChange={setPage} />}
      </Carte>

      {edition && <FormMembre membre={edition} onClose={() => setEdition(null)} onSaved={() => { setEdition(null); reload(); }} />}
      {fiche && <FicheMembre id={fiche} onClose={() => setFiche(null)} />}
      {carte && <CarteAdherent url={`/membres/${carte}/carte`} onClose={() => setCarte(null)} />}
    </>
  );
}

/** Formulaire d'ajout / modification d'un membre. */
function FormMembre({ membre, onClose, onSaved }) {
  const nouveau = !membre.id_membre;
  const [f, setF] = useState({ ...VIDE, ...membre, date_naissance: (membre.date_naissance || '').slice(0, 10), date_delivrance_cin: (membre.date_delivrance_cin || '').slice(0, 10) });
  const [erreur, setErreur] = useState('');
  const agir = useAction();
  const maj = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const enregistrer = async (e) => {
    e.preventDefault();
    setErreur('');
    const r = await agir(() => (nouveau ? http.post('/membres', f) : http.put(`/membres/${membre.id_membre}`, f)), nouveau ? 'Membre ajouté (compte inactif tant que la cotisation n’est pas payée)' : 'Membre modifié');
    if (r) onSaved();
  };

  return (
    <Modal titre={nouveau ? 'Ajouter un membre' : 'Modifier le membre'} onClose={onClose}>
      <form onSubmit={enregistrer}>
        <div className="grille2">
          <Champ label="Nom *"><input required value={f.nom} onChange={maj('nom')} /></Champ>
          <Champ label="Prénom *"><input required value={f.prenom} onChange={maj('prenom')} /></Champ>
          <Champ label="Date de naissance"><input type="date" value={f.date_naissance} onChange={maj('date_naissance')} /></Champ>
          <Champ label="Type de membre *"><select value={f.type_membre} onChange={maj('type_membre')}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></Champ>
          <Champ label="E-mail"><input type="email" value={f.email} onChange={maj('email')} /></Champ>
          <Champ label="Téléphone"><input value={f.tel} onChange={maj('tel')} /></Champ>
        </div>
        <Champ label="Adresse"><textarea rows={2} value={f.adresse} onChange={maj('adresse')} /></Champ>
        <div className="grille3">
          <Champ label="N° CIN"><input value={f.num_cin} onChange={maj('num_cin')} /></Champ>
          <Champ label="Délivré le"><input type="date" value={f.date_delivrance_cin} onChange={maj('date_delivrance_cin')} /></Champ>
          <Champ label="À (lieu)"><input value={f.lieu_delivrance_cin} onChange={maj('lieu_delivrance_cin')} /></Champ>
        </div>
        {nouveau && (
          <>
            <p className="aide">Optionnel : créer un compte de connexion pour que le membre accède à son espace.</p>
            <div className="grille2">
              <Champ label="Identifiant de connexion"><input value={f.nom_uti} onChange={maj('nom_uti')} placeholder="ex. e-mail du membre" /></Champ>
              <Champ label="Mot de passe (8 caractères min.)"><input type="password" value={f.mot_de_passe} onChange={maj('mot_de_passe')} /></Champ>
            </div>
          </>
        )}
        {!nouveau && (
          <Champ label="Statut du compte"><select value={f.status_compte} onChange={maj('status_compte')}>{['Actif', 'Inactif', 'Expiré'].map((s) => <option key={s}>{s}</option>)}</select></Champ>
        )}
        {erreur && <div className="erreur">{erreur}</div>}
        <div className="modale-pied">
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
          <button className="btn primaire">Enregistrer</button>
        </div>
      </form>
    </Modal>
  );
}

/** Fiche détaillée : coordonnées + historique des visites, lectures et paiements. */
function FicheMembre({ id, onClose }) {
  const { data, loading } = useApi(`/membres/${id}`);
  const justificatif = async () => {
    // Le fichier est protégé : on le télécharge avec le token puis on l'ouvre dans un nouvel onglet.
    try {
      const r = await http.get(`/membres/${id}/justificatif`, { responseType: 'blob' });
      window.open(URL.createObjectURL(r.data), '_blank');
    } catch { alert('Aucun justificatif enregistré pour ce membre.'); }
  };
  return (
    <Modal titre="Fiche du membre" onClose={onClose}>
      {loading || !data ? <Chargement /> : (
        <>
          <div className="grille2">
            <div><b>{data.prenom} {data.nom}</b><br /><span className="aide">{data.num_adhesion} · {data.type_membre}</span></div>
            <div style={{ textAlign: 'right' }}><Badge>{data.status_compte}</Badge><br /><span className="aide">Fin de cotisation : {date(data.date_fin_cotisation)}</span></div>
          </div>
          <p className="aide">{data.email || '—'} · {data.tel || '—'} · {data.adresse || 'Adresse non renseignée'}<br />CIN : {data.num_cin || '—'} (délivrée le {date(data.date_delivrance_cin)} à {data.lieu_delivrance_cin || '—'})</p>
          <button className="btn petit" onClick={justificatif}>Voir le justificatif</button>
          <h4 style={{ margin: '18px 0 6px' }}>Visites ({data.visites.length})</h4>
          {data.visites.length === 0 ? <Vide>Aucune visite.</Vide> : (
            <ul className="liste-simple">{data.visites.slice(0, 8).map((v) => <li key={v.id_vis}><span>{date(v.date_visite)}</span><span>{heure(v.heure_entree)} → {heure(v.heure_sortie)}</span></li>)}</ul>
          )}
          <h4 style={{ margin: '18px 0 6px' }}>Lectures ({data.lectures.length})</h4>
          {data.lectures.length === 0 ? <Vide>Aucune lecture.</Vide> : (
            <ul className="liste-simple">{data.lectures.slice(0, 8).map((l) => <li key={l.id_lect}><span>{l.titre}</span><span>{date(l.date_lecture)}</span></li>)}</ul>
          )}
          <h4 style={{ margin: '18px 0 6px' }}>Paiements ({data.paiements.length})</h4>
          {data.paiements.length === 0 ? <Vide>Aucun paiement.</Vide> : (
            <ul className="liste-simple">{data.paiements.map((p) => <li key={p.id_pay}><span>{date(p.date_pay)} · {p.mode} · {ar(p.montant)}</span><Badge>{p.status}</Badge></li>)}</ul>
          )}
        </>
      )}
    </Modal>
  );
}

/** Carte d'adhérent avec QR code ; le bouton Imprimer utilise l'impression du navigateur. */
export function CarteAdherent({ url, onClose, integree }) {
  const { data, loading } = useApi(url);
  const contenu = loading || !data ? <Chargement /> : (
    <div className="carte-adherent">
      <div>
        <small>CEDII · CARTE D'ADHÉRENT</small>
        <h3 style={{ margin: '8px 0 4px' }}>{data.prenom} {data.nom}</h3>
        <small>{data.num_adhesion}</small>
        <small>{data.type_membre}</small>
        <small style={{ marginTop: 8 }}>Valable jusqu'au {date(data.date_fin_cotisation)}</small>
      </div>
      <div className="qr"><img src={data.qr_image} alt="QR code du membre" /></div>
    </div>
  );
  if (integree) return contenu;
  return (
    <Modal titre="Carte d'adhérent" onClose={onClose} etroite>
      {contenu}
      <div className="modale-pied"><button className="btn primaire" onClick={() => window.print()}>Imprimer</button></div>
    </Modal>
  );
}
