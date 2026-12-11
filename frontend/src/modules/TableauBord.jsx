// ============================================================
// modules/TableauBord.jsx — Graphiques des pages "Vue d'ensemble"
//   StatsBiblio  : visites 7 jours, état des exemplaires, livres les plus lus, réservations qui expirent
//   StatsGestion : recettes par mois, membres par statut, cotisations qui expirent dans 30 jours
//   StatsAdmin   : fréquentation (14 j) + recettes (6 mois)
//   StatsMembre  : mes visites / lectures par mois + rappel de ma cotisation
// Les données viennent de /api/tableau/* et se rafraîchissent toutes les 30 secondes.
// Aucune valeur fictive : sans activité, on affiche "Aucune donnée pour le moment".
// ============================================================
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend } from 'recharts';
import useApi from '../hooks/useApi.js';
import { Carte, Badge, Vide, Chargement } from '../components/ui.jsx';
import { ar, date } from '../utils/format.js';

const COULEURS = { membres: '#5b11ee', visiteurs: '#0671b6', total: '#5b11ee', montant: '#0405bf', nombre: '#0671b6', visites: '#5b11ee', lectures: '#0671b6' };

/** useApi + rafraîchissement automatique (30 s). */
function useAutoApi(url) {
  const r = useApi(url);
  useEffect(() => {
    const id = setInterval(r.reload, 30000);
    return () => clearInterval(id);
  }, [r.reload]);
  return r;
}

