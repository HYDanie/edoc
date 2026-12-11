// ============================================================
// spaces/MembreSpace.jsx — Espace MEMBRE
// Menu : Mon espace | Ma carte | Mes lectures | Mon historique | Cotisation | Catalogue
// Toutes les données viennent de /api/moi/* (uniquement celles du membre connecté).
// ============================================================
import { StatsMembre } from '../modules/TableauBord.jsx';
import { useState } from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import http from '../api/http.js';
import AppShell from '../components/AppShell.jsx';
import useApi from '../hooks/useApi.js';
import useAction from '../hooks/useAction.js';
import { Carte, Badge, Champ, Vide, Chargement, StatCard, SectionTabs, Icon } from '../components/ui.jsx';
import { CarteAdherent } from '../modules/Membres.jsx';
import CatalogueExplorer from '../modules/CatalogueExplorer.jsx';
import { MonCompte } from '../modules/Parametres.jsx';
import { ar, date, heure } from '../utils/format.js';

const MENU = [
  { to: '/membre', label: 'Mon espace', icone: 'home', end: true },
  { to: '/membre/carte', label: 'Ma carte', icone: 'qr' },
  { to: '/membre/lectures', label: 'Mes lectures', icone: 'book' },
  { to: '/membre/historique', label: 'Mon historique', icone: 'clock' },
  { to: '/membre/cotisation', label: 'Cotisation', icone: 'card' },
  { to: '/membre/catalogue', label: 'Catalogue', icone: 'search' },
];

export default function MembreSpace() {
  return (
    <Routes>
      <Route element={<AppShell menu={MENU} recherchePath="/membre/catalogue" />}>
        <Route index element={<MonEspace />} />
        <Route path="carte" element={<MaCarte />} />
        <Route path="lectures" element={<MesLectures />} />
        <Route path="historique" element={<Historique />} />
        <Route path="cotisation" element={<Cotisation />} />
        <Route path="catalogue" element={<><div className="entete-page"><div><h1>Catalogue</h1><p>Recherchez et réservez un document à consulter sur place.</p></div></div><CatalogueExplorer reservable /></>} />
      </Route>
    </Routes>
  );
}

/** Bandeau d'alerte si le compte n'est pas actif. */
const Alerte = ({ p }) => p.status_compte === 'Actif' ? null : (
  <div className="erreur">Votre compte est <b>{p.status_compte.toLowerCase()}</b>. <Link to="/membre/cotisation">Régler ma cotisation</Link> pour accéder à toutes les fonctions.</div>
);

function MonEspace() {
  const { data: p, loading } = useApi('/moi/profil');
  if (loading || !p) return <Chargement />;
  return (
    <>
      <div className="entete-page"><div><h1>Bonjour, {p.prenom}</h1><p>N° d'adhésion {p.num_adhesion} · {p.type_membre}</p></div><Badge>{p.status_compte}</Badge></div>
      <Alerte p={p} />
      <div className="stats">
        <StatCard label="Mes visites" icone="users" valeur={p.nb_visites} to="/membre/historique" />
        <StatCard label="Mes lectures" icone="book" valeur={p.nb_lectures} to="/membre/lectures" />
        <StatCard label="Réservations actives" icone="clock" valeur={p.reservations_actives} to="/membre/lectures?tab=reservations" />
        <StatCard label="Fin de cotisation" icone="card" valeur={date(p.date_fin_cotisation)} to="/membre/cotisation" />
      </div>
      <Carte titre="Mes informations">
        <ul className="liste-simple">
          <li><span>Nom</span><b>{p.prenom} {p.nom}</b></li><li><span>E-mail</span><b>{p.email || '—'}</b></li>
          <li><span>Téléphone</span><b>{p.tel || '—'}</b></li><li><span>Adresse</span><b>{p.adresse || '—'}</b></li>
        </ul>
      </Carte>
      <MonCompte />
      <StatsMembre />
    </>
  );
}

function MaCarte() {
  const { data: p } = useApi('/moi/profil');
  return (
    <>
      <div className="entete-page"><div><h1>Ma carte</h1><p>Présentez ce QR code à l'entrée du centre.</p></div><button className="btn primaire" onClick={() => window.print()}>Imprimer</button></div>
      {p && <Alerte p={p} />}
      <CarteAdherent url="/moi/carte" integree />
    </>
  );
}

