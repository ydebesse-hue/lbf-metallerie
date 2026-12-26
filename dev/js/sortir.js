/**
 * sortir.js — Écran « Sortir » (stock.html) : barres, tôles et consommables vers un chantier, en une fois.
 * Compte consultation : le même écran sert à demander des barres et des tôles.
 * ctx : accès aux données et aux fonctions de stock.js. Contrôles : CalculsStock.verifierPanier.
 */
const Sortir = (() => {
  'use strict';
  const CLE = 'lbf_sortie', MAX = 60;
  const TYPES = { barre: 'Profilés', tole: 'Tôles', conso: 'Consommables' };
  const E = { panier: new Map(), chantier: '', chemin: null, requete: '', fini: null, occupe: false };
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
      const bloque = demande ? (affecte ? `Affecté à ${ctx.chantier(affecte)}` : ctx.demandee(b.id) ? 'Déjà demandé' : '') : profil && ctx.debitDe(b.id) ? `Débit « ${ctx.debitDe(b.id)} »` : '';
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
    if (refus.length) ctx.notif(`Non ajouté, indisponible : ${refus.join(', ')}`, 'alerte');
    return ids.length - refus.length;
  }

  function _garder() {
    try { sessionStorage.setItem(CLE, JSON.stringify({ panier: [...E.panier.values()], chantier: _choisi() })); } catch {}
    Navigation.sortie(E.panier.size);
  }

  const _choisi = () => document.getElementById('sortir-chantier')?.value || E.chantier;
  function _poserChantier(nom) {
    E.chantier = nom;
    const s = document.getElementById('sortir-chantier');
    if (s) s.value = nom;
  }

  /* ── Affichage ─────────────────────────────────────────────────── */

  const _ligne = (attr, nom, detail, plus = '') => `<button type="button" class="sortir-choix" ${attr}><strong>${_e(nom)}</strong><small>${_e(detail)}</small>${plus}</button>`;

  function _htmlArticles(liste) {
    const vus = liste.slice(0, MAX);
    return vus.map(a => {
      const pris = E.panier.has(a.id);
      return `<div class="sortir-article${pris ? ' pris' : ''}"><div><strong>${_e(a.nom)}</strong><small>${_e(a.detail)}</small>${a.bloque || a.affecte ? `<em>${_e(a.bloque || `Affecté : ${ctx.chantier(a.affecte)}`)}</em>` : ''}</div>
        <b>${_e(a.dispo)}</b><button type="button" data-prendre="${_e(a.id)}" aria-pressed="${pris}"${a.bloque ? ' disabled' : ''} aria-label="${pris ? 'Retirer' : 'Ajouter'} ${_e(a.nom)} ${_e(a.id)}">${pris ? '✓' : '+'}</button></div>`;
    }).join('') + (liste.length > MAX ? `<p class="sortir-aide">et ${liste.length - MAX} autres : précisez la recherche</p>` : '')
      || '<p class="sortir-aide">Rien en stock pour cette recherche.</p>';
  }

  function _htmlChoix() {
    const articles = _articles();
    if (E.requete.trim()) {
      const index = articles.map(a => ({ a, texte: [a.nom, a.nom.replace(/ /g, ''), a.detail, a.famille, a.affecte && ctx.chantier(a.affecte)].join(' ') }));
      return _htmlArticles(CalculsStock.chercher(index, E.requete).map(x => x.a));
    }
    if (!E.chemin) return '';
    const { type, famille, section } = E.chemin;
    const retour = t => `<p class="sortir-retour"><button type="button" data-retour aria-label="Revenir au choix précédent">←</button>${t}</p>`;
    if (!type) return retour('Que voulez-vous ' + (_demande() ? 'demander' : 'sortir') + ' ?') + Object.entries(TYPES).filter(([t]) => t !== 'conso' || !_demande())
      .map(([t, nom]) => _ligne(`data-type="${t}"`, nom, { barre: 'IPE, HEA, tubes…', tole: 'épaisseur, puis type', conso: 'plasma, soudure…' }[t])).join('');
    const duType = articles.filter(a => a.type === type);
    const groupes = (liste, cle) => { const m = new Map(); liste.forEach(a => m.set(a[cle], [...(m.get(a[cle]) || []), a])); return [...m].sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'fr', { numeric: true })); };
    const compte = l => type === 'tole' ? _pl(l.reduce((s, a) => s + a.e.quantite, 0), 'tôle') : _pl(l.length, type === 'barre' ? 'barre' : 'référence');
    if (!famille) return retour({ barre: 'Quel profil ?', tole: 'Quelle épaisseur ?', conso: 'Quelle famille ?' }[type]) + groupes(duType, 'famille').map(([f, l]) => _ligne(`data-famille="${_e(f)}"`, f, compte(l))).join('');
    const deFamille = duType.filter(a => a.famille === famille);
    if (type !== 'conso' && !section) return retour(type === 'barre' ? 'Quelle section ?' : 'Quel type ?') + groupes(deFamille, 'section').map(([s, l]) => _ligne(`data-section="${_e(s)}"`, s, compte(l))).join('');
    return retour(section || famille) + _htmlArticles(deFamille.filter(a => !section || a.section === section).sort((a, b) => (b.e.longueur_m || 0) - (a.e.longueur_m || 0)));
  }

  function _htmlPanier() {
    const parId = new Map(_articles().map(a => [a.id, a]));
    const perdus = [...E.panier.keys()].filter(id => !parId.has(id) || parId.get(id).bloque);
    if (perdus.length) { perdus.forEach(id => E.panier.delete(id)); _garder(); ctx.notif(`Retiré, plus disponible : ${perdus.join(', ')}`, 'alerte'); }
    return [...E.panier.values()].map(l => {
      const a = parId.get(l.id), id = _e(l.id);
      const tete = `<div class="sortir-tete"><div><strong>${_e(a.nom)}</strong><small>${_e(a.detail)}</small>${a.affecte ? `<em>Affecté : ${_e(ctx.chantier(a.affecte))}</em>` : ''}</div><button type="button" data-prendre="${id}" aria-label="Retirer ${_e(a.nom)} ${id}">✕</button></div>`;
      if (_demande()) return `<div class="sortir-ligne">${tete}</div>`;
      if (l.type === 'barre') return `<div class="sortir-ligne">${tete}<div class="sortir-saisie"><label>Longueur utilisée (m), sur ${_nb(a.e.longueur_m)} m<input inputmode="decimal" data-qte="${id}" value="${_e(l.qte)}"></label><button type="button" data-toute="${id}">Toute</button></div>
        <div class="sortir-reste" data-reste="${id}">${_htmlReste(l, a)}</div></div>`;
      return `<div class="sortir-ligne">${tete}<div class="sortir-saisie"><span>Nombre, sur ${l.type === 'tole' ? a.e.quantite : a.e.qte}</span><div class="sortir-nb"><button type="button" data-moins="${id}" aria-label="Un de moins">−</button><input inputmode="numeric" data-qte="${id}" value="${_e(l.qte)}" aria-label="Nombre, ${_e(a.nom)}"><button type="button" data-plus="${id}" aria-label="Un de plus">+</button></div></div>
        ${l.type === 'tole' ? `<label class="sortir-case"><input type="checkbox" data-chute="${id}"${l.chute ? ' checked' : ''}> Il reste une chute à garder</label>${l.chute ? `<div class="sortir-deux"><label>Largeur (mm)<input inputmode="numeric" data-largeur="${id}" value="${_e(l.largeur)}"></label><label>Longueur (mm)<input inputmode="numeric" data-longueur="${id}" value="${_e(l.longueur)}"></label></div>` : ''}` : ''}</div>`;
    }).join('') || `<p class="sortir-vide">Cherchez ou touchez la barre ci-dessus. ${_demande() ? 'Vous pouvez demander plusieurs articles à la fois.' : 'Barres, tôles et consommables peuvent partir ensemble.'}</p>`;
  }

  function _htmlReste(l, a) {
    const reste = a.e.longueur_m - _lire(l.qte);
    if (!(reste > 0.0005) || !(_lire(l.qte) > 0)) return '';
    return `<label>Reste ${_nb(Math.round(reste * 1000) / 1000)} m<select data-garder="${_e(l.id)}"><option value="">Remettre en stock</option><option value="1"${l.garder ? ' selected' : ''}>Garder pour le chantier</option></select></label>`;
  }

  const _enChoix = () => !!(E.chemin || E.requete.trim());

  function _rendreChoix() {
    const ouvert = _enChoix();
    _el('liste').innerHTML = _htmlChoix();
    _el('liste').hidden = !ouvert;
    _el('suite').hidden = ouvert;
    _el('vider').hidden = !E.requete;
    _rendrePied();
  }

  function _rendrePied() {
    const n = E.panier.size, b = _el('valider');
    b.textContent = _enChoix() ? (n ? `Continuer (${_pl(n, 'article')})` : 'Fermer la liste') : _demande() ? (n > 1 ? `Envoyer ${n} demandes` : 'Envoyer la demande') : n ? `Sortir ${_pl(n, 'article')}` : 'Sortir';
    b.classList.toggle('neutre', _enChoix() && !n);
    b.disabled = E.occupe || (!_enChoix() && !n);
  }

  function _erreur(texte) { _el('erreur').textContent = texte; if (texte) _el('erreur').scrollIntoView({ block: 'nearest' }); }

  function rendre() {
    const z = document.getElementById('zone-sortir'), demande = _demande();
    if (!z.dataset.pret) {
      z.dataset.pret = '1';
      z.innerHTML = `<h2>${demande ? 'Demander' : 'Sortir du stock'}</h2><div id="sortir-fini" class="sortir-fini" role="status" hidden></div>
        <div class="sortir-barre"><input type="search" id="sortir-recherche" autocomplete="off" enterkeyhint="search" aria-label="Chercher un article" placeholder="${demande ? 'IPE 200, tôle 10 mm…' : 'IPE 200, tôle 10 mm, buse…'}"><button type="button" id="sortir-vider" aria-label="Effacer la recherche" hidden>✕</button></div>
        <div id="sortir-liste" hidden></div>
        <div id="sortir-suite"><h3 id="sortir-titre"></h3><div id="sortir-panier"></div>
          <h3>Pour quel chantier ?</h3><div id="sortir-picker"></div>${demande ? '<label class="sortir-note">Remarque<textarea id="sortir-remarque" rows="2" placeholder="Facultatif"></textarea></label>' : ''}
          <p id="sortir-erreur" role="alert"></p></div>
        <div class="sortir-pied"><button type="button" id="sortir-valider"></button></div>`;
      _attacher(z);
      try {
        const s = JSON.parse(sessionStorage.getItem(CLE)) || {};
        (s.panier || []).forEach(l => { if (!E.panier.has(l.id)) E.panier.set(l.id, l); });
        E.chantier ||= s.chantier || '';
      } catch {}
    }
    E.chantier = _choisi();
    ctx.pickerChantier('sortir-picker', 'sortir-chantier', E.chantier);
    if (demande) document.querySelector('#sortir-picker .ch-btn-creer')?.remove();
    _rendrePanier();
    _rendreChoix();
  }

  function _rendrePanier() {
    _el('panier').innerHTML = _htmlPanier();
    _el('titre').textContent = `${_demande() ? 'Ma demande' : 'Ma sortie'}${E.panier.size ? ` (${E.panier.size})` : ''}`;
    _el('fini').hidden = !E.fini;
    _el('fini').innerHTML = E.fini || '';
    _erreur('');
    _rendrePied();
  }

  /* ── Validation ────────────────────────────────────────────────── */

  async function _valider() {
    if (_enChoix()) { E.chemin = null; E.requete = ''; _el('recherche').value = ''; _rendrePanier(); return _rendreChoix(); }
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
      document.querySelector('.zone-tableau').scrollTop = 0;
    } catch (e) {
      const message = String(e.message || '').replace(/^Erreur [^:]*: /, ''), reseau = !navigator.onLine || /fetch|network|load failed/i.test(message);
      setTimeout(() => _erreur(`${faits.length ? `${_pl(faits.length, 'demande')} envoyée${faits.length > 1 ? 's' : ''}, la suite a échoué` : 'Rien n\'a été enregistré'}. ${reseau ? 'Vérifiez la connexion puis réessayez.' : message}`));
    }
    E.occupe = false;
    _garder();
    _rendrePanier();
    _rendreChoix();
  }

  /* ── Événements ────────────────────────────────────────────────── */

  function _attacher(z) {
    const champ = _el('recherche');
    const ouvrir = () => { if (!E.requete && !E.chemin) { E.chemin = {}; _rendreChoix(); } };
    champ.addEventListener('focus', ouvrir);
    champ.addEventListener('click', ouvrir);
    champ.addEventListener('keydown', e => { if (e.key === 'Enter') champ.blur(); });
    z.addEventListener('input', e => {
      const d = e.target.dataset;
      if (e.target === champ) { E.requete = champ.value; if (!E.requete) E.chemin = {}; return _rendreChoix(); }
      const l = E.panier.get(d.qte || d.largeur || d.longueur);
      if (!l) return;
      l[d.qte ? 'qte' : d.largeur ? 'largeur' : 'longueur'] = e.target.value;
      if (d.qte && l.type === 'barre') z.querySelector(`[data-reste="${CSS.escape(l.id)}"]`).innerHTML = _htmlReste(l, { e: ctx.barres().find(b => b.id === l.id) });
      _erreur('');
      _garder();
    });
    z.addEventListener('change', e => {
      const d = e.target.dataset;
      if (e.target.id === 'sortir-chantier') { E.chantier = e.target.value; _erreur(''); _garder(); }
      else if (d.garder !== undefined) { E.panier.get(d.garder).garder = !!e.target.value; _garder(); }
      else if (d.chute) { E.panier.get(d.chute).chute = e.target.checked; _garder(); _rendrePanier(); }
    });
    z.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      const d = b.dataset;
      if (b.id === 'sortir-valider') return _valider();
      if (b.id === 'sortir-vider') { E.requete = champ.value = ''; E.chemin = null; return _rendreChoix(); }
      if (d.prendre) {
        if (E.panier.has(d.prendre)) { E.panier.delete(d.prendre); _garder(); } else _ajouter(_articles().find(a => a.id === d.prendre));
        const haut = _el('liste').scrollTop;
        _rendrePanier(); _rendreChoix();
        _el('liste').scrollTop = haut;
        return;
      }
      if (d.type) E.chemin = { type: d.type };
      else if (d.famille) E.chemin.famille = d.famille;
      else if (d.section) E.chemin.section = d.section;
      else if ('retour' in d) { const c = E.chemin; if (c.section) delete c.section; else if (c.famille) delete c.famille; else E.chemin = c.type ? {} : null; }
      else if (d.toute || d.plus || d.moins) {
        const l = E.panier.get(d.toute || d.plus || d.moins);
        l.qte = d.toute ? _nb(ctx.barres().find(x => x.id === l.id).longueur_m) : String(Math.max(1, (Math.round(_lire(l.qte)) || 0) + (d.plus ? 1 : -1)));
        _garder();
        return _rendrePanier();
      } else return;
      _rendreChoix();
      document.querySelector('.zone-tableau').scrollTop = 0;
    });
  }

  function monter(contexte) {
    ctx = contexte;
    try { Navigation.sortie((JSON.parse(sessionStorage.getItem(CLE))?.panier || []).length); } catch {}
  }

  return { monter, rendre, ajouter };
})();
