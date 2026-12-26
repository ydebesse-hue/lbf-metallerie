/**
 * debit.js — Sous-onglet « Débit de barres » (Outils)
 * Un débit = un chantier et une ou plusieurs sections. Étapes : simulation → réservé → coupé.
 * Le calcul est dans calculs-debit.js ; réserver, libérer et valider sont des fonctions de la base
 * (data/sql/20261223_1_debits_de_barres.sql), seules à toucher au stock.
 */

'use strict';

const Debit = {
  init: null,         // promesse de l'initialisation
  id: null, nom: '', etat: 'simulation', fiche: null, modifie: false,   // fiche : ligne de la base, si enregistré
  sections: [],       // { serie, profil, nuance, lignes, choix, plan, angles, mode }
  actif: 0,
  liste: [],          // débits enregistrés
  racks: [],
  stock: null,        // barres valides, tous profils ; null tant que non lu
  resultat: null,     // { choix: [{ s, max, court, ids }] } (sections déjà optimisées) en simulation, { fige: { sections } } une fois réservé
  vue: 'stock', tri: 'section',
  coches: {},         // barres déjà prises, pour la liste de sortie
  validation: false,  // formulaire « valider la coupe » ouvert
};

const DEBIT_NUANCES = ['S235', 'S275', 'S355', 'S420', 'S460', 'S690'];
const DEBIT_CLE = 'lbf_debit_brouillon_3';
const DEBIT_COLONNES = 'id,section_type,designation,classe_acier,longueur_m,poids_ml,lieu_stockage,disponibilite,chantier_affectation,statut';
const DEBIT_REGLAGES = { lame: 3, purge: 30, chute: 500, commerce: '6000, 12000' };
const DEBIT_ETAPES = { simulation: 'Simulation', reserve: 'Réservé', coupe: 'Coupé' };
const DEBIT_MODES = {
  max:   ['Optimisation maximale', 'Le moins d\'achat, puis le moins de perte. Peut entamer de grandes barres.'],
  court: ['Barres courtes d\'abord', 'Vide le stock de la plus courte à la plus longue. Garde les grandes barres.'],
};

const _debEl  = id => document.getElementById('deb-' + id);
const _debEsc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const _debMm  = v => Math.round(v).toLocaleString('fr-FR');
const _debKg  = v => `${Math.round(v).toLocaleString('fr-FR')} kg`;
const _debN   = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const _debJour = d => new Date(d).toLocaleDateString('fr-FR');

const _debPeutEditer = () => Auth.hasRight('can_edit');
const _debS          = () => Debit.sections[Debit.actif];
const _debSource     = () => document.querySelector('[name="deb-source"]:checked').value;
/** Profils de la bibliothèque, nommés avec leur type ; un tube à chaud et à froid de même taille ne compte qu'une fois. */
const _debBiblio     = () => [...new Map((Biblio.data?.standard || []).flatMap(f => f.sections)
  .map(s => { const desig = CalculsDebit.nomProfil(s); return [desig, { ...s, desig }]; }).reverse()).values()].reverse();
const _debSection    = profil => _debBiblio().find(s => CalculsDebit.cleProfil(s.desig) === CalculsDebit.cleProfil(profil));
const _debLigneVide  = () => ({ longueur: '', quantite: 1, repere: '', angleG: '', angleD: '', forme: 'trapeze' });
const _debSectionVide = (x = {}) => ({ serie: '', profil: '', nuance: 'S235', lignes: [_debLigneVide()], choix: {}, plan: 0, angles: false, mode: 'max', ...x });
const _debDegres     = v => `${String(v).replace('.', ',')}°`;
const _debTitre      = s => [s.profil || 'Section à choisir', s.nuance].filter(Boolean).join(' · ');
const _debRemplie    = s => !!s.profil || s.lignes.some(l => l.longueur);

/** Plans de coupe d'une section, et celui qui est retenu. */
const _debPlans = s => CalculsDebit.plansDeCoupe(_debSection(s.profil) || {});
const _debPlan  = s => _debPlans(s)[s.plan] || _debPlans(s)[0] || { hauteur: 0, symetrie: 'aucune' };

function debitInit() {
  return Debit.init ??= _debInit();
}

