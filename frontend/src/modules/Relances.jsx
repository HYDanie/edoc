// ============================================================
// modules/Relances.jsx — Relances & rappels (cotisations proches de l'échéance)
// Liste les membres dont la cotisation expire dans N jours (ou est expirée)
// et envoie un rappel par e-mail aux membres cochés.
// (Un rappel AUTOMATIQUE part aussi chaque jour à J-30, J-7, J-1 et J0 : voir services/jobs.js.)
// ============================================================
import { useState } from 'react';
import http from '../api/http.js';
import useApi from '../hooks/useApi.js';
import useAction from '../hooks/useAction.js';
import { Carte, Badge, Vide, Chargement } from '../components/ui.jsx';
import { date } from '../utils/format.js';

export default function Relances() {
  const [jours, setJours] = useState(30);
  const [choix, setChoix] = useState([]);
  const { data, loading, error } = useApi('/relances', { jours });
  const agir = useAction();

  const basculer = (id) => setChoix((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const toutCocher = () => setChoix(choix.length === data.length ? [] : data.map((m) => m.id_membre));

  const envoyer = async () => {
    const r = await agir(() => http.post('/relances/envoyer', { ids: choix }));
    if (r) {
      alert(`${r.data.envoyes} rappel(s) ${r.data.simule ? 'simulé(s) (SMTP non configuré : voir la console du serveur)' : 'envoyé(s)'}.` + (r.data.ignores ? `\n${r.data.ignores} ignoré(s) : pas d'adresse e-mail.` : ''));
      setChoix([]);
    }
  };

  return (
    <>
      <div className="entete-page">
        <div><h1>Relances & rappels</h1><p>Prévenir les membres avant l'expiration de leur cotisation.</p></div>
        <button className="btn primaire" disabled={!choix.length} onClick={envoyer}>Envoyer le rappel ({choix.length})</button>
      </div>
      <Carte>
        <div className="barre-outils">
          <span>Échéance dans moins de</span>
          <select className="filtre" value={jours} onChange={(e) => setJours(Number(e.target.value))}>{[7, 15, 30, 60, 90].map((j) => <option key={j} value={j}>{j} jours</option>)}</select>
        </div>
        {loading && <Chargement />}
        {error && <div className="erreur">{error}</div>}
        {data && (data.length === 0 ? <Vide>Aucune cotisation à relancer.</Vide> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th><input type="checkbox" checked={choix.length === data.length} onChange={toutCocher} /></th><th>Membre</th><th>E-mail</th><th>Fin de cotisation</th><th>Délai</th><th>Statut</th></tr></thead>
              <tbody>
                {data.map((m) => (
                  <tr key={m.id_membre}>
                    <td><input type="checkbox" checked={choix.includes(m.id_membre)} onChange={() => basculer(m.id_membre)} /></td>
                    <td><b>{m.prenom} {m.nom}</b><br /><span className="aide">{m.num_adhesion}</span></td>
                    <td>{m.email || <span className="aide">aucun</span>}</td>
                    <td>{date(m.date_fin_cotisation)}</td>
                    <td><Badge type={m.jours_restants < 0 ? 'danger' : 'warn'}>{m.jours_restants < 0 ? `expirée depuis ${-m.jours_restants} j` : `${m.jours_restants} j restants`}</Badge></td>
                    <td><Badge>{m.status_compte}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </Carte>
    </>
  );
}
