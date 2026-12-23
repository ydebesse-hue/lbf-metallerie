/**
 * calcul-toles.js — Sous-onglet « Calcul tôles » (Outils)
 * Calcul rapide, besoins par chantier, tôles à prendre en stock et commande au service achat.
 * Ne modifie pas le stock. Calculs : calculs-toles.js ; mail : commande-mail.js.
 */

'use strict';

const Toles = {
  init: null,                 // promesse de l'initialisation
  id: null, nom: '', fiche: null, modifie: false,
  rapide: { type: 'noir', epaisseur: 10, nuance: 'S235', format: '1500×3000', source: 'kg', valeur: '' },
  chantiers: [],              // noms, dans l'ordre des colonnes
  lignes: [],                 // { type, epaisseur, nuance, format, besoins: { chantier: kg } }
  unite: 'kg', marge: '10', chutes: false,
  commande: null,             // { quantites, exclues, libres, livraison, lieu, remarque }
  liste: [], referentiel: [], // répartitions enregistrées ; chantiers actifs
  stock: null, seuils: {}, adresse: null, logo: null,
  envoi: '',                  // message affiché après l'ouverture du mail
};

const TOLES_CLE = 'lbf_calcul_toles_2';
const TOLES_TYPES = { noir: 'Noir', galva: 'Galvanisé', corten: 'Corten', inox: 'Inox', larmee: 'Larmée' };
const TOLES_EPAISSEURS = [1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 20, 25, 30];
const TOLES_NUANCES = ['S235', 'S275', 'S355', 'S420', 'S460', 'S690', ''];
const TOLES_FORMATS = ['1000×2000', '1250×2500', '1500×3000', '2000×4000'];

const _tolEl  = id => document.getElementById('tol-' + id);
const _tolEsc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const _tolNb  = (v, max = 0) => v.toLocaleString('fr-FR', { maximumFractionDigits: max });
const _tolN   = n => `${n} tôle${n > 1 ? 's' : ''}`;
const _tolMatiere = l => [TOLES_TYPES[l.type] || l.type, l.nuance].filter(Boolean).join(' ');
const _tolLigne = (x = {}) => ({ type: 'noir', epaisseur: 6, nuance: 'S235', format: '1500×3000', besoins: {}, ...x });
const _tolCommandeVide = () => ({ quantites: {}, exclues: [], libres: [], livraison: '', lieu: 'Atelier', remarque: '' });
const _tolPeutEditer = () => Auth.hasRight('can_edit');
const _tolStock = () => Toles.stock || [];

/** Appelée à chaque ouverture de l'onglet : le stock est relu. */
function calcInit() {
  if (Toles.init) { Toles.init.then(_tolLireStock).then(_tolRendreResultats); return; }
  Toles.init = _tolInit();
}

async function _tolInit() {
  let b = null;
  try { b = JSON.parse(localStorage.getItem(TOLES_CLE)); } catch {}
  _tolPoser(b?.donnees);
  Object.assign(Toles, { id: b?.id || null, nom: b?.nom || '', modifie: !!b?.modifie });
  _tolAttacher();
  _tolRendreTout();
  const lire = (p, defaut) => p.catch(e => { console.warn('[Calcul tôles]', e); return defaut; });
  const [chantiers, seuils, adresse] = await Promise.all([
    lire(window.SB.lire('chantiers', { order: 'nom' }), []), lire(window.SB.lireConfig('lbf_seuils_toles'), null),
    _tolPeutEditer() ? lire(window.SB.lireConfig('mail_achats'), null) : null, _tolLireListe(), _tolLireStock()]);
  Toles.referentiel = chantiers.filter(c => c.actif);
  try { Toles.seuils = JSON.parse(seuils) || {}; } catch {}
  Toles.adresse = adresse;
  Toles.fiche = Toles.liste.find(r => r.id === Toles.id) || null;
  if (!Toles.fiche) Toles.id = null;
  else if (!Toles.modifie) _tolPoser(Toles.fiche.donnees);
  _tolRendreTout();
}

async function _tolLireStock() {
  try {
    Toles.stock = await window.SB.lire('stock_toles', { colonnes: 'id,type_tole,classe_acier,epaisseur_mm,largeur_mm,longueur_mm,quantite,lieu_stockage,disponibilite,statut,is_chute' });
  } catch (e) { console.error('[Calcul tôles] Stock illisible :', e); Toles.stock = null; }
}

async function _tolLireListe() {
  if (!_tolPeutEditer()) return;
  try { Toles.liste = await window.SB.lire('repartitions_toles', { order: 'modifie_le.desc', limit: 200 }); }
  catch (e) { console.warn('[Calcul tôles] Répartitions illisibles :', e); }
}

/* ── Saisie et enregistrement ────────────────────────────────────── */

const _tolDonnees = () => ({ chantiers: Toles.chantiers, lignes: Toles.lignes, unite: Toles.unite, marge: Toles.marge, chutes: Toles.chutes, commande: Toles.commande });

