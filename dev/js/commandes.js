/**
 * commandes.js — Sous-onglet « Commandes » (Préparer)
 * À prévoir, commande en préparation (une seule, partagée), mail au service achat, réception en stock.
 * Contenu : calculs-commandes.js ; mise en forme du mail : commande-mail.js.
 */
const Commandes = (() => {
  'use strict';
  const C = CalculsCommandes, LOGO = '../assets/Logo_LBF_mail.png';
  const E = { liste: [], vue: 'accueil', famille: 'tole', edition: null, ouverte: null, prevoir: [], consommables: [], lieux: [], adresse: null, info: '', erreur: '', vide: null, serie: null, chargement: null, envoi: '' };

  const _e = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const _pl = (n, m) => `${n} ${m}${n > 1 ? 's' : ''}`;
  const _jour = d => d ? new Date(d).toLocaleDateString('fr-FR') : '—';
  const _panneau = () => document.getElementById('panel-commandes');
  const _nom = () => { const s = Auth.getSession(); return s && !s.anonyme ? s.nomComplet || '' : ''; };
  const peutCommander = () => Auth.hasRight('can_edit');
  const _brouillon = () => E.liste.find(c => c.etat === 'brouillon') || (E.vide ??= { etat: 'brouillon', lignes: [], livraison: null, lieu: 'Atelier', remarque: '' });

  /* ── Lecture et enregistrement ─────────────────────────────────── */

  async function _lire() {
    const sinon = (p, defaut) => p.catch(e => { console.warn('[Commandes]', e); E.erreur = 'Une partie des données n\'a pas pu être lue : vérifiez la connexion.'; return defaut; });
    E.erreur = '';
    const [liste, toles, seuils, consommables, debits, racks, adresse] = await Promise.all([
      sinon(window.SB.lire('commandes', { order: 'modifie_le.desc', limit: 200 }), null),
      sinon(window.SB.lire('stock_toles', { colonnes: 'type_tole,epaisseur_mm,largeur_mm,longueur_mm,quantite,statut' }), null),
      sinon(window.SB.lireConfig('lbf_seuils_toles'), null),
      sinon(window.SB.lire('consommables', { order: 'description' }), []),
      sinon(window.SB.lire('debits', { colonnes: 'id,nom,etat,plan' }), []),
      sinon(window.SB.lire('racks', { order: 'nom' }), []),
      sinon(window.SB.lireConfig('mail_achats'), null)]);
    E.lu = !!liste;
    if (liste) E.liste = liste;
    let s = {};
    try { s = JSON.parse(seuils) || {}; } catch {}
    E.donnees = { tolesBasses: toles ? CalculsStock.tolesSousSeuil(toles, s) : [], consommables, debits };
    E.consommables = consommables;
    E.lieux = racks.filter(r => r.actif).flatMap(CalculsStock.lieuxDuRack);
    E.adresse = adresse;
  }

  const _charger = () => E.chargement = _lire().finally(() => { E.chargement = null; });

  /** Applique un changement à la commande en préparation et l'enregistre ; les écritures se suivent dans l'ordre. */
  function _modifier(patch) {
    const c = _brouillon();
    Object.assign(c, patch);
    E.serie = (E.serie || Promise.resolve()).then(() => _ecrire(c)).catch(e => {
      console.error('[Commandes]', e);
      E.erreur = 'Commande non enregistrée : vérifiez la connexion puis réessayez.';
      _rendre();
      return false;
    });
    return E.serie;
  }

  async function _ecrire(c) {
    const valeurs = { lignes: c.lignes, livraison: c.livraison || null, lieu: c.lieu, remarque: c.remarque, modifie_le: new Date().toISOString(),
      etat: c.etat, demandee_le: c.demandee_le || null, demandee_par: c.demandee_par || null };
    const table = window.SB.client.from('commandes');
    const { data, error } = c.id ? await table.update(valeurs).eq('id', c.id).eq('modifie_le', c.modifie_le).select() : await table.insert([valeurs]).select();
    if (error && error.code !== '23505') throw error;
    if (error || !data.length) {
      // Quelqu'un d'autre a modifié la commande entre-temps : on repart de sa version
      E.vide = null;
      await _charger();
      E.edition = null;
      E.vue = 'accueil';
      E.erreur = 'Quelqu\'un vient de modifier la commande : votre dernier changement n\'a pas été gardé. La voici à jour.';
      _rendre();
      return false;
    }
    Object.assign(c, { id: data[0].id, modifie_le: data[0].modifie_le });
    if (E.vide === c) { E.vide = null; E.liste.unshift(c); }
    return true;
  }

  /** Utilisé par le débit de barres et le calcul tôles. Renvoie le nombre de lignes ajoutées, ou 0 si l'enregistrement échoue. */
  async function ajouter(lignes) {
    if (!lignes.length) return 0;
    if (E.serie) await E.serie;
    await _charger();
    if (!E.lu) return 0;
    return await _modifier({ lignes: lignes.reduce(C.ajouter, _brouillon().lignes) }) ? lignes.length : 0;
  }

  /* ── Affichage ─────────────────────────────────────────────────── */

  const _bouton = (action, texte, classe = 'btn-gris', plus = '') => `<button type="button" class="btn ${classe}" data-cmd="${action}"${plus}>${texte}</button>`;
  const _retour = (vue, texte) => `<button type="button" class="cmd-lien" data-cmd="vue" data-v="${vue}">← ${texte}</button>`;
  const _parFamille = (lignes, f) => Object.entries(C.FAMILLES).map(([k, nom]) => [nom, lignes.map((l, i) => ({ l, i })).filter(x => x.l.famille === k)])
    .filter(([, x]) => x.length).map(([nom, x]) => `<h4>${nom}</h4>${x.map(f).join('')}`).join('');
  const _texte = l => { const d = C.decrire(l); return `<strong>${_e(d.nom)}</strong><small>${_e(d.detail)}</small>`; };

  function _htmlPrevoir() {
    E.prevoir = C.aPrevoir({ ...E.donnees, commandes: E.liste });
    return `<h3>À prévoir <small>${E.prevoir.length || ''}</small></h3>${E.prevoir.map((p, i) => `<div class="cmd-ligne"><div>${_texte(p.ligne)}<small${p.bas ? ' class="bas"' : ''}>${_e(p.motif)}</small></div>
      ${_bouton('prevoir', 'Ajouter', 'btn-gris', ` data-i="${i}" aria-label="Ajouter ${_e(C.decrire(p.ligne).nom)}"`)}</div>`).join('') || '<p class="cmd-vide">Rien à prévoir : tout est au-dessus des seuils ou déjà en commande.</p>'}`;
  }

  const VUES = {
    accueil() {
      const b = _brouillon(), faites = E.liste.filter(c => c.etat !== 'brouillon').sort((a, c) => new Date(c.demandee_le) - new Date(a.demandee_le));
      return `${_bouton('vue', b.lignes.length ? `Reprendre la commande en cours (${b.lignes.length})` : 'Nouvelle commande', 'btn-rouge cmd-grand', ' data-v="cours"')}${_htmlPrevoir()}
        ${faites.length ? `<h3>Déjà demandées</h3>${faites.map(c => `<button type="button" class="cmd-ligne" data-cmd="ouvrir" data-id="${c.id}"><div><strong>${_jour(c.demandee_le)}</strong><small>${_e(C.resume(c.lignes))}</small></div>
          <span class="cmd-etat ${c.etat}">${c.etat === 'recue' ? 'Reçue' : 'Demandée'}</span></button>`).join('')}` : ''}`;
    },
    cours() {
      const c = _brouillon();
      return `${_retour('accueil', 'Commandes')}<h3>Ma commande <small>${_pl(c.lignes.length, 'ligne')}</small></h3>
        ${_parFamille(c.lignes, ({ l, i }) => `<div class="cmd-ligne"><button type="button" class="cmd-nom" data-cmd="editer" data-i="${i}" aria-label="Modifier ${_e(C.decrire(l).nom)}">${_texte(l)}</button>
          <div class="cmd-nb"><button type="button" data-cmd="moins" data-i="${i}" aria-label="${l.nb > 1 ? 'Un de moins' : 'Retirer'}">${l.nb > 1 ? '−' : '✕'}</button><input inputmode="numeric" data-nb="${i}" value="${l.nb}" aria-label="Nombre, ${_e(C.decrire(l).nom)}"><button type="button" data-cmd="plus" data-i="${i}" aria-label="Un de plus">+</button></div></div>`)
          || '<p class="cmd-vide">Rien pour le moment. Ajoutez une ligne ou reprenez ce qui est à prévoir.</p>'}
        ${_bouton('saisir', '+ Ajouter une ligne', 'btn-gris cmd-grand')}${_htmlPrevoir()}
        <h3>Livraison</h3><div class="cmd-form"><label>Souhaitée le<input type="date" id="cmd-livraison" value="${_e(c.livraison)}"></label><label>Lieu<select id="cmd-lieu">${['Atelier', 'Chantier'].map(x => `<option${x === c.lieu ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
          <label class="large">Remarque pour les achats<textarea id="cmd-remarque" rows="2" placeholder="Facultatif">${_e(c.remarque)}</textarea></label></div>
        ${_bouton('vue', 'Préparer le mail', 'btn-rouge cmd-grand', ` data-v="mail"${c.lignes.length ? '' : ' disabled'}`)}`;
    },
    saisie() {
      const l = E.edition === null ? {} : _brouillon().lignes[E.edition], f = E.famille;
      const liste = (id, nom, valeurs, choisi, libelle = x => x) => `<label>${nom}<select id="cmd-${id}">${valeurs.map(v => `<option value="${_e(v)}"${String(v) === String(choisi) ? ' selected' : ''}>${_e(libelle(v))}</option>`).join('')}</select></label>`;
      const champ = (id, nom, valeur, plus = '', classe = '') => `<label${classe ? ` class="${classe}"` : ''}>${nom}<input id="cmd-${id}" value="${_e(valeur)}" ${plus}></label>`;
      const nuances = ['S235', 'S275', 'S355', 'S420', 'S460', 'S690', ''], nuance = v => liste('nuance', 'Nuance', nuances, v ?? 'S235', x => x || 'Sans');
      const series = [...new Set(Biblio.fiches.map(x => x.serie))];
      const champs = {
        tole: () => liste('type', 'Type', Object.keys(C.TYPES), l.type, x => C.TYPES[x]) + champ('epaisseur', 'Épaisseur (mm)', l.epaisseur ?? '', 'inputmode="decimal"') + nuance(l.nuance)
          + champ('format', 'Format (mm)', l.format || '1500×3000', 'list="cmd-formats"') + `<datalist id="cmd-formats">${['1000×2000', '1250×2500', '1500×3000', '1500×6000', '2000×4000'].map(x => `<option value="${x}">`).join('')}</datalist>`,
        profil: () => { const serie = l.section_type || series[0];
          return liste('serie', 'Famille', series, serie) + liste('section', 'Section', _sections(serie), l.designation) + nuance(l.nuance) + champ('longueur', 'Longueur (mm)', l.longueur || 12000, 'inputmode="numeric" list="cmd-longueurs"') + '<datalist id="cmd-longueurs"><option value="6000"><option value="12000"><option value="15000"></datalist>'; },
        conso: () => liste('conso', 'Consommable', E.consommables.map(x => x.id), l.consommable_id, id => { const x = E.consommables.find(y => y.id === id); return [x.description, x.reference].filter(Boolean).join(' · '); }).replace('<label>', '<label class="large">')
          + '<p class="large">Pas dans la liste ? Créez la référence dans Stock → Conso, ou utilisez « Autre ».</p>',
        autre: () => champ('designation', 'Désignation', l.designation || '', 'maxlength="120"', 'large') + champ('detail', 'Détail ou référence', l.detail || '', 'maxlength="120"', 'large'),
      };
      return `${_retour('cours', 'Ma commande')}<h3>${E.edition === null ? 'Ajouter une ligne' : 'Modifier la ligne'}</h3>
        ${E.edition === null ? `<div class="cmd-choix" role="group" aria-label="Type d'article">${[['tole', 'Tôle'], ['profil', 'Profilé'], ['conso', 'Conso'], ['autre', 'Autre']].map(([k, n]) => `<button type="button" data-cmd="famille" data-f="${k}" aria-pressed="${k === f}">${n}</button>`).join('')}</div>` : ''}
        <form id="cmd-saisie" class="cmd-form" novalidate>${champs[f]()}${champ('nb', 'Nombre', l.nb || 1, 'inputmode="numeric"')}</form>
        ${_bouton('valider', E.edition === null ? 'Ajouter à la commande' : 'Enregistrer', 'btn-rouge cmd-grand')}`;
    },
    mail() {
      const c = E.ouverte || _brouillon(), envoyee = c.etat !== 'brouillon', m = C.mail(c, _nom()), tel = _tel();
      return `${envoyee ? _retour('detail', 'La commande') : _retour('cours', 'Ma commande')}<h3>Le mail</h3>
        <div class="cmd-mail"><p><small>À</small> ${_e(E.adresse || 'adresse à renseigner dans Administration → Fournisseurs')}</p><p><small>Objet</small> ${_e(m.objet)}</p><div>${CommandeMail.html(m, LOGO)}</div></div>
        ${E.envoi ? `<div class="cmd-info">${E.envoi}</div><h3>Le mail est parti ?</h3>${_bouton('envoyee', 'Oui, commande demandée', 'btn-rouge cmd-grand')}${_bouton('pas-envoyee', 'Pas encore', 'btn-gris cmd-grand')}`
          : `${_bouton('envoyer', tel ? 'Copier et ouvrir ma messagerie' : 'Ouvrir dans Outlook', 'btn-rouge cmd-grand')}${tel ? '<p class="cmd-aide">Le mail est copié avec ses tableaux : dans la messagerie, appuyez longuement dans le message puis « Coller ».</p>' : ''}
            <div class="cmd-deux">${_bouton('copier', 'Copier seulement')}${_bouton('texte', 'Ouvrir en texte simple')}</div>${envoyee ? '' : _bouton('envoyee', 'Déjà envoyé : passer en « Demandée »', 'btn-gris cmd-grand')}`}`;
    },
    detail() {
      const c = E.ouverte, recue = c.etat === 'recue';
      return `${_retour('accueil', 'Commandes')}<h3>Commande du ${_jour(c.demandee_le)} <span class="cmd-etat ${c.etat}">${recue ? 'Reçue' : 'Demandée'}</span></h3>
        <p class="cmd-aide">Demandée par ${_e(c.demandee_par || '—')}${recue ? `, reçue le ${_jour(c.recue_le)}` : ''}. Livraison : ${c.livraison ? _jour(`${c.livraison}T12:00`) : 'dès que possible'}, ${_e(c.lieu.toLowerCase())}.${c.remarque ? ` ${_e(c.remarque)}` : ''}</p>
        ${_parFamille(c.lignes, ({ l }) => `<div class="cmd-ligne"><div>${_texte(l)}</div><b>${l.nb}</b></div>`)}
        ${recue && c.reception?.length ? `<p class="cmd-aide">Entré en stock : ${c.reception.map(r => _e(r.id ? `${r.id}${r.nb > 1 ? ` (${r.nb})` : ''}` : `${r.nb} × ${r.nom}`)).join(', ')}.</p>` : ''}
        ${recue ? '' : _bouton('vue', 'Commande reçue', 'btn-rouge cmd-grand', ' data-v="reception"')}
        <div class="cmd-deux">${_bouton('vue', 'Revoir le mail', 'btn-gris', ' data-v="mail"')}${_bouton('refaire', 'Refaire la même')}</div>${_bouton('supprimer', 'Supprimer cette commande', 'btn-gris cmd-grand')}`;
    },
    reception() {
      const c = E.ouverte;
      return `${_retour('detail', 'La commande')}<h3>Commande reçue</h3><p class="cmd-aide">Corrigez les nombres si tout n'est pas arrivé et choisissez où ranger. Mettez 0 pour ce qui n'est pas arrivé.</p>
        ${_parFamille(c.lignes, ({ l, i }) => {
          const debit = l.cle?.startsWith('debit:');
          return `<div class="cmd-recu">${_texte(l)}<label>Nombre reçu<input inputmode="numeric" id="cmd-r-nb-${i}" value="${l.nb}"></label>
            ${['tole', 'profil'].includes(l.famille) ? `<label>Rangé à<select id="cmd-r-lieu-${i}"><option value="">${debit ? 'Ne pas entrer en stock' : 'Choisir'}</option>${debit ? '' : '<option value="-">Ne pas entrer en stock</option>'}${E.lieux.map(x => `<option>${_e(x)}</option>`).join('')}</select></label>` : ''}
            ${debit ? `<small>${_e(l.origine)} : ces barres partent directement à la coupe, qui créera les chutes en stock.</small>` : l.famille === 'autre' ? '<small>Non suivi en stock.</small>' : ''}</div>`;
        })}
        ${_bouton('recevoir', 'Confirmer la réception', 'btn-rouge cmd-grand')}`;
    },
  };

  const _sections = serie => [...new Set(Biblio.fiches.filter(f => f.serie === serie).map(f => f.designation))];

  function _rendre(haut = false) {
    const p = _panneau();
    if (!p) return;
    p.innerHTML = `<div class="cmd">${E.erreur ? `<p class="deb-erreur" role="alert">${_e(E.erreur)}</p>` : ''}${E.info ? `<p class="cmd-info" role="status">${_e(E.info)}</p>` : ''}${E.donnees ? VUES[E.vue]() : '<p class="cmd-vide">Chargement…</p>'}</div>`;
    if (haut) window.scrollTo(0, 0);
  }

  function _aller(vue) { Object.assign(E, { vue, info: '', erreur: '', envoi: '' }); if (['accueil', 'cours'].includes(vue)) E.ouverte = null; _rendre(true); }

  /** Appelée à chaque ouverture de l'onglet : stock et commandes sont relus. */
  async function init() {
    if (!_panneau().dataset.pret) { _panneau().dataset.pret = '1'; _attacher(); }
    if (E.serie) await E.serie;
    _rendre();
    await _charger();
    if (E.ouverte) E.ouverte = E.liste.find(c => c.id === E.ouverte.id) || null;
    if (!E.ouverte && ['detail', 'reception'].includes(E.vue)) E.vue = 'accueil';
    if (E.vue !== 'saisie') _rendre();
  }

  /* ── Mail ──────────────────────────────────────────────────────── */

  const _tel = () => window.matchMedia('(pointer:coarse) and (hover:none)').matches;
  const _mailCourant = () => C.mail(E.ouverte || _brouillon(), _nom());

  async function _copier(m) {
    const html = CommandeMail.html(m, ''), texte = CommandeMail.texte(m);
    try {
      if (window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([texte], { type: 'text/plain' }) })]);
      else await navigator.clipboard.writeText(texte);
      return true;
    } catch (e) { console.warn('[Commandes] Copie :', e); return false; }
  }

  const _ouvrirMessagerie = (m, texte) => { window.location.href = CommandeMail.mailto({ a: E.adresse, objet: m.objet, texte }); };

  async function _envoyer() {
    const m = _mailCourant();
    E.erreur = '';
    if (_tel()) {
      const copie = await _copier(m);
      E.envoi = copie ? 'Le mail est copié. Dans votre messagerie, appuyez longuement dans le message puis « Coller ».' : 'La copie n\'a pas marché : le mail s\'ouvre en texte simple.';
      _ouvrirMessagerie(m, copie ? '' : CommandeMail.texte(m));
    } else {
      try {
        const octets = new Uint8Array(await (await fetch(LOGO)).arrayBuffer());
        const logoBase64 = btoa(Array.from(octets, o => String.fromCharCode(o)).join(''));
        const url = URL.createObjectURL(new Blob([CommandeMail.eml({ a: E.adresse, objet: m.objet, corps: CommandeMail.html(m), logoBase64 })], { type: 'message/rfc822' }));
        const a = Object.assign(document.createElement('a'), { href: url, download: `commande-${CalculsStock.dateLocale()}.eml` });
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        E.envoi = 'Le brouillon est téléchargé : ouvrez ce fichier, Outlook l\'affiche prêt à envoyer.';
      } catch (e) { console.error('[Commandes]', e); E.erreur = 'Le mail n\'a pas pu être préparé : vérifiez la connexion.'; }
    }
    _rendre();
  }

  /* ── Saisie ────────────────────────────────────────────────────── */

  function _lireSaisie() {
    const v = id => document.getElementById(`cmd-${id}`)?.value.trim() ?? '', entier = x => Math.round(parseFloat(String(x).replace(/\s/g, '').replace(',', '.')) || 0);
    const nb = entier(v('nb')), f = E.famille;
    if (nb < 1 || nb > 500) return 'Indiquez un nombre entre 1 et 500.';
    if (f === 'tole') {
      const epaisseur = parseFloat(v('epaisseur').replace(',', '.')), format = CalculsToles.lireFormat(v('format'));
      if (!(epaisseur > 0)) return 'Indiquez l\'épaisseur.';
      if (!format) return 'Format non reconnu. Exemple : 1500 x 3000.';
      return { famille: f, type: v('type'), epaisseur, nuance: v('nuance'), format: format.join('×'), nb };
    }
    if (f === 'profil') {
      const longueur = entier(v('longueur')), fiche = Biblio.fiches.find(x => x.serie === v('serie') && x.designation === v('section'));
      if (!fiche) return 'Choisissez une section.';
      if (longueur < 100 || longueur > 30000) return 'Indiquez la longueur en millimètres, par exemple 12000.';
      return { famille: f, section_type: fiche.serie, designation: fiche.designation, nuance: v('nuance'), longueur, poids_ml: fiche.variantes[0].pml || 0, nb };
    }
    if (f === 'conso') {
      const c = E.consommables.find(x => x.id === v('conso'));
      return c ? { famille: f, consommable_id: c.id, designation: c.description, reference: c.reference || '', categorie: c.categorie, nb } : 'Aucun consommable : utilisez « Autre ».';
    }
    return v('designation') ? { famille: f, designation: v('designation'), detail: v('detail'), nb } : 'Indiquez la désignation.';
  }

  function _valider() {
    const l = _lireSaisie();
    if (typeof l === 'string') {
      const p = _panneau().querySelector('.cmd-faute') || Object.assign(document.createElement('p'), { className: 'deb-erreur cmd-faute' });
      p.setAttribute('role', 'alert');
      p.textContent = l;
      return document.getElementById('cmd-saisie').after(p);
    }
    const lignes = _brouillon().lignes;
    if (E.edition === null) _modifier({ lignes: C.ajouter(lignes, l) });
    else { const { cle, origine } = lignes[E.edition]; _modifier({ lignes: lignes.map((x, i) => i === E.edition ? { ...l, ...(cle && { cle, origine }) } : x) }); }
    _aller('cours');
  }

  async function _recevoir() {
    const c = E.ouverte, v = id => document.getElementById(id)?.value ?? '';
    const lignes = c.lignes.map((l, i) => ({ l, nb: Math.round(Number(v(`cmd-r-nb-${i}`).replace(',', '.'))), lieu: v(`cmd-r-lieu-${i}`) }));
    E.erreur = '';
    if (lignes.some(x => !(x.nb >= 0))) E.erreur = 'Un nombre reçu n\'est pas correct.';
    const oubli = lignes.find(({ l, nb, lieu }) => nb && !lieu && ['tole', 'profil'].includes(l.famille) && !l.cle?.startsWith('debit:'));
    if (oubli) E.erreur = `Choisissez où ranger : ${C.decrire(oubli.l).nom}.`;
    // Pas de nouveau rendu ici : il effacerait la saisie
    if (E.erreur) return alert(E.erreur), E.erreur = '';
    const r = await window.SB.rpc('recevoir_commande', { p_id: c.id, p_reception: lignes.map(({ nb, lieu }) => ({ nb, lieu: lieu === '-' ? '' : lieu })) });
    await _charger();
    E.ouverte = E.liste.find(x => x.id === c.id) || r;
    E.vue = 'detail';
    E.info = Auth.hasRight('can_validate') ? 'Commande reçue, le stock est à jour.' : 'Commande reçue. Les barres et tôles attendent la validation d\'un administrateur.';
    _rendre(true);
  }

  /* ── Événements ────────────────────────────────────────────────── */

  const _nombre = (i, nb) => _modifier({ lignes: nb < 1 ? _brouillon().lignes.filter((_, k) => k !== i) : _brouillon().lignes.map((l, k) => k === i ? { ...l, nb: Math.min(500, nb) } : l) });

  function _attacher() {
    const p = _panneau();
    p.addEventListener('submit', e => { e.preventDefault(); _valider(); });
    p.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.nb !== undefined) { _nombre(+t.dataset.nb, parseInt(t.value, 10) || 1); _rendre(); }
      else if (t.id === 'cmd-livraison') _modifier({ livraison: t.value || null });
      else if (t.id === 'cmd-lieu') _modifier({ lieu: t.value });
      else if (t.id === 'cmd-remarque') _modifier({ remarque: t.value });
      else if (t.id === 'cmd-serie') document.getElementById('cmd-section').innerHTML = _sections(t.value).map(x => `<option>${_e(x)}</option>`).join('');
    });
    p.addEventListener('click', async e => {
      const b = e.target.closest('[data-cmd]');
      if (!b || b.disabled) return;
      const i = +b.dataset.i, c = _brouillon();
      try {
        switch (b.dataset.cmd) {
          case 'vue':      return _aller(b.dataset.v);
          case 'ouvrir':   E.ouverte = E.liste.find(x => x.id === b.dataset.id); return _aller('detail');
          case 'prevoir':  _modifier({ lignes: C.ajouter(c.lignes, E.prevoir[i].ligne) }); return E.vue === 'accueil' ? _aller('cours') : _rendre();
          case 'plus':     _nombre(i, c.lignes[i].nb + 1); return _rendre();
          case 'moins':    _nombre(i, c.lignes[i].nb - 1); return _rendre();
          case 'saisir':   E.edition = null; return _aller('saisie');
          case 'editer':   E.edition = i; E.famille = c.lignes[i].famille; return _aller('saisie');
          case 'famille':  E.famille = b.dataset.f; return _rendre();
          case 'valider':  return _valider();
          case 'envoyer':  b.disabled = true; return await _envoyer();
          case 'copier':   b.textContent = await _copier(_mailCourant()) ? 'Copié' : 'Copie impossible'; return;
          case 'texte':    { const m = _mailCourant(); _ouvrirMessagerie(m, CommandeMail.texte(m)); return; }
          case 'pas-envoyee': E.envoi = ''; return _rendre();
          case 'envoyee': {
            if (E.ouverte) return _aller('detail');
            b.disabled = true;
            const avant = { etat: c.etat, demandee_le: null, demandee_par: null };
            if (!await _modifier({ etat: 'demandee', demandee_le: new Date().toISOString(), demandee_par: _nom() })) { if (E.liste.includes(c)) Object.assign(c, avant); return _rendre(); }
            _aller('accueil');
            E.info = 'Commande demandée au service achat.';
            return _rendre();
          }
          case 'refaire': {
            const lignes = E.ouverte.lignes.map(({ cle, origine, ...l }) => l);
            _modifier({ lignes: lignes.reduce(C.ajouter, c.lignes) });
            return _aller('cours');
          }
          case 'supprimer':
            if (!confirm('Supprimer cette commande de la liste ? Le stock n\'est pas modifié.')) return;
            await window.SB.supprimer('commandes', E.ouverte.id);
            E.liste = E.liste.filter(x => x !== E.ouverte);
            return _aller('accueil');
          case 'recevoir': b.disabled = true; await _recevoir(); b.disabled = false; return;
        }
      } catch (err) {
        console.error('[Commandes]', err);
        b.disabled = false;
        alert(`Opération impossible : ${err.message || 'vérifiez la connexion'}`);
      }
    });
  }

  return { init, ajouter, peutCommander };
})();
