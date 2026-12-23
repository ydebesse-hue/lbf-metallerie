const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/calculs-profils.js');
const familles = require('../data/sections.json').standard;
const fiches = P.fiches(familles);
const fiche = nom => fiches.find(f => f.nom === nom);
const noms = q => P.chercherProfils(fiches, q).map(f => f.nom);

test('surfaces extérieures conformes aux catalogues (m²/m)', () => {
  const attendu = { 'IPE 200': 0.768, 'IPE 300': 1.16, 'HEA 100': 0.561, 'HEB 200': 1.15, 'HEM 300': 1.83, 'UPE 200': 0.697, 'L 100×100×10': 0.390, 'CHS ø48.3×3': 0.152, 'SHS 100×100×5': 0.387, 'RHS 100×50×4': 0.290, 'Plat 60×6': 0.132 };
  Object.entries(attendu).forEach(([nom, v]) => assert.ok(Math.abs(P.surface(fiche(nom).variantes[0]) / v - 1) < 0.01, `${nom} : ${P.surface(fiche(nom).variantes[0]).toFixed(3)} au lieu de ${v}`));
  // Ailes inclinées : valeur approchée
  assert.ok(Math.abs(P.surface(fiche('UPN 100').variantes[0]) / 0.372 - 1) < 0.03);
});

test('une fiche par taille, un tube à chaud et à froid réunis', () => {
  assert.equal(new Set(fiches.map(f => f.nom)).size, fiches.length);
  assert.deepEqual(fiche('RHS 100×50×4').variantes.map(v => v.fabrication), ['chaud', 'froid']);
  assert.equal(fiche('RHS 100×50×4').designation, '100×50×4');
  assert.equal(fiches.reduce((s, f) => s + f.variantes.length, 0), familles.flatMap(f => f.sections).length);
  fiches.forEach(f => f.variantes.forEach(v => {
    assert.ok(f.hauteur > 0 && f.largeur > 0 && P.surface(v) > 0 && v.pml > 0, f.nom);
    P.dimensions(v).forEach(([t, x]) => assert.ok(x > 0, `${f.nom} ${t}`));
  }));
});

test('recherche par nom, format ou dimensions', () => {
  assert.deepEqual(noms('ipe 200'), ['IPE 200']);
  assert.deepEqual(noms('RHS 100x50x4'), ['RHS 100×50×4']);
  assert.deepEqual(noms('100 × 50 × 4'), ['RHS 100×50×4']);
  assert.ok(noms('100x50').includes('RHS 100×50×3') && noms('100x50').includes('UPN 100') && !noms('100x50').includes('HEB 100'));
  assert.ok(noms('h 100').includes('HEA 100') && !noms('h 100').includes('IPE 120'));
  assert.ok(noms('h100 b55').includes('IPE 100') && !noms('h100 b55').includes('HEB 100'));
  assert.ok(noms('48,3').includes('CHS ø48.3×3'));
  assert.ok(noms('hea').every(n => n.startsWith('HEA')));
  assert.equal(noms('  ').length, fiches.length);
  assert.deepEqual(noms('zzz'), []);
});

test('stock rangé par profil, quelle que soit l\'écriture de la désignation', () => {
  const b = (id, section_type, designation, longueur_m) => ({ id, section_type, designation, longueur_m });
  const s = P.stockParProfil(fiches, [b('1', 'RHS', '100x50x4', 2), b('2', 'RHS', '100×50×4', 6), b('3', 'L égale', 'L 50×50×5', 3), b('4', 'L égale', '50×50×5', 4), b('5', 'IPE A', '120', 2), b('6', 'Divers', 'x', 1), b('7', 'Plat', '60×6', 4)]);
  assert.deepEqual(s.get('RHS 100×50×4').map(x => x.id), ['2', '1']);
  assert.deepEqual(s.get('L 50×50×5').map(x => x.id).sort(), ['3', '4']);
  assert.deepEqual([...s.keys()].sort(), ['IPE A 120', 'L 50×50×5', 'Plat 60×6', 'RHS 100×50×4']);
});