function _tolPoser(d) {
  Object.assign(Toles, {
    chantiers: d?.chantiers || [], lignes: d?.lignes?.length ? d.lignes.map(_tolLigne) : [6, 10, 15].map(epaisseur => _tolLigne({ epaisseur })),
    unite: d?.unite || 'kg', marge: d?.marge ?? '10', chutes: !!d?.chutes, commande: { ..._tolCommandeVide(), ...d?.commande }, envoi: '',
  });
}

function _tolSauver() {
  try { localStorage.setItem(TOLES_CLE, JSON.stringify({ id: Toles.id, nom: Toles.nom, modifie: Toles.modifie, donnees: _tolDonnees() })); } catch {}
}

function _tolModifie() {
  Toles.modifie = true;
  _tolSauver();
  _tolRendreEtat();
}

const _tolVide = () => !Toles.lignes.some(l => Object.values(l.besoins).some(Boolean)) && !Toles.commande.libres.length;
const _tolAbandonner = () => !Toles.modifie || _tolVide() || confirm('Le calcul en cours a des modifications non enregistrées. Les abandonner ?');

function _tolOuvrir(fiche) {
  Object.assign(Toles, { id: fiche?.id || null, nom: fiche?.nom || '', fiche: fiche || null, modifie: false });
  _tolPoser(fiche ? structuredClone(fiche.donnees) : null);
  _tolSauver();
  _tolMessage('');
  _tolRendreTout();
}

async function _tolEnregistrer(plus = {}) {
  const ligne = { nom: Toles.nom.trim() || `Tôles du ${new Date().toLocaleDateString('fr-FR')}`, donnees: _tolDonnees(), modifie_le: new Date().toISOString(), ...plus };
  try {
    const f = Toles.id ? await window.SB.mettreAJour('repartitions_toles', Toles.id, ligne) : await window.SB.inserer('repartitions_toles', ligne);
    const fiche = structuredClone({ ...Toles.fiche, ...ligne, ...f });
    Object.assign(Toles, { id: fiche.id, nom: fiche.nom, fiche, modifie: false });
    Toles.liste = [fiche, ...Toles.liste.filter(r => r.id !== fiche.id)];
    _tolSauver();
    _tolRendreEntete();
    return true;
  } catch (e) {
    console.error('[Calcul tôles]', e);
    _tolMessage('Calcul non enregistré : vérifiez la connexion puis réessayez.');
    return false;
  }
}

function _tolMessage(texte) { _tolEl('message').textContent = texte; }

/* ── Affichage ───────────────────────────────────────────────────── */

const _tolOptions = (liste, choisi, libelle = x => x) => liste.map(x => `<option value="${_tolEsc(x)}"${String(x) === String(choisi) ? ' selected' : ''}>${_tolEsc(libelle(x))}</option>`).join('');
const _tolEpaisseurs = v => [...new Set([...TOLES_EPAISSEURS, ..._tolStock().map(t => Number(t.epaisseur_mm)).filter(Boolean), Number(v)])].sort((a, b) => a - b);

function _tolSelect(champ, valeur, attributs) {
  const o = {
    type: () => _tolOptions(Object.keys(TOLES_TYPES), valeur, x => TOLES_TYPES[x]),
    epaisseur: () => _tolOptions(_tolEpaisseurs(valeur), valeur, x => `${String(x).replace('.', ',')} mm`),
    nuance: () => _tolOptions(TOLES_NUANCES, valeur, x => x || 'Toutes'),
    format: () => _tolOptions([...new Set([...TOLES_FORMATS, valeur])], valeur) + '<option value="autre">Autre…</option>',
  }[champ]();
  return `<select data-champ="${champ}" ${attributs}>${o}</select>`;
}

/** Choix d'un format libre ; renvoie l'ancien si la saisie est annulée ou illisible. */
function _tolFormat(valeur, ancien) {
  if (valeur !== 'autre') return valeur;
  const saisi = prompt('Largeur × longueur en mm, par exemple 1500 x 6000');
  const f = CalculsToles.lireFormat(saisi);
  if (saisi && !f) alert('Format non reconnu. Exemple : 1500 x 6000');
  return f ? f.join('×') : ancien;
}

function _tolRendreTout() {
  _tolRendreEntete();
  _tolRendreRapide();
  _tolRendreTable();
  _tolRendreCommande();
}

function _tolRendreResultats() {
  _tolRendreReponse();
  _tolMajResultats();
}

function _tolRendreEntete() {
  const edit = _tolPeutEditer();
  _tolEl('fichier').hidden = !edit;
  _tolEl('ouvrir').innerHTML = `<option value="">Nouveau calcul</option>${Toles.liste.map(r => `<option value="${r.id}">${_tolEsc(r.nom)}${r.demandee_le ? ' (commande demandée)' : ''}</option>`).join('')}`;
  _tolEl('ouvrir').value = Toles.id || '';
  _tolEl('nom').value = Toles.nom;
  _tolEl('supprimer').hidden = !Toles.id;
  _tolRendreEtat();
}

