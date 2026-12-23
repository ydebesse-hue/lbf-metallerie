/**
 * debit.js — Sous-onglet « Débit de barres » (Outils)
 * Saisie des pièces, plan de coupe à partir du stock, fiche à imprimer.
 * Ne modifie pas le stock. Le calcul est dans calculs-debit.js.
 */

'use strict';

const Debit = {
  pret: false,
  serie: '', profil: '', nuance: 'S235',
  lignes: [],         // { longueur, quantite, repere, angleG, angleD, forme }
  stock: null,        // barres valides, tous profils ; null tant que non lu
  choix: {},          // id de barre → true/false quand l'utilisateur a coché ou décoché
  resultat: null,
};

const DEBIT_NUANCES = ['S235', 'S275', 'S355', 'S420', 'S460', 'S690'];
const DEBIT_CLE = 'lbf_debit_brouillon_2';
const DEBIT_COLONNES = 'id,section_type,designation,classe_acier,longueur_m,poids_ml,lieu_stockage,disponibilite,chantier_affectation,statut';

const _debEl  = id => document.getElementById('deb-' + id);
const _debEsc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const _debMm  = v => Math.round(v).toLocaleString('fr-FR');
const _debKg  = v => `${Math.round(v).toLocaleString('fr-FR')} kg`;

async function debitInit() {
  if (Debit.pret) return;
  Debit.pret = true;

  let b = {};
  try { b = JSON.parse(localStorage.getItem(DEBIT_CLE)) || {}; } catch {}
  Object.assign(Debit, { serie: b.serie || '', profil: b.profil || '', nuance: b.nuance ?? 'S235' });
  Debit.lignes = b.lignes?.length ? b.lignes : [_debLigneVide()];
  _debEl('lame').value     = b.lame ?? 3;
  _debEl('chute').value    = b.chute ?? 500;
  _debEl('commerce').value = b.commerce ?? '6000, 12000';
  _debEl('purge').value    = b.purgeBout ?? 30;
  _debEl('purge-stock').checked = b.purgerStock ?? false;
  _debEl('angles').checked = b.angles ?? false;
  Debit.plan = b.plan || 0;
  document.querySelector(`[name="deb-source"][value="${b.source === 'commande' ? 'commande' : 'stock'}"]`).checked = true;
  _debEl('nuance').innerHTML = `${DEBIT_NUANCES.map(n => `<option>${n}</option>`).join('')}<option value="">Toutes</option>`;
  _debEl('nuance').value = Debit.nuance;
  _debRendreLignes();
  _debAttacher();
  _debLireStock();

  // La bibliothèque peut encore être en cours de chargement si on ouvre l'outil très vite
  for (let i = 0; !Biblio.data && i < 100; i++) await new Promise(r => setTimeout(r, 100));
  _debEl('serie').innerHTML = `<option value="">Choisir</option>${[...new Set(_debSections().map(s => s.serie))].map(x => `<option>${_debEsc(x)}</option>`).join('')}`;
  _debEl('serie').value = Debit.serie;
  _debRendreProfils();

  try {
    const chantiers = (await window.SB.lire('chantiers', { order: 'nom' })).filter(c => c.actif);
    _debEl('chantier').innerHTML += chantiers.map(c =>
      `<option value="${_debEsc(c.nom)}">${_debEsc([c.numero_affaire, c.ville, c.nom].filter(Boolean).join(' — '))}</option>`).join('');
    _debEl('chantier').value = b.chantier || '';
    _debRendreDispo();
  } catch (e) { console.warn('[Débit] Chantiers inaccessibles :', e); }
}

const _debSections  = () => (Biblio.data?.standard || []).flatMap(f => f.sections);
const _debSection   = profil => _debSections().find(s => CalculsDebit.cleProfil(s.desig) === CalculsDebit.cleProfil(profil));
const _debLigneVide = () => ({ longueur: '', quantite: 1, repere: '', angleG: '', angleD: '', forme: 'trapeze' });
const _debAngles    = () => _debEl('angles').checked;
const _debDegres    = v => `${String(v).replace('.', ',')}°`;