/** Ouvre l'outil avec ce profil : sa section si elle existe, sinon la section vide affichée, sinon une nouvelle. */
async function debitAvecProfil(nom) {
  await debitInit();
  const ref = _debSection(nom);
  if (!ref) return;
  if (Debit.etat !== 'simulation') _debNouveau();
  let i = Debit.sections.findIndex(s => s.profil === ref.desig);
  if (i < 0) {
    const s = _debSectionVide({ serie: ref.serie, profil: ref.desig });
    i = Debit.sections.findIndex(x => !_debRemplie(x));
    if (i >= 0) Debit.sections[i] = s; else i = Debit.sections.push(s) - 1;
    _debPerime([]);
  }
  Debit.actif = i;
  _debRendreSection();
  _debEl('onglets').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function _debInit() {
  let b = null;
  try { b = JSON.parse(localStorage.getItem(DEBIT_CLE)); } catch {}
  const demande = new URLSearchParams(window.location.search).get('debit');
  // La bibliothèque et les listes d'abord : les choix enregistrés doivent y figurer
  for (let i = 0; !_debBiblio().length && i < 100; i++) await new Promise(r => setTimeout(r, 100));
  _debEl('serie').innerHTML = `<option value="">Choisir</option>${[...new Set(_debBiblio().map(s => s.serie))].map(x => `<option>${_debEsc(x)}</option>`).join('')}`;
  _debEl('nuance').innerHTML = `${DEBIT_NUANCES.map(n => `<option>${n}</option>`).join('')}<option value="">Toutes</option>`;
  _debEl('enregistrer').hidden = !_debPeutEditer();
  const lire = (table, opts) => window.SB.lire(table, opts).catch(e => { console.warn(`[Débit] ${table} illisible :`, e); return []; });
  const [chantiers, racks] = await Promise.all([lire('chantiers', { order: 'nom' }), lire('racks', { order: 'created_at' }), _debLireListe(), _debLireStock()]);
  Debit.racks = racks.filter(r => r.actif);
  _debEl('chantier').innerHTML += chantiers.filter(c => c.actif).map(c =>
    `<option value="${_debEsc(c.nom)}">${_debEsc([c.numero_affaire, c.ville, c.nom].filter(Boolean).join(' — '))}</option>`).join('');

  _debAttacher();
  const fiche = Debit.liste.find(d => d.id === (demande || b?.id));
  if (fiche && (demande || fiche.etat !== 'simulation' || !b.modifie)) await _debOuvrir(fiche.id);
  else {
    // Brouillon de cet appareil ; si le débit enregistré a disparu, il redevient un nouveau débit
    Object.assign(Debit, { id: fiche ? b.id : null, fiche: fiche || null, nom: b?.nom || '', etat: 'simulation', modifie: !!b?.modifie });
    _debPoser(b?.donnees);
    _debRendreTout();
  }
  if (demande && !fiche) _debMessage('Ce débit n\'existe plus.');
}

/* ── Enregistrement ──────────────────────────────────────────────── */

const _debDonnees = () => ({
  sections: Debit.sections, source: _debSource(), chantier: _debEl('chantier').value,
  lame: _debEl('lame').value, purge: _debEl('purge').value, chute: _debEl('chute').value, commerce: _debEl('commerce').value,
  purgerStock: _debEl('purge-stock').checked,
});

/** Remplit l'écran avec la saisie d'un débit (ou un débit vide). */
function _debPoser(d) {
  d = d || {};
  Debit.sections = d.sections?.length ? d.sections.map(x => _debSectionVide({ mode: d.mode === 'court' ? 'court' : 'max', ...x })) : [_debSectionVide()];
  Debit.actif = 0;
  Object.entries(DEBIT_REGLAGES).forEach(([k, v]) => { _debEl(k).value = d[k] ?? v; });
  _debEl('purge-stock').checked = !!d.purgerStock;
  document.querySelector(`[name="deb-source"][value="${d.source === 'commande' ? 'commande' : 'stock'}"]`).checked = true;
  _debPoserChantier(d.chantier || '');
}

/** Un chantier terminé n'est plus dans la liste : l'ajouter plutôt que de perdre le choix. */
function _debPoserChantier(nom) {
  const sel = _debEl('chantier');
  if (![...sel.options].some(o => o.value === nom)) sel.add(new Option(nom, nom));
  sel.value = nom;
}

function _debSauver() {
  try { localStorage.setItem(DEBIT_CLE, JSON.stringify({ id: Debit.id, nom: Debit.nom, modifie: Debit.modifie, donnees: _debDonnees() })); } catch {}
}

/** Coches de la liste de sortie : propres à cet appareil. */
const _debCleCoches = () => `lbf_debit_coches_${Debit.id}`;

async function _debLireListe() {
  Debit.liste = [];
  if (Auth.getSession()?.anonyme) return;
  try { Debit.liste = await window.SB.lire('debits', { order: 'modifie_le.desc', limit: 200 }); }
  catch (e) { console.warn('[Débit] Débits enregistrés illisibles :', e); }
}

const _debAbandonner = () => !Debit.modifie || !Debit.sections.some(_debRemplie)
  || confirm('Le débit en cours a des modifications non enregistrées. Les abandonner ?');

async function _debOuvrir(id) {
  await _debLireListe();
  const f = Debit.liste.find(d => d.id === id);
  if (!f) { _debRendreTout(); _debMessage('Ce débit n\'a pas pu être ouvert.'); return; }
  _debPoserFiche(f);
}

function _debPoserFiche(f) {
  Object.assign(Debit, { id: f.id, fiche: f, nom: f.nom, etat: f.etat, modifie: false, validation: false, vue: 'stock',
    resultat: f.etat === 'simulation' ? null : { fige: f.plan } });
  const i = Debit.liste.findIndex(d => d.id === f.id);
  if (i < 0) Debit.liste.unshift(f); else Debit.liste[i] = f;
  _debPoser(f.donnees);
  if (f.chantier) _debPoserChantier(f.chantier);
  try { Debit.coches = JSON.parse(localStorage.getItem(_debCleCoches())) || {}; } catch { Debit.coches = {}; }
  _debSauver();
  _debRendreTout();
}

function _debNouveau() {
  Object.assign(Debit, { id: null, fiche: null, nom: '', etat: 'simulation', modifie: false, validation: false, resultat: null, coches: {}, vue: 'stock' });
  _debPoser(null);
  _debSauver();
  _debRendreTout();
}

/** Écrit la simulation dans la base. Renvoie false si ce n'est pas possible. */
async function _debEnregistrer() {
  const chantier = _debEl('chantier').value;
  const nom = Debit.nom.trim() || chantier;
  if (!nom) { _debMessage('Donnez un nom au débit, ou choisissez un chantier.'); _debEl('nom').focus(); return false; }
  const ligne = { nom, chantier: chantier || null, donnees: _debDonnees(), modifie_le: new Date().toISOString() };
  try {
    const f = Debit.id ? await window.SB.mettreAJour('debits', Debit.id, ligne) : await window.SB.inserer('debits', ligne);
    const fiche = { ...Debit.fiche, ...ligne, ...(Array.isArray(f) ? f[0] : f) };
    Object.assign(Debit, { id: fiche.id, fiche, nom, modifie: false });
    const i = Debit.liste.findIndex(d => d.id === fiche.id);
    if (i < 0) Debit.liste.unshift(fiche); else Debit.liste[i] = fiche;
    _debSauver();
    _debRendreEntete();
    return true;
  } catch (e) {
    console.error('[Débit] Enregistrement :', e);
    _debMessage('Débit non enregistré. Vérifiez la connexion et qu\'il n\'a pas été réservé ou supprimé entre-temps.');
    return false;
  }
}

/** Réserver, libérer, valider, garder : la base fait tout ou rien, puis on relit. */
async function _debOperation(nom, params, btn) {
  const texte = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'En cours…';
  _debMessage('');
  try {
    if (nom === 'reserver_debit' && !await _debEnregistrer()) return;
    const f = await window.SB.rpc(nom, { p_id: Debit.id, ...params });
    await Promise.all([_debLireStock(), _debLireListe()]);
    const fiche = f?.id ? f : Debit.liste.find(d => d.id === Debit.id);
    if (nom !== 'garder_debit') { try { localStorage.removeItem(_debCleCoches()); } catch {} }
    _debPoserFiche(fiche);
  } catch (e) {
    console.error('[Débit]', e);
    _debMessage(e.message.replace(/^Erreur \w+ : /, ''));
    await _debLireStock();
  } finally {
    btn.disabled = false;
    btn.textContent = texte;
  }
}

/** Une modification annule le calcul des sections concernées, ou de toutes (réglages, chantier). */
function _debPerime(sections = Debit.sections) {
  Debit.modifie = true;
  const choix = (Debit.resultat?.choix || []).filter(c => Debit.sections.includes(c.s) && !sections.includes(c.s));
  Debit.resultat = choix.length ? { choix } : null;
  _debMessage('');
  _debRendreResultat();
  _debRendreEtat();
  _debSauver();
}

/** Message d'erreur, là où l'utilisateur agit : 'message-section', 'message' (réglages) ou 'message-actions' (bas de page). */
function _debMessage(texte, zone = Debit.resultat ? 'message-actions' : 'message') {
  ['message-section', 'message', 'message-actions'].forEach(id => { const el = _debEl(id); if (el) el.textContent = id === zone ? texte : ''; });
  if (texte) _debEl(zone)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* ── En-tête ─────────────────────────────────────────────────────── */

function _debRendreTout() {
  const simulation = Debit.etat === 'simulation';
  _debEl('saisie').hidden = !simulation;
  _debRendreEntete();
  if (simulation) { _debRendreSection(); }
  _debRendreResultat();
}

function _debRendreEntete() {
  const simulation = Debit.etat === 'simulation';
  _debEl('ouvrir').innerHTML = `<option value="">Nouveau débit</option>${Object.entries(DEBIT_ETAPES).map(([etat, libelle]) => {
    const l = Debit.liste.filter(d => d.etat === etat);
    return l.length ? `<optgroup label="${libelle}">${l.map(d => `<option value="${d.id}">${_debEsc(d.nom)} (${_debJour(d.modifie_le)})</option>`).join('')}</optgroup>` : '';
  }).join('')}`;
  _debEl('ouvrir').value = Debit.id || '';
  _debEl('ouvrir-champ').hidden = !Debit.liste.length;
  _debEl('nom').value = Debit.nom;
  _debEl('nom').disabled = _debEl('chantier').disabled = !simulation;
  _debEl('etapes').innerHTML = Object.entries(DEBIT_ETAPES).map(([k, t]) => `<li${k === Debit.etat ? ' aria-current="step"' : ''}>${t}</li>`).join('');
  _debEl('enregistrer').hidden = !simulation || !_debPeutEditer();
  _debEl('supprimer').hidden   = !simulation || !_debPeutEditer() || !Debit.id;
  _debRendreEtat();
}

function _debRendreEtat() {
  _debEl('etat').textContent = Debit.etat !== 'simulation' ? ''
    : !_debPeutEditer() ? 'Simulation gardée sur cet appareil. Un compte gestion peut l\'enregistrer et réserver les barres.'
    : Debit.modifie ? 'Modifications non enregistrées.' : Debit.id ? 'Enregistré.' : '';
}

/* ── 1. Les sections ─────────────────────────────────────────────── */

function _debRendreOnglets() {
  _debEl('onglets').innerHTML = `${Debit.sections.map((s, i) => {
    const nb = s.lignes.reduce((t, l) => t + (Number(l.longueur) > 0 ? Number(l.quantite) || 0 : 0), 0);
    return `<button type="button" role="tab" data-section="${i}" aria-selected="${i === Debit.actif}"><strong>${_debEsc(s.profil || 'À choisir')}</strong><small>${_debEsc([s.nuance || 'Toutes nuances', _debN(nb, 'pièce')].join(' · '))}</small></button>`;
  }).join('')}<button type="button" class="deb-plus" data-section="plus"><strong>+ Section</strong><small>autre profil ou nuance</small></button>`;
  _debEl('retirer-section').hidden = Debit.sections.length < 2;
}

function _debRendreSection() {
  const s = _debS();
  _debRendreOnglets();
  _debEl('serie').value  = s.serie;
  _debEl('nuance').value = s.nuance;
  _debEl('profil').innerHTML = `<option value="">Choisir</option>${_debBiblio().filter(x => x.serie === s.serie)
    .map(x => `<option>${_debEsc(x.desig)}</option>`).join('')}`;
  _debEl('profil').value    = s.profil;
  _debEl('profil').disabled = !s.serie;
  _debEl('titre-longueurs').textContent = `À couper${s.profil ? ` en ${s.profil}` : ''}`;
  _debRendrePlans();
  _debRendreDispo();
  _debRendreLignes();
}

function _debRendrePlans() {
  const s = _debS();
  _debEl('angles').checked = s.angles;
  _debEl('plan').innerHTML = _debPlans(s).map((p, i) => `<option value="${i}">${p.libelle} (${String(p.hauteur).replace('.', ',')} mm)</option>`).join('')
    || '<option value="0">Choisissez le profil</option>';
  _debEl('plan').value = _debPlans(s)[s.plan] ? s.plan : 0;
  _debEl('angles-options').hidden = !s.angles;
}

async function _debLireStock() {
  try {
    Debit.stock = (await window.SB.lire('stock', { colonnes: DEBIT_COLONNES })).filter(b => b.statut === 'valide' && b.longueur_m > 0);
  } catch (e) {
    console.error('[Débit] Stock illisible :', e);
    Debit.stock = null;
  }
  if (Debit.sections.length) _debRendreDispo();
}

/** Barres bloquées par un autre débit : id → nom du débit. */
const _debReservees = () => new Map(Debit.liste.filter(d => d.etat === 'reserve' && d.id !== Debit.id)
  .flatMap(d => d.reservations.map(r => [r.id, d.nom])));

/** Barres du stock utilisables pour une section, selon la nuance, le chantier et les réservations. */
function _debBarres(s) {
  const chantier = _debEl('chantier').value, reservees = _debReservees();
  return (Debit.stock || [])
    .filter(b => CalculsDebit.memeProfil(b, s.profil)
      && (!s.nuance || !b.classe_acier || b.classe_acier === s.nuance)
      && !reservees.has(b.id)
      && (b.disponibilite === 'disponible' || (chantier && b.chantier_affectation === chantier)))
    .map(b => {
      const incertaine = !!s.nuance && !b.classe_acier;
      return { ...b, mm: Math.round(b.longueur_m * 1000), choisie: s.choix[b.id] ?? !incertaine };
    })
    .sort((a, b) => b.mm - a.mm || a.id.localeCompare(b.id));
}

function _debRendreDispo() {
  const z = _debEl('dispo'), s = _debS();
  if (!s.profil) { z.innerHTML = ''; return; }
  if (!Debit.stock) {
    z.innerHTML = '<p class="deb-vide">Stock non lu. <button type="button" class="btn btn-gris" data-deb-relire>Réessayer</button></p>';
    return;
  }
  const barres = _debBarres(s), reservees = _debReservees(), commande = _debSource() === 'commande';
  const autres = Debit.stock.filter(b => CalculsDebit.memeProfil(b, s.profil) && !barres.some(x => x.id === b.id));
  const raison = b => reservees.has(b.id) ? `réservée pour ${reservees.get(b.id)}`
    : b.disponibilite !== 'disponible' ? `affectée à ${b.chantier_affectation || '—'}` : b.classe_acier || 'nuance non renseignée';
  const note = autres.length ? `<p class="calc-aide">${autres.length} autre(s) barre(s) de ce profil : ${autres.map(b =>
    `${_debEsc(b.id)} (${_debMm(b.longueur_m * 1000)} mm, ${_debEsc(raison(b))})`).join(', ')}</p>` : '';
  if (!barres.length) { z.innerHTML = `<p class="deb-vide">Aucune barre disponible en stock.</p>${note}`; return; }
  const total = barres.reduce((t, b) => t + b.mm, 0);
  z.innerHTML = `
    <p class="deb-dispo-titre"><strong>${_debN(barres.length, 'barre')} disponible${barres.length > 1 ? 's' : ''}</strong> · ${(total / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} m au total</p>
    <div class="deb-dispo-cadre"><table class="deb-table${commande ? ' inactif' : ''}">
      <thead><tr><th></th><th>Longueur (mm)</th><th>N°</th><th>Emplacement</th><th>Nuance</th></tr></thead>
      <tbody>${barres.map(b => `<tr>
        <td><input type="checkbox" id="deb-b-${_debEsc(b.id)}" data-barre="${_debEsc(b.id)}" aria-label="Utiliser ${_debEsc(b.id)}" ${b.choisie ? 'checked' : ''} ${commande ? 'disabled' : ''}></td>
        <td><label for="deb-b-${_debEsc(b.id)}">${_debMm(b.mm)}</label></td>
        <td>${_debEsc(b.id)}</td>
        <td>${_debEsc(b.lieu_stockage || '—')}</td>
        <td>${_debEsc(b.classe_acier || 'inconnue')}${b.disponibilite !== 'disponible' ? ' · affectée' : ''}</td></tr>`).join('')}</tbody>
    </table></div>
    ${note}`;
}

function _debRendreLignes() {
  const { lignes, angles } = _debS();
  _debEl('lignes').innerHTML = lignes.map((l, i) => {
    const champ = (nom, libelle, attrs) => `<div><label for="deb-${nom}-${i}">${libelle}</label><input id="deb-${nom}-${i}" data-champ="${nom}" value="${_debEsc(l[nom])}" ${attrs}></div>`;
    return `<div class="deb-ligne${angles ? ' avec-angles' : ''}" data-i="${i}">
      ${champ('longueur', 'Longueur (mm)', 'type="number" min="1" step="1" inputmode="numeric" enterkeyhint="next"')}
      ${champ('quantite', 'Quantité', 'type="number" min="1" step="1" inputmode="numeric" enterkeyhint="next"')}
      ${champ('repere', 'Repère', 'maxlength="20" placeholder="facultatif" enterkeyhint="next"')}
      ${angles ? `${champ('angleG', 'Angle G (°)', 'type="number" min="0" max="75" step="0.5" inputmode="decimal" placeholder="0"')}
      ${champ('angleD', 'Angle D (°)', 'type="number" min="0" max="75" step="0.5" inputmode="decimal" placeholder="0"')}
      <div><label for="deb-forme-${i}">Biais</label><select id="deb-forme-${i}" data-champ="forme">
        <option value="trapeze">/ \\ opposés</option><option value="parallele"${l.forme === 'parallele' ? ' selected' : ''}>/ / parallèles</option></select></div>` : ''}
      <button type="button" class="deb-suppr" title="Retirer cette longueur" aria-label="Retirer cette longueur">✕</button>
    </div>`;
  }).join('');
  _debTotal();
}

function _debTotal() {
  const l = _debS().lignes.filter(x => Number(x.longueur) > 0 && Number(x.quantite) > 0);
  const nb = l.reduce((s, x) => s + Number(x.quantite), 0), mm = l.reduce((s, x) => s + x.quantite * x.longueur, 0);
  _debEl('total').textContent = nb ? `${_debN(nb, 'pièce')} · ${(mm / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} m à couper` : '';
}

function _debAjouterLigne() {
  _debS().lignes.push(_debLigneVide());
  _debRendreLignes();
  _debPerime([_debS()]);
  _debEl(`longueur-${_debS().lignes.length - 1}`).focus();
}

/** Lignes collées : celles qui portent un autre profil rejoignent sa section, créée au besoin. */
function _debColler() {
  const { lignes, erreurs } = CalculsDebit.lireTableau(_debEl('coller-texte').value);
  const depart = _debS(), inconnus = new Set(), remplies = new Set();
  let ajoutees = 0;
  lignes.forEach(l => {
    const ref = l.texte && _debSection(l.texte);
    let s = depart;
    if (l.texte && !ref) { inconnus.add(l.texte); if (!depart.profil) return; }
    if (ref) {
      const nuance = DEBIT_NUANCES.includes(l.nuance) ? l.nuance : null;
      s = Debit.sections.find(x => x.profil === ref.desig && (!nuance || x.nuance === nuance));
      if (!s) {
        s = _debSectionVide({ serie: ref.serie, profil: ref.desig, nuance: nuance || depart.nuance });
        // La section vide affichée est réutilisée plutôt que laissée derrière
        if (!_debRemplie(depart) && Debit.sections.includes(depart)) Debit.sections[Debit.sections.indexOf(depart)] = s; else Debit.sections.push(s);
      }
    }
    s.lignes = [...s.lignes.filter(x => x.longueur), { ..._debLigneVide(), longueur: l.longueur, quantite: l.quantite, repere: l.repere, angleG: l.angleG || '', angleD: l.angleD || '' }];
    if (l.angleG || l.angleD) s.angles = true;
    remplies.add(s);
    ajoutees++;
  });
  if (ajoutees) {
    Debit.actif = Math.max(0, Debit.sections.indexOf([...remplies][0]));
    _debRendreSection();
    _debPerime([...remplies]);
  }
  _debEl('coller-texte').value = '';
  _debEl('coller').hidden = true;
  _debMessage([
    inconnus.size ? `Profil inconnu : ${[...inconnus].join(', ')}. ${depart.profil ? `Longueurs ajoutées à ${depart.profil}` : 'Lignes ignorées'}` : '',
    erreurs.length ? `Non reconnu : ${erreurs.join(' ; ')}` : '',
    !lignes.length && !erreurs.length ? 'Aucune longueur reconnue.' : ''].filter(Boolean).join('. '), 'message-section');
}

function _debAttacher() {
  const changer = (id, f, partout) => _debEl(id).addEventListener('change', e => { f(_debS(), e.target); _debPerime(partout ? undefined : [_debS()]); });
  changer('serie',  (s, c) => { Object.assign(s, { serie: c.value, profil: '', choix: {}, plan: 0 }); _debRendreSection(); });
  changer('profil', (s, c) => { Object.assign(s, { profil: c.value, choix: {}, plan: 0 }); _debRendreSection(); });
  changer('nuance', (s, c) => { Object.assign(s, { nuance: c.value, choix: {} }); _debRendreSection(); });
  changer('angles', (s, c) => { s.angles = c.checked; _debRendrePlans(); _debRendreLignes(); });
  changer('plan',   (s, c) => { s.plan = Number(c.value); });
  changer('chantier', () => _debRendreDispo(), true);
  ['lame', 'chute', 'commerce', 'purge', 'purge-stock'].forEach(id => changer(id, () => {}, true));
  document.querySelectorAll('[name="deb-source"]').forEach(r => r.addEventListener('change', () => { _debRendreDispo(); _debPerime(); }));
  _debEl('dispo').addEventListener('change', e => { _debS().choix[e.target.dataset.barre] = e.target.checked; _debPerime([_debS()]); });
  _debEl('dispo').addEventListener('click', e => { if (e.target.closest('[data-deb-relire]')) _debLireStock(); });

  _debEl('nom').addEventListener('input', e => { Debit.nom = e.target.value; Debit.modifie = true; _debRendreEtat(); _debSauver(); });
  _debEl('ouvrir').addEventListener('change', e => {
    const id = e.target.value;
    if (!_debAbandonner()) { e.target.value = Debit.id || ''; return; }
    if (id) _debOuvrir(id); else _debNouveau();
  });
  _debEl('nouveau').addEventListener('click', () => { if (_debAbandonner()) _debNouveau(); });
  _debEl('enregistrer').addEventListener('click', async e => {
    e.target.disabled = true;
    _debMessage('');
    await _debEnregistrer();
    e.target.disabled = false;
  });
  _debEl('supprimer').addEventListener('click', async () => {
    if (!confirm(`Supprimer le débit « ${Debit.nom} » ? Le stock n'est pas modifié.`)) return;
    try { await window.SB.supprimer('debits', Debit.id); }
    catch (e) { console.error('[Débit]', e); _debMessage('Débit non supprimé : réessayez.'); return; }
    Debit.liste = Debit.liste.filter(d => d.id !== Debit.id);
    _debNouveau();
  });

  _debEl('onglets').addEventListener('click', e => {
    const b = e.target.closest('[data-section]');
    if (!b) return;
    if (b.dataset.section === 'plus') {
      Debit.actif = Debit.sections.push(_debSectionVide({ nuance: _debS().nuance })) - 1;
      _debPerime([]);
    } else Debit.actif = Number(b.dataset.section);
    _debRendreSection();
  });
  _debEl('retirer-section').addEventListener('click', () => {
    if (_debRemplie(_debS()) && !confirm(`Retirer ${_debS().profil || 'cette section'} et ses longueurs ?`)) return;
    Debit.sections.splice(Debit.actif, 1);
    Debit.actif = Math.min(Debit.actif, Debit.sections.length - 1);
    _debRendreSection();
    _debPerime([]);
  });

  const zone = _debEl('lignes');
  zone.addEventListener('input', e => {
    _debS().lignes[e.target.closest('.deb-ligne').dataset.i][e.target.dataset.champ] = e.target.value;
    e.target.classList.remove('invalide');
    _debTotal();
    _debRendreOnglets();
    _debPerime([_debS()]);
  });
  zone.addEventListener('click', e => {
    if (!e.target.closest('.deb-suppr')) return;
    const s = _debS();
    s.lignes.splice(e.target.closest('.deb-ligne').dataset.i, 1);
    if (!s.lignes.length) s.lignes.push(_debLigneVide());
    _debRendreLignes();
    _debRendreOnglets();
    _debPerime([_debS()]);
  });
  // Entrée : longueur → quantité → longueur suivante
  zone.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !e.target.dataset.champ) return;
    e.preventDefault();
    const i = Number(e.target.closest('.deb-ligne').dataset.i);
    if (e.target.dataset.champ === 'longueur') { _debEl(`quantite-${i}`).focus(); _debEl(`quantite-${i}`).select(); }
    else if (i < _debS().lignes.length - 1) _debEl(`longueur-${i + 1}`).focus();
    else _debAjouterLigne();
  });
  _debEl('ajouter').addEventListener('click', _debAjouterLigne);
  _debEl('vider').addEventListener('click', () => {
    if (!confirm('Effacer toutes les longueurs de cette section ?')) return;
    _debS().lignes = [_debLigneVide()];
    _debRendreLignes();
    _debRendreOnglets();
    _debPerime([_debS()]);
  });
  _debEl('coller-ouvrir').addEventListener('click', () => {
    _debEl('coller').hidden = !_debEl('coller').hidden;
    if (!_debEl('coller').hidden) _debEl('coller-texte').focus();
  });
  _debEl('coller-ok').addEventListener('click', _debColler);
  _debEl('calculer').addEventListener('click', e => _debCalculer(Debit.sections.filter(_debRemplie), e.target));
  _debEl('calculer-section').addEventListener('click', e => _debCalculer([_debS()], e.target));

  const res = _debEl('resultat');
  res.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.mode) { (d.i ? [Debit.sections[d.i]] : Debit.resultat.choix.map(c => c.s)).forEach(x => { x.mode = d.mode; }); Debit.coches = {}; Debit.modifie = true; _debSauver(); _debRendreEtat(); }
    else if (d.optimiser) return _debCalculer([Debit.sections[d.optimiser]], b);
    else if (d.vue) Debit.vue = d.vue;
    else if (d.tri) Debit.tri = d.tri;
    else if (d.action === 'imprimer')  return _debImprimer();
    else if (d.action === 'reserver') {
      if (!_debEl('chantier').value) { _debMessage('Choisissez le chantier en haut de page pour réserver.'); _debEl('chantier').focus(); return; }
      return _debOperation('reserver_debit', { p_plan: { lame: Number(_debEl('lame').value) || 0, ..._debResultat() } }, b);
    }
    else if (d.action === 'garder')    return _debOperation('garder_debit', {}, b);
    else if (d.action === 'liberer') {
      if (!confirm('Libérer les barres ? Elles redeviennent disponibles et le débit repasse en simulation.')) return;
      return _debOperation('liberer_debit', {}, b);
    }
    else if (d.action === 'valider')   Debit.validation = true;
    else if (d.action === 'commander') {
      b.disabled = true;
      return Commandes.ajouter(CalculsCommandes.lignesDebit(Debit.fiche)).then(n => {
        b.disabled = false;
        const z = _debEl('commande');
        if (z) z.innerHTML = n ? 'Ajouté. <button type="button" class="deb-lien" data-action="voir-commande">Voir la commande</button>' : 'Ajout impossible : vérifiez la connexion.';
      });
    }
    else if (d.action === 'voir-commande') return document.getElementById('onglet-commandes').click();
    else if (d.action === 'annuler')   Debit.validation = false;
    else if (d.action === 'confirmer') {
      const lieux = [...res.querySelectorAll('[data-lieu]')];
      lieux.forEach(x => x.classList.toggle('invalide', !x.value.trim()));
      if (lieux.some(x => !x.value.trim())) { _debMessage('Indiquez où ranger chaque chute.'); return; }
      return _debOperation('valider_debit', { p_lieux: lieux.map(x => x.value.trim()) }, b);
    }
    else return;
    _debRendreResultat();
  });
  res.addEventListener('change', e => {
    const id = e.target.dataset.coche;
    if (!id) return;
    if (e.target.checked) Debit.coches[id] = true; else delete Debit.coches[id];
    if (Debit.id) { try { localStorage.setItem(_debCleCoches(), JSON.stringify(Debit.coches)); } catch {} }
  });
}

