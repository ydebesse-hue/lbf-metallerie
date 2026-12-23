const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../js/calculs-toles.js');
const M = require('../js/commande-mail.js');

const t = (id, ep, l, L, quantite, x = {}) => ({ id, type_tole: 'noir', epaisseur_mm: ep, largeur_mm: l, longueur_mm: L, quantite, classe_acier: 'S235', statut: 'valide', disponibilite: 'disponible', lieu_stockage: 'R1', ...x });
const ligne = (epaisseur, besoins, x = {}) => ({ type: 'noir', epaisseur, nuance: 'S235', format: '1500×3000', besoins, ...x });
const ids = r => r.aPrendre.map(x => `${x.id}:${x.nb}`).join();

test('500 kg en 6 mm : 3 tôles, pas 2 (toujours arrondi au-dessus)', () => {
  assert.equal(T.convertir({ epaisseur: 6, format: '1500×3000' }, 'kg', 500).nb, 3);
  assert.equal(T.convertir({ epaisseur: 6, format: '1500×3000' }, 'm2', 9).nb, 2);
  const r = T.convertir({ epaisseur: 10, format: '1500×3000' }, 'nb', 10);
  assert.equal(r.m2, 45);
  assert.ok(Math.abs(r.kg - 3532.5) < 1e-9);
  assert.equal(r.nb, 10);
});

test('nombres et formats saisis à la main', () => {
  assert.equal(T.nombre('1 250,5'), 1250.5);
  assert.equal(T.nombre('-3'), 0);
  assert.equal(T.nombre('abc'), 0);
  assert.deepEqual(T.lireFormat(' 1250 x 2500 '), [1250, 2500]);
  assert.equal(T.lireFormat('1500'), null);
});

test('le stock d\'abord, puis la commande ; marge comprise', () => {
  const stock = [t('A', 6, 1500, 3000, 2), t('B', 6, 1000, 2000, 3), t('C', 6, 800, 1200, 1, { is_chute: true })];
  const { lignes: [r] } = T.repartir([ligne(6, { X: 420, Y: 310 })], stock, { marge: 10 });
  assert.ok(Math.abs(r.besoin - 730 / 47.1 * 1.1) < 1e-9);
  assert.equal(ids(r), 'A:2,B:3');
  assert.equal(r.aCommander, 1);
  assert.equal(ids(T.repartir([ligne(6, { X: 420, Y: 310 })], stock, { marge: 10, chutes: true }).lignes[0]), 'C:1,A:2,B:3');
});

test('une tôle prise par une ligne ne sert pas à la suivante', () => {
  const stock = [t('A', 10, 1500, 3000, 3)];
  const r = T.repartir([ligne(10, { X: 700 }), ligne(10, { X: 700 }, { format: '1000×2000' })], stock).lignes;
  assert.equal(ids(r[0]), 'A:2');
  assert.equal(ids(r[1]), 'A:1');
  assert.equal(r[1].aCommander, 3);
});

test('tôles écartées : autre type, autre nuance, affectée, non validée ; nuance inconnue admise en S235 seulement', () => {
  const stock = [t('G', 6, 1500, 3000, 9, { type_tole: 'galva' }), t('N', 6, 1500, 3000, 9, { classe_acier: 'S355' }), t('F', 6, 1500, 3000, 9, { disponibilite: 'affecte' }),
    t('V', 6, 1500, 3000, 9, { statut: 'en_attente' }), t('I', 6, 1500, 3000, 1, { classe_acier: null })];
  const r = T.repartir([ligne(6, { X: 100 })], stock).lignes[0];
  assert.equal(ids(r), 'I:1');
  assert.equal(r.aPrendre[0].aVerifier, true);
  assert.equal(ids(T.repartir([ligne(6, { X: 100 }, { nuance: 'S355' })], [stock[4]]).lignes[0]), '');
  assert.equal(ids(T.repartir([ligne(6, { X: 100 }, { type: 'corten', nuance: 'S355' })], [t('K', 6, 1500, 3000, 1, { type_tole: 'corten', classe_acier: null })]).lignes[0]), 'K:1');
});

test('alerte de seuil seulement si on puise dans le stock', () => {
  const stock = [t('A', 6, 1500, 3000, 5), t('B', 8, 1500, 3000, 1)];
  const a = (l, s) => T.repartir(l, stock, { seuils: s }).alertes;
  assert.deepEqual(a([ligne(6, { X: 400 })], { 6: 20, 8: 50 }).map(x => [x.epaisseur, x.reste]), [[6, 13.5]]);
  assert.deepEqual(a([ligne(6, { X: 0 })], { 6: 50 }), []);
});

test('commande : lignes identiques réunies, quantité corrigée, ligne décochée', () => {
  const l = [ligne(6, { X: 500 }), ligne(6, { X: 500 }), ligne(8, { X: 10 })], r = T.repartir(l, []).lignes;
  const c = T.lignesCommande(l, r, { quantites: { 'noir|8|S235|1500×3000': 4 }, exclues: ['noir|6|S235|1500×3000'] });
  assert.deepEqual(c.map(x => [x.epaisseur, x.nb, x.retenue]), [[6, 6, false], [8, 4, true]]);
  assert.ok(Math.abs(c[1].poids - 4 * 4.5 * 62.8) < 1e-9);
});

test('mail : saisie échappée, brouillon Outlook décodable, texte du téléphone', () => {
  const m = { libelle: 'Demande de commande', intro: 'Bonjour,\n<b>é</b>', colonnes: [{ titre: 'Épaisseur' }, { titre: 'Nombre', droite: true }], lignes: [['6 mm', '3'], ['<i>x', '']], total: 'Total', signature: 'Zoé' };
  const h = M.html(m);
  assert.ok(h.includes('&lt;b&gt;é&lt;/b&gt;') && h.includes('&lt;i&gt;x') && h.includes('ÉPAISSEUR') && h.includes('cid:logo_lbf'));
  const objet = '[Métallerie - Demande de commande] Tôles – 23/12/2026 é à ü ç œ', e = M.eml({ a: 'achats@exemple.fr\r\nBcc: x@y.z', objet, corps: h, logoBase64: 'AAAA' });
  assert.ok(!/^Bcc:/m.test(e) && /^X-Unsent: 1\r$/m.test(e) && !/[^\r]\n/.test(e));
  const sujet = /Subject: ([\s\S]*?)\r\nX-/.exec(e)[1];
  sujet.split('\r\n ').forEach(x => assert.ok(x.length <= 75));
  assert.equal([...sujet.matchAll(/\?B\?(.*?)\?=/g)].map(x => Buffer.from(x[1], 'base64').toString()).join(''), objet);
  assert.ok(Buffer.from(/base64\r\n\r\n([\s\S]*?)\r\n--/.exec(e)[1], 'base64').toString().includes(h));
  const u = new URL(M.mailto({ a: 'achats@exemple.fr', objet, texte: M.texte(m) }));
  assert.equal(u.pathname, 'achats@exemple.fr');
  assert.equal(u.searchParams.get('subject'), objet);
});
