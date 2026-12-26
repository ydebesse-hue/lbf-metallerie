process.env.TZ = 'Europe/Paris';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/calculs-stock.js');

const toles = [
  { id: 'T0001', epaisseur_mm: 10, poids_unitaire_kg: 100 },
  { id: 'T0002', epaisseur_mm: 3, poids_unitaire_kg: 20 },
];
const sortie = (barre_id, avant, apres, chantier, date = '2026-12-01') =>
  ({ barre_id, longueur_avant_m: avant, longueur_apres_m: apres, chantier, date_operation: date });

test('une sortie de plusieurs pièces compte toutes les pièces', () => {
  const r = C.regrouperSorties([sortie('T0001', 19, 12, 'A')], toles);
  assert.deepEqual(r.total, { qte: 7, poids: 700 });
});

test('une sortie qui épuise le stock compte toutes les pièces', () => {
  assert.equal(C.regrouperSorties([sortie('T0001', 5, 0, 'A')], toles).total.qte, 5);
});

test('les quantités reçues en texte sont calculées correctement', () => {
  assert.equal(C.regrouperSorties([sortie('T0001', '10', '9', 'A')], toles).total.qte, 1);
});

test('tri par chantier puis épaisseur, avec sous-totaux', () => {
  const r = C.regrouperSorties([
    sortie('T0001', 5, 4, 'Yutz'), sortie('T0001', 9, 7, 'Écluse'), sortie('T0002', 8, 5, 'Écluse'),
  ], toles);
  assert.deepEqual(r.chantiers.map(c => c.nom), ['Écluse', 'Yutz']);
  assert.deepEqual(r.chantiers[0].lignes.map(l => l.barre_id), ['T0002', 'T0001']);
  assert.equal(r.chantiers[0].qte, 5);
  assert.equal(r.chantiers[0].poids, 260);
});

test('le récapitulatif par épaisseur retombe sur le total, même si une tôle a été supprimée', () => {
  const r = C.regrouperSorties([sortie('T0001', 5, 4, 'A'), sortie('T0002', 3, 1, 'B'), sortie('T9999', 2, 0, 'B')], toles);
  assert.deepEqual(r.epaisseurs.map(e => e.epaisseur), [3, 10, null]);
  assert.equal(r.epaisseurs.reduce((s, e) => s + e.qte, 0), r.total.qte);
});

test('le premier jour du mois reste le 1er en heure française', () => {
  assert.equal(C.dateLocale(new Date(2026, 11, 1)), '2026-12-01');
});

test('la période inclut entièrement le jour de début et le jour de fin', () => {
  assert.deepEqual(C.bornesPeriode('2026-12-01', '2026-12-01'),
    { debut: '2026-11-30T23:00:00.000Z', finExclusive: '2026-12-01T23:00:00.000Z' });
});

test('numérotation : ignore les portions et les autres préfixes', () => {
  assert.deepEqual(C.prochainsIds('T', ['T0009', 'T0012-4', 'P0050', null], 2), ['T0013', 'T0014']);
  assert.deepEqual(C.prochainsIds('P', [], 1), ['P0001']);
});

test('les poids sont en kg sous la tonne, en tonnes au-delà', () => {
  assert.equal(C.formatPoids(210), '210 kg');
  assert.equal(C.formatPoids(3010), '3,0 t');
  assert.equal(C.formatPoids(0), '—');
});

test('sortie : contrôle des longueurs, des nombres, des chutes et des affectations', () => {
  const barre = { type: 'barre', nom: 'IPE 200 (P0001)', qte: 2.5, e: { longueur_m: 6 } }, v = (l, ch = 'Yutz') => C.verifierPanier([].concat(l), ch);
  const tole = { type: 'tole', nom: '3 mm (T0001)', qte: 2, e: { quantite: 3, largeur_mm: 1000, longueur_mm: 2000 } };
  assert.match(v([]), /au moins un/);
  assert.match(v(barre, ''), /chantier/);
  assert.equal(v([barre, { ...barre, qte: 6 }, tole, { type: 'conso', nom: 'Buse', qte: 1, e: { qte: 1 } }]), null);
  assert.match(v({ ...barre, qte: 2500 }), /mesure 6 m.*en mètres/);
  assert.match(v({ ...barre, qte: NaN }), /longueur utilisée/);
  assert.match(v({ ...barre, affecte: 'Laxou' }), /affecté à Laxou/);
  assert.equal(v({ ...barre, affecte: 'Yutz' }), null);
  assert.match(v({ ...tole, qte: 4 }), /4 à sortir, 3 en stock/);
  assert.match(v({ ...tole, qte: 1.5 }), /entier/);
  assert.match(v({ ...tole, chute: true, largeur: NaN, longueur: 5 }), /dimensions/);
  assert.match(v({ ...tole, chute: true, largeur: 1200, longueur: 5 }), /dépasse/);
});