/* ── 2. Le calcul ────────────────────────────────────────────────── */

/** Pièces d'une section, ou le premier défaut et les champs en cause. */
function _debVerifier(s) {
  const pieces = [], fautes = [];
  let trop = 0;
  if (!s.profil) return { erreur: 'Choisissez la barre : famille et profil.', fautes };
  s.lignes.forEach((l, i) => {
    if (!l.longueur && !String(l.repere).trim()) return;
    const piece = { longueur: Math.round(Number(l.longueur)), quantite: Math.round(Number(l.quantite)), repere: String(l.repere).trim() };
    if (!(piece.longueur > 0)) fautes.push(`longueur-${i}`);
    if (!(piece.quantite > 0)) fautes.push(`quantite-${i}`);
    if (s.angles) {
      ['angleG', 'angleD'].forEach(a => {
        piece[a] = Number(l[a]) || 0;
        if (piece[a] < 0 || piece[a] > 75) fautes.push(`${a}-${i}`);
      });
      piece.forme = l.forme;
      if (!fautes.length && !CalculsDebit.pieceRealisable(piece, _debPlan(s).hauteur)) { fautes.push(`longueur-${i}`); trop = piece.longueur; }
    }
    pieces.push(piece);
  });
  const erreur = trop ? `${_debMm(trop)} mm est trop court pour ces angles : les deux biais se croisent.`
    : fautes.length ? 'Corrigez les champs en rouge. Les angles vont de 0 à 75°.'
    : pieces.length ? '' : `Entrez au moins une longueur à couper${s.profil ? ` en ${s.profil}` : ''}.`;
  return { pieces, erreur, fautes };
}

