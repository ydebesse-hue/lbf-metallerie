/**
 * calculs-profils.js — Fiches de la bibliothèque de profilés (sans DOM), testé par tests/calculs-profils.test.js
 * Une fiche = une taille de profil. Un tube à chaud et à froid de même taille forme une fiche à deux variantes.
 */
(function (racine) {
  'use strict';

  const { nomProfil, cleProfil, clesBarre } = typeof require === 'function' ? require('./calculs-debit.js') : racine.CalculsDebit;
  const { PI } = Math;

  /** Forme de la coupe : I, U, L, T (tube carré ou rectangulaire), C (rond), P (plat), Q (carré plein). */
  function forme(serie) {
    if (/^(IPE|IPN|HE)/.test(serie)) return 'I';
    if (/^UP/.test(serie)) return 'U';
    if (/^L/.test(serie))  return 'L';
    return { SHS: 'T', RHS: 'T', CHS: 'C', Rond: 'C', Plat: 'P' }[serie] || 'Q';
  }

  /** Surface extérieure en m² par mètre, d'après les dimensions en mm. Approchée pour les ailes inclinées (IPN, UPN). */
  function surface(s) {
    const cotes = {
      I: () => 2 * s.h + 4 * s.b - 2 * s.tw - (8 - 2 * PI) * (s.r || 0),
      U: () => 2 * s.h + 4 * s.b - 2 * s.tw - (4 - PI) * (s.r || 0),
      L: () => 2 * (s.a + s.b) - (4 - PI) * (s.r1 || 0),   // congé intérieur r1, deux bouts arrondis r1/2
      T: () => 2 * (s.a + (s.b || s.a)) - (8 - 2 * PI) * (s.re || 0),
      C: () => PI * s.d,
      P: () => 2 * (s.b + s.e),
      Q: () => 4 * s.a,
    };
    return cotes[forme(s.serie)]() / 1000;
  }

  /** Hauteur et largeur hors tout ; un plat est donné par sa largeur puis son épaisseur. */
  function encombrement(s) {
    if (s.serie === 'Plat') return { hauteur: s.b, largeur: s.e };
    const hauteur = s.h ?? s.a ?? s.d;
    return { hauteur, largeur: s.b ?? hauteur };
  }

  function dimensions(s) {
    const f = forme(s.serie);
    if (f === 'I' || f === 'U') return [['Hauteur', s.h], ['Largeur', s.b], ['Épaisseur âme', s.tw], ['Épaisseur ailes', s.tf], ['Rayon', s.r]];
    if (f === 'L') return [['Hauteur', s.a], ['Largeur', s.b], ['Épaisseur', s.t]];
    if (f === 'T') return [['Hauteur', s.a], ['Largeur', s.b ?? s.a], ['Épaisseur', s.e], ['Rayon extérieur', s.re]].filter(x => x[1]);
    if (f === 'C') return [['Diamètre', s.d], ['Épaisseur', s.e]].filter(x => x[1]);
    return f === 'P' ? [['Largeur', s.b], ['Épaisseur', s.e]] : [['Côté', s.a]];
  }

  /** Familles de la bibliothèque → liste de fiches { nom, serie, designation, norme, variantes, hauteur, largeur }. */
  function fiches(familles) {
    const parNom = new Map();
    familles.forEach(f => f.sections.forEach(s => {
      const nom = nomProfil(s);
      if (parNom.has(nom)) { parNom.get(nom).variantes.push(s); return; }
      parNom.set(nom, {
        nom, serie: s.serie, norme: f.norme || '', variantes: [s], ...encombrement(s),
        designation: nom.startsWith(`${s.serie} `) ? nom.slice(s.serie.length + 1) : nom,
      });
    }));
    return [...parNom.values()];
  }

  const _net = x => cleProfil(x);

  /**
   * Recherche : « ipe 200 », « 100x50 », « h 100 », « h100 b55 », ou un nombre seul (hauteur ou taille).
   * Les dimensions sont acceptées à 4 mm près.
   */
  function chercherProfils(liste, requete) {
    const q = _net(requete);
    if (!q) return liste;
    const proche = (a, b) => Math.abs(a - Number(b)) <= 4;
    const cote = /^(?:h([\d.]+))?(?:[bl]([\d.]+))?$/.exec(q);
    if (cote) return liste.filter(f => (!cote[1] || proche(f.hauteur, cote[1])) && (!cote[2] || proche(f.largeur, cote[2])));
    const format = /^([\d.]+)x([\d.]+)$/.exec(q), seul = /^[\d.]+$/.test(q);
    return liste.filter(f => {
      if (seul) return proche(f.hauteur, q) || _net(f.designation).split(/[^\d.]+/).includes(q);
      return _net(f.nom).includes(q) || (format && proche(f.hauteur, format[1]) && proche(f.largeur, format[2]));
    });
  }

  /** Range les barres du stock par nom de fiche. */
  function stockParProfil(liste, barres) {
    const parCle = new Map(liste.map(f => [cleProfil(f.nom), f.nom])), res = new Map();
    barres.forEach(b => {
      const cle = clesBarre(b).find(c => parCle.has(c));
      if (!cle) return;
      const nom = parCle.get(cle);
      if (!res.has(nom)) res.set(nom, []);
      res.get(nom).push(b);
    });
    res.forEach(l => l.sort((a, b) => b.longueur_m - a.longueur_m || a.id.localeCompare(b.id)));
    return res;
  }

  const api = { forme, surface, encombrement, dimensions, fiches, chercherProfils, stockParProfil };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.CalculsProfils = api;
})(typeof window !== 'undefined' ? window : globalThis);
