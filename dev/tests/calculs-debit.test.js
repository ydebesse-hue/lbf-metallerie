const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../js/calculs-debit.js');

const base = { stock: [], commerciales: [6000, 12000], lame: 3, chuteMin: 500 };
const calc = p => D.optimiserDebit({ ...base, ...p });

/** Le plan doit toujours être réalisable, quoi que trouve l'optimisation. */
function verifier(p, r) {
  const lame = p.lame ?? base.lame, coupees = new Map(), vues = new Set();
  r.barres.forEach(b => {
    const longueurs = b.pieces.reduce((s, x) => s + x, 0);
    assert.ok(longueurs + (b.pieces.length - 1) * lame <= b.longueur, `barre ${b.id} trop remplie`);
    assert.equal(b.reste, D.resteApres(b.longueur, b.pieces, lame));
    if (b.id !== null) {
      assert.ok(!vues.has(b.id), `barre ${b.id} utilisée deux fois`);
      vues.add(b.id);
      assert.equal(p.stock.find(s => s.id === b.id).longueur, b.longueur);
    }
    b.pieces.forEach(l => coupees.set(l, (coupees.get(l) || 0) + 1));
  });
  r.nonPlacees.forEach(x => coupees.set(x.longueur, (coupees.get(x.longueur) || 0) + x.quantite));
  const voulues = new Map();
  p.pieces.forEach(x => voulues.set(x.longueur, (voulues.get(x.longueur) || 0) + x.quantite));
  assert.deepEqual([...coupees].sort(), [...voulues].sort());
  assert.equal(r.utile + r.sciure + r.perte + r.chutes, r.barres.reduce((s, b) => s + b.longueur, 0));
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
  assert.deepEqual(r.nonPlacees, [{ longueur: 2000, quantite: 2 }]);
});

test('pièce trop longue pour tout, et pièce qui n\'entre que dans le stock', () => {
  const p = { stock: [{ id: 'A', longueur: 14000 }], commerciales: [6000], pieces: [{ longueur: 13000, quantite: 1 }, { longueur: 15000, quantite: 1 }, { longueur: 900, quantite: 2 }] };
  const r = calc(p);
  verifier(p, r);
  assert.deepEqual(r.nonPlacees, [{ longueur: 15000, quantite: 1 }]);
  assert.equal(r.barres.find(b => b.id === 'A').pieces[0], 13000);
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
  const r = D.lireTableau('Longueur\tQté\tRepère\n2 350\t4\tP1\n1800,4\nIPE 160\tS235\t950\t2\n\nabc\t1x');
  assert.deepEqual(r.lignes, [
    { longueur: 2350, quantite: 4, repere: 'P1', texte: '' },
    { longueur: 1800, quantite: 1, repere: '', texte: '' },
    { longueur: 950, quantite: 2, repere: '', texte: 'IPE 160' }]);
  assert.equal(r.erreurs.length, 1);
});
