const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../js/calculs-debit.js');

const base = { stock: [], commerciales: [6000, 12000], lame: 3, chuteMin: 500 };
const calc = p => D.optimiserDebit({ ...base, ...p });

/** Contrôle indépendant : le plan doit être réalisable à la scie, quoi que trouve l'optimisation. */
function verifier(p, r) {
  const q = { ...base, purgeNeuf: 0, purgeStock: 0, hauteur: 0, ...p }, tan = a => Math.tan((a || 0) * Math.PI / 180);
  const coupees = new Map(), vues = new Set(), eps = 1e-3;
  r.barres.forEach(b => {
    const purge = b.id === null ? q.purgeNeuf : q.purgeStock;
    b.pieces.forEach((x, k) => {
      const [bg, bd] = x.bas, [hg, hd] = x.haut, prec = b.pieces[k - 1];
      assert.ok(Math.abs(Math.max(bd, hd) - Math.min(bg, hg) - x.longueur) < eps, 'longueur hors tout');
      const biais = [Math.abs(bg - hg), Math.abs(bd - hd)].sort((m, n) => m - n), voulu = [q.hauteur * tan(x.angleG), q.hauteur * tan(x.angleD)].sort((m, n) => m - n);
      biais.forEach((v, n) => assert.ok(Math.abs(v - voulu[n]) < eps, 'angle'));
      if (x.angleG && x.angleD) assert.equal((hg - bg) * (hd - bd) > 0, x.forme === 'parallele', 'forme');
      const lameMin = prec ? q.lame / Math.cos(Math.atan(Math.max(Math.abs(prec.bas[1] - prec.haut[1]), Math.abs(bg - hg)) / (q.hauteur || 1))) : 0;
      const gauche = prec ? [prec.bas[1], prec.haut[1]] : [purge ? purge + q.lame : 0, purge ? purge + q.lame : 0];
      assert.ok(bg - gauche[0] >= lameMin - eps && hg - gauche[1] >= lameMin - eps, 'les pièces se chevauchent');
      assert.ok(Math.max(bd, hd) <= b.longueur - purge - (purge ? q.lame : 0) + eps, 'dépasse la barre');
      coupees.set(x.cle, (coupees.get(x.cle) || 0) + 1);
    });
    const bout = Math.max(...b.pieces.at(-1).bas, ...b.pieces.at(-1).haut);
    assert.ok(b.reste <= b.longueur - bout + eps);
    if (b.id !== null) {
      assert.ok(!vues.has(b.id), `barre ${b.id} utilisée deux fois`);
      vues.add(b.id);
      assert.equal(p.stock.find(s => s.id === b.id).longueur, b.longueur);
    }
  });
  r.nonPlacees.forEach(x => coupees.set(x.cle, (coupees.get(x.cle) || 0) + x.quantite));
  const voulues = new Map();
  p.pieces.forEach(x => voulues.set(D.clePiece(x), (voulues.get(D.clePiece(x)) || 0) + x.quantite));
  assert.deepEqual([...coupees].sort(), [...voulues].sort());
  assert.ok(Math.abs(r.utile + r.perte + r.chutes - r.barres.reduce((s, b) => s + b.longueur, 0)) < eps);
}

test('exemple IPE 160 : stock utilisé, une barre de 12 m à commander', () => {
  const p = { stock: [{ id: 'P6', longueur: 1000 }, { id: 'P7', longueur: 5000 }, { id: 'P8', longueur: 5000 }],
    pieces: [{ longueur: 2350, quantite: 4 }, { longueur: 1800, quantite: 3 }, { longueur: 950, quantite: 2 }] };
  const r = calc(p);
  verifier(p, r);
  assert.equal(r.achete, 12000);
  assert.deepEqual(r.nonPlacees, []);
});

test('la lame compte : 2 × 3000 ne tiennent pas dans 6000 + une lame', () => {
  const p = { pieces: [{ longueur: 3000, quantite: 2 }] };
  verifier(p, calc(p));
  assert.equal(calc(p).achete, 12000);
  assert.equal(calc({ ...p, lame: 0 }).achete, 6000);
});