/** Plans de coupe du profil choisi, et celui qui est retenu. */
const _debPlans = () => CalculsDebit.plansDeCoupe(_debSection(Debit.profil) || {});
const _debPlan  = () => _debPlans()[_debEl('plan').value] || _debPlans()[0] || { hauteur: 0, symetrie: 'aucune' };
const _debSource    = () => document.querySelector('[name="deb-source"]:checked').value;

function _debSauver() {
  try {
    localStorage.setItem(DEBIT_CLE, JSON.stringify({
      serie: Debit.serie, profil: Debit.profil, nuance: Debit.nuance, lignes: Debit.lignes, source: _debSource(),
      lame: _debEl('lame').value, chute: _debEl('chute').value, commerce: _debEl('commerce').value,
      purgeBout: _debEl('purge').value, purgerStock: _debEl('purge-stock').checked, angles: _debAngles(), plan: Number(_debEl('plan').value) || 0, chantier: _debEl('chantier').value,
    }));
  } catch {}
}

function _debPerime() {
  Debit.resultat = null;
  _debEl('resultat').innerHTML = '';
  _debEl('message').textContent = '';
  _debSauver();
}

/* ── 1. La barre ─────────────────────────────────────────────────── */

function _debRendreProfils() {
  _debEl('profil').innerHTML = `<option value="">Choisir</option>${_debSections().filter(s => s.serie === Debit.serie)
    .map(s => `<option>${_debEsc(s.desig)}</option>`).join('')}`;
  _debEl('profil').value    = Debit.profil;
  _debEl('profil').disabled = !Debit.serie;
  _debRendrePlans();
  _debRendreDispo();
}

function _debRendrePlans() {
  _debEl('plan').innerHTML = _debPlans().map((p, i) => `<option value="${i}">${p.libelle} (${String(p.hauteur).replace('.', ',')} mm)</option>`).join('')
    || '<option value="0">Choisissez le profil</option>';
  _debEl('plan').value = _debPlans()[Debit.plan] ? Debit.plan : 0;
  _debEl('angles-options').hidden = !_debAngles();
}

async function _debLireStock() {
  try {
    Debit.stock = (await window.SB.lire('stock', { colonnes: DEBIT_COLONNES })).filter(b => b.statut === 'valide' && b.longueur_m > 0);
  } catch (e) {
    console.error('[Débit] Stock illisible :', e);
    Debit.stock = null;
  }
  _debRendreDispo();
}

/** Barres du stock utilisables pour le profil, la nuance et le chantier choisis. */
function _debBarres() {
  const chantier = _debEl('chantier').value;
  return (Debit.stock || [])
    .filter(b => CalculsDebit.memeProfil(b, Debit.profil)
      && (!Debit.nuance || !b.classe_acier || b.classe_acier === Debit.nuance)
      && (b.disponibilite === 'disponible' || (chantier && b.chantier_affectation === chantier)))
    .map(b => {
      const incertaine = !!Debit.nuance && !b.classe_acier;
      return { ...b, mm: Math.round(b.longueur_m * 1000), incertaine, choisie: Debit.choix[b.id] ?? !incertaine };
    })
    .sort((a, b) => b.mm - a.mm || a.id.localeCompare(b.id));
}

