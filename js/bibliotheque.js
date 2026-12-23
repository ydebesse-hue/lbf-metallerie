/**
 * bibliotheque.js — Sous-onglet « Bibliothèque » (Outils)
 * Recherche d'un profil, fiche (coupe à l'échelle, poids, surface, stock) et comparaison.
 * Les calculs sont dans calculs-profils.js. Ne modifie rien.
 */

'use strict';

const Biblio = {
  data: { standard: [] },   // familles de la bibliothèque ; aussi lues par le débit de barres
  fiches: [],
  stock: null,              // nom de fiche → barres ; null tant que non lu
  famille: 'Tous', requete: '', enStock: false, tout: false,
  choisie: null,            // nom de la fiche ouverte
  variante: new Map(),      // nom → 1 quand « à froid » est choisi
  comparees: [],            // noms
  longueur: '6', quantite: '1',
};

const BIBLIO_FAMILLES = {
  Tous: () => true,
  I: f => /^IP/.test(f.serie),
  H: f => /^HE/.test(f.serie),
  U: f => /^UP/.test(f.serie),
  Cornières: f => /^L/.test(f.serie),
  Tubes: f => /HS$/.test(f.serie),
  Plats: f => f.serie === 'Plat',
  'Ronds et carrés': f => ['Rond', 'Carré'].includes(f.serie),
};
const BIBLIO_PAGE = 40, BIBLIO_MAX_COMPARES = 4;

const _bibEl  = id => document.getElementById('bib-' + id);
const _bibEsc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const _bibNb  = (v, max = 0) => v.toLocaleString('fr-FR', { maximumFractionDigits: max });
const _bibLire = v => parseFloat(String(v).replace(/\s/g, '').replace(',', '.')) || 0;
const _bibEtroit = window.matchMedia('(max-width:900px)');

const _bibFiche   = nom => Biblio.fiches.find(f => f.nom === nom);
const _bibSection = f => f.variantes[Biblio.variante.get(f.nom) || 0] || f.variantes[0];
const _bibBarres  = f => Biblio.stock?.get(f.nom) || [];
const _bibMetres  = f => _bibBarres(f).reduce((s, b) => s + b.longueur_m, 0);
const _bibFacon   = f => { const s = _bibSection(f); return s.fabrication ? `à ${s.fabrication}` : ''; };

/* ── Chargement ──────────────────────────────────────────────────── */

/** Bibliothèque de la base, complétée (ou remplacée si elle est injoignable) par data/sections.json. */
async function biblioInit() {
  _bibAttacher();
  const [secours, lignes] = await Promise.all([
    fetch('../data/sections.json').then(r => r.ok ? r.json() : null).catch(() => null),
    window.SB.lire('sections', { order: 'sort_order' }).catch(e => { console.warn('[Bibliothèque] Base injoignable :', e); return []; }),
  ]);
  const familles = _bibFamilles(lignes);
  (secours?.standard || []).forEach(f => { if (!familles.some(x => x.famille === f.famille)) familles.push(f); });
  Biblio.data.standard = familles;
  Biblio.fiches = CalculsProfils.fiches(familles);
  await biblioLireStock();
}

function _bibFamilles(lignes) {
  const parNom = new Map();
  lignes.forEach(({ famille, type, norme, serie, desig, pml, fabrication, dims }) => {
    if (!parNom.has(famille)) parNom.set(famille, { famille, type, norme, sections: [] });
    parNom.get(famille).sections.push({ serie, desig, pml, fabrication, ...(typeof dims === 'string' ? JSON.parse(dims) : dims) });
  });
  const ordre = ['Profilés I', 'Profilés H', 'Profilés U', 'Cornière', 'Profilés creux', 'Plat', 'Barres rondes', 'Barres carrées'];
  return [...parNom.values()].sort((a, b) => ordre.indexOf(a.famille) - ordre.indexOf(b.famille));
}

