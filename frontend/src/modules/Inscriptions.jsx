// ============================================================
// modules/Inscriptions.jsx — Demandes d'adhésion EN LIGNE à vérifier
// Le Gestionnaire compare la référence MVola, consulte le justificatif puis
// valide (le compte du membre devient "Actif") ou rejette.
// ============================================================
import http from '../api/http.js';
import useApi from '../hooks/useApi.js';
import useAction from '../hooks/useAction.js';
import { Carte, Vide, Chargement } from '../components/ui.jsx';
import { ar, date } from '../utils/format.js';

export default function Inscriptions() {
  const { data, loading, error, reload } = useApi('/transactions/inscriptions/liste');
  const agir = useAction();

  const voirJustificatif = async (id) => {
    try {
      const r = await http.get(`/membres/${id}/justificatif`, { responseType: 'blob' });
      window.open(URL.createObjectURL(r.data), '_blank');
    } catch { alert('Aucun justificatif pour ce membre (inscription faite au guichet).'); }
  };
  const traiter = async (t, action) => {
    if (await agir(() => http.put(`/transactions/${t.id_pay}/${action}`), action === 'valider' ? 'Inscription validée : compte activé' : 'Inscription rejetée')) reload();
  };

  return (
    <>
      <div className="entete-page"><div><h1>Inscriptions</h1><p>Demandes d'adhésion en attente de vérification du paiement.</p></div></div>
      <Carte>
        {loading && <Chargement />}
        {error && <div className="erreur">{error}</div>}
        {data && (data.length === 0 ? <Vide>Aucune demande en attente.</Vide> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Candidat</th><th>Type</th><th>Réf. {data[0]?.mode}</th><th>Montant attendu</th><th /></tr></thead>
              <tbody>
                {data.map((t) => (
                  <tr key={t.id_pay}>
                    <td>{date(t.date_pay)}</td>
                    <td><b>{t.prenom} {t.nom}</b><br /><span className="aide">{t.email} · {t.tel || ''}</span></td>
                    <td>{t.type_membre}</td>
                    <td><b>{t.ref_transaction}</b></td>
                    <td>{ar(t.montant)}</td>
                    <td className="actions">
                      <button className="btn petit" onClick={() => voirJustificatif(t.id_membre)}>Justificatif</button>
                      <button className="btn petit" onClick={() => traiter(t, 'valider')}>Valider</button>
                      <button className="btn petit danger" onClick={() => traiter(t, 'rejeter')}>Rejeter</button>
                    </td>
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