function _debRendreDispo() {
  const z = _debEl('dispo');
  if (!Debit.profil) { z.innerHTML = ''; return; }
  if (!Debit.stock) {
    z.innerHTML = '<p class="deb-vide">Stock non lu. <button type="button" class="btn btn-gris" data-deb-relire>Réessayer</button></p>';
    return;
  }
  const barres = _debBarres();
  const autres = Debit.stock.filter(b => CalculsDebit.memeProfil(b, Debit.profil) && !barres.some(x => x.id === b.id));
  const note = autres.length ? `<p class="calc-aide">${autres.length} autre(s) barre(s) de ce profil : ${autres.map(b =>
    `${_debEsc(b.id)} (${_debMm(b.longueur_m * 1000)} mm, ${b.disponibilite !== 'disponible' ? `affectée à ${_debEsc(b.chantier_affectation || '—')}` : _debEsc(b.classe_acier || 'nuance non renseignée')})`).join(', ')}</p>` : '';
  if (!barres.length) { z.innerHTML = `<p class="deb-vide">Aucune barre disponible en stock.</p>${note}`; return; }
  const total = barres.reduce((s, b) => s + b.mm, 0);
  z.innerHTML = `
    <p class="deb-dispo-titre"><strong>${barres.length} barre${barres.length > 1 ? 's' : ''} disponible${barres.length > 1 ? 's' : ''}</strong> · ${(total / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} m au total</p>
    <div class="deb-dispo-cadre"><table class="deb-table${_debSource() === 'commande' ? ' inactif' : ''}">
      <thead><tr><th></th><th>Longueur (mm)</th><th>N°</th><th>Emplacement</th><th>Nuance</th></tr></thead>
      <tbody>${barres.map(b => `<tr>
        <td><input type="checkbox" id="deb-b-${_debEsc(b.id)}" data-barre="${_debEsc(b.id)}" aria-label="Utiliser ${_debEsc(b.id)}" ${b.choisie ? 'checked' : ''} ${_debSource() === 'commande' ? 'disabled' : ''}></td>
        <td><label for="deb-b-${_debEsc(b.id)}">${_debMm(b.mm)}</label></td>
        <td>${_debEsc(b.id)}</td>
        <td>${_debEsc(b.lieu_stockage || '—')}</td>
        <td>${_debEsc(b.classe_acier || 'inconnue')}${b.disponibilite !== 'disponible' ? ' · affectée' : ''}</td></tr>`).join('')}</tbody>
    </table></div>
    ${note}`;
}

/* ── 2. Les longueurs à couper ───────────────────────────────────── */

function _debRendreLignes() {
  _debEl('lignes').innerHTML = Debit.lignes.map((l, i) => {
    const champ = (nom, libelle, attrs) => `<div><label for="deb-${nom}-${i}">${libelle}</label><input id="deb-${nom}-${i}" data-champ="${nom}" value="${_debEsc(l[nom])}" ${attrs}></div>`;
    return `<div class="deb-ligne${_debAngles() ? ' avec-angles' : ''}" data-i="${i}">
      ${champ('longueur', 'Longueur (mm)', 'type="number" min="1" step="1" inputmode="numeric" enterkeyhint="next"')}
      ${champ('quantite', 'Quantité', 'type="number" min="1" step="1" inputmode="numeric" enterkeyhint="next"')}
      ${champ('repere', 'Repère', 'maxlength="20" placeholder="facultatif" enterkeyhint="next"')}
      ${_debAngles() ? `${champ('angleG', 'Angle G (°)', 'type="number" min="0" max="75" step="0.5" inputmode="decimal" placeholder="0"')}
      ${champ('angleD', 'Angle D (°)', 'type="number" min="0" max="75" step="0.5" inputmode="decimal" placeholder="0"')}
      <div><label for="deb-forme-${i}">Biais</label><select id="deb-forme-${i}" data-champ="forme">
        <option value="trapeze">/ \\ opposés</option><option value="parallele"${l.forme === 'parallele' ? ' selected' : ''}>/ / parallèles</option></select></div>` : ''}
      <button type="button" class="deb-suppr" title="Retirer cette longueur" aria-label="Retirer cette longueur">✕</button>
    </div>`;
  }).join('');
  _debTotal();
}