test('une pièce de la longueur exacte de la barre passe', () => {
  const p = { pieces: [{ longueur: 6000, quantite: 1 }] };
  const r = calc(p);
  verifier(p, r);
  assert.equal(r.achete, 6000);
  assert.equal(r.barres[0].reste, 0);
});

test('préfère la chute à une barre neuve', () => {
  const p = { stock: [{ id: 'A', longueur: 12000 }, { id: 'B', longueur: 1600 }], pieces: [{ longueur: 1500, quantite: 1 }] };
  const r = calc({ ...p, chuteMin: 50 });
  assert.deepEqual(r.barres.map(b => b.id), ['B']);
});

test('sans barre commerciale, signale ce qui manque', () => {
  const p = { stock: [{ id: 'A', longueur: 3000 }], commerciales: [], pieces: [{ longueur: 2000, quantite: 3 }] };
  const r = calc(p);
  verifier(p, r);
  assert.deepEqual(r.nonPlacees.map(x => [x.longueur, x.quantite]), [[2000, 2]]);
});

test('pièce trop longue pour tout, et pièce qui n\'entre que dans le stock', () => {
  const p = { stock: [{ id: 'A', longueur: 14000 }], commerciales: [6000], pieces: [{ longueur: 13000, quantite: 1 }, { longueur: 15000, quantite: 1 }, { longueur: 900, quantite: 2 }] };
  const r = calc(p);
  verifier(p, r);
  assert.deepEqual(r.nonPlacees.map(x => [x.longueur, x.quantite]), [[15000, 1]]);
  assert.equal(r.barres.find(b => b.id === 'A').pieces[0].longueur, 13000);
});

test('200 débits tirés au hasard sont tous réalisables et proches du minimum théorique', () => {
  let g = 7; const h = n => (g = (g * 48271) % 2147483647) % n;
  let achete = 0, mini = 0;
  for (let i = 0; i < 200; i++) {
    const p = { dureeMax: 30, lame: h(5), commerciales: [6000, 12000],
      stock: Array.from({ length: h(5) }, (_, k) => ({ id: 'S' + k, longueur: 800 + h(6000) })),
      pieces: Array.from({ length: 1 + h(5) }, () => ({ longueur: 300 + h(4500), quantite: 1 + h(6) })) };
    const r = calc(p);
    verifier(p, r);
    assert.deepEqual(r.nonPlacees, []);
    const besoin = p.pieces.reduce((s, x) => s + x.longueur * x.quantite, 0) - p.stock.reduce((s, b) => s + b.longueur, 0);
    achete += r.achete; mini += Math.max(0, Math.ceil(besoin / 6000) * 6000);
  }
  assert.ok(achete / mini < 1.2, `ratio ${achete / mini}`);
});

test('onglets à 45° : les trapèzes s\'emboîtent tête-bêche', () => {
  // 6 × 1000 en 100 de haut : 6100 mis bout à bout, mais 5 emboîtements de 100 mm
  const p = { hauteur: 100, commerciales: [6000], pieces: [{ longueur: 1000, quantite: 6, angleG: 45, angleD: 45 }] };
  const r = calc(p);
  verifier(p, r);
  assert.equal(r.barres.length, 1);
  const c = calc({ ...p, symetrie: 'aucune' });
  verifier(p, c);
  assert.equal(c.barres.length, 2, 'une cornière ne peut pas être retournée');
});

test('un parallélogramme s\'emboîte sans retournement', () => {
  const p = { hauteur: 100, symetrie: 'aucune', commerciales: [6000], pieces: [{ longueur: 1000, quantite: 6, angleG: 45, angleD: 45, forme: 'parallele' }] };
  const r = calc(p);
  verifier(p, r);
  assert.equal(r.barres.length, 1);
});

test('purge : deux bouts et deux traits de lame en moins', () => {
  const p = q => ({ purgeNeuf: 20, commerciales: [6000], pieces: [{ longueur: q, quantite: 1 }] });
  verifier(p(5954), calc(p(5954)));
  assert.equal(calc(p(5954)).barres.length, 1); // 20 + 3 + 5954 + 3 + 20
  assert.equal(calc(p(5955)).nonPlacees.length, 1);
  const s = { purgeNeuf: 20, stock: [{ id: 'A', longueur: 2000 }], pieces: [{ longueur: 2000, quantite: 1 }] };
  assert.equal(calc(s).barres[0].id, 'A', 'sans purge sur le stock, la barre sert entière');
});