async function biblioLireStock() {
  try {
    const barres = await window.SB.lire('stock', { colonnes: 'id,section_type,designation,classe_acier,longueur_m,lieu_stockage,disponibilite,chantier_affectation,statut' });
    Biblio.stock = CalculsProfils.stockParProfil(Biblio.fiches, barres.filter(b => b.statut === 'valide' && b.longueur_m > 0));
  } catch (e) {
    console.error('[Bibliothèque] Stock illisible :', e);
    Biblio.stock = null;
  }
  _bibRendreTout();
}

/* ── Liste ───────────────────────────────────────────────────────── */

function _bibRendreTout() {
  _bibRendreListe();
  _bibRendreFiche();
  _bibRendreComparaison();
}

function _bibRendreListe() {
  const l = CalculsProfils.chercherProfils(Biblio.fiches.filter(BIBLIO_FAMILLES[Biblio.famille]), Biblio.requete)
    .filter(f => !Biblio.enStock || _bibBarres(f).length);
  const vus = Biblio.tout ? l : l.slice(0, BIBLIO_PAGE);
  // La fiche ouverte est posée dans la liste sur téléphone : la mettre à l'abri avant de redessiner
  _bibEl('cote').append(_bibEl('fiche'));
  _bibEl('compteur').textContent = !Biblio.fiches.length ? 'La bibliothèque n\'a pas pu être lue. Vérifiez la connexion puis rechargez la page.'
    : Biblio.enStock && !Biblio.stock ? 'Le stock n\'a pas pu être lu.'
    : l.length ? `${l.length} profil${l.length > 1 ? 's' : ''}${Biblio.stock ? '' : ' · stock non lu'}`
    : 'Aucun profil ne correspond. Essayez une hauteur, par exemple « h 100 ».';
  _bibEl('liste').hidden = !l.length;
  _bibEl('liste').innerHTML = `<div class="bib-ligne bib-tete"><span></span><span>Profil</span><span class="bib-dims">Hauteur × largeur</span><span class="n">kg/m</span><span class="n bib-surface">m²/m</span><span class="n">En stock</span></div>${
    vus.map(f => {
      const s = _bibSection(f), nb = _bibBarres(f).length, nom = _bibEsc(f.nom), ouverte = f.nom === Biblio.choisie;
      return `<div class="bib-ligne${ouverte ? ' active' : ''}" data-ligne="${nom}">
        <label><input type="checkbox" data-comparer="${nom}" aria-label="Comparer ${nom}" ${Biblio.comparees.includes(f.nom) ? 'checked' : ''}></label>
        <button type="button" data-fiche="${nom}" aria-expanded="${ouverte}"><strong>${nom}</strong>
          <span class="bib-dims">${_bibNb(f.hauteur, 1)} × ${_bibNb(f.largeur, 1)}</span><span class="n">${_bibNb(s.pml, 2)}</span>
          <span class="n bib-surface">${_bibNb(CalculsProfils.surface(s), 3)}</span>
          <span class="n${nb ? ' bib-stock' : ''}">${nb ? `${nb} b. · ${_bibNb(_bibMetres(f), 1)} m` : '—'}</span></button></div>`;
    }).join('')}${l.length > vus.length ? `<button type="button" class="btn btn-gris" data-bib="tout">Afficher les ${l.length - vus.length} autres</button>` : ''}`;
  _bibPlacerFiche();
}

/** Grand écran : fiche à côté de la liste. Écran étroit : sous la ligne touchée. */
function _bibPlacerFiche() {
  const fiche = _bibEl('fiche'), ligne = [..._bibEl('liste').querySelectorAll('[data-ligne]')].find(x => x.dataset.ligne === Biblio.choisie);
  if (_bibEtroit.matches && ligne) ligne.after(fiche); else _bibEl('cote').append(fiche);
  fiche.hidden = !Biblio.choisie || (_bibEtroit.matches && !ligne);
  _bibEl('invite').hidden = !!Biblio.choisie || _bibEtroit.matches;
}

/* ── Fiche ───────────────────────────────────────────────────────── */

