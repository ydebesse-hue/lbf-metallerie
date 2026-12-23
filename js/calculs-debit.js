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

  /** « 100×50×4 » de la série RHS → « RHS 100×50×4 » ; les autres désignations portent déjà leur type. */
  function nomProfil({ serie, desig }) {
    return /^[\dø]/.test(desig) ? `${serie} ${desig}` : desig;
  }

  /** Une barre du stock (type + désignation séparés) correspond-elle à ce profil ? */
  function memeProfil(barre, profil) {
    return clesBarre(barre).includes(cleProfil(profil));
  }

  /** Clés possibles d'une barre du stock, selon la façon dont sa désignation a été saisie. */
  function clesBarre({ section_type, designation }) {
    const d = designation || '';
    return [section_type + d, d, /^L/i.test(section_type || '') ? 'L' + d : ''].map(cleProfil).filter(Boolean);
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
   * Plans de coupe possibles d'une section : la hauteur en coupe fixe la longueur du biais,
   * la symétrie dit comment la pièce peut être retournée dans la barre pour s'emboîter.
   *   totale : tous les retournements (IPE, HEA, tubes, plats, ronds)
   *   demi   : demi-tour dans le plan de coupe seulement (U coupé sur l'âme)
   *   aucune : aucun (cornières, U coupé sur les ailes)
   */
  function plansDeCoupe({ serie = '', h, b, a, d, e }) {
    const plan = (libelle, hauteur, symetrie) => ({ libelle, hauteur, symetrie });
    if (d) return [plan('Diamètre', d, 'totale')];
    if (h) return /^U/i.test(serie) ? [plan('Âme', h, 'demi'), plan('Ailes', b, 'aucune')] : [plan('Hauteur', h, 'totale'), plan('Largeur', b, 'totale')];
    if (/^L/i.test(serie)) return [plan('Aile A', a, 'aucune'), plan('Aile B', b, 'aucune')];
    if (a) return b && b !== a ? [plan('Grand côté', a, 'totale'), plan('Petit côté', b, 'totale')] : [plan('Côté', a, 'totale')];
    if (b) return [plan('Largeur', b, 'totale'), plan('Épaisseur', e, 'totale')];
    return [];
  }

  /*
   * Géométrie. La barre est vue de côté, de y=0 (bas) à y=1 (haut). Un bout de pièce est décrit par
   * son retrait en bas et en haut par rapport à la pointe : l'un des deux vaut 0, l'autre
   * hauteur × tan(angle). La longueur d'une pièce est toujours hors tout, de pointe à pointe.
   */
  function _preparer(p, i, lame, hauteur, symetrie) {
    const angleG = p.angleG || 0, angleD = p.angleD || 0;
    const rad = a => a * Math.PI / 180;
    const bout = (angle, enHaut) => {
      const r = hauteur * Math.tan(rad(angle));
      return { retrait: r, bas: enHaut ? 0 : r, haut: enHaut ? r : 0, lame: lame / Math.cos(rad(angle)) };
    };
    // Trapèze : la grande longueur est en bas des deux côtés. Parallélogramme : les biais sont parallèles.
    const parallele = p.forme === 'parallele';
    const base = { g: bout(angleG, true), d: bout(angleD, !parallele) };
    const miroir = b => ({ ...b, bas: b.haut, haut: b.bas });
    const poses = [base];
    const retourne = { g: miroir(base.g), d: miroir(base.d) };
    const inverse  = { g: base.d, d: base.g };
    if (symetrie !== 'aucune') poses.push({ g: miroir(inverse.g), d: miroir(inverse.d) });
    if (symetrie === 'totale') poses.push(retourne, inverse);
    const cle = x => [x.g.bas, x.g.haut, x.d.bas, x.d.haut].map(v => v.toFixed(3)).join();
    const net = p.longueur - (base.g.retrait + base.d.retrait) / 2;
    return {
      i, longueur: p.longueur, angleG, angleD, forme: parallele ? 'parallele' : 'trapeze', net,
      droite: !angleG && !angleD,
      poses: poses.filter((x, k) => poses.findIndex(y => cle(y) === cle(x)) === k),
      // Encombrement minimal, quand chaque biais s'emboîte dans son voisin
      pas: Math.max(1, Math.floor(net + (base.g.lame + base.d.lame) / 2)),
    };
  }

  /** La pièce existe-t-elle ? Les deux biais ne doivent pas se croiser. */
  function pieceRealisable({ longueur, angleG = 0, angleD = 0, forme }, hauteur) {
    const r = a => hauteur * Math.tan(a * Math.PI / 180);
    return longueur > (forme === 'parallele' ? Math.max(r(angleG), r(angleD)) : r(angleG) + r(angleD));
  }

  /** Décalage entre les pointes de fin de A et de début de B : lame, moins l'emboîtement. */
  function _ecart(finA, debutB) {
    return Math.max(finA.lame, debutB.lame) - Math.min(finA.bas + debutB.bas, finA.haut + debutB.haut);
  }

  /** Ordonne et oriente les pièces d'une barre pour les emboîter au mieux. */
  function _sequencer(types, liste, cache) {
    const tri = [...liste].sort((a, b) => types[b].longueur - types[a].longueur || a - b);
    const cle = tri.join();
    if (cache.has(cle)) return cache.get(cle);
    const enchainer = (depart, pose) => {
      const reste = [...tri];
      reste.splice(reste.indexOf(depart), 1);
      const suite = [{ t: depart, pose, x: 0 }];
      while (reste.length) {
        const a = suite.at(-1), fin = types[a.t].poses[a.pose].d;
        let choix = null;
        reste.forEach((t, k) => {
          if (k && reste[k - 1] === t) return;
          types[t].poses.forEach((q, pq) => {
            const e = _ecart(fin, q.g), perdu = Math.abs(fin.retrait - q.g.retrait);
            if (!choix || e < choix.e - 1e-6 || (e < choix.e + 1e-6 && perdu < choix.perdu - 1e-6)) choix = { t, pose: pq, k, e, perdu };
          });
        });
        reste.splice(choix.k, 1);
        suite.push({ t: choix.t, pose: choix.pose, x: a.x + types[a.t].longueur + choix.e });
      }
      const der = suite.at(-1);
      return { suite, fin: der.x + types[der.t].longueur, lameFin: types[der.t].poses[der.pose].d.lame };
    };
    let mieux = null;
    if (tri.every(t => types[t].droite)) mieux = enchainer(tri[0], 0);
    else [...new Set(tri)].forEach(t => types[t].poses.forEach((_, q) => {
      const r = enchainer(t, q);
      if (!mieux || r.fin + r.lameFin < mieux.fin + mieux.lameFin - 1e-6) mieux = r;
    }));
    if (cache.size > 20000) cache.clear();
    cache.set(cle, mieux);
    return mieux;
  }

  /**
   * Reste au bout de la barre après les coupes, ou -1 si les pièces ne tiennent pas.
   * Purge : bout retiré à chaque extrémité, plus un trait de lame. Le reste comprend la purge du fond.
   */
  function _reste(barre, seq, lame) {
    const debut = barre.purge ? barre.purge + lame : 0;
    if (!seq) return barre.longueur - debut;
    const libre = barre.longueur - debut - seq.fin;
    if (barre.purge) return libre - seq.lameFin >= barre.purge - 1e-6 ? libre - seq.lameFin : -1;
    return libre < -1e-6 ? -1 : Math.max(0, libre - seq.lameFin);
  }

  function _retirer(dispo, liste) {
    liste.forEach(t => {
      const n = dispo.get(t) - 1;
      if (n) dispo.set(t, n); else dispo.delete(t);
    });
  }

  /** Choisit les pièces qui remplissent le mieux une barre (sac à dos borné, puis emboîtement réel). */
  function _remplir(ctx, barre, dispo, imposees) {
    const { types, lame, cache } = ctx;
    const tient = liste => _reste(barre, _sequencer(types, liste, cache), lame) >= 0;
    if (imposees.length && !tient(imposees)) return [];
    const reste = new Map(dispo);
    _retirer(reste, imposees);
    let capacite = Math.floor((barre.purge ? barre.longueur - 2 * barre.purge - lame : barre.longueur + lame)
      - imposees.reduce((s, t) => s + types[t].pas, 0));
    let liste = imposees;
    for (let essai = 0; essai < 6 && capacite > 0; essai++) {
      const depuis = new Int32Array(capacite + 1).fill(-1);
      depuis[0] = 0;
      let mieux = 0;
      for (const [t, n] of reste) {
        const pas = types[t].pas;
        if (pas > capacite) continue;
        const utilise = new Int32Array(capacite + 1);
        for (let c = pas; c <= capacite; c++) {
          if (depuis[c] !== -1 || depuis[c - pas] === -1 || utilise[c - pas] >= n) continue;
          depuis[c] = t;
          utilise[c] = utilise[c - pas] + 1;
          if (c > mieux) mieux = c;
        }
        if (mieux === capacite) break;
      }
      const ajout = [];
      for (let c = mieux; c > 0; c -= types[depuis[c]].pas) ajout.push(depuis[c]);
      liste = [...imposees, ...ajout];
      if (!liste.length || tient(liste)) break;
      // L'emboîtement réel est moins serré que l'estimation : viser un peu plus court
      const seq = _sequencer(types, liste, cache);
      const depasse = seq.fin + (barre.purge ? 2 * barre.purge + lame + seq.lameFin : 0) - barre.longueur;
      capacite = Math.min(mieux - 1, Math.floor(mieux - depasse));
      if (essai === 5 || capacite <= 0) {
        while (liste.length > imposees.length && !tient(liste)) liste = liste.slice(0, -1);
      }
    }
    if (liste.some(t => !types[t].droite) || [...reste.keys()].some(t => !types[t].droite)) {
      const encore = new Map(reste);
      _retirer(encore, liste.slice(imposees.length));
      for (const t of [...encore.keys()].sort((a, b) => types[b].net - types[a].net)) {
        for (let n = encore.get(t); n > 0 && tient([...liste, t]); n--) liste = [...liste, t];
      }
    }
    return liste;
  }

  /** Complète un plan : barres du stock dans l'ordre donné, puis barres à commander. */
  function _construire(ctx, besoins, stock, plusGrandes) {
    const { types, lame, alea, commerciales, cache } = ctx;
    const dispo = new Map(besoins), barres = [];
    const seul = (t, b) => _reste(b, _sequencer(types, [t], cache), lame) >= 0;
    const choisir = b => {
      const possibles = [...dispo.keys()].filter(t => seul(t, b));
      if (!possibles.length) return [];
      const imposee = alea() < plusGrandes ? possibles.reduce((m, t) => types[t].longueur > types[m].longueur ? t : m) : null;
      return _remplir(ctx, b, new Map(possibles.map(t => [t, dispo.get(t)])), imposee === null ? [] : [imposee]);
    };
    for (const b of stock) {
      if (!dispo.size) break;
      const liste = choisir(b);
      if (!liste.length) continue;
      _retirer(dispo, liste);
      barres.push({ barre: b, liste });
    }
    while (dispo.size && commerciales.length) {
      const essais = commerciales.map(barre => ({ barre, liste: choisir(barre) })).filter(e => e.liste.length);
      if (!essais.length) break;
      const vide = e => _reste(e.barre, _sequencer(types, e.liste, cache), lame) / e.barre.longueur;
      essais.sort((a, b) => vide(a) - vide(b));
      const { liste } = essais[alea() < 0.75 ? 0 : Math.floor(alea() * essais.length)];
      _retirer(dispo, liste);
      const seq = _sequencer(types, liste, cache);
      barres.push({ barre: commerciales.find(c => _reste(c, seq, lame) >= 0), liste });
    }
    return barres;
  }

  function _comparer(a, b) {
    for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-6) return a[i] - b[i];
    return 0;
  }

  /**
   * Cherche le meilleur plan de coupe : le moins de métal acheté, puis le moins de perte
   * (restes courts, lame, purges, triangles), puis le moins de métal du stock entamé.
   * @param {Object} p
   * @param {{longueur, quantite, angleG?, angleD?, forme?}[]} p.pieces — forme : 'trapeze' | 'parallele'
   * @param {{id, longueur}[]} p.stock
   * @param {number[]} p.commerciales
   * @param {number} p.lame       — entier, mm
   * @param {number} p.chuteMin   — longueur à partir de laquelle un reste est gardé
   * @param {number} [p.purgeNeuf]  — bout retiré à chaque extrémité des barres neuves
   * @param {number} [p.purgeStock] — idem pour les barres du stock
   * @param {number} [p.hauteur]  — hauteur de la section dans le plan de coupe
   * @param {string} [p.symetrie] — voir plansDeCoupe
   */
  function optimiserDebit({ pieces, stock, commerciales, lame, chuteMin, purgeNeuf = 0, purgeStock = 0, hauteur = 0, symetrie = 'totale', dureeMax = 1500 }) {
    const types = [], besoins = new Map(), parCle = new Map();
    pieces.forEach(p => {
      const cle = clePiece(p);
      if (!parCle.has(cle)) { parCle.set(cle, types.length); types.push({ ..._preparer(p, types.length, lame, hauteur, symetrie), cle }); }
      const t = parCle.get(cle);
      besoins.set(t, (besoins.get(t) || 0) + p.quantite);
    });
    const ctx = {
      types, lame, cache: new Map(), alea: _hasard(20261222),
      commerciales: [...new Set(commerciales)].sort((a, b) => a - b).map(longueur => ({ id: null, longueur, purge: purgeNeuf })),
    };
    const { alea, cache } = ctx;
    const barresStock = stock.map(b => ({ id: b.id, longueur: b.longueur, purge: purgeStock })).sort((a, b) => a.longueur - b.longueur);
    const seul = (t, b) => _reste(b, _sequencer(types, [t], cache), lame) >= 0;

    const manquantes = new Map(), duStock = new Map(), courantes = new Map();
    besoins.forEach((n, t) => {
      const cible = ctx.commerciales.some(b => seul(t, b)) ? courantes : barresStock.some(b => seul(t, b)) ? duStock : manquantes;
      cible.set(t, n);
    });
    const placables = new Map([...duStock, ...courantes]);
    const mesurer = ({ barre, liste }) => {
      const reste = _reste(barre, _sequencer(types, liste, cache), lame);
      const garde = reste > 0 && reste >= chuteMin;
      const net = liste.reduce((s, t) => s + types[t].net, 0);
      return { reste, garde, net, perdu: barre.longueur - net - (garde ? reste : 0) };
    };
    const noter = plan => {
      let manque = 0, achete = 0, perte = 0, entame = 0;
      const n = new Map(placables);
      plan.forEach(e => {
        _retirer(n, e.liste);
        if (e.barre.id === null) achete += e.barre.longueur; else entame += e.barre.longueur;
        perte += mesurer(e).perdu;
      });
      n.forEach((q, t) => { manque += q * types[t].longueur; });
      return [manque, achete, perte, entame, plan.length];
    };

    let meilleur = [], note = noter(meilleur);
    const ordres = [barresStock, [...barresStock].reverse()];
    const fin = Date.now() + dureeMax;
    for (let i = 0; placables.size && i < 600 && (i < 4 || Date.now() < fin); i++) {
      const ordre = i < 4 ? ordres[i % 2]
        : barresStock.map(b => [alea(), b]).sort((a, b) => a[0] - b[0]).map(x => x[1]).filter(() => alea() > 0.08);
      const part = i < 2 ? 1 : i < 4 ? 0 : alea();
      let plan = [], reste = new Map(courantes), libres = ordre;
      if (duStock.size) {
        // Pièces trop longues pour les barres neuves : leur réserver d'abord les barres du stock
        plan = _construire({ ...ctx, commerciales: [] }, duStock, ordre, 1);
        plan.forEach(e => {
          const plus = _remplir(ctx, e.barre, new Map([...reste, ...e.liste.map(t => [t, e.liste.filter(x => x === t).length])]), e.liste);
          _retirer(reste, plus.slice(e.liste.length));
          e.liste = plus;
        });
        libres = ordre.filter(b => !plan.some(e => e.barre === b));
      }
      plan = [...plan, ..._construire(ctx, reste, libres, part)];
      const n = noter(plan);
      if (_comparer(n, note) < 0) { meilleur = plan; note = n; }
    }

    const nonPlacees = new Map([...manquantes, ...placables]);
    meilleur.forEach(e => _retirer(nonPlacees, e.liste));
    const fiche = t => ({ cle: types[t].cle, longueur: types[t].longueur, angleG: types[t].angleG, angleD: types[t].angleD, forme: types[t].forme });
    const res = { barres: [], nonPlacees: [...nonPlacees].map(([t, quantite]) => ({ ...fiche(t), quantite })), achete: 0, utile: 0, perte: 0, chutes: 0 };
    meilleur.forEach(e => {
      const m = mesurer(e), seq = _sequencer(types, e.liste, cache);
      const debut = e.barre.purge ? e.barre.purge + lame : 0;
      res.barres.push({
        id: e.barre.id, longueur: e.barre.longueur, purge: e.barre.purge, reste: m.reste, garde: m.garde,
        pieces: seq.suite.map(({ t, pose, x }) => {
          const { g, d } = types[t].poses[pose], a = debut + x, z = a + types[t].longueur;
          return { ...fiche(t), bas: [a + g.bas, z - d.bas], haut: [a + g.haut, z - d.haut] };
        }),
      });
      if (e.barre.id === null) res.achete += e.barre.longueur;
      if (m.garde) res.chutes += m.reste;
      res.utile += m.net;
      res.perte += m.perdu;
    });
    res.barres.sort((a, b) => (a.id === null) - (b.id === null) || a.longueur - b.longueur || b.pieces[0].longueur - a.pieces[0].longueur);
    return res;
  }

  /** Longueur de matière d'une pièce placée (moyenne haut/bas). */
  const _net = p => (p.bas[1] - p.bas[0] + p.haut[1] - p.haut[0]) / 2;

  /**
   * Priorité aux barres courtes : vide le stock de la plus courte à la plus longue, puis commande le reste.
   * Mêmes paramètres et même résultat que optimiserDebit.
   */
  function debitBarresCourtes(p) {
    const restantes = new Map(), affectees = new Map(), barres = [];
    p.pieces.forEach(x => {
      const cle = clePiece(x), deja = restantes.get(cle);
      restantes.set(cle, { ...x, quantite: x.quantite + (deja ? deja.quantite : 0) });
    });
    const aPlacer = () => [...restantes.values()].filter(x => x.quantite > 0);
    const retirer = pieces => pieces.forEach(x => restantes.get(x.cle).quantite--);
    const stock = [...p.stock].sort((a, b) => a.longueur - b.longueur);
    const seule = (pieces, options) => optimiserDebit({ ...p, dureeMax: 15, pieces, ...options });

    // Pièces trop longues pour les barres neuves : leur garder d'abord les barres du stock qui conviennent
    let longues = seule(aPlacer().map(x => ({ ...x, quantite: 1 })), { stock: [] }).nonPlacees.map(x => x.cle);
    for (const b of stock) {
      const pieces = aPlacer().filter(x => longues.includes(clePiece(x)));
      if (!pieces.length) break;
      const r = seule(pieces, { stock: [b], commerciales: [] }).barres[0];
      if (!r) continue;
      affectees.set(b.id, r.pieces);
      retirer(r.pieces);
    }
    for (const b of stock) {
      const imposees = affectees.get(b.id) || [];
      imposees.forEach(x => restantes.get(x.cle).quantite++);
      const pieces = aPlacer().filter(x => imposees.length || !longues.includes(clePiece(x)))
        .map(x => longues.includes(clePiece(x)) ? { ...x, quantite: imposees.filter(y => y.cle === clePiece(x)).length } : x).filter(x => x.quantite);
      if (!pieces.length) continue;
      const r = seule(pieces, { stock: [b], commerciales: imposees.length ? p.commerciales : [] }).barres.find(x => x.id === b.id);
      if (!r) continue;
      retirer(r.pieces);
      barres.push(r);
    }
    const fin = optimiserDebit({ ...p, pieces: aPlacer(), stock: [] });
    barres.push(...fin.barres);
    const res = { barres, nonPlacees: fin.nonPlacees, achete: fin.achete, utile: 0, perte: 0, chutes: 0 };
    barres.forEach(b => {
      const net = b.pieces.reduce((s, x) => s + _net(x), 0), chute = b.garde ? b.reste : 0;
      res.utile += net;
      res.chutes += chute;
      res.perte += b.longueur - net - chute;
    });
    // Si des pièces manquent alors que le calcul complet les place toutes, c'est lui qui a raison
    if (!res.nonPlacees.length) return res;
    const complet = optimiserDebit(p), manque = r => r.nonPlacees.reduce((s, x) => s + x.longueur * x.quantite, 0);
    return manque(complet) < manque(res) ? complet : res;
  }

  /** Deux pièces de même clé sont interchangeables (le repère n'en fait pas partie). */
  function clePiece({ longueur, angleG = 0, angleD = 0, forme }) {
    return [longueur, angleG, angleD, angleG && angleD && forme === 'parallele' ? 'parallele' : 'trapeze'].join('|');
  }

  /**
   * Lit un tableau collé : longueur en mm, quantité (1 par défaut), repère, angle gauche, angle droit (facultatifs).
   * Des colonnes de texte avant la longueur sont admises : `texte` contient la première, `nuance` celle du type S235 si elle y est.
   * Colonnes séparées par tabulation ou point-virgule.
   * @returns {{lignes: Array, erreurs: string[]}}
   */
  function lireTableau(texte) {
    const lignes = [], erreurs = [];
    const angle = x => { const a = parseFloat((x || '').replace(',', '.')); return a > 0 && a <= 75 ? a : 0; };
    texte.split(/\r?\n/).forEach((brut, i) => {
      if (!brut.trim()) return;
      const c = brut.split(/[\t;]/).map(x => x.trim());
      const k = c.findIndex(x => /^\d[\d\s\u00a0\u202f]*([.,]\d+)?$/.test(x));
      const nombre = x => Math.round(parseFloat((x || '').replace(/\s/g, '').replace(',', '.')));
      const longueur = nombre(c[k]), quantite = c[k + 1] ? nombre(c[k + 1]) : 1;
      if (k >= 0 && longueur > 0 && quantite > 0) lignes.push({ longueur, quantite, repere: c[k + 2] || '', angleG: angle(c[k + 3]), angleD: angle(c[k + 4]), texte: k > 0 ? c[0] : '', nuance: (c.slice(1, Math.max(k, 1)).find(x => /^S\d{3}/i.test(x)) || '').slice(0, 4).toUpperCase() });
      else if (i > 0) erreurs.push(`Ligne ${i + 1} : « ${brut.trim().slice(0, 60)} »`);
    });
    return { lignes, erreurs };
  }

  const api = { nomProfil, cleProfil, memeProfil, clesBarre, plansDeCoupe, pieceRealisable, clePiece, optimiserDebit, debitBarresCourtes, lireTableau };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.CalculsDebit = api;
})(typeof window !== 'undefined' ? window : globalThis);
