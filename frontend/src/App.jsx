// ============================================================
// App.jsx — Carte des routes (URL -> page)
//   /                 espace PUBLIC (Accueil, catalogue, devenir-membre, a-propos)
//   /connexion        page de connexion
//   /admin/*          Administrateur   /biblio/*   Bibliothécaire
//   /gestion/*        Gestionnaire     /membre/*   Membre
// ProtectedRoute bloque l'accès si l'utilisateur n'est pas connecté ou n'a pas le bon rôle.
// ============================================================
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import Login from './pages/Login.jsx';
import { PublicLayout, Accueil, CataloguePublic, DevenirMembre, APropos } from './pages/Public.jsx';
import AdminSpace from './spaces/AdminSpace.jsx';
import BiblioSpace from './spaces/BiblioSpace.jsx';
import GestionSpace from './spaces/GestionSpace.jsx';
import MembreSpace from './spaces/MembreSpace.jsx';

/** Laisse passer uniquement le rôle demandé ; sinon redirige. */
function ProtectedRoute({ role, children }) {
  const { user, cheminAccueil } = useAuth();
  if (!user) return <Navigate to="/connexion" replace />;
  if (user.role !== role) return <Navigate to={cheminAccueil()} replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Accueil />} />
        <Route path="catalogue" element={<CataloguePublic />} />
        <Route path="devenir-membre" element={<DevenirMembre />} />
        <Route path="a-propos" element={<APropos />} />
      </Route>
      <Route path="/connexion" element={<Login />} />
      <Route path="/admin/*" element={<ProtectedRoute role="Administrateur"><AdminSpace /></ProtectedRoute>} />
      <Route path="/biblio/*" element={<ProtectedRoute role="Bibliothécaire"><BiblioSpace /></ProtectedRoute>} />
      <Route path="/gestion/*" element={<ProtectedRoute role="Gestionnaire"><GestionSpace /></ProtectedRoute>} />
      <Route path="/membre/*" element={<ProtectedRoute role="Membre"><MembreSpace /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
