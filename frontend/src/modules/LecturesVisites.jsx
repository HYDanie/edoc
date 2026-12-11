// ============================================================
// modules/LecturesVisites.jsx — Le travail quotidien du bibliothécaire
//   Onglet 1 : Pointage à l'entrée + visites du jour (bouton « Terminer » à côté de chaque présent)
//   Onglet 2 : Lectures sur place (démarrer / terminer)
//   Onglet 3 : Réservations des membres
// ============================================================
import { useState } from 'react';
import http from '../api/http.js';
import useApi from '../hooks/useApi.js';
import useAction from '../hooks/useAction.js';
import { Carte, Badge, Champ, Vide, Chargement, SectionTabs, StatCard, useDebounce } from '../components/ui.jsx';
import { date, heure } from '../utils/format.js';

export default function LecturesVisites() {
  return (
    <>
      <div className="entete-page"><div><h1>Lectures & visites</h1><p>Pointage, lecture sur place et réservations.</p></div></div>
      <SectionTabs param="sous" onglets={[
        { cle: 'pointage', label: 'Pointage & visites', element: <Pointage /> },
        { cle: 'lectures', label: 'Lectures sur place', element: <Lectures /> },
        { cle: 'reservations', label: 'Réservations', element: <Reservations /> },
      ]} />
    </>
  );
}

function Pointage() {
  const [code, setCode] = useState('');
  const [visiteur, setVisiteur] = useState('');
  const [dernier, setDernier] = useState(null);
  const agir = useAction();
  const visites = useApi('/visites');
  const apercu = useApi('/stats/apercu');

  // Bouton « Terminer » : la personne repart (avec ou sans lecture). On enregistre sa sortie.
  const terminerVisite = async (v) => {
    const nom = v.prenom ? `${v.prenom} ${v.nom}` : (v.pseudo_identifiant || 'ce visiteur');
    const message = v.livre
      ? `${nom} lit encore « ${v.livre} ». Terminer la visite clôturera aussi sa lecture. Continuer ?`
      : `Enregistrer la sortie de ${nom} ?`;
    if (!window.confirm(message)) return;
    if (await agir(() => http.put(`/visites/${v.id_vis}/terminer`), 'Visite terminée')) {
      visites.reload(); apercu.reload();
    }
  };

  const pointer = async (e) => {
    e.preventDefault();
    const r = await agir(() => http.post('/visites/pointage', code ? { code } : { pseudo_identifiant: visiteur }));
    if (r) {
      setDernier(r.data); setCode(''); setVisiteur('');
      visites.reload(); apercu.reload();
    }
  };

  return (
    <>
      <div className="stats">
        <StatCard label="Visites aujourd'hui" icone="users" valeur={apercu.data?.visites_jour ?? 0} />
        <StatCard label="Présents actuellement" icone="user" valeur={apercu.data?.presents ?? 0} />
        <StatCard label="Visites ce mois" icone="chart" valeur={apercu.data?.visites_mois ?? 0} />
      </div>
      <div className="cols2">
        <Carte titre="Pointer une entrée / sortie" sous="Scannez le QR de la carte (le lecteur saisit le code) ou tapez le n° d'adhésion. Un 2e pointage le même jour = sortie.">
          <form onSubmit={pointer}>
            <Champ label="Code QR ou n° d'adhésion"><input autoFocus value={code} onChange={(e) => { setCode(e.target.value); setVisiteur(''); }} placeholder="QR-… ou CEDII-2026-0001" /></Champ>
            <p className="aide" style={{ textAlign: 'center' }}>— ou, pour un visiteur non membre —</p>
            <Champ label="Nom du visiteur"><input value={visiteur} onChange={(e) => { setVisiteur(e.target.value); setCode(''); }} /></Champ>
            <button className="btn primaire bloc" disabled={!code && !visiteur}>Enregistrer le pointage</button>
          </form>
          {dernier && <div className="succes" style={{ marginTop: 12 }}>{dernier.action === 'entree' ? 'Entrée' : 'Sortie'} enregistrée : {dernier.membre ? `${dernier.membre.prenom} ${dernier.membre.nom}` : dernier.visite.pseudo_identifiant}</div>}
        </Carte>
        <Carte titre="Visites du jour">
          {visites.loading && <Chargement />}
          {visites.data && (visites.data.length === 0 ? <Vide>Aucune visite aujourd'hui.</Vide> : (
            <ul className="liste-simple">
              {visites.data.map((v) => (
                <li key={v.id_vis}>
                  <span>
                    {v.prenom ? `${v.prenom} ${v.nom}` : (v.pseudo_identifiant || 'Visiteur')}<br />
                    <span className="aide">{heure(v.heure_entree)} → {heure(v.heure_sortie)}</span>
                    {v.livre && <><br /><span className="aide">📖 {v.livre}</span></>}
                  </span>
                  <span className="actions">
                    <Badge type={v.heure_sortie ? '' : 'info'}>{v.heure_sortie ? 'Sorti' : (v.livre ? 'En lecture' : 'Présent')}</Badge>
                    {!v.heure_sortie && <button className="btn petit" onClick={() => terminerVisite(v)}>Terminer</button>}
                  </span>
                </li>
              ))}
            </ul>
          ))}
        </Carte>
      </div>
    </>
  );
}

