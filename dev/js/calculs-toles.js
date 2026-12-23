/**
 * calculs-toles.js — Besoins en tôles, part du stock et commande (sans DOM), testé par tests/calculs-toles.test.js
 * Le calcul se fait en surface : il ne vérifie pas que chaque pièce tient dans une tôle.
 */
(function (racine) {
  'use strict';

  const DENSITE = 7.85;   // kg par m² et par mm d'épaisseur

  /** « 1 250,5 » ou « 1250.5 » → 1250.5 ; vide, négatif ou illisible → 0. */
  function nombre(texte) {
    return Math.max(0, parseFloat(String(texte ?? '').replace(/\s/g, '').replace(',', '.')) || 0);
  }

  /** « 1500×3000 », « 1500 x 3000 » → [1500, 3000], ou null. */
  function lireFormat(texte) {
    const r = /^\s*(\d{2,5})\s*[x×*]\s*(\d{2,5})\s*$/i.exec(texte || '');
    return r ? [Number(r[1]), Number(r[2])] : null;
  }

  function surfaceFormat(texte) {
    const f = lireFormat(texte);
    return f ? f[0] * f[1] / 1e6 : 0;
  }

  const _surface = t => (t.largeur_mm || 0) * (t.longueur_mm || 0) / 1e6;
  const _entier = x => Math.ceil(x - 1e-9);

  /**
   * Une tôle du stock convient-elle ? Sans nuance renseignée, elle compte comme du S235 (noir)
   * ou comme la nuance demandée (autres types) : `aVerifier` le signale.
   */
  function convient(tole, { type, epaisseur, nuance }) {
    if (tole.type_tole !== type || Number(tole.epaisseur_mm) !== Number(epaisseur)) return false;
    if (!nuance || tole.classe_acier === nuance) return true;
    return !tole.classe_acier && (type !== 'noir' || nuance === 'S235');
  }

  /** Tôles à prendre (chutes d'abord si admises, puis les plus grandes) et nombre à commander pour couvrir un besoin en m². */
  function couvrir(ligne, besoin, stock, { chutes = false, prises = new Map() } = {}) {
    const candidates = stock.filter(t => t.disponibilite === 'disponible' && t.statut === 'valide' && _surface(t) > 0
      && (chutes || !t.is_chute) && convient(t, ligne))
      .sort((a, b) => !!b.is_chute - !!a.is_chute || _surface(b) - _surface(a) || a.id.localeCompare(b.id));
    let reste = besoin;
    const aPrendre = [];
    for (const t of candidates) {
      if (reste <= 1e-9) break;
      const libre = (t.quantite || 0) - (prises.get(t.id) || 0);
      const nb = Math.min(libre, _entier(reste / _surface(t)));
      if (nb <= 0) continue;
      prises.set(t.id, (prises.get(t.id) || 0) + nb);
      aPrendre.push({ id: t.id, nb, format: `${t.largeur_mm}×${t.longueur_mm}`, lieu: t.lieu_stockage || '', chute: !!t.is_chute, surface: nb * _surface(t),
        aVerifier: !!ligne.nuance && !t.classe_acier });
      reste -= nb * _surface(t);
    }
    const s = surfaceFormat(ligne.format), aCommander = reste > 1e-9 && s ? _entier(reste / s) : 0;
    return { aPrendre, nb: aPrendre.reduce((n, x) => n + x.nb, 0), surfacePrise: aPrendre.reduce((n, x) => n + x.surface, 0), aCommander };
  }

  /**
   * Calcule toutes les lignes ; une tôle prise par une ligne n'est plus disponible pour la suivante.
   * @param {{type, epaisseur, nuance, format, besoins: Object<string, number>}[]} lignes — besoins en kg par chantier
   * @returns {{lignes: Array, alertes: Array}} alertes : épaisseurs qui passeront sous leur seuil
   */
  function repartir(lignes, stock, { marge = 0, chutes = false, seuils = {} } = {}) {
    const prises = new Map();
    const res = lignes.map(l => {
      const kg = Object.values(l.besoins).reduce((a, b) => a + (b || 0), 0), net = kg / (l.epaisseur * DENSITE), besoin = net * (1 + marge / 100);
      return { kg, net, besoin, ...couvrir(l, besoin, stock, { chutes, prises }) };
    });
    const alertes = [], vues = new Set();
    lignes.forEach((l, i) => {
      const cle = `${l.type}|${l.epaisseur}`, seuil = Number(seuils[l.epaisseur]) || 0;
      if (!seuil || vues.has(cle) || !res.some((r, k) => r.nb && lignes[k].type === l.type && Number(lignes[k].epaisseur) === Number(l.epaisseur))) return;
      vues.add(cle);
      const reste = stock.filter(t => t.statut === 'valide' && t.type_tole === l.type && Number(t.epaisseur_mm) === Number(l.epaisseur))
        .reduce((s, t) => s + ((t.quantite || 0) - (prises.get(t.id) || 0)) * _surface(t), 0);
      if (reste < seuil) alertes.push({ type: l.type, epaisseur: l.epaisseur, reste, seuil });
    });
    return { lignes: res, alertes };
  }

  const cleLigne = l => [l.type, l.epaisseur, l.nuance, l.format].join('|');

  /** Lignes de commande : le calcul, corrigé par les quantités saisies et les lignes décochées. */
  function lignesCommande(lignes, resultats, { quantites = {}, exclues = [] } = {}) {
    const parCle = new Map();
    lignes.forEach((l, i) => {
      const nb = resultats[i].aCommander, cle = cleLigne(l);
      if (!nb) return;
      if (parCle.has(cle)) parCle.get(cle).calcule += nb;
      else parCle.set(cle, { cle, type: l.type, epaisseur: l.epaisseur, nuance: l.nuance, format: l.format, calcule: nb });
    });
    return [...parCle.values()].map(l => {
      const nb = quantites[l.cle] ?? l.calcule, surface = nb * surfaceFormat(l.format);
      return { ...l, nb, surface, poids: surface * l.epaisseur * DENSITE, retenue: !exclues.includes(l.cle) };
    });
  }

  /** Une des trois valeurs donne les deux autres. */
  function convertir({ epaisseur, format }, source, valeur) {
    const s = surfaceFormat(format), kgM2 = epaisseur * DENSITE;
    const m2 = source === 'kg' ? valeur / kgM2 : source === 'm2' ? valeur : valeur * s;
    return { kg: m2 * kgM2, m2, nb: s ? _entier(m2 / s) : 0 };
  }

  const api = { DENSITE, nombre, lireFormat, surfaceFormat, convient, couvrir, repartir, cleLigne, lignesCommande, convertir };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.CalculsToles = api;
})(typeof window !== 'undefined' ? window : globalThis);
