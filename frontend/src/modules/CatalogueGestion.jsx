// ============================================================
// modules/CatalogueGestion.jsx — Catalogue côté Bibliothécaire / Admin
// Fonctions : recherche multicritère, ajouter / modifier / supprimer un
// document, fiche avec ISBN + exemplaires, gérer catégories et emplacements.
// ============================================================
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import http from '../api/http.js';
import useApi from '../hooks/useApi.js';
import useAction from '../hooks/useAction.js';
import { Carte, Badge, Modal, Champ, Vide, Chargement, Pagination, useDebounce } from '../components/ui.jsx';

const ETATS_DOC = ['Neuf', 'Bon', 'Usé'];
const VIDE = { id_cat: '', isbn: '', titre: '', auteur: '', editeur: '', annee: '', nb_pages: '', etat: 'Bon', resume: '', emplacement: '', id_emplacement: '', nb_exemplaires: 1 };

export default function CatalogueGestion() {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [idCat, setIdCat] = useState('');
  const [dispo, setDispo] = useState(false);
  const [page, setPage] = useState(1);
  const [edition, setEdition] = useState(null);
  const [fiche, setFiche] = useState(null);
  const [referentiels, setReferentiels] = useState(false);
  const qd = useDebounce(q);
  const agir = useAction();
  const cats = useApi('/documents/categories');
  const { data, loading, error, reload } = useApi('/documents', { q: qd, id_cat: idCat, disponible: dispo ? 'true' : '', page, limit: 12 });

  const supprimer = async (d) => {
    if (!window.confirm(`Supprimer « ${d.titre} » et tous ses exemplaires ?`)) return;
    if (await agir(() => http.delete(`/documents/${d.id_doc}`), 'Document supprimé')) reload();
  };

  return (
    <>
      <div className="entete-page">
        <div><h1>Catalogue</h1><p>Le fonds documentaire du CEDII.</p></div>
        <div className="actions">
          <button className="btn" onClick={() => setReferentiels(true)}>Catégories & emplacements</button>
          <button className="btn primaire" onClick={() => setEdition({ ...VIDE })}>+ Ajouter un document</button>
        </div>
      </div>
      <Carte>
        <div className="barre-outils">
          <div className="recherche"><input placeholder="Titre, auteur, éditeur, ISBN…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
          <select className="filtre" value={idCat} onChange={(e) => { setIdCat(e.target.value); setPage(1); }}>
            <option value="">Toutes les catégories</option>{cats.data?.map((c) => <option key={c.id_cat} value={c.id_cat}>{c.libelle}</option>)}
          </select>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={dispo} onChange={(e) => { setDispo(e.target.checked); setPage(1); }} /> Disponibles seulement</label>
        </div>
        {loading && <Chargement />}
        {error && <div className="erreur">{error}</div>}
        {data && (data.items.length === 0 ? <Vide>Aucun document. Commencez par « Ajouter un document ».</Vide> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Titre</th><th>Auteur</th><th>Catégorie</th><th>Emplacement</th><th>Dispo / Total</th><th>Lectures</th><th /></tr></thead>
              <tbody>
                {data.items.map((d) => (
                  <tr key={d.id_doc}>
                    <td><b>{d.titre}</b><br /><span className="aide">ISBN {d.isbn}</span></td>
                    <td>{d.auteur}</td><td>{d.categorie}</td><td>{d.emplacement || '—'}</td>
                    <td><Badge type={d.nb_exemplaires_dispo > 0 ? 'ok' : 'danger'}>{d.nb_exemplaires_dispo} / {d.nb_exemplaires}</Badge></td>
                    <td>{d.nb_lectures}</td>
                    <td className="actions">
                      <button className="btn petit" onClick={() => setFiche(d.id_doc)}>Fiche</button>
                      <button className="btn petit" onClick={() => setEdition(d)}>Modifier</button>
                      <button className="btn petit danger" onClick={() => supprimer(d)}>Supprimer</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {data && <Pagination page={page} limit={12} total={data.total} onChange={setPage} />}
      </Carte>

      {edition && <FormDocument doc={edition} cats={cats.data || []} onClose={() => setEdition(null)} onSaved={() => { setEdition(null); reload(); cats.reload(); }} />}
      {fiche && <FicheDocument id={fiche} onClose={() => { setFiche(null); reload(); }} />}
      {referentiels && <Referentiels onClose={() => { setReferentiels(false); cats.reload(); }} />}
    </>
  );
}

/** Formulaire document, découpé en 2 sections comme dans la maquette : 01 Identification, 02 Stock et localisation. */
function FormDocument({ doc, cats, onClose, onSaved }) {
  const nouveau = !doc.id_doc;
  const [f, setF] = useState({ ...VIDE, ...doc });
  const empl = useApi('/documents/emplacements');
  const agir = useAction();
  const maj = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const enregistrer = async (e) => {
    e.preventDefault();
    const r = await agir(() => (nouveau ? http.post('/documents', f) : http.put(`/documents/${doc.id_doc}`, f)), nouveau ? 'Document ajouté' : 'Document modifié');
    if (r) onSaved();
  };

  return (
    <Modal titre={nouveau ? 'Ajouter un document' : 'Modifier le document'} onClose={onClose}>
      <form onSubmit={enregistrer}>
        <div className="numero-section"><span>01</span><div><b>Identification</b><div className="aide">Informations principales de la ressource.</div></div></div>
        <div className="grille2">
          <Champ label="Catégorie *"><select required value={f.id_cat} onChange={maj('id_cat')}><option value="">Sélectionner</option>{cats.map((c) => <option key={c.id_cat} value={c.id_cat}>{c.libelle}</option>)}</select></Champ>
          <Champ label="ISBN *" aide="10 ou 13 chiffres, tirets acceptés. Sert aussi à retrouver le livre depuis le mobile."><input required value={f.isbn || ''} onChange={maj('isbn')} placeholder="978-2-07-036822-8" /></Champ>
        </div>
        <Champ label="Titre *"><input required value={f.titre} onChange={maj('titre')} /></Champ>
        <div className="grille2">
          <Champ label="Auteur *"><input required value={f.auteur} onChange={maj('auteur')} /></Champ>
          <Champ label="Éditeur"><input value={f.editeur || ''} onChange={maj('editeur')} /></Champ>
          <Champ label="Année de publication"><input type="number" value={f.annee || ''} onChange={maj('annee')} /></Champ>
          <Champ label="Nombre de pages"><input type="number" value={f.nb_pages || ''} onChange={maj('nb_pages')} /></Champ>
        </div>
        <Champ label="Résumé"><textarea rows={3} value={f.resume || ''} onChange={maj('resume')} /></Champ>

        <div className="numero-section"><span>02</span><div><b>Stock et localisation</b><div className="aide">Exemplaires et emplacement physique.</div></div></div>
        <div className="grille2">
          {nouveau && <Champ label="Nombre d'exemplaires" aide="Chaque exemplaire reçoit un code unique."><input type="number" min="0" value={f.nb_exemplaires} onChange={maj('nb_exemplaires')} /></Champ>}
          <Champ label="État général"><select value={f.etat || 'Bon'} onChange={maj('etat')}>{ETATS_DOC.map((e) => <option key={e}>{e}</option>)}</select></Champ>
          <Champ label="Emplacement (rayonnage)">
            <select value={f.id_emplacement || ''} onChange={(e) => { const o = empl.data?.find((x) => String(x.id_emplacement) === e.target.value); setF({ ...f, id_emplacement: e.target.value, emplacement: o ? o.description : f.emplacement }); }}>
              <option value="">— choisir —</option>{empl.data?.map((x) => <option key={x.id_emplacement} value={x.id_emplacement}>{x.description}</option>)}
            </select>
          </Champ>
          <Champ label="Emplacement (texte libre)"><input value={f.emplacement || ''} onChange={maj('emplacement')} /></Champ>
        </div>
        <div className="modale-pied"><button type="button" className="btn" onClick={onClose}>Annuler</button><button className="btn primaire">Enregistrer</button></div>
      </form>
    </Modal>
  );
}

/** Fiche : détails, ISBN, liste des exemplaires et ajout d'exemplaires. */
function FicheDocument({ id, onClose }) {
  const { data, loading, reload } = useApi(`/documents/${id}`);
  const agir = useAction();
  const ajouter = async () => {
    const n = window.prompt("Combien d'exemplaires ajouter ?", '1');
    if (n && (await agir(() => http.post(`/documents/${id}/exemplaires`, { nombre: n }), 'Exemplaire(s) ajouté(s)'))) reload();
  };
  return (
    <Modal titre="Fiche du document" onClose={onClose}>
      {loading || !data ? <Chargement /> : (
        <>
          <h3>{data.titre}</h3>
          <p className="aide">{data.auteur} · {data.editeur || 'éditeur ?'} · {data.annee || 'année ?'} · {data.nb_pages ? `${data.nb_pages} p.` : ''} · {data.categorie}</p>
          <p>{data.resume || <span className="aide">Pas de résumé.</span>}</p>
          <ul className="liste-simple"><li><span>ISBN</span><b>{data.isbn}</b></li></ul>
          <div className="barre-outils" style={{ marginTop: 14 }}><h4 style={{ flex: 1 }}>Exemplaires ({data.exemplaires.length}) — {data.nb_exemplaires_dispo} disponible(s)</h4><button className="btn petit" onClick={ajouter}>+ Ajouter</button></div>
          {data.exemplaires.length === 0 ? <Vide>Aucun exemplaire.</Vide> : (
            <ul className="liste-simple">{data.exemplaires.map((x) => <li key={x.id_ex}><span>{x.code_ex} <span className="aide">{x.emplacement || x.emplacement_ex || ''}</span></span><Badge>{x.etat_ex}</Badge></li>)}</ul>
          )}
        </>
      )}
    </Modal>
  );
}

/** Gestion des catégories et des emplacements (deux petites listes éditables). */
function Referentiels({ onClose }) {
  return (
    <Modal titre="Catégories & emplacements" onClose={onClose}>
      <div className="grille2">
        <Liste titre="Catégories" url="/documents/categories" cle="id_cat" champ="libelle" />
        <Liste titre="Emplacements" url="/documents/emplacements" cle="id_emplacement" champ="description" />
      </div>
    </Modal>
  );
}
function Liste({ titre, url, cle, champ }) {
  const { data, reload } = useApi(url);
  const [val, setVal] = useState('');
  const agir = useAction();
  const ajouter = async (e) => { e.preventDefault(); if (val.trim() && (await agir(() => http.post(url, { [champ]: val }), 'Ajouté'))) { setVal(''); reload(); } };
  const renommer = async (x) => { const n = window.prompt('Nouveau nom :', x[champ]); if (n && n.trim() && (await agir(() => http.put(`${url}/${x[cle]}`, { [champ]: n }), 'Modifié'))) reload(); };
  const retirer = async (x) => { if (window.confirm(`Supprimer « ${x[champ]} » ?`) && (await agir(() => http.delete(`${url}/${x[cle]}`), 'Supprimé'))) reload(); };
  return (
    <div>
      <h4>{titre}</h4>
      <form className="barre-outils" onSubmit={ajouter}><input className="filtre" placeholder="Nouveau…" value={val} onChange={(e) => setVal(e.target.value)} /><button className="btn petit primaire">+</button></form>
      {!data ? <Chargement /> : data.length === 0 ? <Vide>Aucun élément.</Vide> : (
        <ul className="liste-simple">{data.map((x) => <li key={x[cle]}><span>{x[champ]}</span><span className="actions"><button className="btn petit" onClick={() => renommer(x)}>✎</button><button className="btn petit danger" onClick={() => retirer(x)}>×</button></span></li>)}</ul>
      )}
    </div>
  );
}
