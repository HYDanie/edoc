// ============================================================
// modules/CatalogueExplorer.jsx — Catalogue en LECTURE (public + espace membre)
// Recherche multicritère : mot-clé, auteur, éditeur, catégorie, disponibilité.
// Si `reservable` est vrai (espace membre), la fiche propose "Réserver".
// ============================================================
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import http from '../api/http.js';
import useApi from '../hooks/useApi.js';
import useAction from '../hooks/useAction.js';
import { Badge, Modal, Vide, Chargement, Pagination, useDebounce } from '../components/ui.jsx';

export default function CatalogueExplorer({ reservable }) {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [auteur, setAuteur] = useState('');
  const [editeur, setEditeur] = useState('');
  const [idCat, setIdCat] = useState('');
  const [dispo, setDispo] = useState(false);
  const [page, setPage] = useState(1);
  const [fiche, setFiche] = useState(null);
  const [qd, ad, ed] = [useDebounce(q), useDebounce(auteur), useDebounce(editeur)];
  const cats = useApi('/documents/categories');
  const { data, loading, error } = useApi('/documents', { q: qd, auteur: ad, editeur: ed, id_cat: idCat, disponible: dispo ? 'true' : '', page, limit: 12 });
  const re = (set) => (e) => { set(e.target.value); setPage(1); };

  return (
    <>
      <div className="barre-outils">
        <div className="recherche"><input placeholder="Mot-clé : titre, résumé, ISBN…" value={q} onChange={re(setQ)} /></div>
        <input className="filtre" placeholder="Auteur" value={auteur} onChange={re(setAuteur)} />
        <input className="filtre" placeholder="Éditeur" value={editeur} onChange={re(setEditeur)} />
        <select className="filtre" value={idCat} onChange={re(setIdCat)}><option value="">Toutes catégories</option>{cats.data?.map((c) => <option key={c.id_cat} value={c.id_cat}>{c.libelle}</option>)}</select>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={dispo} onChange={(e) => { setDispo(e.target.checked); setPage(1); }} /> Disponibles</label>
      </div>
      {loading && <Chargement />}
      {error && <div className="erreur">{error}</div>}
      {data && (data.items.length === 0 ? <Vide>Aucun document ne correspond à votre recherche.</Vide> : (
        <div className="grille-docs">
          {data.items.map((d) => (
            <button key={d.id_doc} className="doc" onClick={() => setFiche(d.id_doc)}>
              <Badge type={d.nb_exemplaires_dispo > 0 ? 'ok' : 'danger'}>{d.nb_exemplaires_dispo > 0 ? `${d.nb_exemplaires_dispo} disponible(s)` : 'Indisponible'}</Badge>
              <h4>{d.titre}</h4>
              <div className="meta">{d.auteur}{d.annee ? ` · ${d.annee}` : ''}</div>
              <div className="meta">{d.categorie}{d.emplacement ? ` · ${d.emplacement}` : ''}</div>
            </button>
          ))}
        </div>
      ))}
      {data && <Pagination page={page} limit={12} total={data.total} onChange={setPage} />}
      {fiche && <FicheLecture id={fiche} reservable={reservable} onClose={() => setFiche(null)} />}
    </>
  );
}

function FicheLecture({ id, reservable, onClose }) {
  const { data, loading } = useApi(`/documents/${id}`);
  const agir = useAction();
  const reserver = async () => { if (await agir(() => http.post('/moi/reservations', { id_doc: id }), 'Réservation enregistrée (valable 3 jours)')) onClose(); };
  return (
    <Modal titre="Fiche du document" onClose={onClose}>
      {loading || !data ? <Chargement /> : (
        <>
          <h3>{data.titre}</h3>
          <p className="aide">{data.auteur} · {data.editeur || 'éditeur non renseigné'} · {data.annee || '—'} · {data.categorie}</p>
          <p>{data.resume || <span className="aide">Pas de résumé.</span>}</p>
          <ul className="liste-simple">
            <li><span>ISBN</span><b>{data.isbn || '—'}</b></li>
            <li><span>Pages</span><b>{data.nb_pages || '—'}</b></li>
            <li><span>Emplacement</span><b>{data.emplacement || '—'}</b></li>
            <li><span>Exemplaires disponibles</span><Badge type={data.nb_exemplaires_dispo > 0 ? 'ok' : 'danger'}>{data.nb_exemplaires_dispo} / {data.exemplaires.length}</Badge></li>
          </ul>
          <p className="aide">Consultation sur place uniquement : aucun emprunt à domicile.</p>
          {reservable && <div className="modale-pied"><button className="btn primaire" onClick={reserver}>Réserver ce document</button></div>}
        </>
      )}
    </Modal>
  );
}