test('150 débits avec angles et purges tirés au hasard sont tous réalisables', () => {
  let g = 11; const h = n => (g = (g * 48271) % 2147483647) % n;
  for (let i = 0; i < 150; i++) {
    const p = { dureeMax: 30, lame: h(5), hauteur: 20 + h(300), symetrie: ['totale', 'demi', 'aucune'][h(3)], purgeNeuf: h(3) * 10, purgeStock: h(2) * 15, commerciales: [6000, 12000],
      stock: Array.from({ length: h(4) }, (_, k) => ({ id: 'S' + k, longueur: 1500 + h(12000) })),
      pieces: Array.from({ length: 1 + h(4) }, () => ({ longueur: 1200 + h(4000), quantite: 1 + h(6), angleG: [0, 0, 30, 45, 60][h(5)], angleD: [0, 22.5, 45, 45][h(4)], forme: h(2) ? 'parallele' : 'trapeze' })) };
    p.pieces = p.pieces.filter(x => D.pieceRealisable(x, p.hauteur));
    const r = calc(p);
    verifier(p, r);
    assert.deepEqual(r.nonPlacees, []);
  }
});

test('plans de coupe selon la famille', () => {
  const s = (serie, d) => D.plansDeCoupe({ serie, ...d }).map(p => [p.hauteur, p.symetrie]);
  assert.deepEqual(s('IPE', { h: 160, b: 82 }), [[160, 'totale'], [82, 'totale']]);
  assert.deepEqual(s('UPN', { h: 100, b: 50 }), [[100, 'demi'], [50, 'aucune']]);
  assert.deepEqual(s('L égale', { a: 40, b: 40 }), [[40, 'aucune'], [40, 'aucune']]);
  assert.deepEqual(s('SHS', { a: 50, e: 3 }), [[50, 'totale']]);
  assert.deepEqual(s('Plat', { b: 60, e: 8 }), [[60, 'totale'], [8, 'totale']]);
  assert.deepEqual(s('CHS', { d: 76.1, e: 3 }), [[76.1, 'totale']]);
});

test('reconnaît les profils du stock', () => {
  const b = (section_type, designation) => ({ section_type, designation });
  assert.ok(D.memeProfil(b('IPE', '160'), 'IPE 160'));
  assert.ok(D.memeProfil(b('RHS', '100×50×4'), 'RHS 100x50x4'));
  assert.ok(D.memeProfil(b('L égale', '40×40×4'), 'L 40×40×4'));
  assert.ok(D.memeProfil(b('CHS', '76.1×3'), 'ø76.1×3'));
  assert.ok(!D.memeProfil(b('IPE A', '160'), 'IPE 160'));
  assert.ok(!D.memeProfil(b('HEA', '160'), 'HEB 160'));
});

test('tableau collé depuis Excel : en-tête, colonnes en trop, quantité absente, erreurs', () => {
  const r = D.lireTableau('Longueur\tQté\tRepère\tG\tD\n2 350\t4\tP1\t45\t22,5°\n1800,4\nIPE 160\tS235\t950\t2\n\nabc\t1x');
  assert.deepEqual(r.lignes, [
    { longueur: 2350, quantite: 4, repere: 'P1', angleG: 45, angleD: 22.5, texte: '', nuance: '' },
    { longueur: 1800, quantite: 1, repere: '', angleG: 0, angleD: 0, texte: '', nuance: '' },
    { longueur: 950, quantite: 2, repere: '', angleG: 0, angleD: 0, texte: 'IPE 160', nuance: 'S235' }]);
  assert.equal(r.erreurs.length, 1);
});

