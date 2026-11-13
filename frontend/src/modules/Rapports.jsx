// ============================================================
// modules/Rapports.jsx — Rapports et analyses (Administrateur)
// 4 onglets cliquables : Fréquentation | Documents | Membres | Finances.
// Chaque rapport peut être exporté en CSV (bouton "Exporter le rapport").
// Aucune donnée fictive : sans activité, les graphiques affichent "aucune donnée".
// ============================================================
import { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend } from 'recharts';
import useApi from '../hooks/useApi.js';
import { Carte, Vide, Chargement, SectionTabs, StatCard } from '../components/ui.jsx';
import { ar, exporterCsv } from '../utils/format.js';

const COULEURS = { membres: '#5b11ee', visiteurs: '#0671b6', montant: '#0405bf' };

export default function Rapports() {
  return (
    <>
      <div className="entete-page"><div><h1>Rapports et analyses</h1><p>Fréquentation, fonds documentaire, membres et finances.</p></div></div>
      <SectionTabs onglets={[
        { cle: 'frequentation', label: 'Fréquentation', element: <Frequentation /> },
        { cle: 'documents', label: 'Documents', element: <RapportDocuments /> },
        { cle: 'membres', label: 'Membres', element: <RapportMembres /> },
        { cle: 'finances', label: 'Finances', element: <RapportFinances /> },
      ]} />
    </>
  );
}

