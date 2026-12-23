/**
 * debit.js — Sous-onglet « Débit de barres » (Outils)
 * Saisie des pièces, plan de coupe à partir du stock, fiche à imprimer.
 * Ne modifie pas le stock. Le calcul est dans calculs-debit.js.
 */

'use strict';

const Debit = {
  pret: false,
  lignes: [],         // { profil, nuance, longueur, quantite, repere }
  chantiers: [],
  stock: [],
  choix: {},          // id de barre → true/false quand l'utilisateur a coché ou décoché
  groupes: null,      // dernier résultat
};

const DEBIT_NUANCES = ['S235', 'S275', 'S355', 'S420', 'S460', 'S690'];
const DEBIT_CLE = 'lbf_debit_brouillon';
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
  Debit.lignes = b.lignes?.length ? b.lignes : [_debLigneVide()];
  _debEl('lame').value     = b.lame ?? 3;
  _debEl('chute').value    = b.chute ?? 500;
  _debEl('commerce').value = b.commerce ?? '6000, 12000';
  _debEl('stock').checked  = b.stock ?? true;

  // La bibliothèque peut encore être en cours de chargement si on ouvre l'outil très vite
  for (let i = 0; !Biblio.data && i < 100; i++) await new Promise(r => setTimeout(r, 100));
  Debit.lignes.forEach(_debRattacher);
  _debRendreLignes();
  _debAttacher();

  try {
    Debit.chantiers = (await window.SB.lire('chantiers', { order: 'nom' })).filter(c => c.actif);
    _debEl('chantier').innerHTML += Debit.chantiers.map(c =>
      `<option value="${_debEsc(c.nom)}">${_debEsc([c.numero_affaire, c.ville, c.nom].filter(Boolean).join(' — '))}</option>`).join('');
    _debEl('chantier').value = b.chantier || '';
  } catch (e) { console.warn('[Débit] Chantiers inaccessibles :', e); }
}

const _debSections  = () => (Biblio.data?.standard || []).flatMap(f => f.sections);
const _debSection   = profil => _debSections().find(s => CalculsDebit.cleProfil(s.desig) === CalculsDebit.cleProfil(profil));

/** Retrouve la famille d'un profil saisi ou collé, et reprend son écriture de la bibliothèque. */
function _debRattacher(l) {
  const s = l.profil && _debSection(l.profil);
  if (s) { l.serie = s.serie; l.profil = s.desig; }
}

const _debLigneVide = (modele = {}) => ({ serie: modele.serie || '', profil: modele.profil || '', nuance: modele.nuance ?? 'S235', longueur: '', quantite: 1, repere: '' });

function _debSauver() {
  try {
    localStorage.setItem(DEBIT_CLE, JSON.stringify({
      lignes: Debit.lignes, lame: _debEl('lame').value, chute: _debEl('chute').value,
      commerce: _debEl('commerce').value, stock: _debEl('stock').checked, chantier: _debEl('chantier').value,
    }));
  } catch {}
}

function _debPerime() {
  Debit.groupes = null;
  _debEl('resultat').innerHTML = '';
  _debEl('message').textContent = '';
  _debSauver();
}

function _debRendreLignes() {
  const series = [...new Set(_debSections().map(s => s.serie))];
  _debEl('lignes').innerHTML = Debit.lignes.map((l, i) => {
    const champ = (nom, libelle, attrs) => `<div><label for="deb-${nom}-${i}">${libelle}</label><input id="deb-${nom}-${i}" data-champ="${nom}" value="${_debEsc(l[nom])}" ${attrs}></div>`;
    return `<div class="deb-ligne" data-i="${i}">
      <div><label for="deb-serie-${i}">Famille</label><select id="deb-serie-${i}" data-champ="serie"><option value="">Choisir</option>${
        series.map(x => `<option${x === l.serie ? ' selected' : ''}>${_debEsc(x)}</option>`).join('')}${
        l.profil && !l.serie ? '<option value="" selected>Hors bibliothèque</option>' : ''}</select></div>
      <div><label for="deb-profil-${i}">Profil</label><select id="deb-profil-${i}" data-champ="profil"${l.serie || l.profil ? '' : ' disabled'}>${
        l.serie ? `<option value="">Choisir</option>${_debSections().filter(s => s.serie === l.serie).map(s =>
          `<option${s.desig === l.profil ? ' selected' : ''}>${_debEsc(s.desig)}</option>`).join('')}`
          : `<option>${_debEsc(l.profil)}</option>`}</select></div>
      <div><label for="deb-nuance-${i}">Nuance</label><select id="deb-nuance-${i}" data-champ="nuance"><option value="">Toutes</option>${
        [...new Set([...DEBIT_NUANCES, l.nuance])].filter(Boolean).map(n => `<option${n === l.nuance ? ' selected' : ''}>${_debEsc(n)}</option>`).join('')}</select></div>
      ${champ('longueur', 'Longueur (mm)', 'type="number" min="1" step="1" inputmode="numeric"')}
      ${champ('quantite', 'Quantité', 'type="number" min="1" step="1" inputmode="numeric"')}
      ${champ('repere', 'Repère', 'maxlength="20"')}
      <button type="button" class="deb-suppr" title="Retirer cette pièce" aria-label="Retirer cette pièce">✕</button>
    </div>`;
  }).join('');
}

