// ============================================================
// hooks/useAction.js — Exécute une action (POST/PUT/DELETE) avec gestion d'erreur
//   const agir = useAction();
//   await agir(() => http.delete('/membres/3'), 'Membre supprimé');
// Affiche une notification verte si OK, rouge avec le message de l'API sinon.
// Retourne le résultat, ou null en cas d'échec.
// ============================================================
import { useToast } from '../components/ui.jsx';
import { messageErreur } from '../api/http.js';

export default function useAction() {
  const toast = useToast();
  return async (fn, messageOk) => {
    try {
      const r = await fn();
      if (messageOk) toast(messageOk);
      return r;
    } catch (e) {
      toast(messageErreur(e), 'erreur');
      return null;
    }
  };
}
