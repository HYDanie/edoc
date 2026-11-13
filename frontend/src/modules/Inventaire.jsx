// ============================================================
// modules/Inventaire.jsx — Inventaire des exemplaires et de leur état
// Les cartes du haut sont CLIQUABLES : cliquer sur "Perdus" filtre le tableau.
// ============================================================
import { useState } from 'react';
import http from '../api/http.js';
import useApi from '../hooks/useApi.js';
import useAction from '../hooks/useAction.js';
import { Carte, Badge, Vide, Chargement, Icon, Pagination, useDebounce } from '../components/ui.jsx';

const ETATS = ['Disponible', 'En lecture', 'Perdu', 'Usé'];

export default function Inventaire() {
  const [etat, setEtat] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const qd = useDebounce(q);
  const agir = useAction();
  const resume = useApi('/documents/inventaire/resume');
  const liste = useApi('/documents/inventaire/exemplaires', { etat, q: qd, page, limit: 20 });
  const r = resume.data || {};

  const changer = async (x, nouvelEtat) => {
    if (await agir(() => http.put(`/documents/exemplaires/${x.id_ex}`, { etat_ex: nouvelEtat }), 'État mis à jour')) { liste.reload(); resume.reload(); }
  };
  const carte = (label, valeur, filtre, icone) => (
    <button className="stat lien" style={{ outline: etat === filtre && filtre ? '2px solid var(--violet)' : 'none' }} onClick={() => { setEtat(filtre); setPage(1); }}>
      <div className="ico"><Icon nom={icone} /></div><div className="lib">{label}</div><div className="val">{valeur ?? 0}</div>
    </button>
  );

  return (
    <>
      <div className="entete-page"><div><h1>Inventaire</h1><p>État du stock : cliquez sur une carte pour filtrer.</p></div></div>
      <div className="stats">
        {carte('Titres', r.titres, '', 'book')}
        {carte('Exemplaires', r.exemplaires, '', 'box')}
        {carte('Disponibles', r.disponibles, 'Disponible', 'check')}
        {carte('En lecture', r.en_lecture, 'En lecture', 'eye')}
        {carte('Usés', r.uses, 'Usé', 'clock')}
        {carte('Perdus', r.perdus, 'Perdu', 'list')}
      </div>
      <Carte>
        <div className="barre-outils">
          <div className="recherche"><input placeholder="Code exemplaire, titre, auteur…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
          <select className="filtre" value={etat} onChange={(e) => { setEtat(e.target.value); setPage(1); }}><option value="">Tous les états</option>{ETATS.map((s) => <option key={s}>{s}</option>)}</select>
        </div>
        {liste.loading && <Chargement />}
        {liste.data && (liste.data.items.length === 0 ? <Vide>Aucun exemplaire à afficher.</Vide> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Code</th><th>Titre</th><th>Emplacement</th><th>État</th><th>Changer l'état</th></tr></thead>
              <tbody>
                {liste.data.items.map((x) => (
                  <tr key={x.id_ex}>
                    <td><b>{x.code_ex}</b></td><td>{x.titre}<br /><span className="aide">{x.auteur}</span></td>
                    <td>{x.emplacement || x.emplacement_ex || '—'}</td><td><Badge>{x.etat_ex}</Badge></td>
                    <td><select className="filtre" value={x.etat_ex} onChange={(e) => changer(x, e.target.value)}>{ETATS.map((s) => <option key={s}>{s}</option>)}</select></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {liste.data && <Pagination page={page} limit={20} total={liste.data.total} onChange={setPage} />}
      </Carte>
    </>
  );
}