/** Optimise les sections données et garde le résultat des autres. */
async function _debCalculer(aCalculer, btn) {
  _debMessage('');
  if (!aCalculer.length) aCalculer.push(_debS());
  const demandes = [];
  for (const s of aCalculer) {
    const v = _debVerifier(s);
    if (v.erreur) {
      Debit.actif = Debit.sections.indexOf(s);
      _debRendreSection();
      v.fautes.forEach(id => _debEl(id).classList.add('invalide'));
      _debMessage(v.erreur, 'message-section');
      return;
    }
    demandes.push({ s, pieces: v.pieces });
  }
  const surStock     = _debSource() === 'stock';
  const commerciales = (_debEl('commerce').value.match(/\d[\d\s]*/g) || []).map(x => parseInt(x.replace(/\s/g, ''), 10)).filter(x => x > 0);
  if (!surStock && !commerciales.length) { _debMessage('Indiquez au moins une longueur de barre à commander.', 'message'); return; }

  const texte = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Calcul en cours…';
  try {
    if (surStock) {
      await Promise.all([_debLireStock(), _debLireListe()]);
      if (!Debit.stock) { _debMessage('Le stock n\'a pas pu être lu. Réessayez, ou choisissez « Commander directement ».', 'message'); return; }
    }
    const purge = Math.max(0, Number(_debEl('purge').value) || 0);
    const gardes = (Debit.resultat?.choix || []).filter(c => !aCalculer.includes(c.s));
    const choix = [...gardes], prises = new Set(gardes.flatMap(c => c.ids));
    for (const { s, pieces } of demandes) {
      await new Promise(r => setTimeout(r, 20)); // laisse l'écran se redessiner
      // Une barre de nuance inconnue cochée dans deux sections ne sert qu'à la première calculée
      const barres = surStock ? _debBarres(s).filter(b => b.choisie && !prises.has(b.id)) : [];
      barres.forEach(b => prises.add(b.id));
      const p = {
        pieces, commerciales,
        lame:       Math.ceil(Math.max(0, Number(_debEl('lame').value) || 0)),
        chuteMin:   Math.max(1, Number(_debEl('chute').value) || 0),
        purgeNeuf:  purge,
        purgeStock: _debEl('purge-stock').checked ? purge : 0,
        hauteur:    _debPlan(s).hauteur,
        symetrie:   _debPlan(s).symetrie,
        stock:      barres.map(b => ({ id: b.id, longueur: b.mm })),
        dureeMax:   Math.max(250, Math.min(1500, 3000 / demandes.length)),
      };
      const ref = _debSection(s.profil);
      const fiche = {
        profil: s.profil, nuance: s.nuance, section_type: ref.serie,
        designation: ref.desig.startsWith(`${ref.serie} `) ? ref.desig.slice(ref.serie.length + 1) : ref.desig,
        poids_ml: ref.pml || barres[0]?.poids_ml || 0,
        nb: pieces.reduce((t, x) => t + x.quantite, 0),
        coupe: pieces.some(x => x.angleG || x.angleD) ? `${_debPlan(s).libelle} (${_debPlan(s).hauteur} mm)` : '',
      };
      const habiller = plan => _debHabiller({ ...fiche, ...plan }, pieces, barres);
      const max = habiller(CalculsDebit.optimiserDebit(p));
      if (barres.length) await new Promise(r => setTimeout(r, 0));
      choix.push({ s, max, court: barres.length ? habiller(CalculsDebit.debitBarresCourtes(p)) : max, ids: barres.map(b => b.id) });
    }
    Debit.resultat = { choix: choix.sort((a, b) => Debit.sections.indexOf(a.s) - Debit.sections.indexOf(b.s)) };
    Object.assign(Debit, { coches: {}, vue: surStock ? Debit.vue : 'achat' });
    _debRendreResultat();
    const bloc = demandes.length === 1 && document.getElementById(`deb-choix-${Debit.sections.indexOf(demandes[0].s)}`);
    (bloc || _debEl('resultat')).scrollIntoView({ behavior: 'smooth', block: 'start' });
  } finally {
    btn.disabled = false;
    btn.textContent = texte;
  }
}

