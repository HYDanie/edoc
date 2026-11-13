// ============================================================
// utils/format.js — Mise en forme des montants, dates, heures
// ============================================================

/** 12500 -> "12 500 Ar" */
export const ar = (n) => `${Number(n || 0).toLocaleString('fr-FR')} Ar`;

/** "2026-11-01T00:00:00.000Z" -> "01/11/2026" */
export const date = (d) => {
  if (!d) return '—';
  const x = new Date(d);
  return isNaN(x) ? '—' : x.toLocaleDateString('fr-FR');
};

/** "14:35:12" -> "14:35" */
export const heure = (h) => (h ? String(h).slice(0, 5) : '—');

/** Initiales pour l'avatar : "Rabe Jean" -> "RJ" */
export const initiales = (nom = '') =>
  nom.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('') || 'U';

/** Convertit une liste d'objets en fichier CSV téléchargeable (export des rapports). */
export function exporterCsv(nomFichier, colonnes, lignes) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const contenu = [colonnes.map((c) => esc(c.label)).join(';'), ...lignes.map((l) => colonnes.map((c) => esc(l[c.cle])).join(';'))].join('\n');
  const blob = new Blob(['\ufeff' + contenu], { type: 'text/csv;charset=utf-8' }); // \ufeff = accents corrects dans Excel
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nomFichier;
  a.click();
  URL.revokeObjectURL(a.href);
}