/** Graphique en barres. Affiche un message si toutes les valeurs sont à 0. */
function Barres({ donnees, x = 'label', series, hauteur = 240 }) {
  const vide = !donnees || donnees.length === 0 || donnees.every((d) => series.every((s) => !d[s.cle]));
  if (vide) return <Vide>Aucune donnée pour le moment.</Vide>;
  return (
    <div style={{ width: '100%', height: hauteur }}>
      <ResponsiveContainer>
        <BarChart data={donnees}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey={x} fontSize={12} /><YAxis allowDecimals={false} fontSize={12} /><Tooltip />
          {series.length > 1 && <Legend />}
          {series.map((s) => (
            <Bar key={s.cle} dataKey={s.cle} name={s.nom} fill={COULEURS[s.cle] || '#5b11ee'} radius={[6, 6, 0, 0]} stackId={s.empile ? 'a' : undefined} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const deux = { gridTemplateColumns: '1fr 1fr' }; // 2 colonnes égales (la classe .cols2 fait 1.6fr/1fr par défaut)

function Etat({ r }) {
  if (r.loading && !r.data) return <Chargement />;
  if (r.error) return <div className="erreur">{r.error}</div>;
  return null;
}

// ---------------------------------------------------------------- BIBLIOTHÉCAIRE
export function StatsBiblio({ lienReservations = '/biblio/lectures?sous=reservations' }) {
  const r = useAutoApi('/tableau/biblio');
  const d = r.data;
  return (
    <>
      <Etat r={r} />
      {d && (
        <>
          <div className="cols2" style={deux}>
            <Carte titre="Visites des 7 derniers jours" sous="Membres et visiteurs au pointage.">
              <Barres donnees={d.visites} series={[{ cle: 'membres', nom: 'Membres', empile: true }, { cle: 'visiteurs', nom: 'Visiteurs', empile: true }]} />
            </Carte>
            <Carte titre="État des exemplaires">
              <Barres donnees={d.exemplaires} series={[{ cle: 'nombre', nom: 'Exemplaires' }]} />
            </Carte>
          </div>
          <div className="cols2" style={{ ...deux, marginTop: 18 }}>
            <Carte titre="Documents les plus lus">
              {d.plus_lus.length === 0 ? <Vide>Aucune lecture enregistrée.</Vide> : (
                <ul className="liste-simple">
                  {d.plus_lus.map((l, i) => <li key={i}><span><b>{i + 1}. {l.titre}</b><br /><span className="aide">{l.auteur}</span></span><Badge type="info">{l.nb_lectures} lecture(s)</Badge></li>)}
                </ul>
              )}
            </Carte>
            <Carte titre="Réservations qui expirent bientôt" droite={<Link className="btn petit" to={lienReservations}>Voir tout</Link>}>
              {d.reservations.length === 0 ? <Vide>Aucune réservation n'expire bientôt.</Vide> : (
                <ul className="liste-simple">
                  {d.reservations.map((x) => (
                    <li key={x.id_res}>
                      <span><b>{x.titre}</b><br /><span className="aide">{x.prenom} {x.nom} · expire le {date(x.date_expiration)}</span></span>
                      <Badge type={x.jours <= 0 ? 'danger' : 'warn'}>{x.jours <= 0 ? "Aujourd'hui" : 'Demain'}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Carte>
          </div>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- GESTIONNAIRE
export function StatsGestion({ lienRelances = '/gestion/relances' }) {
  const r = useAutoApi('/tableau/gestion');
  const d = r.data;
  return (
    <>
      <Etat r={r} />
      {d && (
        <>
          <Carte titre="Recettes par mois" sous="Cotisations validées sur 12 mois (en Ariary).">
            <Barres donnees={d.recettes} series={[{ cle: 'montant', nom: 'Recettes (Ar)' }]} />
          </Carte>
          <div className="cols2" style={{ ...deux, marginTop: 18 }}>
            <Carte titre="Membres par statut">
              <Barres donnees={d.statuts} series={[{ cle: 'nombre', nom: 'Membres' }]} />
            </Carte>
            <Carte titre={`Cotisations qui expirent dans 30 jours (${d.expirant_30j.nombre})`}
              droite={<Link className="btn petit" to={lienRelances}>Relances</Link>}>
              {d.expirant_30j.liste.length === 0 ? <Vide>Aucune cotisation n'expire dans les 30 jours.</Vide> : (
                <ul className="liste-simple">
                  {d.expirant_30j.liste.map((m) => (
                    <li key={m.id_membre}>
                      <span><b>{m.prenom} {m.nom}</b><br /><span className="aide">fin le {date(m.date_fin_cotisation)}</span></span>
                      <Badge type={m.jours_restants <= 7 ? 'danger' : 'warn'}>{m.jours_restants} j</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Carte>
          </div>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- ADMINISTRATEUR
export function StatsAdmin() {
  const r = useAutoApi('/tableau/admin');
  const d = r.data;
  return (
    <>
      <Etat r={r} />
      {d && (
        <div className="cols2" style={{ ...deux, marginBottom: 18 }}>
          <Carte titre="Fréquentation (14 jours)" droite={<Link className="btn petit" to="/admin/rapports?tab=frequentation">Détails</Link>}>
            <Barres donnees={d.frequentation} series={[{ cle: 'membres', nom: 'Membres', empile: true }, { cle: 'visiteurs', nom: 'Visiteurs', empile: true }]} />
          </Carte>
          <Carte titre="Recettes (6 mois)" droite={<Link className="btn petit" to="/admin/rapports?tab=finances">Détails</Link>}>
            <Barres donnees={d.recettes} series={[{ cle: 'montant', nom: 'Recettes (Ar)' }]} />
          </Carte>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------- MEMBRE
export function StatsMembre() {
  const r = useAutoApi('/tableau/membre');
  const d = r.data;
  const c = d?.cotisation;
  const j = c?.jours_restants;
  return (
    <>
      <Etat r={r} />
      {d && (
        <>
          {/* Rappel de fin de cotisation */}
          {j === null || j === undefined ? (
            <div className="erreur">Aucune cotisation validée pour le moment. <Link to="/membre/cotisation">Régler ma cotisation</Link></div>
          ) : j < 0 ? (
            <div className="erreur">Votre cotisation a expiré depuis {-j} jour(s). <Link to="/membre/cotisation">Renouveler</Link></div>
          ) : j <= 30 ? (
            <div className="erreur" style={{ background: '#fdf1d9', color: '#d98a04' }}>
              Votre cotisation se termine le {date(c.date_fin_cotisation)} (dans {j} jour(s)). <Link to="/membre/cotisation">Renouveler</Link>
            </div>
          ) : null}
          <Carte titre="Mon activité sur 6 mois" sous="Mes visites au centre et mes lectures sur place.">
            <Barres donnees={d.mois} series={[{ cle: 'visites', nom: 'Visites' }, { cle: 'lectures', nom: 'Lectures' }]} />
          </Carte>
        </>
      )}
    </>
  );
}
