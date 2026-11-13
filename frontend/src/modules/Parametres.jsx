// ============================================================
// modules/Parametres.jsx — Paramètres (Administrateur)
//   Onglet Utilisateurs : créer / modifier / supprimer le personnel et son rôle
//   Onglet Mon compte   : changer son mot de passe
//   Onglet Tarifs       : tarifs de cotisation en vigueur (lecture seule)
// ============================================================
import { useState } from 'react';
import http from '../api/http.js';
import useApi from '../hooks/useApi.js';
import useAction from '../hooks/useAction.js';
import { Carte, Badge, Modal, Champ, Vide, Chargement, SectionTabs } from '../components/ui.jsx';
import { ar } from '../utils/format.js';

export default function Parametres() {
  return (
    <>
      <div className="entete-page"><div><h1>Paramètres</h1><p>Utilisateurs du back-office, sécurité et tarifs.</p></div></div>
      <SectionTabs onglets={[
        { cle: 'utilisateurs', label: 'Utilisateurs', element: <Utilisateurs /> },
        { cle: 'compte', label: 'Mon compte', element: <MonCompte /> },
        { cle: 'tarifs', label: 'Tarifs', element: <Tarifs /> },
      ]} />
    </>
  );
}

function Utilisateurs() {
  const { data, loading, reload } = useApi('/utilisateurs');
  const roles = useApi('/utilisateurs/roles');
  const [edition, setEdition] = useState(null);
  const agir = useAction();
  const supprimer = async (u) => { if (window.confirm(`Supprimer le compte ${u.nom_uti} ?`) && (await agir(() => http.delete(`/utilisateurs/${u.id_util}`), 'Compte supprimé'))) reload(); };

  return (
    <Carte titre="Personnel du CEDII" sous="Chaque rôle a son propre espace après la connexion."
      droite={<button className="btn primaire" onClick={() => setEdition({ nom_uti: '', mot_de_passe: '', id_role: '' })}>+ Nouvel utilisateur</button>}>
      {loading && <Chargement />}
      {data && (data.length === 0 ? <Vide>Aucun utilisateur.</Vide> : (
        <div className="table-wrap"><table>
          <thead><tr><th>Identifiant</th><th>Rôle</th><th /></tr></thead>
          <tbody>{data.map((u) => (
            <tr key={u.id_util}><td><b>{u.nom_uti}</b></td><td><Badge type="info">{u.nom_role}</Badge></td>
              <td className="actions"><button className="btn petit" onClick={() => setEdition({ ...u, mot_de_passe: '' })}>Modifier</button><button className="btn petit danger" onClick={() => supprimer(u)}>Supprimer</button></td></tr>
          ))}</tbody>
        </table></div>
      ))}
      {edition && <FormUtilisateur u={edition} roles={(roles.data || []).filter((r) => r.nom_role !== 'Membre')} onClose={() => setEdition(null)} onSaved={() => { setEdition(null); reload(); }} />}
    </Carte>
  );
}

function FormUtilisateur({ u, roles, onClose, onSaved }) {
  const nouveau = !u.id_util;
  const [f, setF] = useState(u);
  const agir = useAction();
  const enregistrer = async (e) => {
    e.preventDefault();
    const r = await agir(() => (nouveau ? http.post('/utilisateurs', f) : http.put(`/utilisateurs/${u.id_util}`, f)), nouveau ? 'Compte créé' : 'Compte modifié');
    if (r) onSaved();
  };
  return (
    <Modal titre={nouveau ? 'Nouvel utilisateur' : "Modifier l'utilisateur"} onClose={onClose} etroite>
      <form onSubmit={enregistrer}>
        <Champ label="Identifiant *"><input required value={f.nom_uti} onChange={(e) => setF({ ...f, nom_uti: e.target.value })} placeholder="ex. nom@cedii.mg" /></Champ>
        <Champ label="Rôle *"><select required value={f.id_role} onChange={(e) => setF({ ...f, id_role: e.target.value })}><option value="">Sélectionner</option>{roles.map((r) => <option key={r.id_role} value={r.id_role}>{r.nom_role}</option>)}</select></Champ>
        <Champ label={nouveau ? 'Mot de passe * (8 caractères min.)' : 'Nouveau mot de passe (laisser vide pour ne pas changer)'}><input type="password" required={nouveau} value={f.mot_de_passe} onChange={(e) => setF({ ...f, mot_de_passe: e.target.value })} /></Champ>
        <div className="modale-pied"><button type="button" className="btn" onClick={onClose}>Annuler</button><button className="btn primaire">Enregistrer</button></div>
      </form>
    </Modal>
  );
}

/** Formulaire de changement de mot de passe (réutilisé par tous les rôles). */
export function MonCompte() {
  const [f, setF] = useState({ ancien: '', nouveau: '', confirmation: '' });
  const [msg, setMsg] = useState('');
  const agir = useAction();
  const envoyer = async (e) => {
    e.preventDefault();
    if (f.nouveau !== f.confirmation) return setMsg('La confirmation ne correspond pas.');
    setMsg('');
    if (await agir(() => http.put('/auth/mot-de-passe', { ancien: f.ancien, nouveau: f.nouveau }), 'Mot de passe modifié')) setF({ ancien: '', nouveau: '', confirmation: '' });
  };
  return (
    <Carte titre="Changer mon mot de passe">
      <form onSubmit={envoyer} style={{ maxWidth: 420 }}>
        <Champ label="Ancien mot de passe"><input type="password" required value={f.ancien} onChange={(e) => setF({ ...f, ancien: e.target.value })} /></Champ>
        <Champ label="Nouveau mot de passe (8 caractères min.)"><input type="password" required minLength={8} value={f.nouveau} onChange={(e) => setF({ ...f, nouveau: e.target.value })} /></Champ>
        <Champ label="Confirmer"><input type="password" required value={f.confirmation} onChange={(e) => setF({ ...f, confirmation: e.target.value })} /></Champ>
        {msg && <div className="erreur">{msg}</div>}
        <button className="btn primaire">Enregistrer</button>
      </form>
    </Carte>
  );
}

function Tarifs() {
  const { data, loading } = useApi('/public/tarifs');
  return (
    <Carte titre="Tarifs annuels de cotisation" sous="Valeurs lues depuis la configuration du serveur (fichier .env du backend).">
      {loading && <Chargement />}
      {data && <ul className="liste-simple">{Object.entries(data).map(([t, m]) => <li key={t}><b>{t}</b><span>{ar(m)}</span></li>)}</ul>}
    </Carte>
  );
}