/** Rattache un repère à chaque coupe, et l'emplacement à chaque barre du stock. */
function _debHabiller(g, pieces, barres) {
  const file = new Map();
  pieces.forEach(p => {
    const cle = CalculsDebit.clePiece(p);
    if (!file.has(cle)) file.set(cle, []);
    file.get(cle).push({ repere: p.repere, n: p.quantite });
  });
  g.barres.forEach(b => {
    b.pieces.forEach(c => {
      const f = file.get(c.cle);
      c.repere = f[0].repere;
      if (!--f[0].n) f.shift();
    });
    const infos = b.id && barres.find(x => x.id === b.id);
    if (infos) Object.assign(b, { lieu: infos.lieu_stockage || '', classe: infos.classe_acier || '' });
  });
  return g;
}

/* ── 3. Les listes ───────────────────────────────────────────────── */

const _debResultat = () => Debit.resultat && (Debit.resultat.fige || { sections: Debit.resultat.choix.map(c => c[c.s.mode]) });
/** Sections saisies mais pas encore optimisées. */
const _debEnAttente = () => Debit.resultat?.choix ? Debit.sections.filter(s => _debRemplie(s) && !Debit.resultat.choix.some(c => c.s === s)) : [];
const _debChutesNeuves = r => r.sections.flatMap(g => g.barres.filter(b => !b.id && b.garde).map(b => ({ profil: _debTitre(g), longueur: Math.floor(b.reste) })));