function Lectures() {
  const [code, setCode] = useState('');
  const [rech, setRech] = useState('');
  const [doc, setDoc] = useState('');
  const rd = useDebounce(rech);
  const agir = useAction();
  const docs = useApi('/documents', { q: rd, disponible: 'true', limit: 8 }, rd.trim().length >= 2);
  const liste = useApi('/lectures', { status: 'En cours' });

  const demarrer = async (e) => {
    e.preventDefault();
    if (await agir(() => http.post('/lectures', { code, id_doc: doc }), 'Lecture démarrée')) { setCode(''); setDoc(''); setRech(''); liste.reload(); }
  };
  const terminer = async (l) => { if (await agir(() => http.put(`/lectures/${l.id_lect}/terminer`), 'Lecture terminée : document remis en rayon')) liste.reload(); };

  return (
    <div className="cols2">
      <Carte titre="Démarrer une lecture sur place" sous="Le document doit avoir un exemplaire disponible et le membre un compte actif.">
        <form onSubmit={demarrer}>
          <Champ label="Membre (QR ou n° d'adhésion) *"><input required value={code} onChange={(e) => setCode(e.target.value)} /></Champ>
          <Champ label="Rechercher le document *">
            <input value={rech} onChange={(e) => { setRech(e.target.value); setDoc(''); }} placeholder="Titre, auteur, ISBN…" />
          </Champ>
          {docs.data?.items?.length > 0 && !doc && (
            <ul className="liste-simple" style={{ marginBottom: 12 }}>
              {docs.data.items.map((d) => <li key={d.id_doc} style={{ cursor: 'pointer' }} onClick={() => { setDoc(d.id_doc); setRech(d.titre); }}><span>{d.titre} <span className="aide">{d.auteur}</span></span><Badge type="ok">{d.nb_exemplaires_dispo} dispo</Badge></li>)}
            </ul>
          )}
          <button className="btn primaire bloc" disabled={!code || !doc}>Démarrer la lecture</button>
        </form>
      </Carte>
      <Carte titre="Lectures en cours">
        {liste.loading && <Chargement />}
        {liste.data && (liste.data.length === 0 ? <Vide>Aucune lecture en cours.</Vide> : (
          <ul className="liste-simple">
            {liste.data.map((l) => (
              <li key={l.id_lect}>
                <span><b>{l.titre}</b><br /><span className="aide">{l.prenom} {l.nom} · depuis {heure(l.heure_entree)} ({date(l.date_lecture)})</span></span>
                <button className="btn petit" onClick={() => terminer(l)}>Terminer</button>
              </li>
            ))}
          </ul>
        ))}
      </Carte>
    </div>
  );
}

function Reservations() {
  const liste = useApi('/reservations', { status: 'Active' });
  const agir = useAction();
  const statut = async (r, status) => { if (await agir(() => http.put(`/reservations/${r.id_res}/statut`, { status }), `Réservation ${status.toLowerCase()}`)) liste.reload(); };
  return (
    <Carte titre="Réservations actives" sous="Elles expirent automatiquement à la date indiquée.">
      {liste.loading && <Chargement />}
      {liste.data && (liste.data.length === 0 ? <Vide>Aucune réservation active.</Vide> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Document</th><th>Membre</th><th>Réservé le</th><th>Expire le</th><th>Stock</th><th /></tr></thead>
            <tbody>
              {liste.data.map((r) => (
                <tr key={r.id_res}>
                  <td><b>{r.titre}</b><br /><span className="aide">{r.auteur}</span></td>
                  <td>{r.prenom} {r.nom}<br /><span className="aide">{r.num_adhesion}</span></td>
                  <td>{date(r.date_res)}</td><td>{date(r.date_expiration)}</td>
                  <td><Badge type={r.nb_exemplaires_dispo > 0 ? 'ok' : 'warn'}>{r.nb_exemplaires_dispo} dispo</Badge></td>
                  <td className="actions"><button className="btn petit" onClick={() => statut(r, 'Honorée')}>Honorée</button><button className="btn petit danger" onClick={() => statut(r, 'Annulée')}>Annuler</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </Carte>
  );
}