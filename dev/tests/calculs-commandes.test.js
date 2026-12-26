const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/calculs-commandes.js');
const Mail = require('../js/commande-mail.js');

const tole = { famille: 'tole', type: 'noir', epaisseur: 6, nuance: 'S235', format: '1500×3000', nb: 2 };
const barre = { famille: 'profil', section_type: 'HEA', designation: '140', nuance: 'S275', longueur: 12000, poids_ml: 24.7, nb: 2 };
const debit = { id: 'd1', nom: 'Halle', etat: 'reserve', plan: { sections: [{ profil: 'HEA 140', section_type: 'HEA', designation: '140', nuance: 'S275', poids_ml: 24.7,
  barres: [{ id: 'P0001', longueur: 6000 }, { id: null, longueur: 12000 }, { id: null, longueur: 12000 }] }] } };
const sans = v => v.replace(/[\u202f\u00a0]/g, ' ');

test('ajouter : même article cumulé à la main, même origine remplacée', () => {
  assert.equal(C.ajouter([tole], { ...tole, nb: 3 })[0].nb, 5);
  assert.equal(C.ajouter([tole], { ...tole, epaisseur: 8 }).length, 2);
  const l = C.ajouter([{ ...tole, cle: 'seuil:noir|6' }], { ...tole, nb: 4, cle: 'seuil:noir|6' });
  assert.deepEqual([l.length, l[0].nb], [1, 4]);
  assert.equal(C.ajouter([{ ...tole, cle: 'a' }], tole).length, 2);
});

test('lignesDebit : seulement les barres neuves, réunies par longueur', () => {
  const [l, ...reste] = C.lignesDebit(debit);
  assert.deepEqual([l.nb, l.longueur, l.section_type, reste.length], [2, 12000, 'HEA', 0]);
  assert.deepEqual(C.lignesDebit({ id: 'x', plan: null }), []);
});

test('aPrevoir : stock bas, consommables et débits, sans ce qui est déjà en commande', () => {
  const base = { tolesBasses: [{ type: 'noir', epaisseur: 6, surface: 9, seuil: 18 }], debits: [debit, { ...debit, id: 'd2', etat: 'coupe' }],
    consommables: [{ id: 'c1', description: 'Buse', qte: 0, seuil_alerte: 3, categorie: 'Plasma' }, { id: 'c2', description: 'Fil', qte: 9, seuil_alerte: 3 }] };
  const l = C.aPrevoir(base);
  assert.deepEqual(l.map(x => [x.ligne.famille, x.ligne.nb]), [['tole', 2], ['conso', 3], ['profil', 2]]);
  const commandes = etat => [{ etat, lignes: l.map(x => x.ligne) }];
  assert.equal(C.aPrevoir({ ...base, commandes: commandes('demandee') }).length, 0);
  assert.deepEqual(C.aPrevoir({ ...base, commandes: commandes('recue') }).map(x => x.ligne.famille), ['tole', 'conso']);
  assert.equal(C.aPrevoir({ ...base, commandes: [{ etat: 'brouillon', lignes: [{ famille: 'conso', consommable_id: 'c1', nb: 1 }] }] }).length, 2);
});

test('mail : un tableau par famille, mêmes articles réunis, valeurs échappées', () => {
  const m = C.mail({ lignes: [barre, tole, { ...tole, nb: 1, cle: 'x' }, { famille: 'autre', designation: '<b>', nb: 1 }], livraison: '2027-01-15', lieu: 'Atelier', remarque: 'Appeler' }, 'Test', new Date(2026, 11, 26));
  assert.deepEqual(m.sections.map(s => s.titre), ['Tôles', 'Profilés', 'Autre']);
  assert.equal(m.sections[0].lignes[0][4], '3');
  assert.equal(sans(m.sections[1].lignes[0].join('|')), 'HEA 140|S275|12 000 mm|2|593 kg');
  assert.match(m.objet, /Tôles, Profilés, Autre – 26\/12\/2026$/);
  assert.match(m.intro, /15\/01\/2027, atelier\.\n\nAppeler$/);
  const html = Mail.html(m, '');
  assert.ok(html.includes('PROFIL') && html.includes('&lt;b&gt;') && !html.includes('<b>'));
  assert.match(Mail.texte(m), /TÔLES[\s\S]*PROFILÉS[\s\S]*Cordialement/);
  assert.ok(!Mail.mailto({ a: 'a@b.fr', objet: 'x' }).includes('body'));
});

test('resume', () => {
  assert.equal(C.resume([tole, barre, { famille: 'conso', nb: 5 }]), '2 tôles, 2 profilés, 1 consommable');
});