function _debBilan(r) {
  const t = { stock: 0, neuves: new Map(), nbNeuves: 0, kg: 0, perte: 0, entame: 0, chutes: 0, manque: false };
  r.sections.forEach(g => {
    g.barres.forEach(b => {
      t.entame += b.longueur;
      if (b.id) { t.stock++; return; }
      t.nbNeuves++;
      t.neuves.set(b.longueur, (t.neuves.get(b.longueur) || 0) + 1);
    });
    t.kg     += g.achete / 1000 * g.poids_ml;
    t.perte  += g.perte;
    t.chutes += g.chutes;
    if (g.nonPlacees.length) t.manque = true;
  });
  return t;
}

function _debRendreResultat() {
  const z = _debEl('resultat'), r = _debResultat();
  if (!r) { z.innerHTML = ''; return; }
  const b = _debBilan(r), choix = Debit.resultat.choix && (_debSource() === 'stock' || _debEnAttente().length);
  const vues = { stock: ['À prendre en stock', _debN(b.stock, 'barre')], achat: ['À commander', _debN(b.nbNeuves, 'barre')], plan: ['Plan de coupe', 'barre par barre'] };
  z.innerHTML = `
    ${choix ? `<div class="calc-bloc"><h3>3. La comparaison</h3>
${_debHtmlChoix(b)}</div>` : ''}
    <div class="calc-bloc"><h3>${choix ? '4. ' : Debit.etat === 'simulation' ? '3. ' : ''}Les listes</h3>
      <div class="deb-onglets" role="tablist">${Object.entries(vues).map(([k, [t, n]]) =>
        `<button type="button" role="tab" data-vue="${k}" aria-selected="${k === Debit.vue}"><strong>${t}</strong><small>${n}</small></button>`).join('')}</div>
      ${_debHtmlManque(r)}
      ${{ stock: _debHtmlStock, achat: _debHtmlAchat, plan: _debHtmlPlan }[Debit.vue](r)}
      <button type="button" class="btn btn-gris deb-imprimer" data-action="imprimer">Imprimer les listes et le plan</button>
    </div>
    <div class="calc-bloc">${_debHtmlActions(r, b)}<p id="deb-message-actions" class="deb-erreur" role="alert"></p></div>`;
}

const _debPerte = b => `${_debMm(b.perte)} mm (${b.entame ? (b.perte / b.entame * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) : 0} %)`;

/** Les deux solutions de chaque section, puis le total du débit avec les choix retenus. */
function _debHtmlChoix(total) {
  const { choix } = Debit.resultat, aComparer = choix.filter(c => c.max !== c.court);
  return `<p class="calc-aide">Touchez la solution que vous gardez pour chaque section : les listes suivent.</p>
    ${aComparer.length > 1 ? `<div class="deb-tri"><span>Pour toutes</span>${Object.entries(DEBIT_MODES).map(([m, [t]]) =>
      `<button type="button" class="btn" data-mode="${m}" aria-pressed="${aComparer.every(c => c.s.mode === m)}">${t}</button>`).join('')}</div>` : ''}
    ${Debit.sections.map((s, i) => {
      if (!_debRemplie(s)) return '';
      const c = choix.find(x => x.s === s);
      if (!c) return `<div id="deb-choix-${i}">${_debHtmlSection(s, 'pas encore optimisé', `<button type="button" class="btn btn-rouge" data-optimiser="${i}">Optimiser cette section</button>`)}</div>`;
      return `<div id="deb-choix-${i}">${_debHtmlSection(c.max, _debN(c.max.nb, 'pièce'), c.max === c.court
        ? '<p class="deb-vide">Aucune barre du stock à utiliser : une seule solution, tout commander.</p>'
        : `<div class="deb-choix" role="radiogroup" aria-label="Optimisation ${_debEsc(_debTitre(c.max))}">${Object.keys(DEBIT_MODES).map(m => _debHtmlMode(c, i, m)).join('')}</div>`)}</div>`;
    }).join('')}
    ${choix.length > 1 ? `<p class="deb-total-choix"><strong>Total du débit</strong> · ${_debN(total.stock, 'barre')} du stock · ${total.nbNeuves ? `${_debN(total.nbNeuves, 'barre')} à commander${total.kg ? ` (${_debKg(total.kg)})` : ''}` : 'rien à commander'} · perte ${_debPerte(total)}</p>` : ''}`;
}

function _debHtmlMode(c, i, m) {
  const b = _debBilan({ sections: [c[m]] }), [titre, detail] = DEBIT_MODES[m];
  return `<button type="button" role="radio" data-mode="${m}" data-i="${i}" aria-checked="${m === c.s.mode}"><strong>${titre}</strong><small>${detail}</small><dl>
    <dt>À commander</dt><dd>${[...b.neuves].map(([l, n]) => `${n} × ${_debMm(l)}`).join(' + ') || 'Rien'}</dd>
    <dt>Barres du stock</dt><dd>${b.stock}</dd>
    <dt>Perte</dt><dd>${_debPerte(b)}</dd>
    <dt>Chutes à garder</dt><dd>${_debMm(b.chutes)} mm</dd></dl></button>`;
}

const _debHtmlManque = r => (_debEnAttente().length ? `<div class="deb-manque">Pas encore optimisé, absent des listes : ${_debEnAttente().map(s => _debEsc(_debTitre(s))).join(', ')}.</div>` : '') + r.sections.filter(g => g.nonPlacees.length).map(g => `<div class="deb-manque">Impossible à couper en ${_debEsc(g.profil)} : ${
  g.nonPlacees.map(x => `${x.quantite} × ${_debMm(x.longueur)} mm${_debTexteAngles(x)}`).join(', ')}. Aucune barre assez longue, purges comprises.</div>`).join('');