function _debTotal() {
  const l = Debit.lignes.filter(x => Number(x.longueur) > 0 && Number(x.quantite) > 0);
  const nb = l.reduce((s, x) => s + Number(x.quantite), 0), mm = l.reduce((s, x) => s + x.quantite * x.longueur, 0);
  _debEl('total').textContent = nb ? `${nb} pièce${nb > 1 ? 's' : ''} · ${(mm / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} m à couper` : '';
}

function _debAjouterLigne() {
  Debit.lignes.push(_debLigneVide());
  _debRendreLignes();
  _debPerime();
  _debEl(`longueur-${Debit.lignes.length - 1}`).focus();
}

function _debColler() {
  const { lignes, erreurs } = CalculsDebit.lireTableau(_debEl('coller-texte').value);
  const autres = lignes.filter(l => { const s = l.texte && _debSection(l.texte); return s && s.desig !== Debit.profil; });
  const gardees = lignes.filter(l => !autres.includes(l));
  if (gardees.length) {
    Debit.lignes = [...Debit.lignes.filter(l => l.longueur), ...gardees.map(l => ({ ..._debLigneVide(), longueur: l.longueur, quantite: l.quantite, repere: l.repere, angleG: l.angleG || '', angleD: l.angleD || '' }))];
    if (gardees.some(l => l.angleG || l.angleD)) { _debEl('angles').checked = true; _debRendrePlans(); }
    _debRendreLignes();
    _debPerime();
  }
  _debEl('coller-texte').value = '';
  _debEl('coller').hidden = true;
  _debEl('message').textContent = [
    autres.length ? `${autres.length} ligne(s) d'un autre profil ignorée(s) : ${[...new Set(autres.map(l => l.texte))].join(', ')}` : '',
    erreurs.length ? `Non reconnu : ${erreurs.join(' ; ')}` : '',
    !lignes.length && !erreurs.length ? 'Aucune longueur reconnue.' : ''].filter(Boolean).join('. ');
}

function _debAttacher() {
  _debEl('serie').addEventListener('change', e => { Debit.serie = e.target.value; Debit.profil = ''; Debit.choix = {}; _debRendreProfils(); _debPerime(); });
  _debEl('profil').addEventListener('change', e => { Debit.profil = e.target.value; Debit.choix = {}; Debit.plan = 0; _debRendrePlans(); _debRendreDispo(); _debPerime(); });
  _debEl('nuance').addEventListener('change', e => { Debit.nuance = e.target.value; Debit.choix = {}; _debRendreDispo(); _debPerime(); });
  _debEl('chantier').addEventListener('change', () => { _debRendreDispo(); _debPerime(); });
  document.querySelectorAll('[name="deb-source"]').forEach(r => r.addEventListener('change', () => { _debRendreDispo(); _debPerime(); }));
  _debEl('angles').addEventListener('change', () => { _debRendrePlans(); _debRendreLignes(); _debPerime(); });
  ['lame', 'chute', 'commerce', 'purge', 'purge-stock', 'plan'].forEach(id => _debEl(id).addEventListener('change', _debPerime));
  _debEl('dispo').addEventListener('change', e => { Debit.choix[e.target.dataset.barre] = e.target.checked; _debPerime(); });
  _debEl('dispo').addEventListener('click', e => { if (e.target.closest('[data-deb-relire]')) _debLireStock(); });

  const zone = _debEl('lignes');
  zone.addEventListener('input', e => {
    Debit.lignes[e.target.closest('.deb-ligne').dataset.i][e.target.dataset.champ] = e.target.value;
    e.target.classList.remove('invalide');
    _debTotal();
    _debPerime();
  });
  zone.addEventListener('click', e => {
    if (!e.target.closest('.deb-suppr')) return;
    Debit.lignes.splice(e.target.closest('.deb-ligne').dataset.i, 1);
    if (!Debit.lignes.length) Debit.lignes.push(_debLigneVide());
    _debRendreLignes();
    _debPerime();
  });
  // Entrée : longueur → quantité → longueur suivante
  zone.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !e.target.dataset.champ) return;
    e.preventDefault();
    const i = Number(e.target.closest('.deb-ligne').dataset.i);
    if (e.target.dataset.champ === 'longueur') { _debEl(`quantite-${i}`).focus(); _debEl(`quantite-${i}`).select(); }
    else if (i < Debit.lignes.length - 1) _debEl(`longueur-${i + 1}`).focus();
    else _debAjouterLigne();
  });
  _debEl('ajouter').addEventListener('click', _debAjouterLigne);
  _debEl('vider').addEventListener('click', () => {
    if (!confirm('Effacer toutes les longueurs de ce débit ?')) return;
    Debit.lignes = [_debLigneVide()];
    _debRendreLignes();
    _debPerime();
  });
  _debEl('coller-ouvrir').addEventListener('click', () => {
    _debEl('coller').hidden = !_debEl('coller').hidden;
    if (!_debEl('coller').hidden) _debEl('coller-texte').focus();
  });
  _debEl('coller-ok').addEventListener('click', _debColler);
  _debEl('calculer').addEventListener('click', _debCalculer);
  _debEl('resultat').addEventListener('click', e => { if (e.target.closest('[data-deb-imprimer]')) _debImprimer(); });
}

