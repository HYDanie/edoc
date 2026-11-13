// ============================================================
// hooks/useApi.js — Charge des données depuis l'API
//   const { data, loading, error, reload } = useApi('/membres', { q: 'rabe' });
// Se recharge automatiquement quand l'URL ou les paramètres changent,
// et `reload()` permet de rafraîchir après une action (ajout, suppression...).
// ============================================================
import { useState, useEffect, useCallback } from 'react';
import http, { messageErreur } from '../api/http.js';

export default function useApi(url, params = {}, actif = true) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(actif);
  const [error, setError] = useState(null);
  const cle = JSON.stringify(params); // clé stable pour détecter un changement de paramètres

  const charger = useCallback(async () => {
    if (!actif) return;
    setLoading(true);
    setError(null);
    try {
      const r = await http.get(url, { params: JSON.parse(cle) });
      setData(r.data);
    } catch (e) {
      setError(messageErreur(e));
    } finally {
      setLoading(false);
    }
  }, [url, cle, actif]);

  useEffect(() => { charger(); }, [charger]);

  return { data, loading, error, reload: charger };
}