function _debAttacher() {
  const zone = _debEl('lignes');
  zone.addEventListener('input', e => {
    const champ = e.target.dataset.champ;
    if (!champ) return;
    const i = e.target.closest('.deb-ligne').dataset.i;
    Debit.lignes[i][champ] = e.target.value;
    e.target.classList.remove('invalide');
    if (champ === 'serie') {
      Debit.lignes[i].profil = '';
      _debRendreLignes();
      _debEl(`profil-${i}`).focus();
    }
    _debPerime();
  });
  zone.addEventListener('click', e => {
    if (!e.target.closest('.deb-suppr')) return;
    Debit.lignes.splice(e.target.closest('.deb-ligne').dataset.i, 1);
    if (!Debit.lignes.length) Debit.lignes.push(_debLigneVide());
    _debRendreLignes();
    _debPerime();
  });
  zone.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.dataset.champ) { e.preventDefault(); _debAjouterLigne(); }
  });
  _debEl('ajouter').addEventListener('click', _debAjouterLigne);
  _debEl('vider').addEventListener('click', () => {
    if (!confirm('Effacer toutes les pièces de ce débit ?')) return;
    Debit.lignes = [_debLigneVide()];
    _debRendreLignes();
    _debPerime();
  });
  _debEl('coller-ouvrir').addEventListener('click', () => {
    _debEl('coller').hidden = !_debEl('coller').hidden;
    if (!_debEl('coller').hidden) _debEl('coller-texte').focus();
  });
  _debEl('coller-ok').addEventListener('click', _debColler);
  ['lame', 'chute', 'commerce', 'stock', 'chantier'].forEach(id => _debEl(id).addEventListener('change', _debPerime));
  _debEl('calculer').addEventListener('click', () => { Debit.choix = {}; _debCalculer(true); });
  _debEl('resultat').addEventListener('change', e => {
    if (!e.target.dataset.barre) return;
    Debit.choix[e.target.dataset.barre] = e.target.checked;
    _debCalculer(false);
  });
  _debEl('resultat').addEventListener('click', e => { if (e.target.closest('[data-deb-imprimer]')) _debImprimer(); });
}

function _debAjouterLigne() {
  Debit.lignes.push(_debLigneVide(Debit.lignes.at(-1)));
  _debRendreLignes();
  _debPerime();
  _debEl(`${Debit.lignes.at(-1).profil ? 'longueur' : 'serie'}-${Debit.lignes.length - 1}`).focus();
}

function _debColler() {
  const { lignes, erreurs } = CalculsDebit.lireTableau(_debEl('coller-texte').value);
  if (lignes.length) {
    lignes.forEach(_debRattacher);
    Debit.lignes = [...Debit.lignes.filter(l => l.profil || l.longueur), ...lignes];
    _debRendreLignes();
    _debPerime();
  }
  _debEl('coller-texte').value = '';
  _debEl('coller').hidden = !erreurs.length;
  _debEl('message').textContent = erreurs.length ? `Non reconnu — ${erreurs.join(' ; ')}`
    : lignes.length ? '' : 'Aucune ligne reconnue.';
}