/* ── 3. Le calcul ────────────────────────────────────────────────── */

/** Pièces saisies, ou null après avoir signalé ce qui manque. */
function _debLirePieces() {
  const refuser = msg => { _debEl('message').textContent = msg; return null; };
  if (!Debit.profil) return refuser('Choisissez d\'abord la barre : famille et profil.');
  const pieces = [];
  let fautes = 0, tropCourte = 0;
  Debit.lignes.forEach((l, i) => {
    if (!l.longueur && !String(l.repere).trim()) return;
    const longueur = Math.round(Number(l.longueur)), quantite = Math.round(Number(l.quantite));
    if (!(longueur > 0)) { _debEl(`longueur-${i}`).classList.add('invalide'); fautes++; }
    if (!(quantite > 0)) { _debEl(`quantite-${i}`).classList.add('invalide'); fautes++; }
    const piece = { longueur, quantite, repere: String(l.repere).trim() };
    if (_debAngles()) {
      ['angleG', 'angleD'].forEach(a => {
        piece[a] = Number(l[a]) || 0;
        if (piece[a] < 0 || piece[a] > 75) { _debEl(`${a}-${i}`).classList.add('invalide'); fautes++; }
      });
      piece.forme = l.forme;
      if (!fautes && !CalculsDebit.pieceRealisable(piece, _debPlan().hauteur)) {
        _debEl(`longueur-${i}`).classList.add('invalide');
        tropCourte = longueur;
      }
    }
    pieces.push(piece);
  });
  if (fautes) return refuser('Corrigez les champs en rouge. Les angles vont de 0 à 75°.');
  if (tropCourte) return refuser(`${_debMm(tropCourte)} mm est trop court pour ces angles : les deux biais se croisent.`);
  return pieces.length ? pieces : refuser('Entrez au moins une longueur à couper.');
}

