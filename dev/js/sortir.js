/**
 * sortir.js — Écran « Sortir » (stock.html) : barres, tôles et consommables vers un chantier, en une fois.
 * Trois étapes : le chantier, les articles (familles, sections, « + »), puis les quantités.
 * Compte consultation : le même écran sert à demander des barres et des tôles.
 * ctx : accès aux données et aux fonctions de stock.js. Contrôles : CalculsStock.verifierPanier.
 */
const Sortir = (() => {
  'use strict';
  const CLE = 'lbf_sortie', MAX = 60, DEPLIES = 12;   // peu d'articles : sections dépliées d'office
  const TYPES = { barre: 'Profilés', tole: 'Tôles', conso: 'Consommables' };
  const E = { panier: new Map(), chantier: '', etape: 'chantier', type: 'barre', famille: '', bascules: new Set(), requete: '', fini: null, occupe: false };
  let ctx = null;

  const _el = id => document.getElementById('sortir-' + id);
  const _e = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const _nb = v => v.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
  const _pl = (n, m) => `${n} ${m}${n > 1 ? 's' : ''}`;
  const _demande = () => !Auth.hasRight('can_edit');
  const _lire = v => parseFloat(String(v).replace(/\s/g, '').replace(',', '.'));

  /** Tout ce qui peut sortir : { type, id, e, nom, famille, section, detail, dispo, libre }. */
  function _articles() {
    const demande = _demande(), liste = [];
    ctx.barres().forEach(b => {
      if (b.statut !== 'valide') return;
      const profil = b.categorie === 'profil', reste = profil ? b.longueur_m : b.quantite;
      if (!(reste > 0)) return;
      const affecte = b.disponibilite === 'affecte' ? b.chantier_affectation : '';
      const ailleurs = affecte && _choisi() && affecte !== _choisi() ? `Affecté à ${ctx.chantier(affecte)}` : '';
      const bloque = demande ? (affecte ? `Affecté à ${ctx.chantier(affecte)}` : ctx.demandee(b.id) ? 'Déjà demandé' : '') : profil && ctx.debitDe(b.id) ? `Débit « ${ctx.debitDe(b.id)} »` : ailleurs;
      liste.push({ type: profil ? 'barre' : 'tole', id: b.id, e: b, nom: ctx.nom(b), affecte, bloque,
        famille: profil ? b.section_type : `${b.epaisseur_mm} mm`, section: ctx.nom(b), dispo: profil ? `${_nb(b.longueur_m)} m` : _pl(b.quantite, 'tôle'),
        detail: [b.lieu_stockage, b.id, profil ? '' : `${b.largeur_mm}×${b.longueur_mm}`, b.classe_acier, b.is_chute ? 'chute' : ''].filter(Boolean).join(' · ') });
    });
    if (!demande) ctx.consommables().forEach(c => liste.push({ type: 'conso', id: c.id, e: c, nom: c.description, famille: c.categorie, dispo: `${c.qte || 0} en stock`,
      detail: [c.categorie, c.reference].filter(Boolean).join(' · '), bloque: c.qte > 0 ? '' : 'Rupture' }));
    return liste;
  }

  const _ligneNeuve = a => ({ type: a.type, id: a.id, qte: a.type === 'barre' ? _nb(a.e.longueur_m) : '1', garder: false, chute: false, largeur: '', longueur: '' });

  function _ajouter(a) {
    if (a.bloque) return;
    E.fini = null;
    E.panier.set(a.id, _ligneNeuve(a));
    if (a.affecte && !_choisi()) _poserChantier(a.affecte);
    _garder();
  }

  /** Reprend des éléments cochés dans le stock. */
  function ajouter(ids) {
    const parId = new Map(_articles().map(a => [a.id, a])), refus = [];
    ids.forEach(id => { const a = parId.get(id); if (a && !a.bloque) _ajouter(a); else refus.push(id); });
    if (E.panier.size) E.etape = _choisi() ? 'bilan' : 'chantier';
    if (refus.length) ctx.notif(`Non ajouté, indisponible : ${refus.join(', ')}`, 'alerte');
    return ids.length - refus.length;
  }

  function _garder() {
    try { sessionStorage.setItem(CLE, JSON.stringify({ panier: [...E.panier.values()], chantier: _choisi() })); } catch {}
    Navigation.sortie(E.panier.size);
  }

  const _choisi = () => E.chantier;
  function _poserChantier(nom) { E.chantier = nom; }

  function _htmlChantiers() {
    const cherche = _el('chantier-filtre').value.trim(), tous = ctx.chantiers().map(c => ({ c, texte: [c.nom, c.numero_affaire, c.ville].join(' ') }));
    return (cherche ? CalculsStock.chercher(tous, cherche) : tous).map(({ c }) => `<button type="button" class="sortir-section" data-chantier="${_e(c.nom)}"${c.nom === E.chantier ? ' aria-current="true"' : ''}><strong>${_e(c.nom)}</strong><small>${_e([c.numero_affaire, c.ville].filter(Boolean).join(' · '))}</small></button>`).join('')
      || '<p class="sortir-aide">Aucun chantier trouvé.</p>';
  }

  function _rendreChantiers() {
    _el('chantier-filtre').hidden = ctx.chantiers().length < 9;
    _el('chantiers').innerHTML = _htmlChantiers();
    _rendrePied();
  }

  async function _creerChantier() {
    const v = id => _el(id).value.trim(), nom = v('nouv-nom');
    if (!nom) return _el('nouv-nom').focus();
    try { await ctx.creerChantier({ nom, numero_affaire: v('nouv-numero') || null, ville: v('nouv-ville') || null }); }
    catch (e) { return ctx.notif('Chantier non créé — ' + (e.message || 'vérifiez la connexion'), 'erreur'); }
    ['nom', 'numero', 'ville'].forEach(x => { _el(`nouv-${x}`).value = ''; });
    _el('nouveau').open = false;
    _choisirChantier(nom);
  }

  function _choisirChantier(nom) { _poserChantier(nom); E.fini = null; _garder(); _rendreFini(); _aller(E.panier.size ? 'bilan' : 'choix'); }

  /* ── Affichage ─────────────────────────────────────────────────── */

  /** court : dans une section, le nom est déjà au-dessus. */
  function _htmlArticles(liste, court = false) {
    const vus = liste.slice(0, MAX);
    return vus.map(a => {
      const pris = E.panier.has(a.id);
      return `<div class="sortir-article${pris ? ' pris' : ''}"><div><strong>${_e(court ? a.dispo : a.nom)}</strong><small>${_e(a.detail)}</small>${a.bloque || a.affecte ? `<em>${_e(a.bloque || (a.affecte === _choisi() ? 'Affecté à ce chantier' : `Affecté : ${ctx.chantier(a.affecte)}`))}</em>` : ''}</div>
        <b>${court ? '' : _e(a.dispo)}</b><button type="button" data-prendre="${_e(a.id)}" aria-pressed="${pris}"${a.bloque ? ' disabled' : ''} aria-label="${pris ? 'Retirer' : 'Ajouter'} ${_e(a.nom)} ${_e(a.id)}">${pris ? '✓' : '+'}</button></div>`;
    }).join('') + (liste.length > MAX ? `<p class="sortir-aide">et ${liste.length - MAX} autres : précisez la recherche</p>` : '')
      || '<p class="sortir-aide">Rien en stock pour cette recherche.</p>';
  }

  const _duType = articles => articles.filter(a => a.type === E.type);
  const _tri = (a, b) => String(a).localeCompare(String(b), 'fr', { numeric: true });
  const _groupes = liste => { const m = new Map(); liste.forEach(a => m.set(a.section, [...(m.get(a.section) || []), a])); return [...m].sort((a, b) => _tri(a[0], b[0])); };

  function _htmlListe() {
    const articles = _articles();
    if (E.requete.trim()) {
      const index = articles.map(a => ({ a, texte: [a.nom, a.nom.replace(/ /g, ''), a.detail, a.famille, a.affecte && ctx.chantier(a.affecte)].join(' ') }));
      return _htmlArticles(CalculsStock.chercher(index, E.requete).map(x => x.a));
    }
    const liste = _duType(articles).filter(a => !E.famille || a.famille === E.famille);
    if (!liste.length) return '<p class="sortir-aide">Rien en stock.</p>';
    if (E.type === 'conso') return _htmlArticles(liste.sort((a, b) => !!a.bloque - !!b.bloque || _tri(a.nom, b.nom)));
    const siens = E.famille ? [] : liste.filter(a => a.affecte && a.affecte === E.chantier && !a.bloque);
    const groupes = _groupes(liste), deplies = liste.length <= DEPLIES || groupes.length === 1;
    return (siens.length ? `<p class="sortir-siens">Déjà affecté à ce chantier</p>${_htmlArticles(siens)}` : '') + groupes.map(([section, l]) => {
      const ouvert = deplies !== E.bascules.has(section), pris = l.filter(a => E.panier.has(a.id)).length, n = E.type === 'tole' ? l.reduce((s, a) => s + a.e.quantite, 0) : l.length;
      return `<section><button type="button" class="sortir-section" data-section="${_e(section)}" aria-expanded="${ouvert}"><strong>${_e(section)}</strong><small>${pris ? `${_pl(pris, 'choisi')} · ` : ''}${_pl(n, E.type === 'tole' ? 'tôle' : 'barre')}</small></button>
        ${ouvert ? _htmlArticles(l.sort((a, b) => (b.e.longueur_m || b.e.quantite) - (a.e.longueur_m || a.e.quantite)), true) : ''}</section>`;
    }).join('');
  }

  function _htmlFamilles() {
    const f = [...new Set(_duType(_articles()).map(a => a.famille))].sort(_tri);
    return f.length < 2 ? '' : f.map(x => `<button type="button" data-famille="${_e(x)}" aria-pressed="${x === E.famille}">${_e(x)}</button>`).join('');
  }

  function _htmlPanier() {
    const parId = new Map(_articles().map(a => [a.id, a]));
    const perdus = [...E.panier.keys()].filter(id => !parId.has(id) || parId.get(id).bloque);
    if (perdus.length) { perdus.forEach(id => E.panier.delete(id)); _garder(); ctx.notif(`Retiré, pas disponible pour ce chantier : ${perdus.join(', ')}`, 'alerte'); }
    return [...E.panier.values()].map(l => {
      const a = parId.get(l.id), id = _e(l.id);
      const tete = `<div class="sortir-tete"><div><strong>${_e(a.nom)}</strong><small>${_e(a.detail)}</small>${a.affecte ? `<em>Affecté : ${_e(ctx.chantier(a.affecte))}</em>` : ''}</div><button type="button" data-prendre="${id}" aria-label="Retirer ${_e(a.nom)} ${id}">✕</button></div>`;
      if (_demande()) return `<div class="sortir-ligne">${tete}</div>`;
      if (l.type === 'barre') return `<div class="sortir-ligne">${tete}<div class="sortir-saisie"><label>Longueur utilisée (m), sur ${_nb(a.e.longueur_m)} m<input inputmode="decimal" data-qte="${id}" value="${_e(l.qte)}"></label><button type="button" data-toute="${id}">Toute</button></div>
        <div class="sortir-reste" data-reste="${id}">${_htmlReste(l, a)}</div></div>`;
      return `<div class="sortir-ligne">${tete}<div class="sortir-saisie"><span>Nombre, sur ${l.type === 'tole' ? a.e.quantite : a.e.qte}</span><div class="sortir-nb"><button type="button" data-moins="${id}" aria-label="Un de moins">−</button><input inputmode="numeric" data-qte="${id}" value="${_e(l.qte)}" aria-label="Nombre, ${_e(a.nom)}"><button type="button" data-plus="${id}" aria-label="Un de plus">+</button></div></div>
        ${l.type === 'tole' ? `<label class="sortir-case"><input type="checkbox" data-chute="${id}"${l.chute ? ' checked' : ''}> Il reste une chute à garder</label>${l.chute ? `<div class="sortir-deux"><label>Largeur (mm)<input inputmode="numeric" data-largeur="${id}" value="${_e(l.largeur)}"></label><label>Longueur (mm)<input inputmode="numeric" data-longueur="${id}" value="${_e(l.longueur)}"></label></div>` : ''}` : ''}</div>`;
    }).join('') || `<p class="sortir-vide">Rien pour le moment.</p>`;
  }

  function _htmlReste(l, a) {
    const reste = a.e.longueur_m - _lire(l.qte);
    if (!(reste > 0.0005) || !(_lire(l.qte) > 0)) return '';
    return `<label>Reste ${_nb(Math.round(reste * 1000) / 1000)} m<select data-garder="${_e(l.id)}"><option value="">Remettre en stock</option><option value="1"${l.garder ? ' selected' : ''}>Garder pour le chantier</option></select></label>`;
  }

  const _enChoix = () => E.etape === 'choix';

  function _rendreChoix() {
    const x = _el('familles').scrollLeft;
    _el('types').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.type === E.type && !E.requete));
    _el('familles').innerHTML = E.requete ? '' : _htmlFamilles();
    _el('familles').scrollLeft = x;
    _el('liste').innerHTML = _htmlListe();
    _el('vider').hidden = !E.requete;
    _rendrePied();
  }

  function _rendrePied() {
    const n = E.panier.size, b = _el('valider');
    b.parentElement.hidden = !n || E.etape === 'chantier';
    b.parentElement.classList.toggle('fixe', !_enChoix());   // à la fin de la page au moment de valider
    b.textContent = _enChoix() ? `Continuer (${n})` : _demande() ? (n > 1 ? `Envoyer ${n} demandes` : 'Envoyer la demande') : `Sortir ${_pl(n, 'article')}`;
    b.disabled = E.occupe || !n;
  }

  /** Passe d'une étape à l'autre. */
  function _aller(etape) {
    E.etape = etape;
    if (!E.chantier) etape = E.etape = 'chantier';
    _el('etape-chantier').hidden = etape !== 'chantier';
    _el('pour').hidden = etape === 'chantier';
    _el('pour-nom').textContent = E.chantier && ctx.chantier(E.chantier);
    _el('choix').hidden = etape !== 'choix';
    _el('suite').hidden = etape !== 'bilan';
    if (etape === 'chantier') _rendreChantiers(); else if (etape === 'choix') _rendreChoix(); else _rendrePanier();
    document.querySelector('.zone-tableau').scrollTop = 0;
  }

  function _erreur(texte) { _el('erreur').textContent = texte; if (texte) _el('erreur').scrollIntoView({ block: 'nearest' }); }

  function rendre() {
    const z = document.getElementById('zone-sortir'), demande = _demande();
    if (!z.dataset.pret) {
      z.dataset.pret = '1';
      z.innerHTML = `<h2>${demande ? 'Demander' : 'Sortir du stock'}</h2><div id="sortir-fini" class="sortir-fini" role="status" hidden></div>
        <div id="sortir-etape-chantier"><h3>Pour quel chantier ?</h3><input type="search" id="sortir-chantier-filtre" autocomplete="off" placeholder="Nom, ville ou numéro" aria-label="Chercher un chantier"><div id="sortir-chantiers"></div>
          ${demande ? '' : `<details id="sortir-nouveau"><summary>+ Nouveau chantier</summary><div class="sortir-deux"><label>Nom<input id="sortir-nouv-nom" maxlength="80"></label><label>N° d'affaire<input id="sortir-nouv-numero" maxlength="40"></label><label>Ville<input id="sortir-nouv-ville" maxlength="60"></label><button type="button" id="sortir-creer">Créer</button></div></details>`}</div>
        <p id="sortir-pour" hidden><span>Pour <strong id="sortir-pour-nom"></strong></span><button type="button" id="sortir-changer">Changer</button></p>
        <div id="sortir-choix">
          <div id="sortir-types" role="group" aria-label="Type d'article">${Object.entries(TYPES).filter(([t]) => t !== 'conso' || !demande).map(([t, nom]) => `<button type="button" data-type="${t}">${t === 'conso' ? 'Conso' : nom}</button>`).join('')}</div>
          <div class="sortir-barre"><input type="search" id="sortir-recherche" autocomplete="off" enterkeyhint="search" aria-label="Chercher un article" placeholder="Chercher (facultatif)"><button type="button" id="sortir-vider" aria-label="Effacer la recherche" hidden>✕</button></div>
          <div id="sortir-familles" role="group" aria-label="Familles"></div><div id="sortir-liste"></div></div>
        <div id="sortir-suite" hidden><button type="button" id="sortir-retour">← Ajouter d'autres articles</button><h3 id="sortir-titre"></h3><div id="sortir-panier"></div>
          ${demande ? '<label class="sortir-note">Remarque<textarea id="sortir-remarque" rows="2" placeholder="Facultatif"></textarea></label>' : ''}
          <p id="sortir-erreur" role="alert"></p></div>
        <div class="sortir-pied"><button type="button" id="sortir-valider"></button></div>`;
      _attacher(z);
      try {
        const s = JSON.parse(sessionStorage.getItem(CLE)) || {};
        (s.panier || []).forEach(l => { if (!E.panier.has(l.id)) E.panier.set(l.id, l); });
        E.chantier ||= s.chantier || '';
      } catch {}
      if (E.chantier) E.etape = E.panier.size ? 'bilan' : 'choix';
    }
    if (!ctx.chantiers().some(c => c.nom === E.chantier)) E.chantier = '';
    _rendreFini();
    _aller(E.etape);
  }

  function _rendreFini() {
    _el('fini').hidden = !E.fini;
    _el('fini').innerHTML = E.fini || '';
  }

  function _rendrePanier() {
    _el('panier').innerHTML = _htmlPanier();
    _el('titre').textContent = `${_demande() ? 'Ma demande' : 'Ma sortie'}${E.panier.size ? ` (${E.panier.size})` : ''}`;
    if (!E.panier.size && E.etape === 'bilan') return _aller('choix');
    _erreur('');
    _rendrePied();
  }

  /* ── Validation ────────────────────────────────────────────────── */

  async function _valider() {
    if (_enChoix()) { E.requete = _el('recherche').value = ''; return _aller('bilan'); }
    const parId = new Map(_articles().map(a => [a.id, a])), chantier = _choisi();
    if ([...E.panier.keys()].some(id => !parId.has(id))) { _rendrePanier(); return _erreur('Un article n\'est plus disponible : il a été retiré. Vérifiez puis validez.'); }
    const lignes = [...E.panier.values()].map(l => ({ ...l, e: parId.get(l.id).e, nom: `${parId.get(l.id).nom}${l.type === 'conso' ? '' : ` (${l.id})`}`, affecte: parId.get(l.id).affecte, qte: _lire(l.qte), largeur: _lire(l.largeur), longueur: _lire(l.longueur) }));
    const probleme = _demande() ? (chantier ? null : 'Choisissez le chantier.') : CalculsStock.verifierPanier(lignes, chantier, ctx.chantier);
    if (probleme) return _erreur(probleme);
    E.occupe = true;
    _erreur('');
    _rendrePied();
    const faits = [];
    try {
      if (_demande()) {
        const remarque = _el('remarque').value.trim();
        for (const l of lignes) { await ctx.demander(l.id, chantier, remarque); faits.push(l); E.panier.delete(l.id); _garder(); }
        _el('remarque').value = '';
      } else {
        await ctx.sortir(chantier, lignes.map(l => l.type === 'barre' ? { type: 'barre', id: l.id, utilisee: l.qte, garder: l.garder }
          : { type: l.type, id: l.id, qte: l.qte, ...(l.chute && { chute_largeur: l.largeur, chute_longueur: l.longueur }) }));
        faits.push(...lignes);
      }
      E.panier.clear();
      _poserChantier('');
      E.fini = `<strong>${_demande() ? 'Demande envoyée' : 'Sortie enregistrée'} : ${_e(ctx.chantier(chantier))}</strong><ul>${faits.map(l => `<li>${_e(_demande() ? l.nom : l.type === 'barre' ? `${l.nom}, ${_nb(l.qte)} m` : `${l.qte} × ${l.nom}`)}</li>`).join('')}</ul>`;
      E.etape = 'chantier';
    } catch (e) {
      const message = String(e.message || '').replace(/^Erreur [^:]*: /, ''), reseau = !navigator.onLine || /fetch|network|load failed/i.test(message);
      setTimeout(() => _erreur(`${faits.length ? `${_pl(faits.length, 'demande')} envoyée${faits.length > 1 ? 's' : ''}, la suite a échoué` : 'Rien n\'a été enregistré'}. ${reseau ? 'Vérifiez la connexion puis réessayez.' : message}`));
    }
    E.occupe = false;
    _garder();
    _rendreFini();
    _aller(E.etape);
  }

  /* ── Événements ────────────────────────────────────────────────── */

  function _attacher(z) {
    const champ = _el('recherche');
    champ.addEventListener('keydown', e => { if (e.key === 'Enter') champ.blur(); });
    z.addEventListener('input', e => {
      const d = e.target.dataset;
      if (e.target.id === 'sortir-chantier-filtre') return _rendreChantiers();
      if (e.target === champ) { E.requete = champ.value; return _rendreChoix(); }
      const l = E.panier.get(d.qte || d.largeur || d.longueur);
      if (!l) return;
      l[d.qte ? 'qte' : d.largeur ? 'largeur' : 'longueur'] = e.target.value;
      if (d.qte && l.type === 'barre') z.querySelector(`[data-reste="${CSS.escape(l.id)}"]`).innerHTML = _htmlReste(l, { e: ctx.barres().find(b => b.id === l.id) });
      _erreur('');
      _garder();
    });
    z.addEventListener('change', e => {
      const d = e.target.dataset;
      if (d.garder !== undefined) { E.panier.get(d.garder).garder = !!e.target.value; _garder(); }
      else if (d.chute) { E.panier.get(d.chute).chute = e.target.checked; _garder(); _rendrePanier(); }
    });
    z.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      const d = b.dataset;
      if (b.id === 'sortir-valider') return _valider();
      if (d.chantier) return _choisirChantier(d.chantier);
      if (b.id === 'sortir-changer') { _aller('chantier'); return; }
      if (b.id === 'sortir-creer') { b.disabled = true; _creerChantier().finally(() => { b.disabled = false; }); return; }
      if (b.id === 'sortir-vider') { E.requete = champ.value = ''; return _rendreChoix(); }
      if (b.id === 'sortir-retour') return _aller('choix');
      if (d.prendre) {
        if (E.panier.has(d.prendre)) { E.panier.delete(d.prendre); _garder(); } else _ajouter(_articles().find(a => a.id === d.prendre));
        _rendreFini();
        return _enChoix() ? _rendreChoix() : _rendrePanier();
      }
      if (d.type) { Object.assign(E, { type: d.type, famille: '', requete: '' }); champ.value = ''; E.bascules.clear(); }
      else if (d.famille) { E.famille = E.famille === d.famille ? '' : d.famille; E.bascules.clear(); }
      else if (d.section) { if (!E.bascules.delete(d.section)) E.bascules.add(d.section); }
      else if (d.toute || d.plus || d.moins) {
        const l = E.panier.get(d.toute || d.plus || d.moins);
        l.qte = d.toute ? _nb(ctx.barres().find(x => x.id === l.id).longueur_m) : String(Math.max(1, (Math.round(_lire(l.qte)) || 0) + (d.plus ? 1 : -1)));
        _garder();
        return _rendrePanier();
      } else return;
      _rendreChoix();
    });
  }

  function monter(contexte) {
    ctx = contexte;
    try { Navigation.sortie((JSON.parse(sessionStorage.getItem(CLE))?.panier || []).length); } catch {}
  }

  return { monter, rendre, ajouter };
})();