/** Regroupe les pièces par profil et nuance. Retourne null et signale les champs en erreur. */
function _debLireGroupes() {
  const groupes = new Map(), fautes = [];
  Debit.lignes.forEach((l, i) => {
    if (!l.profil.trim() && !l.longueur) return;
    const longueur = Math.round(Number(l.longueur)), quantite = Math.round(Number(l.quantite));
    if (!l.profil.trim()) fautes.push(l.serie ? `profil-${i}` : `serie-${i}`);
    if (!(longueur > 0)) fautes.push(`longueur-${i}`);
    if (!(quantite > 0)) fautes.push(`quantite-${i}`);
    const cle = `${CalculsDebit.cleProfil(l.profil)}|${l.nuance}`;
    if (!groupes.has(cle)) groupes.set(cle, { profil: l.profil.trim(), nuance: l.nuance, pieces: [] });
    groupes.get(cle).pieces.push({ longueur, quantite, repere: l.repere.trim() });
  });
  fautes.forEach(id => _debEl(id)?.classList.add('invalide'));
  if (fautes.length) { _debEl('message').textContent = 'Complétez les champs en rouge.'; return null; }
  if (!groupes.size) { _debEl('message').textContent = 'Ajoutez au moins une pièce.'; return null; }
  // Les nuances précises d'abord : « Toutes » se sert ensuite dans ce qui reste
  return [...groupes.values()].sort((a, b) => !a.nuance - !b.nuance);
}

async function _debCalculer(relireStock) {
  _debEl('message').textContent = '';
  const groupes = _debLireGroupes();
  if (!groupes) return;
  const commerciales = (_debEl('commerce').value.match(/\d[\d\s]*/g) || []).map(x => parseInt(x.replace(/\s/g, ''), 10)).filter(x => x > 0);
  const lame     = Math.ceil(Math.max(0, Number(_debEl('lame').value) || 0));
  const chuteMin = Math.max(0, Number(_debEl('chute').value) || 0);
  const chantier = _debEl('chantier').value;

  const btn = _debEl('calculer');
  btn.disabled = true;
  btn.textContent = 'Calcul en cours…';
  try {
    if (!_debEl('stock').checked) Debit.stock = [];
    else if (relireStock) Debit.stock = (await window.SB.lire('stock', { colonnes: DEBIT_COLONNES })).filter(b => b.statut === 'valide' && b.longueur_m > 0);
    await new Promise(r => setTimeout(r, 20)); // laisse le bouton se redessiner

    const prises = new Set();
    groupes.forEach(g => {
      g.barres = Debit.stock.filter(b => !prises.has(b.id) && CalculsDebit.memeProfil(b, g.profil)
        && (!g.nuance || !b.classe_acier || b.classe_acier === g.nuance)
        && (b.disponibilite === 'disponible' || (chantier && b.chantier_affectation === chantier)))
        .map(b => ({ ...b, incertaine: !!g.nuance && !b.classe_acier }))
        .map(b => ({ ...b, choisie: Debit.choix[b.id] ?? !b.incertaine }));
      g.plan = CalculsDebit.optimiserDebit({
        pieces: g.pieces, commerciales, lame, chuteMin, dureeMax: Math.max(200, 1500 / groupes.length),
        stock: g.barres.filter(b => b.choisie).map(b => ({ id: b.id, longueur: Math.round(b.longueur_m * 1000) })),
      });
      g.plan.barres.forEach(b => b.id && prises.add(b.id));
      g.ml = _debSection(g.profil)?.pml
        || g.barres[0]?.poids_ml || 0;
      _debAttribuerReperes(g);
    });
    Debit.groupes = groupes;
    _debRendreResultat();
  } catch (e) {
    console.error('[Débit]', e);
    _debEl('resultat').innerHTML = '';
    _debEl('message').textContent = 'Le stock n\'a pas pu être lu. Réessayez, ou décochez « Utiliser d\'abord les barres du stock ».';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Calculer le débit';
  }
}

/** Rattache chaque coupe à un repère, puis réunit les barres à commander identiques. */
function _debAttribuerReperes(g) {
  const file = new Map();
  g.pieces.forEach(p => {
    if (!file.has(p.longueur)) file.set(p.longueur, []);
    file.get(p.longueur).push({ repere: p.repere, n: p.quantite });
  });
  const parSignature = new Map();
  g.plan.barres.forEach(b => {
    b.coupes = b.pieces.map(longueur => {
      const f = file.get(longueur);
      const repere = f[0].repere;
      if (!--f[0].n) f.shift();
      return { longueur, repere };
    });
    b.infos = b.id ? g.barres.find(x => x.id === b.id) : null;
    const sig = b.id || JSON.stringify([b.longueur, b.coupes]);
    if (parSignature.has(sig)) parSignature.get(sig).nombre++;
    else parSignature.set(sig, { ...b, nombre: 1 });
  });
  g.barresAffichees = [...parSignature.values()];
}