async function _debCalculer() {
  _debEl('message').textContent = '';
  const pieces = _debLirePieces();
  if (!pieces) return;
  const surStock     = _debSource() === 'stock';
  const commerciales = (_debEl('commerce').value.match(/\d[\d\s]*/g) || []).map(x => parseInt(x.replace(/\s/g, ''), 10)).filter(x => x > 0);
  if (!surStock && !commerciales.length) { _debEl('message').textContent = 'Indiquez au moins une longueur de barre à commander.'; return; }

  const btn = _debEl('calculer');
  btn.disabled = true;
  btn.textContent = 'Calcul en cours…';
  try {
    if (surStock) {
      await _debLireStock();
      if (!Debit.stock) { _debEl('message').textContent = 'Le stock n\'a pas pu être lu. Réessayez, ou choisissez « Commander directement ».'; return; }
    }
    await new Promise(r => setTimeout(r, 20)); // laisse le bouton se redessiner
    const g = { profil: Debit.profil, nuance: Debit.nuance, pieces, barres: surStock ? _debBarres() : [] };
    const purge = Math.max(0, Number(_debEl('purge').value) || 0);
    g.plan = CalculsDebit.optimiserDebit({
      pieces, commerciales,
      lame:     Math.ceil(Math.max(0, Number(_debEl('lame').value) || 0)),
      chuteMin: Math.max(0, Number(_debEl('chute').value) || 0),
      purgeNeuf:  purge,
      purgeStock: _debEl('purge-stock').checked ? purge : 0,
      hauteur:    _debPlan().hauteur,
      symetrie:   _debPlan().symetrie,
      stock:    g.barres.filter(b => b.choisie).map(b => ({ id: b.id, longueur: b.mm })),
    });
    g.ml = _debSection(g.profil)?.pml || g.barres[0]?.poids_ml || 0;
    _debAttribuerReperes(g);
    Debit.resultat = g;
    _debEl('resultat').innerHTML = `<div class="calc-bloc">${_debHtmlGroupe(g)}
      <button type="button" class="btn btn-rouge" data-deb-imprimer>Imprimer la fiche de débit</button>
      <p class="calc-aide" style="margin:10px 0 0">Ce plan ne modifie pas le stock : les barres coupées restent à sortir dans l'onglet Profilés.</p></div>`;
    _debEl('resultat').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } finally {
    btn.disabled = false;
    btn.textContent = 'Optimiser le débit';
  }
}

/** Rattache chaque coupe à un repère, puis réunit les barres à commander identiques. */
function _debAttribuerReperes(g) {
  const file = new Map();
  g.pieces.forEach(p => {
    const cle = CalculsDebit.clePiece(p);
    if (!file.has(cle)) file.set(cle, []);
    file.get(cle).push({ repere: p.repere, n: p.quantite });
  });
  const parSignature = new Map();
  g.plan.barres.forEach(b => {
    b.pieces.forEach(c => {
      const f = file.get(c.cle);
      c.repere = f[0].repere;
      if (!--f[0].n) f.shift();
    });
    b.infos = b.id ? g.barres.find(x => x.id === b.id) : null;
    const sig = b.id || JSON.stringify([b.longueur, b.pieces]);
    if (parSignature.has(sig)) parSignature.get(sig).nombre++;
    else parSignature.set(sig, { ...b, nombre: 1 });
  });
  g.barresAffichees = [...parSignature.values()];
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
  const lieu = b.infos ? [b.infos.classe_acier || 'nuance non renseignée', b.infos.lieu_stockage].filter(Boolean).join(' · ') : '';
  return `<div class="deb-barre ${b.id ? '' : 'deb-achat'}">
    <div class="deb-barre-titre">
      <span><strong>${b.id ? _debEsc(b.id) : `À commander${b.nombre > 1 ? ` × ${b.nombre}` : ''}`}</strong> · barre de ${_debMm(b.longueur)} mm${lieu ? ` · ${_debEsc(lieu)}` : ''}${b.purge ? ` · purge ${_debMm(b.purge)} mm par bout` : ''}</span>
      <span>${b.reste >= 1 ? `${b.garde ? 'Chute à garder' : 'Perte au bout'} : ${_debMm(b.reste)} mm` : 'Sans reste'}</span>
    </div>
    ${_debHtmlTrait(b)}
    <div class="deb-detail">${detail.map(d => `${d.n} × <strong>${_debMm(d.longueur)}</strong>${_debTexteAngles(d)}${d.repere ? ` (${_debEsc(d.repere)})` : ''}`).join(' &nbsp;+&nbsp; ')}</div>
  </div>`;
}

