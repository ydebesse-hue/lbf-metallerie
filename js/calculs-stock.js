/**
 * calculs-stock.js — Calculs purs du stock (sans DOM ni base), testés par tests/calculs-stock.test.js
 */
(function (racine) {
  'use strict';

  /** Date locale au format YYYY-MM-DD (toISOString() décalerait d'un jour selon le fuseau). */
  function dateLocale(d = new Date()) {
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  /** Bornes ISO [début inclus, fin exclue[ couvrant les deux jours entiers, en heure locale. */
  function bornesPeriode(debut, fin) {
    const d = new Date(debut + 'T00:00:00');
    const f = new Date(fin + 'T00:00:00');
    f.setDate(f.getDate() + 1);
    return { debut: d.toISOString(), finExclusive: f.toISOString() };
  }

  /** Poids en kg → « 850 kg » ou « 3,2 t ». */
  function formatPoids(kg) {
    if (!kg) return '—';
    const f = (n, d) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
    return kg >= 1000 ? `${f(kg / 1000, 1)} t` : `${f(kg, 0)} kg`;
  }

  /** Numéros suivants pour un préfixe (P ou T), à partir des IDs existants. */
  function prochainsIds(prefixe, idsExistants, nombre) {
    const re = new RegExp(`^${prefixe}(\\d+)`);
    const max = idsExistants.reduce((m, id) => {
      const r = re.exec(id || '');
      return r ? Math.max(m, parseInt(r[1], 10)) : m;
    }, 0);
    return Array.from({ length: nombre }, (_, i) => `${prefixe}${String(max + 1 + i).padStart(4, '0')}`);
  }

  /** « Rack 3 - D1 » → { zone: 'Rack 3', allee: 'D', etage: 1 } ; zone plate → allée vide. */
  function lireEmplacement(lieu) {
    const r = /^(.*) - ([A-Z]+)(\d+)$/.exec(lieu || '');
    return r ? { zone: r[1], allee: r[2], etage: Number(r[3]) } : { zone: lieu || '', allee: '', etage: 0 };
  }

  /** Tous les emplacements d'un rack (« Rack 1 - B4 ») ; une zone plate n'en a qu'un, son nom. */
  function lieuxDuRack({ nom, nb_allees, nb_etages }) {
    if (!nb_allees || !nb_etages) return [nom];
    const allee = i => (i >= 26 ? allee(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);
    return Array.from({ length: nb_allees }, (_, a) => Array.from({ length: nb_etages }, (_, e) => `${nom} - ${allee(a)}${e + 1}`)).flat();
  }

  /** Débits réservés à rappeler : 7 jours après la réservation, puis 7 jours après chaque « garder encore ». */
  function debitsARappeler(debits, maintenant = Date.now(), delai = 7) {
    const jours = d => Math.floor((maintenant - new Date(d)) / 86400000);
    return debits.filter(d => d.etat === 'reserve' && jours(d.rappel_le || d.reserve_le) >= delai)
      .map(d => ({ ...d, jours: jours(d.reserve_le) })).sort((a, b) => b.jours - a.jours);
  }

  /** L'emplacement appartient-il à la zone (et à l'allée si précisée) ? */
  function dansZone(lieu, zone, allee = '') {
    const e = lireEmplacement(lieu);
    return e.zone === zone && (!allee || e.allee === allee);
  }

  /** Ordre de parcours d'un rack : allée (A…Z, AA…), puis étage. */
  function comparerEmplacements(a, b) {
    const x = lireEmplacement(a), y = lireEmplacement(b);
    return x.allee.length - y.allee.length || x.allee.localeCompare(y.allee) || x.etage - y.etage;
  }

  /**
   * Tôles sous le seuil d'alerte, par type et épaisseur, la plus critique d'abord.
   * Une épaisseur suivie mais totalement absente du stock est signalée aussi (type null).
   */
  function tolesSousSeuil(toles, seuils) {
    const groupes = new Map();
    toles.filter(t => t.statut !== 'archivee').forEach(t => {
      const cle = `${t.type_tole || '?'}|${t.epaisseur_mm}`;
      if (!groupes.has(cle)) groupes.set(cle, { type: t.type_tole || null, epaisseur: t.epaisseur_mm, surface: 0 });
      groupes.get(cle).surface += (t.largeur_mm || 0) / 1000 * (t.longueur_mm || 0) / 1000 * (t.quantite || 1);
    });
    const presentes = new Set([...groupes.values()].map(g => Number(g.epaisseur)));
    Object.keys(seuils).filter(ep => !presentes.has(Number(ep)))
      .forEach(ep => groupes.set(`|${ep}`, { type: null, epaisseur: Number(ep), surface: 0 }));
    return [...groupes.values()]
      .map(g => ({ ...g, seuil: Number(seuils[g.epaisseur]) || 0 }))
      .filter(g => g.seuil > 0 && g.surface < g.seuil)
      .sort((a, b) => a.surface / a.seuil - b.surface / b.seuil || a.epaisseur - b.epaisseur);
  }

  /** Texte comparable : sans accents ni majuscules, « × » → « x », « 10 mm » → « 10mm ». */
  function normaliser(texte) {
    return String(texte ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/(\d)\s*[×x*]\s*(?=\d)/g, '$1x').replace(/(\d)\s+(mm|m)\b/g, '$1$2').replace(/(\d),(\d)/g, '$1.$2').trim();
  }

  /**
   * Éléments dont chaque mot cherché commence un mot du texte (« ipe 20 » trouve IPE 200, pas IPE 120).
   * @param {Array<{texte: string}>} index
   */
  function chercher(index, requete) {
    const mots = normaliser(requete).split(/\s+/).filter(Boolean);
    if (!mots.length) return [];
    return index.filter(e => {
      const t = ' ' + normaliser(e.texte).replace(/[^a-z0-9.]+/g, ' ');
      return mots.every(m => t.includes(' ' + m.replace(/[^a-z0-9.]+/g, ' ').trim()));
    });
  }

  /** Contrôle une sortie : { type, e, nom, qte, affecte, chute, largeur, longueur }. Retourne le premier problème en clair, ou null. */
  function verifierPanier(lignes, chantier, libelle = x => x) {
    if (!lignes.length) return 'Choisissez au moins un article.';
    if (!chantier) return 'Choisissez le chantier.';
    for (const l of lignes) {
      if (l.affecte && l.affecte !== chantier) return `${l.nom} est affecté à ${libelle(l.affecte)}. Choisissez ce chantier ou retirez l'article.`;
      if (!(l.qte > 0)) return `${l.nom} : indiquez ${l.type === 'barre' ? 'la longueur utilisée' : 'le nombre'}.`;
      if (l.type === 'barre') {
        if (l.qte > l.e.longueur_m + 0.0005) return `${l.nom} mesure ${l.e.longueur_m.toLocaleString('fr-FR')} m : la longueur utilisée se saisit en mètres.`;
        continue;
      }
      const stock = l.type === 'tole' ? l.e.quantite : l.e.qte;
      if (!Number.isInteger(l.qte)) return `${l.nom} : le nombre doit être entier.`;
      if (l.qte > stock) return `${l.nom} : ${l.qte} à sortir, ${stock} en stock.`;
      if (l.chute) {
        if (!(l.largeur > 0) || !(l.longueur > 0)) return `${l.nom} : indiquez les dimensions de la chute.`;
        if (l.largeur > l.e.largeur_mm || l.longueur > l.e.longueur_mm) return `${l.nom} : la chute dépasse la tôle (${l.e.largeur_mm}×${l.e.longueur_mm} mm).`;
      }
    }
    return null;
  }

  const _cumuler = (cible, l) => { cible.qte += l.qte; cible.poids += l.poids; };

  /**
   * Regroupe les sorties de tôles par chantier (alphabétique), puis épaisseur croissante.
   * @param {Array} sorties — lignes d'historique SORTIE (avant = stock avant, après = stock restant)
   * @param {Array} toles
   * @param {Function} libelle — libellé d'un chantier
   */
  function regrouperSorties(sorties, toles, libelle = ch => ch) {
    const parId = new Map(toles.map(t => [t.id, t]));
    const total = { qte: 0, poids: 0 };
    const parChantier = new Map();
    const parEpaisseur = new Map();

    sorties.forEach(s => {
      const tole = parId.get(s.barre_id) || null;
      const qte  = Number(s.longueur_avant_m) - Number(s.longueur_apres_m);
      const l    = { ...s, tole, qte, poids: (tole?.poids_unitaire_kg || 0) * qte };
      const nom  = s.chantier ? (libelle(s.chantier) || s.chantier) : '—';

      if (!parChantier.has(nom)) parChantier.set(nom, { nom, lignes: [], qte: 0, poids: 0 });
      const groupe = parChantier.get(nom);
      groupe.lignes.push(l);
      _cumuler(groupe, l);
      _cumuler(total, l);

      const ep = tole?.epaisseur_mm ?? null;
      if (!parEpaisseur.has(ep)) parEpaisseur.set(ep, { epaisseur: ep, qte: 0, poids: 0 });
      _cumuler(parEpaisseur.get(ep), l);
    });

    const ep = l => l.tole?.epaisseur_mm ?? Infinity;
    const chantiers = [...parChantier.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    chantiers.forEach(c => c.lignes.sort((a, b) =>
      (ep(a) === ep(b) ? 0 : ep(a) - ep(b)) || String(a.date_operation).localeCompare(String(b.date_operation))));

    return {
      chantiers,
      epaisseurs: [...parEpaisseur.values()].sort((a, b) => (a.epaisseur ?? Infinity) - (b.epaisseur ?? Infinity)),
      total,
    };
  }

  const api = { dateLocale, bornesPeriode, formatPoids, prochainsIds, regrouperSorties, verifierPanier, lireEmplacement, dansZone, comparerEmplacements, tolesSousSeuil, chercher, lieuxDuRack, debitsARappeler };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.CalculsStock = api;
})(typeof window !== 'undefined' ? window : globalThis);