/** Graphique en barres générique. */
function Graphique({ donnees, x, series }) {
  if (!donnees || donnees.length === 0) return <Vide>Aucune donnée à afficher pour le moment.</Vide>;
  return (
    <div style={{ width: '100%', height: 300 }}>
      <ResponsiveContainer>
        <BarChart data={donnees}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey={x} /><YAxis allowDecimals={false} /><Tooltip /><Legend />
          {series.map((s) => <Bar key={s.cle} dataKey={s.cle} name={s.nom} fill={COULEURS[s.cle] || '#5b11ee'} radius={[6, 6, 0, 0]} stackId={s.empile ? 'a' : undefined} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const BoutonExport = ({ nom, colonnes, lignes }) => (
  <button className="btn" disabled={!lignes?.length} onClick={() => exporterCsv(nom, colonnes, lignes)}>Exporter le rapport</button>
);

function Frequentation() {
  const [periode, setPeriode] = useState('mois');
  const { data, loading } = useApi('/stats/frequentation', { periode });
  return (
    <Carte titre="Fréquentation du centre" sous="Membres et visiteurs enregistrés au pointage."
      droite={<div className="actions">
        <select className="filtre" value={periode} onChange={(e) => setPeriode(e.target.value)}>
          <option value="jour">30 derniers jours</option><option value="mois">12 derniers mois</option><option value="annee">5 dernières années</option>
        </select>
        <BoutonExport nom={`frequentation-${periode}.csv`} colonnes={[{ cle: 'label', label: 'Période' }, { cle: 'membres', label: 'Membres' }, { cle: 'visiteurs', label: 'Visiteurs' }, { cle: 'total', label: 'Total' }]} lignes={data?.serie} />
      </div>}>
      {loading && <Chargement />}
      {data && (<>
        <div className="stats"><StatCard label="Total sur la période" icone="users" valeur={data.total} /></div>
        <Graphique donnees={data.serie} x="label" series={[{ cle: 'membres', nom: 'Membres', empile: true }, { cle: 'visiteurs', nom: 'Visiteurs', empile: true }]} />
      </>)}
    </Carte>
  );
}

function Classement({ titre, lignes, colonnes, vide }) {
  return (
    <Carte titre={titre}>
      {!lignes || lignes.length === 0 ? <Vide>{vide}</Vide> : (
        <div className="table-wrap"><table>
          <thead><tr><th>#</th>{colonnes.map((c) => <th key={c.cle}>{c.label}</th>)}</tr></thead>
          <tbody>{lignes.map((l, i) => <tr key={i}><td>{i + 1}</td>{colonnes.map((c) => <td key={c.cle}>{l[c.cle]}</td>)}</tr>)}</tbody>
        </table></div>
      )}
    </Carte>
  );
}

function RapportDocuments() {
  const { data, loading } = useApi('/stats/documents');
  if (loading || !data) return <Chargement />;
  return (
    <>
      <div className="actions" style={{ marginBottom: 14 }}><BoutonExport nom="documents-les-plus-lus.csv" colonnes={[{ cle: 'titre', label: 'Titre' }, { cle: 'auteur', label: 'Auteur' }, { cle: 'nb_lectures', label: 'Lectures' }]} lignes={data.plus_lus} /></div>
      <Classement titre="Documents les plus lus" lignes={data.plus_lus} vide="Aucune lecture enregistrée." colonnes={[{ cle: 'titre', label: 'Titre' }, { cle: 'auteur', label: 'Auteur' }, { cle: 'nb_lectures', label: 'Lectures' }]} />
      <Carte titre="Documents par catégorie"><Graphique donnees={data.par_categorie.filter((c) => c.nb_documents > 0)} x="libelle" series={[{ cle: 'nb_documents', nom: 'Documents' }]} /></Carte>
      <Carte titre="État des exemplaires"><Graphique donnees={data.etat_exemplaires} x="etat" series={[{ cle: 'nombre', nom: 'Exemplaires' }]} /></Carte>
    </>
  );
}

function RapportMembres() {
  const { data, loading } = useApi('/stats/membres');
  if (loading || !data) return <Chargement />;
  return (
    <>
      <div className="actions" style={{ marginBottom: 14 }}><BoutonExport nom="membres-les-plus-actifs.csv" colonnes={[{ cle: 'num_adhesion', label: 'N° adhésion' }, { cle: 'nom', label: 'Nom' }, { cle: 'prenom', label: 'Prénom' }, { cle: 'nb_visites', label: 'Visites' }, { cle: 'nb_lectures', label: 'Lectures' }]} lignes={data.plus_actifs} /></div>
      <Classement titre="Membres les plus actifs" lignes={data.plus_actifs.map((m) => ({ ...m, nom_complet: `${m.prenom} ${m.nom}` }))} vide="Aucune activité enregistrée."
        colonnes={[{ cle: 'nom_complet', label: 'Membre' }, { cle: 'num_adhesion', label: 'N° adhésion' }, { cle: 'nb_visites', label: 'Visites' }, { cle: 'nb_lectures', label: 'Lectures' }]} />
      <div className="cols2" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <Carte titre="Par type de membre"><Graphique donnees={data.par_type} x="libelle" series={[{ cle: 'nombre', nom: 'Membres' }]} /></Carte>
        <Carte titre="Par statut de compte"><Graphique donnees={data.par_statut} x="libelle" series={[{ cle: 'nombre', nom: 'Membres' }]} /></Carte>
      </div>
    </>
  );
}

/** Rapport financier : réutilisable aussi côté Gestionnaire. */
export function RapportFinances() {
  const { data, loading } = useApi('/stats/finances');
  if (loading || !data) return <Chargement />;
  return (
    <>
      <div className="stats"><StatCard label="Total des cotisations validées" icone="coins" valeur={ar(data.total)} /></div>
      <Carte titre="Recettes par mois" droite={<BoutonExport nom="recettes-par-mois.csv" colonnes={[{ cle: 'label', label: 'Mois' }, { cle: 'montant', label: 'Montant (Ar)' }, { cle: 'nombre', label: 'Nombre' }]} lignes={data.par_mois} />}>
        <Graphique donnees={data.par_mois} x="label" series={[{ cle: 'montant', nom: 'Recettes (Ar)' }]} />
      </Carte>
      <div className="cols2" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <Carte titre="Par type de membre"><Graphique donnees={data.par_type} x="libelle" series={[{ cle: 'montant', nom: 'Ar' }]} /></Carte>
        <Carte titre="Par mode de paiement"><Graphique donnees={data.par_mode} x="libelle" series={[{ cle: 'montant', nom: 'Ar' }]} /></Carte>
      </div>
    </>
  );
}
