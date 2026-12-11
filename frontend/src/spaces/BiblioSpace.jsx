// ============================================================
// spaces/BiblioSpace.jsx — Espace BIBLIOTHÉCAIRE
// Menu : Vue d'ensemble | Catalogue | Inventaire | Lectures & visites (ajout)
// ============================================================
import { StatsBiblio } from '../modules/TableauBord.jsx' ;
import { Routes, Route } from 'react-router-dom';
import AppShell from '../components/AppShell.jsx';
import VueEnsemble from '../modules/VueEnsemble.jsx';
import CatalogueGestion from '../modules/CatalogueGestion.jsx';
import Inventaire from '../modules/Inventaire.jsx';
import LecturesVisites from '../modules/LecturesVisites.jsx';
import { BIBLIO_CARTES } from './cartes.js';

const MENU = [
  { to: '/biblio', label: "Vue d'ensemble", icone: 'home', end: true },
  { to: '/biblio/catalogue', label: 'Catalogue', icone: 'book' },
  { to: '/biblio/inventaire', label: 'Inventaire', icone: 'box' },
  { to: '/biblio/lectures', label: 'Lectures & visites', icone: 'eye' },
];

export default function BiblioSpace() {
  return (
    <Routes>
      <Route element={<AppShell menu={MENU} recherchePath="/biblio/catalogue" cloche={{ cle: 'reservations_actives', to: '/biblio/lectures?sous=reservations', label: 'Réservations actives' }} />}>
        <Route index element={<VueEnsemble titre="Vue d'ensemble" sous="Le centre aujourd'hui." cartes={BIBLIO_CARTES({ catalogue: '/biblio/catalogue', inventaire: '/biblio/inventaire', pointage: '/biblio/lectures?sous=pointage', lectures: '/biblio/lectures?sous=lectures', reservations: '/biblio/lectures?sous=reservations' })} enfants={<StatsBiblio />} />} />
        <Route path="catalogue" element={<CatalogueGestion />} />
        <Route path="inventaire" element={<Inventaire />} />
        <Route path="lectures" element={<LecturesVisites />} />
      </Route>
    </Routes>
  );
}
