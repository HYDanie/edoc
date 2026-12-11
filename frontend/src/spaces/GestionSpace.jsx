// ============================================================
// spaces/GestionSpace.jsx — Espace GESTIONNAIRE
// Menu : Vue d'ensemble | Membres | Cotisations | Inscriptions | Relances & rappels
// ============================================================
import { StatsGestion } from '../modules/TableauBord.jsx';
import { Routes, Route } from 'react-router-dom';
import AppShell from '../components/AppShell.jsx';
import VueEnsemble from '../modules/VueEnsemble.jsx';
import Membres from '../modules/Membres.jsx';
import Cotisations from '../modules/Cotisations.jsx';
import Inscriptions from '../modules/Inscriptions.jsx';
import Relances from '../modules/Relances.jsx';
import { FINANCE_CARTES } from './cartes.js';

const MENU = [
  { to: '/gestion', label: "Vue d'ensemble", icone: 'home', end: true },
  { to: '/gestion/membres', label: 'Membres', icone: 'users' },
  { to: '/gestion/cotisations', label: 'Cotisations', icone: 'card' },
  { to: '/gestion/inscriptions', label: 'Inscriptions', icone: 'mail' },
  { to: '/gestion/relances', label: 'Relances & rappels', icone: 'bell' },
];

export default function GestionSpace() {
  const cartes = FINANCE_CARTES({
    membres: '/gestion/membres',
    cotisations: '/gestion/cotisations',
    inscriptions: '/gestion/inscriptions',
    relances: '/gestion/relances',
  });

  return (
    <Routes>
      <Route
        element={
          <AppShell
            menu={MENU}
            recherchePath="/gestion/membres"
            cloche={{
              cle: 'inscriptions_attente',
              to: '/gestion/inscriptions',
              label: 'Inscriptions en attente',
            }}
          />
        }
      >
        <Route
          index
          element={
            <VueEnsemble
              titre="Vue d'ensemble"
              sous="Membres et cotisations."
              cartes={cartes}
              enfants={<StatsGestion />}
            />
          }
        />
        <Route path="membres" element={<Membres />} />
        <Route path="cotisations" element={<Cotisations />} />
        <Route path="inscriptions" element={<Inscriptions />} />
        <Route path="relances" element={<Relances />} />
      </Route>
    </Routes>
  );
}