test('zone : Rack 1 ne contient pas Rack 10, et l\'allée A pas AA', () => {
  assert.equal(C.dansZone('Rack 1 - C3', 'Rack 1'), true);
  assert.equal(C.dansZone('Rack 10 - C3', 'Rack 1'), false);
  assert.equal(C.dansZone('Int', 'Int'), true);
  assert.equal(C.dansZone('Rack 1 - AA2', 'Rack 1', 'A'), false);
  assert.equal(C.dansZone('Rack 1 - AA2', 'Rack 1', 'AA'), true);
  assert.equal(C.dansZone(null, 'Int'), false);
});

test('ordre de parcours : allée puis étage', () => {
  assert.deepEqual(['R - AA1', 'R - B1', 'R - A10', 'R - A2'].sort(C.comparerEmplacements), ['R - A2', 'R - A10', 'R - B1', 'R - AA1']);
});

test('seuils : par type et épaisseur, rupture totale comprise, la plus critique d\'abord', () => {
  const t = (type_tole, epaisseur_mm, quantite, statut = 'valide') => ({ type_tole, epaisseur_mm, quantite, statut, largeur_mm: 1000, longueur_mm: 2000 });
  const r = C.tolesSousSeuil([t('noir', 4, 3), t('noir', 6, 50), t('noir', 6, 1, 'archivee'), t('inox', 6, 1)], { 4: 15, 6: 45, 20: 15 });
  assert.deepEqual(r.map(x => [x.type, x.epaisseur, x.surface]), [[null, 20, 0], ['inox', 6, 2], ['noir', 4, 6]]);
});

test('recherche : tous les mots, début de mot, accents et dimensions', () => {
  const idx = ['P0001 IPE 200 Rack 1 - C3', 'P0002 IPE 120 Rack 10 - A1', 'T0003 Larmée 10 mm 1500×3000 Int'].map(texte => ({ texte }));
  const q = r => C.chercher(idx, r).map(e => e.texte.slice(0, 5));
  assert.deepEqual(q('ipe 20'), ['P0001']);
  assert.deepEqual(q('LARMEE'), ['T0003']);
  assert.deepEqual(q('10mm'), ['T0003']);
  assert.deepEqual(q('1500 x 3000'), ['T0003']);
  assert.deepEqual(q('p0002'), ['P0002']);
  assert.deepEqual(q('  '), []);
  assert.deepEqual(q('hea'), []);
});

test('rappel des débits réservés : 7 jours, puis 7 jours après « garder encore »', () => {
  const t = Date.parse('2027-01-20T12:00:00Z'), d = n => new Date(t - n * 86400000).toISOString();
  const liste = [{ id: 1, etat: 'reserve', reserve_le: d(6) }, { id: 2, etat: 'reserve', reserve_le: d(7) }, { id: 3, etat: 'reserve', reserve_le: d(20), rappel_le: d(3) },
    { id: 4, etat: 'reserve', reserve_le: d(20), rappel_le: d(8) }, { id: 5, etat: 'coupe', reserve_le: d(30) }];
  assert.deepEqual(C.debitsARappeler(liste, t).map(x => [x.id, x.jours]), [[4, 20], [2, 7]]);
});

test('emplacements d\'un rack', () => {
  const l = C.lieuxDuRack({ nom: 'R', nb_allees: 28, nb_etages: 2 });
  assert.equal(l.length, 56);
  assert.deepEqual([l[0], l[3], l.at(-1)], ['R - A1', 'R - B2', 'R - AB2']);
  assert.deepEqual(C.lieuxDuRack({ nom: 'Int', nb_allees: 0, nb_etages: 0 }), ['Int']);
});
