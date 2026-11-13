// ============================================================
// modules/Cotisations.jsx — Cotisations (Gestionnaire + Admin → Finances)
//  • 3 cartes : reçu ce mois / payées / en attente (valeurs réelles, 0 au départ)
//  • formulaire d'encaissement d'une cotisation
//  • historique des transactions avec Valider / Rejeter
// ============================================================
import { useState } from 'react';
import http from '../api/http.js';
import useApi from '../hooks/useApi.js';
import useAction from '../hooks/useAction.js';
import { Carte, Badge, Champ, Vide, Chargement, StatCard, MembrePicker, Pagination, useDebounce } from '../components/ui.jsx';
import { ar, date } from '../utils/format.js';

export default function Cotisations() {
  const [membre, setMembre] = useState(null);
  const [f, setF] = useState({ montant: '', mode: 'MVola', ref_transaction: '', status: 'Validé' });
  const [filtre, setFiltre] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const qd = useDebounce(q);
  const agir = useAction();
  const resume = useApi('/transactions/resume');
  const liste = useApi('/transactions', { status: filtre, q: qd, page, limit: 10 });
  const tarifs = useApi('/membres/types');

  const recharger = () => { resume.reload(); liste.reload(); };

  // Quand on choisit un membre, on propose automatiquement le tarif de son type.
  const choisir = (m) => {
    setMembre(m);
    if (m && tarifs.data) setF((x) => ({ ...x, montant: tarifs.data[m.type_membre] ?? x.montant }));
  };

  const valider = async (e) => {
    e.preventDefault();
    if (!membre) return alert('Choisissez d’abord un membre.');
    const r = await agir(() => http.post('/transactions', { ...f, id_membre: membre.id_membre, type: 'Cotisation' }),
      f.status === 'Validé' ? 'Cotisation enregistrée : compte activé' : 'Cotisation enregistrée');
    if (r) { setF({ montant: '', mode: 'MVola', ref_transaction: '', status: 'Validé' }); setMembre(null); recharger(); }
  };

  const traiter = async (t, action) => {
    if (await agir(() => http.put(`/transactions/${t.id_pay}/${action}`), action === 'valider' ? 'Paiement validé : compte activé' : 'Paiement rejeté')) recharger();
  };

  const r = resume.data;
  return (
    <>
      <div className="entete-page"><div><h1>Cotisations</h1><p>Encaissement et suivi des cotisations annuelles.</p></div></div>

      <Carte titre="Enregistrer une cotisation" sous="Le compte du membre est activé dès que le paiement est validé.">
        <form onSubmit={valider}>
          <div className="grille2">
            <Champ label="Membre *"><MembrePicker onChoisir={choisir} /></Champ>
            <Champ label="Montant (Ar) *"><input type="number" min="1" required value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value })} /></Champ>
            <Champ label="Mode de paiement *"><select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}>{['MVola', 'Espèces', 'Virement'].map((m) => <option key={m}>{m}</option>)}</select></Champ>
            <Champ label={`Référence de transaction ${f.mode === 'MVola' ? '*' : ''}`}><input value={f.ref_transaction} required={f.mode === 'MVola'} onChange={(e) => setF({ ...f, ref_transaction: e.target.value })} /></Champ>
            <Champ label="Statut *"><select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{['Validé', 'En attente'].map((m) => <option key={m}>{m}</option>)}</select></Champ>
          </div>
          <div className="modale-pied"><button className="btn primaire">Valider la transaction</button></div>
        </form>
      </Carte>

      <div className="stats" style={{ marginTop: 18 }}>
        <StatCard label="Reçu ce mois" icone="coins" valeur={ar(r?.recu_mois)} />
        <StatCard label="Cotisations payées" icone="check" valeur={r?.payees ?? 0} />
        <StatCard label="En attente" icone="clock" valeur={r?.en_attente ?? 0} />
      </div>

      <Carte titre="Historique des transactions">
        <div className="barre-outils">
          <div className="recherche"><input placeholder="Référence, nom, n° adhésion…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
          <select className="filtre" value={filtre} onChange={(e) => { setFiltre(e.target.value); setPage(1); }}>
            <option value="">Tous les statuts</option>{['Validé', 'En attente', 'Rejeté'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        {liste.loading && <Chargement />}
        {liste.data && (liste.data.items.length === 0 ? <Vide>Aucune transaction pour le moment.</Vide> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Référence</th><th>Membre</th><th>Type</th><th>Mode</th><th>Montant</th><th>Date</th><th>Statut</th><th /></tr></thead>
              <tbody>
                {liste.data.items.map((t) => (
                  <tr key={t.id_pay}>
                    <td><b>{t.ref_transaction || '—'}</b></td>
                    <td>{t.prenom} {t.nom}<br /><span className="aide">{t.num_adhesion}</span></td>
                    <td>{t.type}</td><td>{t.mode}</td><td>{ar(t.montant)}</td><td>{date(t.date_pay)}</td>
                    <td><Badge>{t.status}</Badge></td>
                    <td className="actions">
                      {t.status === 'En attente' && (<>
                        <button className="btn petit" onClick={() => traiter(t, 'valider')}>Valider</button>
                        <button className="btn petit danger" onClick={() => traiter(t, 'rejeter')}>Rejeter</button>
                      </>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {liste.data && <Pagination page={page} limit={10} total={liste.data.total} onChange={setPage} />}
      </Carte>
    </>
  );
}
