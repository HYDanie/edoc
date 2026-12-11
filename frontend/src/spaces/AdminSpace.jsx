// ============================================================
// spaces/AdminSpace.jsx — Espace ADMINISTRATEUR
// Menu : Vue d'ensemble | Rapports | Membres | Bibliothèque | Finances | Paramètres
// "Bibliothèque" et "Finances" REGROUPENT les écrans du Bibliothécaire et du
// Gestionnaire sous forme d'onglets cliquables, SANS quitter l'espace Admin.
// ============================================================
import { StatsBiblio, StatsGestion } from '../modules/TableauBord.jsx';
import { Routes, Route } from 'react-router-dom';
import AppShell from '../components/AppShell.jsx';
import { SectionTabs } from '../components/ui.jsx';
import VueEnsemble, { AccesRapide } from '../modules/VueEnsemble.jsx';
import Rapports from '../modules/Rapports.jsx';
import Membres from '../modules/Membres.jsx';
import Parametres from '../modules/Parametres.jsx';
import CatalogueGestion from '../modules/CatalogueGestion.jsx';
import Inventaire from '../modules/Inventaire.jsx';
import LecturesVisites from '../modules/LecturesVisites.jsx';
import Cotisations from '../modules/Cotisations.jsx';
import Inscriptions from '../modules/Inscriptions.jsx';
import Relances from '../modules/Relances.jsx';
import { BIBLIO_CARTES, FINANCE_CARTES } from './cartes.js';

const MENU = [
  { to: '/admin', label: "Vue d'ensemble", icone: 'home', end: true },
  { to: '/admin/rapports', label: 'Rapports', icone: 'chart' },
  { to: '/admin/membres', label: 'Membres', icone: 'users' },
  { to: '/admin/bibliotheque', label: 'Bibliothèque', icone: 'book' },
  { to: '/admin/finances', label: 'Finances', icone: 'card' },
  { to: '/admin/parametres', label: 'Paramètres', icone: 'cog' },
];

const cartesAccueil = [
  { cle: 'membres_actifs', label: 'Membres actifs', icone: 'users', to: '/admin/membres' },
  { cle: 'taux_adhesion', label: "Taux d'adhésion", icone: 'chart', format: 'pct', to: '/admin/rapports?tab=membres' },
  { cle: 'documents', label: 'Documents', icone: 'book', to: '/admin/bibliotheque?tab=catalogue' },
  { cle: 'visites_jour', label: "Visites aujourd'hui", icone: 'user', to: '/admin/rapports?tab=frequentation' },
  { cle: 'lectures_en_cours', label: 'Lectures en cours', icone: 'eye', to: '/admin/bibliotheque?tab=lectures&sous=lectures' },
  { cle: 'reservations_actives', label: 'Réservations actives', icone: 'clock', to: '/admin/bibliotheque?tab=lectures&sous=reservations' },
  { cle: 'inscriptions_attente', label: 'Inscriptions en attente', icone: 'mail', to: '/admin/finances?tab=inscriptions' },
  { cle: 'recettes_mois', label: 'Recettes du mois', icone: 'coins', format: 'ar', to: '/admin/finances?tab=cotisations' },
];

export default function AdminSpace() {
  return (
    <Routes>
      <Route
        element={
          <AppShell
            menu={MENU}
            recherchePath="/admin/bibliotheque?tab=catalogue"
            cloche={{ cle: 'inscriptions_attente', to: '/admin/finances?tab=inscriptions', label: 'Inscriptions en attente' }}
          />
        }
      >
        <Route
          index
          element={
            <VueEnsemble
              titre="Vue d'ensemble"
              sous="Activité globale du centre en temps réel."
              cartes={cartesAccueil}
              enfants={
                <>
                  <StatsBiblio />
                  <StatsGestion />
                  <AccesRapide
                    liens={[
                      { to: '/admin/membres', label: 'Gérer les membres' },
                      { to: '/admin/bibliotheque?tab=lectures&sous=pointage', label: 'Pointage' },
                      { to: '/admin/finances?tab=cotisations', label: 'Encaisser une cotisation' },
                      { to: '/admin/rapports', label: 'Voir les rapports' },
                    ]}
                  />
                </>
              }
            />
          }
        />
        <Route path="rapports" element={<Rapports />} />
        <Route path="membres" element={<Membres />} />
        <Route
          path="bibliotheque"
          element={
            <>
              <div className="entete-page">
                <div>
                  <h1>Bibliothèque</h1>
                  <p>Toutes les fonctions du bibliothécaire.</p>
                </div>
              </div>
              <SectionTabs
                onglets={[
                  {
                    cle: 'apercu',
                    label: "Vue d'ensemble",
                    element: (
                      <VueEnsemble
                        cartes={BIBLIO_CARTES({
                          catalogue: '/admin/bibliotheque?tab=catalogue',
                          inventaire: '/admin/bibliotheque?tab=inventaire',
                          pointage: '/admin/bibliotheque?tab=lectures&sous=pointage',
                          lectures: '/admin/bibliotheque?tab=lectures&sous=lectures',
                          reservations: '/admin/bibliotheque?tab=lectures&sous=reservations',
                        })}
                        enfants={<StatsBiblio />}
                      />
                    ),
                  },
                  { cle: 'catalogue', label: 'Catalogue', element: <CatalogueGestion /> },
                  { cle: 'inventaire', label: 'Inventaire', element: <Inventaire /> },
                  { cle: 'lectures', label: 'Lectures & visites', element: <LecturesVisites /> },
                ]}
              />
            </>
          }
        />
        <Route
          path="finances"
          element={
            <>
              <div className="entete-page">
                <div>
                  <h1>Finances</h1>
                  <p>Toutes les fonctions du gestionnaire.</p>
                </div>
              </div>
              <SectionTabs
                onglets={[
                  {
                    cle: 'apercu',
                    label: "Vue d'ensemble",
                    element: (
                      <VueEnsemble
                        cartes={FINANCE_CARTES({
                          membres: '/admin/membres',
                          cotisations: '/admin/finances?tab=cotisations',
                          inscriptions: '/admin/finances?tab=inscriptions',
                          relances: '/admin/finances?tab=relances',
                        })}
                        enfants={<StatsGestion />}
                      />
                    ),
                  },
                  { cle: 'cotisations', label: 'Cotisations', element: <Cotisations /> },
                  { cle: 'inscriptions', label: 'Inscriptions', element: <Inscriptions /> },
                  { cle: 'relances', label: 'Relances & rappels', element: <Relances /> },
                ]}
              />
            </>
          }
        />
        <Route path="parametres" element={<Parametres />} />
      </Route>
    </Routes>
  );
}