function _tolRendreEtat() {
  const f = Toles.fiche;
  _tolEl('etat').textContent = [f?.demandee_le ? `Commande demandée le ${new Date(f.demandee_le).toLocaleDateString('fr-FR')} par ${f.demandee_par || '—'}.` : '',
    Toles.modifie ? 'Modifications non enregistrées.' : Toles.id ? 'Enregistré.' : ''].filter(Boolean).join(' ');
}

/* Calcul rapide */

function _tolRendreRapide() {
  const r = Toles.rapide;
  _tolEl('rapide').innerHTML = [['type', 'Type'], ['epaisseur', 'Épaisseur'], ['nuance', 'Nuance'], ['format', 'Format à commander']].map(([c, t]) =>
    `<div class="fr"><label for="tol-r-${c}">${t}</label>${_tolSelect(c, r[c], `id="tol-r-${c}" data-rapide`)}</div>`).join('');
  _tolRendreReponse();
}

function _tolRendreReponse() {
  const r = Toles.rapide, valeur = CalculsToles.nombre(r.valeur), v = CalculsToles.convertir(r, r.source, valeur);
  ['kg', 'm2', 'nb'].forEach(k => {
    const el = _tolEl('v-' + k);
    el.classList.toggle('source', k === r.source && valeur > 0);
    if (document.activeElement !== el || k !== r.source) el.value = k === r.source ? r.valeur : v[k] ? _tolNb(v[k], k === 'm2' ? 2 : 0) : '';
  });
  const z = _tolEl('reponse');
  if (!v.m2) { z.textContent = 'Entrez un poids, une surface ou un nombre de tôles.'; return; }
  const c = CalculsToles.couvrir(r, v.m2, _tolStock());
  const poids = c.aCommander * CalculsToles.surfaceFormat(r.format) * r.epaisseur * CalculsToles.DENSITE;
  z.innerHTML = (!Toles.stock ? 'Stock non lu. ' : c.nb ? `En stock, prenez <strong>${_tolN(c.nb)}</strong> (${c.aPrendre.map(x => `${x.nb} × ${_tolEsc(x.format)}, ${_tolEsc(x.id)}, ${_tolEsc(x.lieu || 'sans emplacement')}`).join(' ; ')}). ` : 'Rien en stock dans cette matière. ')
    + (c.aCommander ? `Commandez <strong>${_tolN(c.aCommander)}</strong> ${_tolEsc(r.format)}, soit ${_tolNb(poids)} kg.` : '<strong>Rien à commander.</strong>');
}

/* Besoins par chantier */

const _tolVersUnite = (kg, l) => Toles.unite === 'kg' ? kg : kg / (l.epaisseur * CalculsToles.DENSITE);