/** Bloc d'une section : bandeau à son nom, puis son contenu. */
const _debHtmlSection = (g, info, contenu) => `<section class="deb-section"><div class="deb-bandeau"><h4>${_debEsc(_debTitre(g))}</h4><span>${info}</span></div><div class="deb-corps">${contenu}</div></section>`;

const _debLieu = l => CalculsStock.lireEmplacement(l);
const _debParLieu = (a, b) => _debLieu(a.lieu).zone.localeCompare(_debLieu(b.lieu).zone, 'fr', { numeric: true })
  || CalculsStock.comparerEmplacements(a.lieu, b.lieu) || a.id.localeCompare(b.id);

function _debHtmlStock(r, impression = false) {
  const ligne = (b, colonne) => `<tr><td>${impression ? '<i class="deb-case-vide"></i>' : `<input type="checkbox" data-coche="${_debEsc(b.id)}" aria-label="${_debEsc(b.id)} prise" ${Debit.coches[b.id] ? 'checked' : ''}>`}</td>
    <td><strong>${_debEsc(b.id)}</strong></td><td>${colonne}</td><td class="n">${_debMm(b.longueur)}</td><td class="n">${b.garde ? _debMm(Math.floor(b.reste)) : '—'}</td></tr>`;
  const table = (titre, lignes) => `<table class="deb-liste"><thead><tr><th>Pris</th><th>N°</th><th>${titre}</th><th class="n">Longueur</th><th class="n">Retour</th></tr></thead><tbody>${lignes}</tbody></table>`;
  const tri = impression ? '' : `<div class="deb-tri"><span>Ranger</span>${[['section', 'par section'], ['rack', 'par rack']].map(([k, t]) =>
    `<button type="button" class="btn" data-tri="${k}" aria-pressed="${k === Debit.tri}">${t}</button>`).join('')}</div>`;
  const barres = r.sections.flatMap(g => g.barres.filter(b => b.id).map(b => ({ ...b, g }))).sort(_debParLieu);
  if (!barres.length) return '<p class="deb-vide">Aucune barre à prendre en stock.</p>';
  let corps, zone = null;
  if (Debit.tri === 'rack') corps = table('Section', barres.map(b => {
    const l = _debLieu(b.lieu), entete = l.zone !== zone ? `<tr class="deb-rack"><td colspan="5">${_debEsc((zone = l.zone) || 'Sans emplacement')}</td></tr>` : '';
    return entete + ligne(b, `${_debEsc(b.g.profil)}<small>${_debEsc([b.g.nuance, l.allee && l.allee + l.etage].filter(Boolean).join(' · '))}</small>`);
  }).join(''));
  else corps = r.sections.map(g => {
    const l = barres.filter(b => b.g === g);
    return _debHtmlSection(g, l.length ? `${_debN(l.length, 'barre')} à prendre` : 'rien à prendre',
      l.length ? table('Emplacement', l.map(b => ligne(b, _debEsc(b.lieu || '—'))).join('')) : '<p class="deb-vide">Aucune barre du stock pour cette section.</p>');
  }).join('');
  return `${tri}${corps}<p class="calc-aide deb-note">Longueurs en mm. « Retour » : chute à remettre en stock.</p>`;
}

function _debHtmlAchat(r) {
  const total = _debBilan(r).kg;
  return r.sections.map(g => {
    const parLongueur = new Map();
    g.barres.filter(b => !b.id).forEach(b => parLongueur.set(b.longueur, (parLongueur.get(b.longueur) || 0) + 1));
    const poids = mm => g.poids_ml ? _debKg(mm / 1000 * g.poids_ml) : '—';
    return _debHtmlSection(g, parLongueur.size ? poids(g.achete) : 'rien à commander', parLongueur.size
      ? `<table class="deb-liste"><thead><tr><th>Barres</th><th class="n">Longueur</th><th class="n">Poids</th></tr></thead><tbody>${[...parLongueur].map(([l, n]) =>
        `<tr><td><strong>${n}</strong></td><td class="n">${_debMm(l)} mm</td><td class="n">${poids(l * n)}</td></tr>`).join('')}</tbody></table>`
      : '<p class="deb-vide">Le stock suffit pour cette section.</p>');
  }).join('') + (total ? `<p class="deb-vide"><strong>Total à commander : ${_debKg(total)}</strong></p>` : '')
    + (!_debPeutEditer() || !r.sections.some(g => g.barres.some(b => !b.id)) ? '' : Debit.etat === 'simulation' ? '<p class="calc-aide">Réservez ou figez le plan pour pouvoir ajouter ces barres à la commande.</p>'
      : Debit.etat === 'reserve' ? '<div class="deb-actions"><button type="button" class="btn btn-rouge" data-action="commander">Ajouter à la commande</button><span id="deb-commande" role="status"></span></div>' : '');
}