function _debHtmlBarre(b) {
  const pct = l => (l / b.longueur * 100).toFixed(3);
  const detail = [];
  b.coupes.forEach(c => {
    const d = detail.at(-1);
    if (d && d.longueur === c.longueur && d.repere === c.repere) d.n++;
    else detail.push({ ...c, n: 1 });
  });
  const lieu = b.infos ? [b.infos.classe_acier || 'nuance non renseignée', b.infos.lieu_stockage].filter(Boolean).join(' · ') : '';
  return `<div class="deb-barre ${b.id ? '' : 'deb-achat'}">
    <div class="deb-barre-titre">
      <span><strong>${b.id ? _debEsc(b.id) : `À commander${b.nombre > 1 ? ` × ${b.nombre}` : ''}`}</strong> · barre de ${_debMm(b.longueur)} mm${lieu ? ` · ${_debEsc(lieu)}` : ''}</span>
      <span>${b.reste ? `${b.garde ? 'Chute à garder' : 'Perte'} : ${_debMm(b.reste)} mm` : 'Sans reste'}</span>
    </div>
    <div class="deb-trait">${b.coupes.map(c => `<span style="width:${pct(c.longueur)}%">${c.longueur / b.longueur > 0.09 ? _debMm(c.longueur) : ''}</span>`).join('')}${
      b.reste ? `<span class="${b.garde ? 'chute' : 'perte'}" style="flex:1">${b.garde && b.reste / b.longueur > 0.12 ? _debMm(b.reste) : ''}</span>` : ''}</div>
    <div class="deb-detail">${detail.map(d => `${d.n} × <strong>${_debMm(d.longueur)}</strong>${d.repere ? ` (${_debEsc(d.repere)})` : ''}`).join(' &nbsp;+&nbsp; ')}</div>
  </div>`;
}

function _debHtmlGroupe(g, avecChoix) {
  const p = g.plan, nb = g.pieces.reduce((s, x) => s + x.quantite, 0);
  const entame = p.barres.reduce((s, b) => s + b.longueur, 0);
  const achats = new Map();
  p.barres.filter(b => !b.id).forEach(b => achats.set(b.longueur, (achats.get(b.longueur) || 0) + 1));
  const commande = [...achats].map(([l, n]) => `${n} × ${_debMm(l)} mm`).join(' + ');
  const perte = entame ? (p.perte + p.sciure) / entame * 100 : 0;
  return `
    <h3>${_debEsc(g.profil)} ${_debEsc(g.nuance)}</h3>
    <div class="deb-kpi">
      <span><strong>${nb}</strong>pièce${nb > 1 ? 's' : ''}${g.ml ? ` · ${_debKg(p.utile / 1000 * g.ml)}` : ''}</span>
      <span><strong>${p.barres.filter(b => b.id).length}</strong>barre(s) du stock</span>
      <span><strong>${commande || 'Rien'}</strong>à commander${commande && g.ml ? ` · ${_debKg(p.achete / 1000 * g.ml)}` : ''}</span>
      <span><strong>${perte.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %</strong>de perte</span>
      <span><strong>${_debMm(p.chutes)} mm</strong>de chutes à garder</span>
    </div>
    ${p.nonPlacees.length ? `<div class="deb-manque">Impossible à couper : ${p.nonPlacees.map(x => `${x.quantite} × ${_debMm(x.longueur)} mm`).join(', ')}. Aucune barre disponible assez longue.</div>` : ''}
    ${avecChoix && g.barres.length ? `<div class="deb-choix"><span>Barres du stock autorisées :</span>${g.barres.map(b =>
      `<label><input type="checkbox" data-barre="${_debEsc(b.id)}" ${b.choisie ? 'checked' : ''}> ${_debEsc(b.id)} (${_debMm(b.longueur_m * 1000)} mm${b.incertaine ? ', nuance non renseignée' : ''})</label>`).join('')}</div>` : ''}
    ${g.barresAffichees.map(_debHtmlBarre).join('')}`;
}

function _debRendreResultat() {
  _debEl('resultat').innerHTML = `${Debit.groupes.map(g => `<div class="calc-bloc">${_debHtmlGroupe(g, true)}</div>`).join('')}
    <button type="button" class="btn btn-rouge" data-deb-imprimer>Imprimer la fiche de débit</button>
    <p class="calc-aide" style="margin-top:10px">Ce plan ne modifie pas le stock : les barres coupées restent à sortir dans l'onglet Profilés.</p>`;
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
      <div style="text-align:right">${new Date().toLocaleDateString('fr-FR')}<br>Lame ${_debEsc(String(Number(_debEl('lame').value) || 0).replace('.', ','))} mm</div></header>
    ${Debit.groupes.map(g => _debHtmlGroupe(g, false)).join('')}
    <script>window.onload = () => window.print();<\/script></body></html>`);
  w.document.close();
}
