/**
 * calculs-commandes.js — Lignes de commande, propositions « À prévoir » et contenu du mail (sans DOM)
 * Ligne : { famille: 'tole'|'profil'|'conso'|'autre', nb, cle?, origine?, … }
 *   tole   : type, epaisseur, nuance, format « 1500×3000 »      profil : section_type, designation, nuance, longueur (mm), poids_ml
 *   conso  : consommable_id, designation, reference, categorie  autre  : designation, detail
 * « cle » relie la ligne à ce qui l'a proposée : une chose déjà en commande n'est plus proposée.
 */
(function (racine) {
  'use strict';

  const FAMILLES = { tole: 'Tôles', profil: 'Profilés', conso: 'Consommables', autre: 'Autre' };
  const TYPES = { noir: 'Noir', galva: 'Galvanisé', corten: 'Corten', inox: 'Inox', larmee: 'Larmée' };
  const DENSITE = 7.85, FORMAT = '1500×3000';
  const nb = (v, max = 0) => v.toLocaleString('fr-FR', { maximumFractionDigits: max });
  const _mm = format => String(format).split('×').map(Number);
  const _m2 = format => { const [a, b] = _mm(format); return a * b / 1e6 || 0; };

  function decrire(l) {
    if (l.famille === 'tole') return { nom: `${nb(Number(l.epaisseur), 2)} mm ${TYPES[l.type] || l.type}`, detail: [l.nuance, l.format].filter(Boolean).join(' · ') };
    if (l.famille === 'profil') return { nom: `${l.section_type} ${l.designation}`, detail: [l.nuance, `${nb(l.longueur)} mm`].filter(Boolean).join(' · ') };
    if (l.famille === 'conso') return { nom: l.designation, detail: [l.categorie, l.reference].filter(Boolean).join(' · ') };
    return { nom: l.designation, detail: l.detail || '' };
  }

  function poids(l) {
    if (l.famille === 'tole') return _m2(l.format) * l.epaisseur * DENSITE * l.nb;
    if (l.famille === 'profil') return (l.poids_ml || 0) * l.longueur / 1000 * l.nb;
    return 0;
  }

  /** Même article, quelle que soit son origine. */
  const _article = l => { const d = decrire(l); return [l.famille, l.consommable_id || d.nom, d.detail].join('|').toLowerCase(); };

  /** Une ligne de même origine est remplacée ; saisie à la main, elle s'ajoute au même article. */
  function ajouter(lignes, l) {
    const i = lignes.findIndex(x => l.cle ? x.cle === l.cle : !x.cle && _article(x) === _article(l));
    if (i < 0) return [...lignes, l];
    return lignes.map((x, k) => k !== i ? x : { ...l, nb: l.cle ? l.nb : x.nb + l.nb });
  }

  /** Barres neuves d'un débit réservé, par section et longueur. */
  function lignesDebit(d) {
    return (d.plan?.sections || []).flatMap(s => {
      const parLongueur = new Map();
      s.barres.filter(b => !b.id).forEach(b => parLongueur.set(b.longueur, (parLongueur.get(b.longueur) || 0) + 1));
      return [...parLongueur].map(([longueur, n]) => ({ famille: 'profil', nb: n, section_type: s.section_type, designation: s.designation, nuance: s.nuance || '',
        longueur, poids_ml: s.poids_ml || 0, cle: `debit:${d.id}|${s.profil}|${s.nuance || ''}|${longueur}`, origine: `Débit « ${d.nom} »` }));
    });
  }

  /** Ce qui manque et n'est pas déjà en commande : { ligne, motif, bas }. */
  function aPrevoir({ tolesBasses = [], consommables = [], debits = [], commandes = [] }) {
    const ouvertes = new Set(commandes.filter(c => c.etat !== 'recue').flatMap(c => c.lignes.map(l => l.cle)));
    const toutes = new Set(commandes.flatMap(c => c.lignes.map(l => l.cle)));
    const consosEnCommande = new Set(commandes.filter(c => c.etat !== 'recue').flatMap(c => c.lignes.map(l => l.consommable_id)).filter(Boolean));
    const toles = tolesBasses.map(t => ({ bas: true, motif: t.surface ? `${nb(t.surface, 1)} m² en stock, seuil ${nb(t.seuil, 1)} m²` : `Plus rien en stock, seuil ${nb(t.seuil, 1)} m²`,
      ligne: { famille: 'tole', type: t.type || 'noir', epaisseur: t.epaisseur, nuance: t.type && t.type !== 'noir' ? '' : 'S235', format: FORMAT,
        nb: Math.max(1, Math.ceil((t.seuil - t.surface) / _m2(FORMAT))), cle: `seuil:${t.type || ''}|${t.epaisseur}`, origine: 'Stock bas' } }));
    const consos = consommables.filter(c => c.seuil_alerte > 0 && (c.qte || 0) <= c.seuil_alerte && !consosEnCommande.has(c.id))
      .sort((a, b) => a.qte / a.seuil_alerte - b.qte / b.seuil_alerte)
      .map(c => ({ bas: true, motif: c.qte ? `${c.qte} en stock, seuil ${c.seuil_alerte}` : 'Plus rien en stock',
        ligne: { famille: 'conso', consommable_id: c.id, designation: c.description, reference: c.reference || '', categorie: c.categorie,
          nb: Math.max(1, c.seuil_alerte - (c.qte || 0)), cle: `conso:${c.id}`, origine: 'Stock bas' } }));
    // Les barres d'un débit ne se commandent qu'une fois, même reçues
    const barres = debits.filter(d => d.etat === 'reserve').flatMap(lignesDebit).filter(l => !toutes.has(l.cle)).map(ligne => ({ ligne, motif: ligne.origine, bas: false }));
    return [...toles, ...consos].filter(x => !ouvertes.has(x.ligne.cle)).concat(barres);
  }

  /** Contenu du mail : un tableau par famille, mêmes articles réunis. */
  function mail(c, signature = '', jour = new Date()) {
    const groupes = new Map();
    c.lignes.filter(l => l.nb > 0).forEach(l => { const k = _article(l); groupes.set(k, groupes.has(k) ? { ...groupes.get(k), nb: groupes.get(k).nb + l.nb } : l); });
    const lignes = [...groupes.values()], n = { titre: 'Nombre', droite: true, gras: true, vert: true }, kg = { titre: 'Poids', droite: true, vert: true };
    const enKg = l => poids(l) ? `${nb(poids(l))} kg` : '';
    const modeles = {
      tole: [[{ titre: 'Épaisseur', gras: true }, { titre: 'Tôle' }, { titre: 'Largeur', droite: true }, { titre: 'Longueur', droite: true }, n, kg],
        l => [`${nb(Number(l.epaisseur), 2)} mm`, [TYPES[l.type] || l.type, l.nuance].filter(Boolean).join(' '), ..._mm(l.format).map(v => nb(v)), String(l.nb), enKg(l)]],
      profil: [[{ titre: 'Profil', gras: true }, { titre: 'Nuance' }, { titre: 'Longueur', droite: true }, n, kg],
        l => [`${l.section_type} ${l.designation}`, l.nuance || '', `${nb(l.longueur)} mm`, String(l.nb), enKg(l)]],
      conso: [[{ titre: 'Consommable', gras: true }, { titre: 'Référence' }, n], l => [l.designation, l.reference || '', String(l.nb)]],
      autre: [[{ titre: 'Désignation', gras: true }, { titre: 'Détail' }, n], l => [l.designation, l.detail || '', String(l.nb)]],
    };
    const sections = Object.keys(FAMILLES).map(f => [f, lignes.filter(l => l.famille === f)]).filter(([, l]) => l.length)
      .map(([f, l]) => ({ titre: FAMILLES[f], colonnes: modeles[f][0], lignes: l.map(modeles[f][1]) }));
    const total = lignes.reduce((s, l) => s + poids(l), 0), date = c.livraison ? c.livraison.split('-').reverse().join('/') : '';
    return {
      sections, libelle: 'Demande de commande', signature, total: total ? `Poids total : ${nb(total)} kg` : '',
      objet: `[Métallerie - Demande de commande] ${sections.map(s => s.titre).join(', ')} – ${jour.toLocaleDateString('fr-FR')}`,
      intro: `Bonjour,\n\nPouvez-vous commander les articles ci-dessous ?\nLivraison souhaitée : ${[date || 'dès que possible', (c.lieu || '').toLowerCase()].filter(Boolean).join(', ')}.${(c.remarque || '').trim() ? `\n\n${c.remarque.trim()}` : ''}`,
    };
  }

  /** « 2 tôles, 1 consommable » */
  function resume(lignes) {
    const mots = { tole: ['tôle', 'tôles'], profil: ['profilé', 'profilés'], conso: ['consommable', 'consommables'], autre: ['autre article', 'autres articles'] };
    return Object.keys(mots).map(f => [f, lignes.filter(l => l.famille === f).reduce((s, l) => s + (f === 'conso' || f === 'autre' ? 1 : l.nb), 0)])
      .filter(([, n]) => n).map(([f, n]) => `${n} ${mots[f][n > 1 ? 1 : 0]}`).join(', ');
  }

  const api = { FAMILLES, TYPES, decrire, poids, ajouter, lignesDebit, aPrevoir, mail, resume };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.CalculsCommandes = api;
})(typeof window !== 'undefined' ? window : globalThis);