function _tolRendreTable() {
  const ch = Toles.chantiers;
  _tolEl('unite').value = Toles.unite;
  _tolEl('marge').value = Toles.marge;
  _tolEl('chutes').checked = Toles.chutes;
  const dispo = Toles.referentiel.filter(c => !ch.includes(c.nom));
  _tolEl('chantier').innerHTML = `<option value="">+ Chantier</option>${dispo.map(c => `<option value="${_tolEsc(c.nom)}">${_tolEsc([c.numero_affaire, c.nom].filter(Boolean).join(' — '))}</option>`).join('')}<option value="autre">Autre nom…</option>`;
  _tolEl('table').style.minWidth = `${760 + Math.max(1, ch.length) * 96}px`;
  _tolEl('table').innerHTML = `<thead><tr class="tol-groupes"><th colspan="4">Tôle</th><th colspan="${Math.max(1, ch.length)}">Besoin par chantier (${Toles.unite === 'kg' ? 'kg' : 'm²'})</th><th colspan="4">Résultat</th></tr>
    <tr><th>Ép.</th><th>Type</th><th>Nuance</th><th>Format</th>${ch.map((c, j) => `<th class="n">${_tolEsc(c)} <button type="button" data-retirer-chantier="${j}" aria-label="Retirer ${_tolEsc(c)}">✕</button></th>`).join('') || '<th>Ajoutez un chantier</th>'}
    <th class="n">Besoin</th><th class="n">En stock</th><th class="n">Commander</th><th></th></tr></thead>
    <tbody>${Toles.lignes.map((l, i) => `<tr data-i="${i}">${[['epaisseur', 'Épaisseur'], ['type', 'Type'], ['nuance', 'Nuance'], ['format', 'Format']].map(([c, t]) => `<td data-l="${t}">${_tolSelect(c, l[c], `aria-label="${t}, ligne ${i + 1}"`)}</td>`).join('')}
      ${ch.map((c, j) => { const kg = l.besoins[c]; return `<td class="tol-besoin" data-l="${_tolEsc(c)}"><input data-chantier="${j}" inputmode="decimal" aria-label="${_tolEsc(c)}, ligne ${i + 1}" value="${kg ? _tolNb(_tolVersUnite(kg, l), Toles.unite === 'kg' ? 1 : 2) : ''}"></td>`; }).join('') || '<td class="tol-aucun">—</td>'}
      <td class="n tol-r" data-l="Besoin" data-r="besoin"></td><td class="n tol-r tol-stock" data-l="À prendre en stock" data-r="stock"></td><td class="n tol-r" data-l="À commander" data-r="commande"></td>
      <td class="tol-x"><button type="button" data-retirer-ligne="${i}" aria-label="Retirer la ligne ${i + 1}">✕</button></td></tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="4">Total</td>${ch.map((c, j) => `<td class="n" data-l="${_tolEsc(c)}" data-total="${j}"></td>`).join('') || '<td class="tol-aucun"></td>'}<td class="n" data-l="Besoin" data-total="besoin"></td><td class="n" data-l="À prendre en stock" data-total="stock"></td><td class="n" data-l="À commander" data-total="commande"></td><td></td></tr></tfoot>`;
  _tolMajResultats();
}

const _tolCalcul = () => CalculsToles.repartir(Toles.lignes, _tolStock(), { marge: CalculsToles.nombre(Toles.marge), chutes: Toles.chutes, seuils: Toles.stock ? Toles.seuils : {} });

/** Résultats, sans redessiner les cases en cours de saisie. */
function _tolMajResultats() {
  const { lignes: res, alertes } = _tolCalcul(), t = _tolEl('table');
  const poids = (l, nb) => nb * CalculsToles.surfaceFormat(l.format) * l.epaisseur * CalculsToles.DENSITE;
  res.forEach((r, i) => {
    const l = Toles.lignes[i], c = k => t.querySelector(`[data-i="${i}"] [data-r="${k}"]`);
    c('besoin').innerHTML = r.kg ? `<strong>${_tolNb(r.besoin, 2)} m²</strong><small>${_tolNb(r.besoin * l.epaisseur * CalculsToles.DENSITE)} kg</small>` : '—';
    c('stock').innerHTML = !r.kg ? '—' : !Toles.stock ? 'non lu' : r.nb ? `<strong>${_tolN(r.nb)}</strong><small>${_tolNb(r.surfacePrise, 1)} m²</small>` : '<strong>0</strong>';
    c('commande').innerHTML = !r.kg ? '—' : r.aCommander ? `<strong>${_tolN(r.aCommander)}</strong><small>${_tolNb(poids(l, r.aCommander))} kg</small>` : '<strong>Rien</strong>';
    c('commande').classList.toggle('tol-commander', r.aCommander > 0);
  });
  const total = (k, v) => { const el = t.querySelector(`[data-total="${k}"]`); if (el) el.textContent = v; };
  Toles.chantiers.forEach((c, j) => total(j, _tolNb(Toles.lignes.reduce((s, l) => s + _tolVersUnite(l.besoins[c] || 0, l), 0), 1)));
  total('besoin', `${_tolNb(res.reduce((s, r) => s + r.besoin, 0), 2)} m²`);
  total('stock', _tolN(res.reduce((s, r) => s + r.nb, 0)));
  total('commande', `${_tolNb(res.reduce((s, r, i) => s + poids(Toles.lignes[i], r.aCommander), 0))} kg`);

  const prises = res.flatMap((r, i) => r.aPrendre.map(x => ({ ...x, l: Toles.lignes[i] })));
  _tolEl('prendre').innerHTML = `${!Toles.stock ? '<p class="deb-manque">Le stock n\'a pas pu être lu : tout est compté à commander.</p>' : ''}${prises.length ? `<table class="tol-liste"><thead><tr><th>Tôle</th><th>N°</th><th>Emplacement</th><th class="n">Tôles</th></tr></thead><tbody>${prises.map(x => `<tr><td><strong>${String(x.l.epaisseur).replace('.', ',')} mm</strong> ${_tolEsc(_tolMatiere(x.l))}<small>${_tolEsc(x.format)}${x.chute ? ' · chute' : ''}${x.aVerifier ? ' · nuance à vérifier' : ''}</small></td><td><strong>${_tolEsc(x.id)}</strong></td><td>${_tolEsc(x.lieu || '—')}</td><td class="n">${x.nb}</td></tr>`).join('')}</tbody></table>` : '<p class="deb-vide">Rien à prendre.</p>'}
    ${alertes.map(a => `<p class="deb-manque">Il restera ${_tolNb(a.reste, 1)} m² en ${String(a.epaisseur).replace('.', ',')} mm ${TOLES_TYPES[a.type]}, sous votre seuil de ${_tolNb(a.seuil)} m².</p>`).join('')}`;
  _tolRendreLignesCommande(res);
}

/* ── Commande ────────────────────────────────────────────────────── */

const _tolLignesCommande = (res = _tolCalcul().lignes) => CalculsToles.lignesCommande(Toles.lignes, res, Toles.commande);
const _tolLibresValides = () => Toles.commande.libres.filter(x => x.designation.trim() && x.nb > 0);

function _tolRendreCommande() {
  const c = Toles.commande;
  _tolEl('livraison').value = c.livraison;
  _tolEl('lieu').value = c.lieu;
  _tolEl('remarque').value = c.remarque;
  _tolEl('envoyer').hidden = !_tolPeutEditer();
  _tolRendreLignesCommande();
}

function _tolRendreLignesCommande(res) {
  const l = _tolLignesCommande(res), libres = Toles.commande.libres;
  _tolEl('commande').innerHTML = l.length + libres.length ? `<table class="tol-liste tol-cmd"><thead><tr><th></th><th>Ép.</th><th>Tôle</th><th>Format</th><th class="n">Nombre</th><th class="n tol-large">Surface</th><th class="n">Poids</th></tr></thead><tbody>${
    l.map(x => `<tr data-cle="${_tolEsc(x.cle)}" class="${x.retenue ? '' : 'tol-off'}"><td><input type="checkbox" data-retenir ${x.retenue ? 'checked' : ''} aria-label="Commander ${x.epaisseur} mm ${_tolEsc(_tolMatiere(x))}"></td><td><strong>${String(x.epaisseur).replace('.', ',')} mm</strong></td><td>${_tolEsc(_tolMatiere(x))}</td><td>${_tolEsc(x.format)}</td>
      <td><input data-nombre inputmode="numeric" value="${x.nb}" aria-label="Nombre, ${x.epaisseur} mm"></td><td class="n tol-large" data-surface>${_tolNb(x.surface, 2)} m²</td><td class="n" data-poids>${_tolNb(x.poids)} kg</td></tr>`).join('')}${
    libres.map((x, i) => `<tr data-libre="${i}"><td><button type="button" data-retirer-libre="${i}" aria-label="Retirer la ligne libre">✕</button></td><td colspan="2"><input class="tol-texte" data-designation value="${_tolEsc(x.designation)}" placeholder="Désignation" aria-label="Désignation"></td><td><input class="tol-texte" data-format value="${_tolEsc(x.format)}" placeholder="Format" aria-label="Format"></td><td><input data-nombre inputmode="numeric" value="${x.nb}" aria-label="Nombre"></td><td class="n tol-large">—</td><td class="n">—</td></tr>`).join('')}</tbody>
    <tfoot><tr><td></td><td colspan="3">Total des tôles</td><td class="n" data-t="nb"></td><td class="n tol-large" data-t="surface"></td><td class="n" data-t="poids"></td></tr></tfoot></table>` : '<p class="deb-vide">Rien à commander.</p>';
  _tolMajMail();
}

function _tolMail() {
  const c = Toles.commande, l = _tolLignesCommande().filter(x => x.retenue && x.nb > 0), libres = _tolLibresValides();
  const t = l.reduce((s, x) => ({ nb: s.nb + x.nb, surface: s.surface + x.surface, poids: s.poids + x.poids }), { nb: 0, surface: 0, poids: 0 });
  const date = c.livraison ? new Date(`${c.livraison}T12:00`).toLocaleDateString('fr-FR') : '';
  return {
    vide: !l.length && !libres.length, total: `Total : ${_tolN(t.nb)}, ${_tolNb(t.surface, 2)} m², ${_tolNb(t.poids)} kg`, t,
    objet: `[Métallerie - Demande de commande] Tôles – ${new Date().toLocaleDateString('fr-FR')}`,
    libelle: 'Demande de commande',
    intro: `Bonjour,\n\nPouvez-vous commander les tôles ci-dessous ?\nLivraison souhaitée : ${[date, c.lieu.toLowerCase()].filter(Boolean).join(', ')}.${c.remarque.trim() ? `\n\n${c.remarque.trim()}` : ''}`,
    colonnes: [{ titre: 'Épaisseur', gras: true }, { titre: 'Tôle' }, { titre: 'Largeur', droite: true }, { titre: 'Longueur', droite: true }, { titre: 'Nombre', droite: true, gras: true, vert: true }, { titre: 'Surface', droite: true, vert: true }, { titre: 'Poids', droite: true, vert: true }],
    lignes: [...l.map(x => [`${String(x.epaisseur).replace('.', ',')} mm`, _tolMatiere(x), ...CalculsToles.lireFormat(x.format).map(v => _tolNb(v)), String(x.nb), `${_tolNb(x.surface, 2)} m²`, `${_tolNb(x.poids)} kg`]),
      ...libres.map(x => ['', x.designation.trim(), x.format.trim(), '', String(x.nb), '', ''])],
    signature: Auth.getSession()?.nomComplet && !Auth.getSession().anonyme ? Auth.getSession().nomComplet : '',
  };
}

const _TOL_LOGO = '../assets/Logo_LBF_mail.png';

function _tolMajMail() {
  const m = _tolMail();
  const z = k => _tolEl('commande').querySelector(`[data-t="${k}"]`);
  if (z('nb')) { z('nb').textContent = m.t.nb; z('surface').textContent = `${_tolNb(m.t.surface, 2)} m²`; z('poids').textContent = `${_tolNb(m.t.poids)} kg`; }
  _tolEl('mail').innerHTML = m.vide ? '<p class="deb-vide">Le mail s\'écrira ici.</p>'
    : `<p><small>À</small> <strong>${_tolEsc(Toles.adresse || (_tolPeutEditer() ? 'adresse à renseigner dans Administration → Fournisseurs' : 'service achat'))}</strong></p><p><small>Objet</small> <strong>${_tolEsc(m.objet)}</strong></p><div class="tol-corps">${CommandeMail.html(m, _TOL_LOGO)}</div>`;
  ['envoyer', 'copier', 'imprimer'].forEach(id => { _tolEl(id).disabled = m.vide && id !== 'imprimer'; });
  _tolRendreEnvoi();
}

function _tolRendreEnvoi() {
  const z = _tolEl('envoi');
  z.hidden = !Toles.envoi;
  z.innerHTML = Toles.envoi ? `<p>${Toles.envoi}</p><div class="deb-actions"><button type="button" class="btn btn-vert" data-tol="envoye">Le mail est envoyé</button><button type="button" class="btn btn-gris" data-tol="pas-envoye">Pas encore</button></div><p class="tol-secours">Pas de tableau en couleurs dans le mail ? <button type="button" class="btn btn-gris" data-tol="copier-mail">Copier le mail mis en forme</button> puis collez-le dans le message à la place du texte. <button type="button" class="deb-lien" data-tol="texte">Ouvrir en texte simple</button></p>` : '';
}

async function _tolLogo() {
  if (!Toles.logo) {
    const octets = new Uint8Array(await (await fetch(_TOL_LOGO)).arrayBuffer());
    Toles.logo = btoa(Array.from(octets, o => String.fromCharCode(o)).join(''));
  }
  return Toles.logo;
}

const _tolMailto = () => { const m = _tolMail(); window.location.href = CommandeMail.mailto({ a: Toles.adresse, objet: m.objet, texte: CommandeMail.texte(m) }); };

/** Ordinateur : brouillon à ouvrir dans Outlook. Téléphone : messagerie, en texte simple. */
async function _tolEnvoyer() {
  const f = Toles.fiche;
  if (f?.demandee_le && !confirm(`Cette commande a déjà été demandée le ${new Date(f.demandee_le).toLocaleDateString('fr-FR')}. Préparer un nouveau mail ?`)) return;
  _tolMessage('');
  if (window.matchMedia('(pointer:coarse) and (hover:none)').matches) {
    Toles.envoi = 'Votre messagerie s\'ouvre avec le mail en texte simple : un téléphone ne permet pas mieux par ce moyen. Une fois envoyé, confirmez-le ici.';
    _tolMailto();
  } else {
    const m = _tolMail();
    let logoBase64;
    try { logoBase64 = await _tolLogo(); } catch (e) { console.error('[Calcul tôles]', e); _tolMessage('Le mail n\'a pas pu être préparé : vérifiez la connexion.'); return; }
    const url = URL.createObjectURL(new Blob([CommandeMail.eml({ a: Toles.adresse, objet: m.objet, corps: CommandeMail.html(m), logoBase64 })], { type: 'message/rfc822' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `commande-toles-${CalculsStock.dateLocale()}.eml` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    Toles.envoi = 'Le brouillon est téléchargé : <strong>ouvrez ce fichier</strong>, Outlook l\'affiche prêt à relire et à envoyer. Une fois envoyé, confirmez-le ici.';
  }
  _tolRendreEnvoi();
}

/** Copie le tableau seul, ou le mail entier, avec sa mise en forme. */
async function _tolCopier(btn, mailEntier = false) {
  const m = _tolMail(), html = mailEntier ? CommandeMail.html(m, '') : CommandeMail.tableau(m.colonnes, m.lignes);
  const texte = mailEntier ? CommandeMail.texte(m) : [m.colonnes.map(c => c.titre), ...m.lignes].map(l => l.join('\t')).join('\n');
  const dire = t => { const avant = btn.textContent; btn.textContent = t; setTimeout(() => { btn.textContent = avant; }, 2000); };
  try {
    if (window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([texte], { type: 'text/plain' }) })]);
    else await navigator.clipboard.writeText(texte);
    dire('Copié');
  } catch { dire('Copie impossible'); }
}

async function _tolImprimer() {
  const w = window.open('', '_blank');   // avant tout « await », sinon le navigateur la bloque
  if (!w) { _tolMessage('Fenêtre bloquée : autorisez les pop-ups pour ce site.'); return; }
  // Logo intégré à la page : il est toujours là quand l'impression démarre
  const logo = await _tolLogo().then(b => `data:image/png;base64,${b}`, () => '');
  const m = _tolMail(), { lignes: res } = _tolCalcul();
  const utiles = Toles.lignes.map((l, i) => ({ l, r: res[i] })).filter(x => x.r.kg), nb = (v, d) => v ? _tolNb(v, d) : '';
  const ep = l => `${String(l.epaisseur).replace('.', ',')} mm`;
  const besoins = CommandeMail.tableau([{ titre: 'Épaisseur', gras: true }, { titre: 'Tôle' }, ...Toles.chantiers.map(c => ({ titre: `${c} (kg)`, droite: true })), { titre: 'Besoin', droite: true, vert: true }, { titre: 'En stock', droite: true, vert: true }, { titre: 'Commander', droite: true, vert: true, gras: true }],
    utiles.map(({ l, r }) => [ep(l), _tolMatiere(l), ...Toles.chantiers.map(c => nb(l.besoins[c], 1)), `${_tolNb(r.besoin, 2)} m²`, String(r.nb), String(r.aCommander)]));
  const prendre = CommandeMail.tableau([{ titre: 'N°', gras: true }, { titre: 'Tôle' }, { titre: 'Format' }, { titre: 'Emplacement' }, { titre: 'Nombre', droite: true, gras: true, vert: true }],
    utiles.flatMap(({ l, r }) => r.aPrendre.map(x => [x.id, `${ep(l)} ${_tolMatiere(l)}${x.aVerifier ? ' (nuance à vérifier)' : ''}`, x.format + (x.chute ? ' (chute)' : ''), x.lieu || '—', String(x.nb)])));
  w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>Calcul tôles — Le Bras Frères</title><style>
    * { -webkit-print-color-adjust:exact; print-color-adjust:exact; } body { font-family:Tahoma,Arial,sans-serif; font-size:10pt; color:#2b2f3d; margin:16px; } table { width:100%; } tr { break-inside:avoid; } h2 { font-size:12pt; margin:18px 0 4px; } @page { margin:1.2cm; } @media print { body { margin:0; } }</style></head><body>
    ${CommandeMail.bandeau('Besoins en tôles', logo)}<p><strong>${_tolEsc(Toles.nom.trim() || 'Calcul tôles')}</strong> · ${new Date().toLocaleDateString('fr-FR')} · marge ${_tolEsc(Toles.marge || '0')} %</p>
    ${utiles.length ? `<h2>Besoins par chantier</h2>${besoins}` : ''}${utiles.some(x => x.r.nb) ? `<h2>À prendre en stock</h2>${prendre}` : ''}${m.vide ? '' : `<h2>À commander</h2>${CommandeMail.tableau(m.colonnes, m.lignes)}<p>${_tolEsc(m.total)}</p>`}
    <script>window.onload = () => window.print();<\/script></body></html>`);
  w.document.close();
}