function _debHtmlPlan(r) {
  return r.sections.map(g => {
    const duStock = g.barres.filter(b => b.id).length, neuves = g.barres.length - duStock;
    // Barres neuves identiques réunies : « Barre neuve × 3 »
    const groupes = new Map();
    g.barres.forEach(b => {
      const cle = b.id || JSON.stringify([b.longueur, b.pieces]);
      if (groupes.has(cle)) groupes.get(cle).nombre++; else groupes.set(cle, { ...b, nombre: 1 });
    });
    return _debHtmlSection(g, [_debN(g.nb, 'pièce'), `${duStock} du stock`, _debN(neuves, 'neuve')].join(' · '),
      `${g.coupe ? `<p class="calc-aide">Coupe d'angle vue sur : ${_debEsc(g.coupe)}. Longueurs hors tout.</p>` : ''}${[...groupes.values()].map(_debHtmlBarre).join('')}`);
  }).join('');
}

function _debTexteAngles({ angleG, angleD, forme }) {
  if (!angleG && !angleD) return '';
  return ` · ${_debDegres(angleG)} / ${_debDegres(angleD)}${angleG && angleD ? (forme === 'parallele' ? ' parallèles' : ' opposés') : ''}`;
}

/** Dessin d'une barre à l'échelle en longueur : biais, lame, purges et reste. */
function _debHtmlTrait(b) {
  const pc = x => (x / b.longueur * 100).toFixed(3);
  const formes = b.pieces.map(c => `<polygon points="${c.bas[0]},100 ${c.bas[1]},100 ${c.haut[1]},0 ${c.haut[0]},0"/>`).join('');
  const texte = (de, a, valeur, classe = '') => (a - de) / b.longueur > 0.09
    ? `<span class="${classe}" style="left:${pc((de + a) / 2)}%">${_debMm(valeur)}</span>` : '';
  return `<div class="deb-trait"><svg viewBox="0 0 ${b.longueur} 100" preserveAspectRatio="none" aria-hidden="true">${
    b.garde ? `<rect x="${b.longueur - b.reste}" y="0" width="${b.reste}" height="100"/>` : ''}${formes}</svg>${
    b.pieces.map(c => texte((c.bas[0] + c.haut[0]) / 2, (c.bas[1] + c.haut[1]) / 2, c.longueur)).join('')}${
    b.garde ? texte(b.longueur - b.reste, b.longueur, b.reste, 'chute') : ''}</div>`;
}

function _debHtmlBarre(b) {
  const detail = [];
  b.pieces.forEach(c => {
    const d = detail.at(-1);
    if (d && d.cle === c.cle && d.repere === c.repere) d.n++;
    else detail.push({ ...c, n: 1 });
  });
  const lieu = b.id ? [b.classe || 'nuance non renseignée', b.lieu].filter(Boolean).join(' · ') : '';
  return `<div class="deb-barre ${b.id ? '' : 'deb-achat'}">
    <div class="deb-barre-titre">
      <span><strong>${b.id ? _debEsc(b.id) : `Barre neuve${b.nombre > 1 ? ` × ${b.nombre}` : ''}`}</strong> · ${_debMm(b.longueur)} mm${lieu ? ` · ${_debEsc(lieu)}` : ''}${b.purge ? ` · purge ${_debMm(b.purge)} mm par bout` : ''}</span>
      <span>${b.reste >= 1 ? `${b.garde ? 'Chute à garder' : 'Perte au bout'} : ${_debMm(Math.floor(b.reste))} mm` : 'Sans reste'}</span>
    </div>
    ${_debHtmlTrait(b)}
    <div class="deb-detail">${detail.map(d => `${d.n} × <strong>${_debMm(d.longueur)}</strong>${_debTexteAngles(d)}${d.repere ? ` (${_debEsc(d.repere)})` : ''}`).join(' &nbsp;+&nbsp; ')}</div>
  </div>`;
}

/* ── Réserver, libérer, valider ──────────────────────────────────── */

function _debHtmlActions(r, b) {
  const chantier = _debEsc(_debEl('chantier').selectedOptions[0]?.textContent || ''), f = Debit.fiche;
  const bouton = (action, texte, classe) => `<button type="button" class="btn ${classe}" data-action="${action}">${texte}</button>`;
  if (Debit.etat === 'coupe') {
    const chutes = f.plan.chutes_creees || [];
    return `<p><strong class="deb-ok">Coupe validée le ${_debJour(f.coupe_le)}.</strong> Les barres sont sorties vers ${chantier} et les chutes à garder sont en stock.</p>
      ${chutes.length ? `<p>Chutes des barres neuves, numéros à marquer : ${chutes.map(c => `<strong>${_debEsc(c.id)}</strong> (${_debEsc(c.profil)}, ${_debMm(c.longueur)} mm, ${_debEsc(c.lieu)})`).join(', ')}.</p>` : ''}`;
  }
  if (Debit.etat === 'reserve') {
    if (Debit.validation) return _debHtmlValidation(r);
    const rappel = CalculsStock.debitsARappeler([f])[0];
    return `<p><strong class="deb-ok">${b.stock ? `${_debN(b.stock, 'barre')} réservée${b.stock > 1 ? 's' : ''}` : 'Plan figé'} pour ${chantier}</strong> depuis le ${_debJour(f.reserve_le)}. Pour modifier le plan, libérez les barres.</p>
      ${rappel ? `<p class="deb-manque">Réservé depuis ${rappel.jours} jours sans coupe validée. Validez, libérez, ou gardez encore 7 jours.</p>` : ''}
      ${_debPeutEditer() ? `<div class="deb-actions">${bouton('valider', 'Valider la coupe', 'btn-vert')}${rappel ? bouton('garder', 'Garder encore 7 jours', 'btn-gris') : ''}${bouton('liberer', 'Libérer les barres', 'btn-gris')}</div>` : ''}`;
  }
  if (!_debPeutEditer()) return '<p><strong>Simulation.</strong> Le stock n\'est pas touché. Réserver les barres demande un compte gestion ou administration.</p>';
  if (b.manque) return '<p><strong>Simulation.</strong> Des pièces ne peuvent pas être coupées : corrigez avant de réserver.</p>';
  if (_debEnAttente().length) return '<p><strong>Simulation.</strong> Optimisez toutes les sections avant de réserver.</p>';
  return `<p><strong>Simulation.</strong> Le stock n'est pas touché. ${b.stock ? 'Réserver bloque les barres pour ce chantier : les autres débits ne les proposeront plus.' : 'Aucune barre du stock à bloquer : réserver fige seulement le plan.'}</p>
    <div class="deb-actions">${bouton('reserver', b.stock ? `Réserver ${_debN(b.stock, 'barre')}` : 'Figer le plan', 'btn-rouge')}</div>`;
}

function _debHtmlValidation(r) {
  const chutes = _debChutesNeuves(r), lieux = Debit.racks.flatMap(CalculsStock.lieuxDuRack);
  const champ = i => lieux.length
    ? `<select id="deb-lieu-${i}" data-lieu><option value="">Choisir</option>${lieux.map(l => `<option>${_debEsc(l)}</option>`).join('')}</select>`
    : `<input id="deb-lieu-${i}" data-lieu maxlength="60">`;
  return `<p><strong>Tout est coupé ?</strong> Les barres du stock sortent vers le chantier et leurs chutes à garder restent à leur emplacement.</p>
    ${chutes.length ? `<p>Où rangez-vous les chutes des barres neuves ? Elles reçoivent leur numéro maintenant.</p>
      <div class="deb-lieux">${chutes.map((c, i) => `<div class="fr"><label for="deb-lieu-${i}">${_debEsc(c.profil)} · ${_debMm(c.longueur)} mm</label>${champ(i)}</div>`).join('')}</div>` : ''}
    <div class="deb-actions"><button type="button" class="btn btn-vert" data-action="confirmer">Confirmer la coupe</button><button type="button" class="btn btn-gris" data-action="annuler">Annuler</button></div>`;
}

function _debImprimer() {
  const r = _debResultat(), b = _debBilan(r);
  const w = window.open('', '_blank');
  if (!w) { _debMessage('Fenêtre bloquée : autorisez les pop-ups pour ce site.'); return; }
  const styles = [...document.styleSheets].flatMap(f => { try { return [...f.cssRules]; } catch { return []; } })
    .filter(x => /^\.deb-/.test(x.selectorText || '')).map(x => x.cssText).join('\n');
  const chantier = _debEl('chantier').selectedOptions[0];
  w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>Fiche de débit — Le Bras Frères</title><style>
    * { box-sizing:border-box; margin:0; padding:0; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
    body { font-family:Arial,sans-serif; font-size:12px; color:#222; padding:16px; }
    body > header { display:flex; justify-content:space-between; align-items:center; gap:16px; padding-bottom:10px; margin-bottom:14px; border-bottom:3px solid #d22323; }
    header img { height:36px; } h1 { font-size:17px; } h2 { font-size:16px; margin:22px 0 0; }
    ${styles}
    .deb-bandeau { background:none; color:#222; border-bottom:2px solid #1e1e23; } .deb-bandeau span { color:#222; }
    .deb-barre { break-inside:avoid; padding-left:26px; position:relative; } .deb-bandeau { break-after:avoid; }
    .deb-liste tr { break-inside:avoid; }
    .deb-barre::before { content:""; position:absolute; left:0; top:20px; width:16px; height:16px; border:1.5px solid #222; }
    @page { margin:1.2cm; } @media print { body { padding:0; } }
  </style></head><body>
    <header><img src="${new URL('../assets/Logo_LBF.png', window.location.href).href}" alt="Le Bras Frères">
      <div><h1>${_debEsc(Debit.nom.trim() || 'Fiche de débit')}</h1>${chantier.value ? _debEsc(chantier.textContent) : ''}</div>
      <div style="text-align:right">${new Date().toLocaleDateString('fr-FR')} · ${DEBIT_ETAPES[Debit.etat]}<br>Lame ${_debEsc(String(Number(_debEl('lame').value) || 0).replace('.', ','))} mm</div></header>
    ${_debHtmlManque(r)}
    ${b.stock ? `<h2>À prendre en stock</h2>${_debHtmlStock(r, true)}` : ''}
    ${b.nbNeuves ? `<h2>À commander</h2>${_debHtmlAchat(r)}` : ''}
    <h2>Plan de coupe</h2>
    ${r.sections.some(g => g.coupe) ? '<p>Longueurs hors tout, de pointe à pointe. 0° = coupe droite. Respecter l\'ordre et le sens du dessin.</p>' : ''}
    ${_debHtmlPlan(r)}
    <script>window.onload = () => window.print();<\/script></body></html>`);
  w.document.close();
}