function MesLectures() {
  return (
    <>
      <div className="entete-page"><div><h1>Mes lectures</h1><p>Documents consultés sur place et réservations.</p></div></div>
      <SectionTabs onglets={[{ cle: 'lectures', label: 'Lectures', element: <ListeLectures /> }, { cle: 'reservations', label: 'Réservations', element: <ListeReservations /> }]} />
    </>
  );
}
function ListeLectures() {
  const { data, loading } = useApi('/moi/lectures');
  if (loading) return <Chargement />;
  return <Carte>{!data?.length ? <Vide>Vous n'avez encore consulté aucun document.</Vide> : (
    <ul className="liste-simple">{data.map((l) => <li key={l.id_lect}><span><b>{l.titre}</b><br /><span className="aide">{l.auteur} · {date(l.date_lecture)} · {heure(l.heure_entree)} → {heure(l.heure_sortie)}</span></span><Badge>{l.status}</Badge></li>)}</ul>
  )}</Carte>;
}
function ListeReservations() {
  const { data, loading, reload } = useApi('/moi/reservations');
  const agir = useAction();
  const annuler = async (r) => { if (await agir(() => http.put(`/moi/reservations/${r.id_res}/annuler`), 'Réservation annulée')) reload(); };
  if (loading) return <Chargement />;
  return <Carte>{!data?.length ? <Vide>Aucune réservation. Réservez depuis le catalogue.</Vide> : (
    <ul className="liste-simple">{data.map((r) => <li key={r.id_res}><span><b>{r.titre}</b><br /><span className="aide">Expire le {date(r.date_expiration)}</span></span><span className="actions"><Badge>{r.status}</Badge>{r.status === 'Active' && <button className="btn petit danger" onClick={() => annuler(r)}>Annuler</button>}</span></li>)}</ul>
  )}</Carte>;
}

function Historique() {
  const { data, loading } = useApi('/moi/historique');
  return (
    <>
      <div className="entete-page"><div><h1>Mon historique</h1><p>Vos visites et lectures récentes.</p></div></div>
      <Carte>
        {loading && <Chargement />}
        {data && (data.length === 0 ? <Vide>Aucune activité pour le moment.</Vide> : (
          <ul className="liste-simple chronologie">
            {data.map((h, i) => (
              <li key={i}><span className="aide" style={{ width: 80 }}>{date(h.date)}</span><span className="picto"><Icon nom={h.type === 'visite' ? 'qr' : 'book'} /></span>
                <span><b>{h.libelle}</b><br /><span className="aide">{h.detail || ''} · {heure(h.heure_entree)}{h.heure_sortie ? ` → ${heure(h.heure_sortie)}` : ''}</span></span></li>
            ))}
          </ul>
        ))}
      </Carte>
    </>
  );
}

function Cotisation() {
  const { data: p, reload: rp } = useApi('/moi/profil');
  const tx = useApi('/moi/transactions');
  const [ref, setRef] = useState('');
  const agir = useAction();
  const payer = async (e) => {
    e.preventDefault();
    if (await agir(() => http.post('/moi/cotisation', { ref_transaction: ref }), 'Référence envoyée : en attente de vérification')) { setRef(''); tx.reload(); rp(); }
  };
  if (!p) return <Chargement />;
  return (
    <>
      <div className="entete-page"><div><h1>Cotisation</h1><p>Cotisation annuelle · {p.type_membre}</p></div><Badge>{p.status_compte}</Badge></div>
      <div className="stats">
        <StatCard label="Montant annuel" icone="coins" valeur={ar(p.tarif)} />
        <StatCard label="Valable jusqu'au" icone="clock" valeur={date(p.date_fin_cotisation)} />
        <StatCard label="Jours restants" icone="card" valeur={p.jours_restants ?? 0} />
      </div>
      <Carte titre="Payer / renouveler par MVola" sous={`Envoyez ${ar(p.tarif)} par MVola au numéro du CEDII, puis saisissez la référence reçue par SMS.`}>
        <form onSubmit={payer} style={{ maxWidth: 420 }}>
          <Champ label="Référence MVola *"><input required value={ref} onChange={(e) => setRef(e.target.value)} /></Champ>
          <button className="btn primaire">Envoyer pour vérification</button>
        </form>
      </Carte>
      <Carte titre="Mes paiements">
        {!tx.data?.length ? <Vide>Aucun paiement enregistré.</Vide> : (
          <ul className="liste-simple">{tx.data.map((t) => <li key={t.id_pay}><span>{date(t.date_pay)} · {t.mode} · <b>{ar(t.montant)}</b><br /><span className="aide">Réf. {t.ref_transaction || '—'}</span></span><Badge>{t.status}</Badge></li>)}</ul>
        )}
      </Carte>
    </>
  );
}