function _debHtmlGroupe(g) {
  const p = g.plan, nb = g.pieces.reduce((s, x) => s + x.quantite, 0);
  const entame = p.barres.reduce((s, b) => s + b.longueur, 0);
  const achats = new Map();
  p.barres.filter(b => !b.id).forEach(b => achats.set(b.longueur, (achats.get(b.longueur) || 0) + 1));
  const commande = [...achats].map(([l, n]) => `${n} × ${_debMm(l)} mm`).join(' + ');
  const perte = entame ? p.perte / entame * 100 : 0;
  return `
    <h3>${_debEsc(g.profil)} ${_debEsc(g.nuance)}</h3>
    <div class="deb-kpi">
      <span><strong>${nb}</strong>pièce${nb > 1 ? 's' : ''}${g.ml ? ` · ${_debKg(p.utile / 1000 * g.ml)}` : ''}</span>
      <span><strong>${p.barres.filter(b => b.id).length}</strong>barre(s) du stock</span>
      <span><strong>${commande || 'Rien'}</strong>à commander${commande && g.ml ? ` · ${_debKg(p.achete / 1000 * g.ml)}` : ''}</span>
      <span><strong>${perte.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %</strong>de perte (lame, purges, restes)</span>
      <span><strong>${_debMm(p.chutes)} mm</strong>de chutes à garder</span>
    </div>
    ${p.nonPlacees.length ? `<div class="deb-manque">Impossible à couper : ${p.nonPlacees.map(x => `${x.quantite} × ${_debMm(x.longueur)} mm${_debTexteAngles(x)}`).join(', ')}. Aucune barre assez longue, purges comprises.</div>` : ''}
    ${g.barresAffichees.map(_debHtmlBarre).join('')}`;
}

function _debImprimer() {
  const w = window.open('', '_blank');
  if (!w) { _debEl('message').textContent = 'Fenêtre bloquée : autorisez les pop-ups pour ce site.'; return; }
  const styles = [...document.styleSheets].flatMap(f => { try { return [...f.cssRules]; } catch { return []; } })
    .filter(r => /^\.deb-/.test(r.selectorText || '')).map(r => r.cssText).join('\n');
  const chantier = _debEl('chantier').selectedOptions[0];
  w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>Fiche de débit — Le Bras Frères</title><style>
    * { box-sizing:border-box; margin:0; padding:0; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
    body { font-family:Arial,sans-serif; font-size:12px; color:#222; padding:16px; }
    header { display:flex; justify-content:space-between; align-items:center; gap:16px; padding-bottom:10px; margin-bottom:14px; border-bottom:3px solid #d22323; }
    header img { height:36px; } h1 { font-size:17px; } h3 { font-size:16px; margin:16px 0 4px; }
    ${styles}
    .deb-barre { break-inside:avoid; padding-left:26px; position:relative; }
    .deb-barre::before { content:""; position:absolute; left:0; top:20px; width:16px; height:16px; border:1.5px solid #222; }
    .deb-kpi strong { font-size:15px; }
    @page { margin:1.2cm; } @media print { body { padding:0; } }
  </style></head><body>
    <header><img src="${new URL('../assets/Logo_LBF.png', window.location.href).href}" alt="Le Bras Frères">
      <div><h1>Fiche de débit</h1>${chantier.value ? _debEsc(chantier.textContent) : ''}</div>
      <div style="text-align:right">${new Date().toLocaleDateString('fr-FR')}<br>Lame ${_debEsc(String(Number(_debEl('lame').value) || 0).replace('.', ','))} mm${_debAngles() && _debPlans().length ? `<br>Coupe : ${_debEsc(_debEl('plan').selectedOptions[0].textContent)}` : ''}</div></header>
    ${Debit.resultat.pieces.some(p => p.angleG || p.angleD) ? '<p>Longueurs hors tout, de pointe à pointe. 0° = coupe droite. Respecter l\'ordre et le sens du dessin.</p>' : ''}
    ${_debHtmlGroupe(Debit.resultat)}
    <script>window.onload = () => window.print();<\/script></body></html>`);
  w.document.close();
}