/** Coupe à l'échelle, avec ses deux cotes hors tout. */
function _bibCoupe(f, s) {
  const k = Math.min(230 / f.largeur, 150 / f.hauteur), plat = s.serie === 'Plat';
  // Un plat est dessiné couché : largeur à l'horizontale
  const [mmL, mmH] = plat ? [f.hauteur, f.largeur] : [f.largeur, f.hauteur], e = plat ? Math.min(230 / mmL, 150 / mmH) : k;
  const l = mmL * e, h = mmH * e, x = (360 - l) / 2 + 14, y = 20;
  const a = (s.tw ?? s.t ?? s.e ?? 0) * e, t = (s.tf ?? 0) * e, r = (s.r ?? s.r1 ?? 0) * e;
  const rect = (x, y, l, h, r = 0) => `M${x + r} ${y}h${l - 2 * r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${2 * r - l}q${-r} 0 ${-r} ${-r}v${2 * r - h}q0 ${-r} ${r} ${-r}z`;
  const rond = r => `M${x + l / 2 - r} ${y + h / 2}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  const g = x + l / 2 - a / 2;
  const trace = {
    I: () => `M${x} ${y}h${l}v${t}H${g + a + r}q${-r} 0 ${-r} ${r}V${y + h - t - r}q0 ${r} ${r} ${r}H${x + l}v${t}h${-l}v${-t}H${g - r}q${r} 0 ${r} ${-r}V${y + t + r}q0 ${-r} ${-r} ${-r}H${x}z`,
    U: () => `M${x} ${y}h${l}v${t}H${x + a + r}q${-r} 0 ${-r} ${r}V${y + h - t - r}q0 ${r} ${r} ${r}H${x + l}v${t}h${-l}z`,
    L: () => `M${x} ${y}h${a}V${y + h - a - r}q0 ${r} ${r} ${r}H${x + l}v${a}h${-l}z`,
    T: () => rect(x, y, l, h, (s.re || 0) * e) + rect(x + a, y + a, l - 2 * a, h - 2 * a, (s.ri || 0) * e),
    C: () => rond(l / 2) + (s.e ? rond(l / 2 - a) : ''),
    P: () => rect(x, y, l, h),
    Q: () => rect(x, y, l, h),
  }[CalculsProfils.forme(s.serie)]();
  return `<svg viewBox="0 0 360 ${Math.round(h + 60)}" role="img" aria-label="Coupe de ${_bibEsc(f.nom)}"><path d="${trace}" fill="#5d6874" fill-rule="evenodd"/>
    <path d="M${x} ${y + h + 12}h${l}M${x} ${y + h + 7}v10M${x + l} ${y + h + 7}v10M${x - 14} ${y}v${h}M${x - 19} ${y}h10M${x - 19} ${y + h}h10" stroke="#d2232a" fill="none"/>
    <text x="${x + l / 2}" y="${y + h + 32}" text-anchor="middle">${_bibNb(mmL, 1)}</text><text x="${x - 22}" y="${y + h / 2 + 5}" text-anchor="end">${_bibNb(mmH, 1)}</text></svg>`;
}

function _bibRendreFiche() {
  const f = _bibFiche(Biblio.choisie), z = _bibEl('fiche');
  if (!f) { z.innerHTML = ''; _bibPlacerFiche(); return; }
  const s = _bibSection(f), barres = _bibBarres(f), nb = barres.length;
  z.innerHTML = `<div class="bib-bandeau"><h3>${_bibEsc(f.nom)}</h3><span>${_bibEsc(f.norme)}</span></div><div class="bib-corps">
    ${f.variantes.length > 1 ? `<div class="bib-variantes" role="group" aria-label="Façonnage">${f.variantes.map((v, i) =>
      `<button type="button" data-variante="${i}" aria-pressed="${v === s}">À ${_bibEsc(v.fabrication)}</button>`).join('')}</div>` : ''}
    ${_bibCoupe(f, s)}
    <dl>${CalculsProfils.dimensions(s).map(([t, v]) => `<dt>${t}</dt><dd>${_bibNb(v, 1)} mm</dd>`).join('')}
      <dt>Poids</dt><dd>${_bibNb(s.pml, 2)} kg/m</dd><dt>Surface extérieure</dt><dd>${/^(IPN|UPN)$/.test(f.serie) ? 'environ ' : ''}${_bibNb(CalculsProfils.surface(s), 3)} m²/m</dd></dl>
    <div class="bib-calcul"><label>Longueur (m)<input id="bib-longueur" inputmode="decimal" value="${_bibEsc(Biblio.longueur)}"></label>
      <label>Quantité<input id="bib-quantite" inputmode="numeric" value="${_bibEsc(Biblio.quantite)}"></label></div>
    <div class="bib-total" id="bib-total" aria-live="polite"></div>
    <h4>${!Biblio.stock ? 'Stock non lu' : nb ? `En stock : ${nb} barre${nb > 1 ? 's' : ''}, ${_bibNb(_bibMetres(f), 1)} m` : 'Pas en stock'}</h4>
    ${nb ? `<div class="bib-barres"><table>${barres.map(b => `<tr><td><strong>${_bibEsc(b.id)}</strong></td><td>${_bibEsc(b.lieu_stockage || '—')}${
      b.disponibilite !== 'disponible' ? `<small>affectée à ${_bibEsc(b.chantier_affectation || '—')}</small>` : ''}</td><td>${_bibEsc(b.classe_acier || '—')}</td><td class="n">${_bibNb(b.longueur_m * 1000)} mm</td></tr>`).join('')}</table></div>` : ''}
    <div class="bib-actions"><button type="button" class="btn btn-rouge" data-bib="debiter">Débiter ce profil</button>${
      nb ? '<button type="button" class="btn btn-gris" data-bib="stock">Voir dans le stock</button>' : ''}</div></div>`;
  _bibRendreTotal();
  _bibPlacerFiche();
}

function _bibRendreTotal() {
  const s = _bibSection(_bibFiche(Biblio.choisie)), m = _bibLire(Biblio.longueur) * _bibLire(Biblio.quantite);
  _bibEl('total').innerHTML = `<p><strong>${_bibNb(s.pml * m, 1)} kg</strong>poids total</p><p><strong>${_bibNb(CalculsProfils.surface(s) * m, 2)} m²</strong>à peindre ou galvaniser</p>`;
}

/* ── Comparaison ─────────────────────────────────────────────────── */

function _bibRendreComparaison() {
  const l = Biblio.comparees.map(_bibFiche).filter(Boolean), barre = _bibEl('barre');
  barre.hidden = !l.length;
  barre.querySelector('span').textContent = l.length === 1 ? `${l[0].nom} : cochez un autre profil` : l.map(f => f.nom).join(', ');
  barre.querySelector('button').disabled = l.length < 2;
  const z = _bibEl('comparaison');
  z.hidden = l.length < 2;
  if (z.hidden) { z.innerHTML = ''; return; }
  const lignes = [
    ['Hauteur (mm)', f => f.hauteur, 1], ['Largeur (mm)', f => f.largeur, 1],
    ['Épaisseur (mm)', (f, s) => s.tw ?? s.t ?? s.e, 1], ['Épaisseur ailes (mm)', (f, s) => s.tf, 1],
    ['Poids (kg/m)', (f, s) => s.pml, 2, true], ['Surface (m²/m)', (f, s) => CalculsProfils.surface(s), 3, true],
    ...(Biblio.stock ? [['En stock (m)', f => _bibMetres(f), 1]] : []),
  ].map(([titre, lire, max, mini]) => ({ titre, max, mini, valeurs: l.map(f => lire(f, _bibSection(f))) })).filter(x => x.valeurs.some(v => v !== undefined));
  z.innerHTML = `<h3>Comparaison</h3><div class="bib-defile"><table style="min-width:${100 + l.length * 95}px"><thead><tr><th></th>${l.map(f =>
    `<th class="n">${_bibEsc(f.nom)}${_bibFacon(f) ? `<small>${_bibFacon(f)}</small>` : ''}<button type="button" data-retirer="${_bibEsc(f.nom)}">Retirer</button></th>`).join('')}</tr></thead><tbody>${
    lignes.map(x => `<tr><td>${x.titre}</td>${x.valeurs.map(v => `<td class="n${x.mini && v === Math.min(...x.valeurs) ? ' bib-mini' : ''}">${v === undefined ? '—' : _bibNb(v, x.max)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="calc-aide">En vert : le plus léger et la plus petite surface à traiter.</p>`;
}

/* ── Actions ─────────────────────────────────────────────────────── */

function _bibVoirStock(f) {
  const p = new URLSearchParams();
  new Set(_bibBarres(f).map(b => b.section_type)).forEach(t => p.append('type', t));
  new Set(_bibBarres(f).map(b => b.designation)).forEach(d => p.append('desig', d));
  window.location.href = `stock.html?${p}`;
}

function _bibAttacher() {
  const filtrer = () => { Biblio.tout = false; _bibRendreListe(); };
  _bibEl('familles').innerHTML = Object.keys(BIBLIO_FAMILLES).map(f => `<button type="button" data-famille="${f}" aria-pressed="${f === Biblio.famille}">${f}</button>`).join('');
  _bibEl('recherche').addEventListener('input', e => { Biblio.requete = e.target.value; filtrer(); });
  _bibEl('en-stock').addEventListener('change', e => { Biblio.enStock = e.target.checked; filtrer(); });
  _bibEl('familles').addEventListener('click', e => {
    const b = e.target.closest('[data-famille]');
    if (!b) return;
    Biblio.famille = b.dataset.famille;
    _bibEl('familles').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    filtrer();
  });
  _bibEtroit.addEventListener('change', _bibPlacerFiche);

  const panneau = document.getElementById('panel-profils');
  panneau.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.fiche) {
      Biblio.choisie = d.fiche === Biblio.choisie && _bibEtroit.matches ? null : d.fiche;
      _bibEl('liste').querySelectorAll('[data-ligne]').forEach(x => {
        const ouverte = x.dataset.ligne === Biblio.choisie;
        x.classList.toggle('active', ouverte);
        x.querySelector('button').setAttribute('aria-expanded', ouverte);
      });
      _bibRendreFiche();
    } else if (d.variante) {
      Biblio.variante.set(Biblio.choisie, Number(d.variante));
      _bibRendreTout();
    } else if (d.retirer) {
      Biblio.comparees = Biblio.comparees.filter(n => n !== d.retirer);
      _bibRendreListe();
      _bibRendreComparaison();
    } else if (d.bib === 'tout') { Biblio.tout = true; _bibRendreListe(); }
    else if (d.bib === 'comparer') _bibEl('comparaison').scrollIntoView({ behavior: 'smooth', block: 'center' });
    else if (d.bib === 'stock') _bibVoirStock(_bibFiche(Biblio.choisie));
    else if (d.bib === 'debiter') {
      switchOnglet('debit', document.getElementById('onglet-debit'));
      debitAvecProfil(Biblio.choisie);
    }
  });
  panneau.addEventListener('change', e => {
    const nom = e.target.dataset.comparer;
    if (!nom) return;
    if (e.target.checked && Biblio.comparees.length >= BIBLIO_MAX_COMPARES) {
      e.target.checked = false;
      _bibEl('barre').querySelector('span').textContent = `${BIBLIO_MAX_COMPARES} profils au maximum : retirez-en un.`;
      return;
    }
    Biblio.comparees = e.target.checked ? [...Biblio.comparees, nom] : Biblio.comparees.filter(n => n !== nom);
    _bibRendreComparaison();
  });
  _bibEl('fiche').addEventListener('input', e => {
    if (e.target.id === 'bib-longueur') Biblio.longueur = e.target.value;
    else if (e.target.id === 'bib-quantite') Biblio.quantite = e.target.value;
    else return;
    _bibRendreTotal();
  });
}
