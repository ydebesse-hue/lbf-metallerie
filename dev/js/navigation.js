/**
 * Menu commun : quatre entrées, en haut sur ordinateur et en bas sur téléphone,
 * et un menu de profil (administration, mes demandes, contact, déconnexion).
 * À charger juste après <div id="navigation">.
 */
const Navigation = (() => {
  'use strict';

  const ICONES = {
    accueil:  '<path d="M3 11 12 4l9 7M5 10v10h14V10"/>',
    stock:    '<path d="M4 7h16M4 12h16M4 17h16M6 4v16M18 4v16"/>',
    preparer: '<path d="M4 20 15 9M13 4l7 7-3 3-7-7z"/>',
    suivi:    '<path d="M4 20V4M4 20h16M8 16v-5M13 16V8M18 16v-8"/>',
    sortir:   '<path d="M5 12h13M13 6l6 6-6 6"/>',
    profil:   '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>',
  };
  const ENTREES = [
    ['accueil',  'Accueil',  'stock.html'],
    ['stock',    'Stock',    'stock.html#stock'],
    ['preparer', 'Préparer', 'bibliotheque.html'],
    ['suivi',    'Suivi',    'stock.html#suivi'],
  ];
  const CONTACT = 'mailto:yoann-debesse@lebrasfreres.fr?subject=Stock%20M%C3%A9tallerie%20%E2%80%94%20Demande';

  const svg = nom => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[nom]}</svg>`;
  const lien = ([cle, nom, href], icone) =>
    `<a href="${href}" data-nav="${cle}">${icone ? svg(cle) : ''}${nom}${cle === 'accueil' ? '<b class="nav-nb" hidden></b>' : ''}</a>`;

  const sortir = classe => `<a href="stock.html#sortir" data-nav="sortir" class="${classe}">${svg('sortir')}<span>Sortir</span><b class="nav-panier" hidden></b></a>`;

  function _construire() {
    document.getElementById('navigation').outerHTML = `
      <header class="entete">
        <img class="entete-logo" src="../assets/Logo_LBF2.png" alt="Le Bras Frères">
        <div class="entete-titre">Stock <span>Métallerie</span></div>
        <nav class="nav-haut" aria-label="Menu">${ENTREES.map(e => lien(e)).join('')}</nav>
        ${sortir('nav-sortir-haut')}
        <div class="entete-profil">
          <button type="button" aria-expanded="false" aria-controls="entete-menu" aria-label="Mon compte">${svg('profil')}<span></span></button>
          <div id="entete-menu" class="entete-menu" hidden>
            <p><b id="header-user"></b><span id="header-badge" class="badge badge-profil"></span></p>
            <a href="stock.html#admin" data-nav="admin" data-require="can_validate">Administration</a>
            <a href="stock.html#mes-demandes" data-nav="mes-demandes">Mes demandes</a>
            <a href="${CONTACT}">Contacter l'administrateur</a>
            <button type="button" data-deconnexion>Se déconnecter</button>
          </div>
        </div>
      </header>
      <nav class="nav-bas" aria-label="Menu">${ENTREES.slice(0, 2).map(e => lien(e, true)).join('')}${sortir('nav-sortir')}${ENTREES.slice(2).map(e => lien(e, true)).join('')}</nav>`;

    const bouton = document.querySelector('.entete-profil > button');
    const menu = document.getElementById('entete-menu');
    const ouvrir = oui => { menu.hidden = !oui; bouton.setAttribute('aria-expanded', oui); };
    bouton.addEventListener('click', () => ouvrir(menu.hidden));
    document.addEventListener('click', e => {
      if (!e.target.closest('.entete-profil') || e.target.closest('#entete-menu a')) ouvrir(false);
      if (e.target.closest('[data-deconnexion]')) Auth.logout();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !menu.hidden) { ouvrir(false); bouton.focus(); }
    });
  }

  /** Souligne l'entrée courante. */
  function activer(cle) {
    document.querySelectorAll('[data-nav]').forEach(a => {
      if (a.dataset.nav === cle) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    document.querySelector('.entete-profil > button').classList.toggle('actif', cle === 'admin');
  }

  /** Nombre d'éléments à traiter, affiché sur « Accueil ». */
  function compter(n) {
    document.querySelectorAll('.nav-nb').forEach(b => { b.hidden = !n; b.textContent = n; });
  }

  /** Nombre d'articles choisis mais pas encore sortis. */
  function sortie(n) {
    document.querySelectorAll('.nav-panier').forEach(b => { b.hidden = !n; b.textContent = n; });
  }

  /** Visiteur sans compte : stock et outils seulement. */
  async function _selonCompte() {
    await Auth.ready();
    const session = Auth.getSession();
    if (!session) return;
    document.querySelector('.entete-profil > button span').textContent = session.nomComplet || '';
    if (!session.anonyme && !session.droits?.can_edit) document.querySelectorAll('[data-nav=sortir] span').forEach(s => { s.textContent = 'Demander'; });
    if (session.anonyme) document.querySelectorAll('[data-nav=accueil],[data-nav=suivi],[data-nav=sortir],[data-nav=mes-demandes]').forEach(a => { a.hidden = true; });
  }

  _construire();
  document.addEventListener('DOMContentLoaded', _selonCompte);
  return { activer, compter, sortie };
})();
