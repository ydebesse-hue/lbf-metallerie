/**
 * calculs-debit.js — Optimisation du débit de barres (sans DOM), testé par tests/calculs-debit.test.js
 * Toutes les longueurs sont en millimètres entiers.
 */
(function (racine) {
  'use strict';

  /** « IPE 200 », « ipe200 », « RHS 100×50×4 » → clé de comparaison. */
  function cleProfil(texte) {
    return String(texte ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[×*]/g, 'x').replace(/,/g, '.').replace(/[\sø]+/g, '');
  }

  /** Une barre du stock (type + désignation séparés) correspond-elle à ce profil ? */
  function memeProfil(barre, profil) {
    const cle = cleProfil(profil), d = barre.designation || '';
    return [barre.section_type + d, d, /^L/i.test(barre.section_type || '') ? 'L' + d : null]
      .some(x => x && cleProfil(x) === cle);
  }

  /** Reste d'une barre après coupes. Une coupe consomme une lame, sauf si la pièce finit la barre. */
  function resteApres(longueur, pieces, lame) {
    const r = longueur - pieces.reduce((s, p) => s + p, 0) - pieces.length * lame;
    return Math.max(0, r);
  }

  function _hasard(graine) {
    return () => {
      graine = (graine + 0x6D2B79F5) | 0;
      let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Remplissage le plus serré possible d'une barre (sac à dos borné).
   * @param {Map<number, number>} dispo — longueur → quantité restante
   * @param {number} imposee — longueur placée d'office (0 = aucune)
   */
  function _remplir(longueur, dispo, lame, imposee) {
    const debut = imposee ? imposee + lame : 0;
    const capacite = longueur + lame - debut;
    if (capacite < 0) return [];
    const depuis = new Int32Array(capacite + 1).fill(-1);
    depuis[0] = 0;
    let mieux = 0;
    for (const [l, n0] of dispo) {
      const n = l === imposee ? n0 - 1 : n0, pas = l + lame;
      if (n <= 0 || pas > capacite) continue;
      const utilise = new Int32Array(capacite + 1);
      for (let c = pas; c <= capacite; c++) {
        if (depuis[c] !== -1 || depuis[c - pas] === -1 || utilise[c - pas] >= n) continue;
        depuis[c] = l;
        utilise[c] = utilise[c - pas] + 1;
        if (c > mieux) mieux = c;
      }
      if (mieux === capacite) break;
    }
    const pieces = imposee ? [imposee] : [];
    for (let c = mieux; c > 0; c -= depuis[c] + lame) pieces.push(depuis[c]);
    return pieces;
  }

  function _retirer(dispo, pieces) {
    pieces.forEach(l => {
      const n = dispo.get(l) - 1;
      if (n) dispo.set(l, n); else dispo.delete(l);
    });
  }

  /** Construit un plan complet : barres du stock dans l'ordre donné, puis barres à commander. */
  function _construire(besoins, stock, commerciales, lame, alea, plusGrandes) {
    const dispo = new Map(besoins);
    const barres = [];
    const choisir = longueur => {
      const possibles = [...dispo.keys()].filter(l => l <= longueur);
      if (!possibles.length) return [];
      return _remplir(longueur, dispo, lame, alea() < plusGrandes ? Math.max(...possibles) : 0);
    };
    for (const b of stock) {
      if (!dispo.size) break;
      const pieces = choisir(b.longueur);
      if (!pieces.length) continue;
      _retirer(dispo, pieces);
      barres.push({ id: b.id, longueur: b.longueur, pieces });
    }
    while (dispo.size && commerciales.length) {
      const plusLongue = Math.max(...dispo.keys());
      const valables = commerciales.filter(c => c >= plusLongue);
      const essais = valables.map(c => ({ c, pieces: choisir(c) }));
      essais.sort((a, b) => resteApres(a.c, a.pieces, lame) / a.c - resteApres(b.c, b.pieces, lame) / b.c);
      const { pieces } = essais[alea() < 0.75 ? 0 : Math.floor(alea() * essais.length)];
      _retirer(dispo, pieces);
      const longueur = commerciales.find(c => c + lame >= pieces.reduce((s, p) => s + p + lame, 0));
      barres.push({ id: null, longueur, pieces });
    }
    return barres;
  }

  function _comparer(a, b) {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  }

  /**
   * Cherche le meilleur plan de coupe : le moins de métal acheté, puis le moins de perte,
   * puis le moins de métal du stock entamé.
   * @param {{pieces: {longueur, quantite}[], stock: {id, longueur}[], commerciales: number[], lame: number, chuteMin: number}} p
   * @returns {{barres, nonPlacees, achete, perte, chutes, utile, sciure}}
   */
  function optimiserDebit({ pieces, stock, commerciales, lame, chuteMin, dureeMax = 1500 }) {
    const tailles = [...new Set(commerciales)].sort((a, b) => a - b);
    const plusLongue = Math.max(0, ...tailles, ...stock.map(b => b.longueur));
    const besoins = new Map(), nonPlacees = new Map();
    const ajouter = (m, l, n) => m.set(l, (m.get(l) || 0) + n);
    pieces.forEach(p => ajouter(p.longueur > plusLongue ? nonPlacees : besoins, p.longueur, p.quantite));

    // Les pièces plus longues que les barres commerciales ne peuvent venir que du stock : placées d'abord
    const maxAchat = tailles.at(-1) || 0;
    const alea = _hasard(20261222);
    const noter = barres => {
      const place = new Map();
      barres.forEach(b => b.pieces.forEach(l => ajouter(place, l, 1)));
      let manque = 0;
      besoins.forEach((n, l) => { manque += l * (n - (place.get(l) || 0)); });
      let achete = 0, perte = 0, entame = 0;
      barres.forEach(b => {
        const r = resteApres(b.longueur, b.pieces, lame);
        if (b.id === null) achete += b.longueur; else entame += b.longueur;
        if (r < chuteMin) perte += r;
      });
      return [manque, achete, perte, entame, barres.length];
    };

    let meilleur = [], note = noter(meilleur);
    const croissant = [...stock].sort((a, b) => a.longueur - b.longueur);
    const ordres = [croissant, [...croissant].reverse()];
    const fin = Date.now() + dureeMax;
    for (let i = 0; besoins.size && i < 600 && (i < 4 || Date.now() < fin); i++) {
      const ordre = i < 4 ? ordres[i % 2]
        : [...stock].map(b => [alea(), b]).sort((a, b) => a[0] - b[0]).map(x => x[1]).filter(() => alea() > 0.08);
      const longues = [...besoins].filter(([l]) => l > maxAchat);
      let barres;
      if (longues.length && tailles.length) {
        const debut = _construire(new Map(longues), ordre.filter(b => b.longueur > maxAchat), [], lame, alea, 1);
        const pris = new Set(debut.map(b => b.id));
        const reste = new Map([...besoins].filter(([l]) => l <= maxAchat));
        debut.forEach(b => {
          const libre = b.longueur - b.pieces.reduce((s, p) => s + p + lame, 0);
          const plus = libre > 0 ? _remplir(libre, reste, lame, 0) : [];
          _retirer(reste, plus);
          b.pieces.push(...plus);
        });
        barres = [...debut, ..._construire(reste, ordre.filter(b => !pris.has(b.id)), tailles, lame, alea, i < 2 ? 1 : alea())];
      } else {
        barres = _construire(besoins, ordre, tailles, lame, alea, i < 2 ? 1 : i < 4 ? 0 : alea());
      }
      const n = noter(barres);
      if (_comparer(n, note) < 0) { meilleur = barres; note = n; }
    }

    const place = new Map();
    meilleur.forEach(b => b.pieces.forEach(l => ajouter(place, l, 1)));
    besoins.forEach((n, l) => { const m = n - (place.get(l) || 0); if (m) ajouter(nonPlacees, l, m); });

    const res = { barres: [], nonPlacees: [...nonPlacees].map(([longueur, quantite]) => ({ longueur, quantite })), achete: 0, perte: 0, chutes: 0, utile: 0, sciure: 0 };
    meilleur.forEach(b => {
      const coupes = [...b.pieces].sort((x, y) => y - x);
      const reste = resteApres(b.longueur, coupes, lame);
      const utile = coupes.reduce((s, p) => s + p, 0);
      const garde = reste >= chuteMin && reste > 0;
      res.barres.push({ id: b.id, longueur: b.longueur, pieces: coupes, reste, garde });
      if (b.id === null) res.achete += b.longueur;
      if (garde) res.chutes += reste; else res.perte += reste;
      res.utile += utile;
      res.sciure += b.longueur - utile - reste;
    });
    res.barres.sort((a, b) => (a.id === null) - (b.id === null) || a.longueur - b.longueur || b.pieces[0] - a.pieces[0]);
    return res;
  }

  /**
   * Lit un tableau collé : longueur en mm, quantité (1 par défaut), repère (facultatif).
   * Des colonnes de texte avant la longueur sont admises : `texte` contient la première.
   * Colonnes séparées par tabulation ou point-virgule.
   * @returns {{lignes: Array, erreurs: string[]}}
   */
  function lireTableau(texte) {
    const lignes = [], erreurs = [];
    texte.split(/\r?\n/).forEach((brut, i) => {
      if (!brut.trim()) return;
      const c = brut.split(/[\t;]/).map(x => x.trim());
      const k = c.findIndex(x => /^\d[\d\s\u00a0\u202f]*([.,]\d+)?$/.test(x));
      const nombre = x => Math.round(parseFloat((x || '').replace(/\s/g, '').replace(',', '.')));
      const longueur = nombre(c[k]), quantite = c[k + 1] ? nombre(c[k + 1]) : 1;
      if (k >= 0 && longueur > 0 && quantite > 0) lignes.push({ longueur, quantite, repere: c[k + 2] || '', texte: k > 0 ? c[0] : '' });
      else if (i > 0) erreurs.push(`Ligne ${i + 1} : « ${brut.trim().slice(0, 60)} »`);
    });
    return { lignes, erreurs };
  }

  const api = { cleProfil, memeProfil, resteApres, optimiserDebit, lireTableau };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.CalculsDebit = api;
})(typeof window !== 'undefined' ? window : globalThis);