/* ── Événements ──────────────────────────────────────────────────── */

function _tolAjouterChantier(nom) {
  nom = nom?.trim();
  if (nom && !Toles.chantiers.includes(nom)) { Toles.chantiers.push(nom); _tolModifie(); }
  _tolRendreTable();
}

function _tolAttacher() {
  const p = document.getElementById('panel-calcul-toles'), { nombre } = CalculsToles;
  p.addEventListener('input', e => {
    const t = e.target, d = t.dataset;
    if (t.id === 'tol-nom') { Toles.nom = t.value; _tolModifie(); }
    else if (d.source) { Object.assign(Toles.rapide, { source: d.source, valeur: t.value }); _tolRendreReponse(); }
    else if (t.id === 'tol-marge') { Toles.marge = t.value; _tolModifie(); _tolMajResultats(); }
    else if (d.chantier !== undefined) {
      const l = Toles.lignes[t.closest('tr').dataset.i], v = nombre(t.value);
      l.besoins[Toles.chantiers[d.chantier]] = Toles.unite === 'kg' ? v : v * l.epaisseur * CalculsToles.DENSITE;
      _tolModifie();
      _tolMajResultats();
    } else if (t.id === 'tol-remarque') { Toles.commande.remarque = t.value; _tolModifie(); _tolMajMail(); }
    else if (t.closest('#tol-commande')) {
      const tr = t.closest('tr'), x = Toles.commande.libres[tr.dataset.libre];
      if ('nombre' in d) {
        const nb = Math.round(nombre(t.value));
        if (x) x.nb = nb;
        else {
          Toles.commande.quantites[tr.dataset.cle] = nb;
          const l = _tolLignesCommande().find(y => y.cle === tr.dataset.cle);
          tr.querySelector('[data-surface]').textContent = `${_tolNb(l.surface, 2)} m²`;
          tr.querySelector('[data-poids]').textContent = `${_tolNb(l.poids)} kg`;
        }
      } else if ('designation' in d) x.designation = t.value;
      else if ('format' in d) x.format = t.value;
      else return;
      _tolModifie();
      _tolMajMail();
    }
  });
  p.addEventListener('change', e => {
    const t = e.target, d = t.dataset, champ = d.champ, nette = v => champ === 'epaisseur' ? Number(v) : v;
    if (t.id === 'tol-ouvrir') {
      if (!_tolAbandonner()) { t.value = Toles.id || ''; return; }
      _tolOuvrir(Toles.liste.find(r => r.id === t.value));
    } else if ('rapide' in d) {
      Toles.rapide[champ] = champ === 'format' ? _tolFormat(t.value, Toles.rapide.format) : nette(t.value);
      _tolRendreRapide();
      _tolEl('r-' + champ).focus();
    } else if (champ) {
      const i = t.closest('tr').dataset.i, l = Toles.lignes[i];
      // En m², la surface saisie reste la même quand l'épaisseur change
      if (champ === 'epaisseur' && Toles.unite === 'm2') Object.keys(l.besoins).forEach(c => { l.besoins[c] *= Number(t.value) / l.epaisseur; });
      l[champ] = champ === 'format' ? _tolFormat(t.value, l.format) : nette(t.value);
      _tolModifie();
      _tolRendreTable();
      _tolEl('table').querySelector(`[data-i="${i}"] [data-champ="${champ}"]`).focus();
    } else if (t.id === 'tol-unite') { Toles.unite = t.value; _tolModifie(); _tolRendreTable(); }
    else if (t.id === 'tol-chutes') { Toles.chutes = t.checked; _tolModifie(); _tolMajResultats(); }
    else if (t.id === 'tol-chantier') _tolAjouterChantier(t.value === 'autre' ? prompt('Nom du chantier') : t.value);
    else if (t.id === 'tol-livraison' || t.id === 'tol-lieu') { Toles.commande[t.id.slice(4)] = t.value; _tolModifie(); _tolMajMail(); }
    else if ('retenir' in d) {
      const cle = t.closest('tr').dataset.cle;
      Toles.commande.exclues = t.checked ? Toles.commande.exclues.filter(x => x !== cle) : [...Toles.commande.exclues, cle];
      t.closest('tr').classList.toggle('tol-off', !t.checked);
      _tolModifie();
      _tolMajMail();
    }
  });
  p.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.retirerChantier) {
      const nom = Toles.chantiers[d.retirerChantier];
      if (Toles.lignes.some(l => l.besoins[nom]) && !confirm(`Retirer ${nom} et ses besoins ?`)) return;
      Toles.chantiers.splice(d.retirerChantier, 1);
      Toles.lignes.forEach(l => delete l.besoins[nom]);
      _tolModifie();
      _tolRendreTable();
    } else if (d.retirerLigne) { Toles.lignes.splice(d.retirerLigne, 1); _tolModifie(); _tolRendreTable(); }
    else if (d.retirerLibre) { Toles.commande.libres.splice(d.retirerLibre, 1); _tolModifie(); _tolRendreLignesCommande(); }
    switch (d.tol) {
      case 'ligne':      Toles.lignes.push(_tolLigne({ epaisseur: 8 })); _tolModifie(); _tolRendreTable(); _tolEl('table').querySelector('tbody tr:last-child select').focus(); break;
      case 'libre':      Toles.commande.libres.push({ designation: '', format: '', nb: 1 }); _tolModifie(); _tolRendreLignesCommande(); _tolEl('commande').querySelector('tr[data-libre]:last-child [data-designation]').focus(); break;
      case 'nouveau':    if (_tolAbandonner()) _tolOuvrir(null); break;
      case 'enregistrer': b.disabled = true; _tolMessage(''); await _tolEnregistrer(); b.disabled = false; break;
      case 'supprimer':
        if (!confirm(`Supprimer « ${Toles.nom} » ? Le stock n'est pas modifié.`)) return;
        try { await window.SB.supprimer('repartitions_toles', Toles.id); } catch (err) { console.error('[Calcul tôles]', err); _tolMessage('Suppression impossible : réessayez.'); return; }
        Toles.liste = Toles.liste.filter(r => r.id !== Toles.id);
        _tolOuvrir(null);
        break;
      case 'envoyer':    b.disabled = true; await _tolEnvoyer(); b.disabled = false; break;
      case 'texte':      _tolMailto(); break;
      case 'copier':     _tolCopier(b); break;
      case 'copier-mail': _tolCopier(b, true); break;
      case 'imprimer':   _tolImprimer(); break;
      case 'pas-envoye': Toles.envoi = ''; _tolRendreEnvoi(); break;
      case 'envoye':
        b.disabled = true;
        if (await _tolEnregistrer({ demandee_le: new Date().toISOString(), demandee_par: Auth.getSession()?.nomComplet || '' })) { Toles.envoi = ''; _tolRendreEnvoi(); }
        b.disabled = false;
    }
  });
}
