// ============================================================
// modules/VueEnsemble.jsx — Page "Vue d'ensemble" (cartes chiffrées)
// Les cartes viennent de l'API /stats/apercu : AUCUNE valeur écrite en dur.
// Tant que la base est vide, tout affiche 0 ; chaque action (inscription,
// paiement, pointage, lecture...) fait évoluer les chiffres.
// `cartes` = [{ cle, label, icone, to, format }] ; `to` rend la carte cliquable.
// ============================================================
import { Link } from 'react-router-dom';
import useApi from '../hooks/useApi.js';
import { StatCard, Chargement, Carte } from '../components/ui.jsx';
import { ar } from '../utils/format.js';

export default function VueEnsemble({ cartes, titre, sous, enfants }) {
  const { data, loading, error } = useApi('/stats/apercu');
  return (
    <>
      {titre && <div className="entete-page"><div><h1>{titre}</h1><p>{sous}</p></div></div>}
      {loading && <Chargement />}
      {error && <div className="erreur">{error}</div>}
      {data && (
        <div className="stats">
          {cartes.map((c) => {
            const v = data[c.cle];
            const texte = c.format === 'ar' ? ar(v) : c.format === 'pct' ? `${v ?? 0} %` : (v ?? 0);
            return <StatCard key={c.cle} label={c.label} icone={c.icone} to={c.to} valeur={v === null ? '—' : texte} />;
          })}
        </div>
      )}
      {enfants}
    </>
  );
}

/** Petit bloc "Accès rapide" : liste de liens cliquables sous les cartes. */
export function AccesRapide({ liens }) {
  return (
    <Carte titre="Accès rapide" sous="Aller directement à une section">
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {liens.map((l) => <Link key={l.to} to={l.to} className="btn">{l.label}</Link>)}
      </div>
    </Carte>
  );
}