test('barres courtes d\'abord : plan réalisable, jamais plus de manque, stock vidé par le petit bout', () => {
  let graine = 7;
  const h = n => (graine = (graine * 48271) % 2147483647) % n;
  for (let i = 0; i < 60; i++) {
    const p = { pieces: Array.from({ length: 1 + h(4) }, () => ({ longueur: 300 + h(7000), quantite: 1 + h(4), ...(i % 3 ? {} : { angleG: h(46), angleD: h(46) }) })),
      stock: Array.from({ length: h(7) }, (_, k) => ({ id: `P${k}`, longueur: 500 + h(9000) })),
      commerciales: i % 5 ? [6000] : [], purgeNeuf: 30, hauteur: 100, dureeMax: 60 };
    const court = D.debitBarresCourtes({ ...base, ...p }), manque = r => r.nonPlacees.reduce((s, x) => s + x.longueur * x.quantite, 0);
    verifier(p, court);
    assert.ok(manque(court) <= manque(calc(p)) + 1e-6);
  }
  const r = D.debitBarresCourtes({ ...base, dureeMax: 200, pieces: [{ longueur: 1000, quantite: 3 }], stock: [{ id: 'L', longueur: 12000 }, { id: 'C', longueur: 1100 }, { id: 'M', longueur: 2300 }] });
  assert.deepEqual(r.barres.map(b => b.id), ['C', 'M']);
});

test('barres courtes : une pièce trop longue pour le commerce garde sa barre du stock', () => {
  const r = D.debitBarresCourtes({ ...base, dureeMax: 200, commerciales: [6000], pieces: [{ longueur: 7000, quantite: 1 }, { longueur: 2900, quantite: 3 }], stock: [{ id: 'A', longueur: 9000 }] });
  assert.deepEqual(r.nonPlacees, []);
  assert.equal(r.barres.find(b => b.id === 'A').pieces[0].longueur, 7000);
});

test('tableau collé : la nuance est reconnue entre le profil et la longueur', () => {
  assert.equal(D.lireTableau('HEA 100\tS275JR\t2500\t2').lignes[0].nuance, 'S275');
  assert.equal(D.lireTableau('2500\t2').lignes[0].nuance, '');
});

test('nom d\'un tube : son type est ajouté, les autres profils sont déjà nommés', () => {
  assert.equal(D.nomProfil({ serie: 'RHS', desig: '100×50×4' }), 'RHS 100×50×4');
  assert.equal(D.nomProfil({ serie: 'CHS', desig: 'ø48.3×3' }), 'CHS ø48.3×3');
  assert.equal(D.nomProfil({ serie: 'L égale', desig: 'L 50×50×5' }), 'L 50×50×5');
  assert.ok(D.memeProfil({ section_type: 'RHS', designation: '100x50x4' }, 'RHS 100×50×4'));
  assert.ok(D.memeProfil({ section_type: 'CHS', designation: 'ø48.3×3' }, 'CHS ø48.3×3'));
});

test('bibliothèque de secours : les masses correspondent aux dimensions', () => {
  const PI = Math.PI;
  const aire = {
    I: s => 2 * s.b * s.tf + (s.h - 2 * s.tf) * s.tw + (4 - PI) * s.r ** 2,
    U: s => 2 * s.b * s.tf + (s.h - 2 * s.tf) * s.tw + (2 - PI / 2) * s.r ** 2,
    L: s => s.t * (s.a + s.b - s.t) + (1 - PI / 4) * s.r1 ** 2 / 2,
    T: s => 2 * s.e * (s.a + (s.b || s.a) - 2 * s.e) - (4 - PI) * (s.re ** 2 - s.ri ** 2),
    C: s => PI * s.e * (s.d - s.e),
  };
  const type = s => /^(IPE|HE)/.test(s) ? 'I' : s === 'UPE' ? 'U' : /^L/.test(s) ? 'L' : /^[SR]HS$/.test(s) ? 'T' : s === 'CHS' ? 'C' : null;
  let n = 0;
  require('../data/sections.json').standard.flatMap(f => f.sections).forEach(s => {
    const f = aire[type(s.serie)];
    if (!f) return;
    n++;
    assert.ok(Math.abs(f(s) * 7.85e-3 / s.pml - 1) < 0.015, `${s.serie} ${s.desig} : ${(f(s) * 7.85e-3).toFixed(2)} calculé, ${s.pml} indiqué`);
  });
  assert.ok(n > 300);
});
