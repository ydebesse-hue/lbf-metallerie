/**
 * stock.js — Module Stock Métallerie Le Bras Frères
 * Conv. 5 — Formulaires, modales et persistance localStorage
 *
 * SOMMAIRE (Ctrl+G pour aller à la ligne)
 * ─────────────────────────────────────────────────────────
 *   L.  23  CONSTANTES
 *   L. 162  ÉTAT INTERNE
 *   L. 183  INITIALISATION
 *   L. 292  PERSISTANCE LOCALSTORAGE
 *   L. 440  VISIBILITÉ DES COLONNES
 *   L. 476  FILTRAGE
 *   L. 587  TRI
 *   L. 625  RENDU DU TABLEAU
 *   L. 854  HELPERS CALCUL
 *   L. 893  BADGES ET BOUTONS LIGNE
 *   L. 962  PEUPLEMENT DES FILTRES
 *   L.1078  SYNTHÈSE
 *   L.1333  ONGLETS
 *   L.1384  COMPTEUR ET ALERTE
 *   L.1417  ÉVÉNEMENTS PRINCIPAUX
 *   L.1621  INITIALISATION DES MODALES
 *   L.1899  MODALE AJOUT PROFILÉ
 *   L.2422  MODALE AJOUT TÔLE
 *   L.2543  MODALE MODIFICATION
 *   L.2971  MODALE DEMANDE D'ATTRIBUTION
 *   L.3063  MODALE DÉTAIL TÔLE
 *   L.3115  ACTIONS PUBLIQUES
 *   L.3236  VALIDATION ADMIN
 *   L.3596  HISTORIQUE DES BARRES
 *   L.3724  HELPERS MODALES
 *   L.4268  UTILITAIRES INTERNES
 *   L.4309  PLAN DE STOCKAGE
 *   L.4451  SUPPRESSION D'UNE BARRE
 *   L.4522  ZOOM IMAGE FICHE SECTION
 *   L.4579  EXPORT / IMPORT CSV
 *   L.4836  NAVIGATION STOCK ↔ ADMINISTRATION
 *   L.4900  ADMIN STOCKAGE
 *   L.5006  ADMIN CHANTIERS
 *   L.5189  API PUBLIQUE (return)
 * ─────────────────────────────────────────────────────────
 * Dépendance : auth/auth.js doit être chargé avant ce fichier
 *
 * IDs HTML utilisés :
 *  Profilés : p-type, p-desig, p-chantier, p-lieu, p-dispo, p-recherche
 *  Tôles    : t-epaisseur, t-chantier, t-lieu, t-dispo, t-recherche
 *  Communs  : tableau-stock, stock-compteur, stock-notif, stock-alerte-attente
 *             toolbar-profils, toolbar-toles
 *             btn-ajout-profil, btn-ajout-tole, btn-ajout-tole-tab
 *             btn-reset-profils, btn-reset-toles
 *
 */

'use strict';

const Stock = (() => {

  /* ──────────────────────────────────────────────────────────────
     CONSTANTES
     ────────────────────────────────────────────────────────────── */

  /** Clé localStorage pour les modifications locales */

  /** Clé localStorage pour les demandes d'attribution */

  /** Densité acier (kg/dm³) pour calcul poids tôle */
  const DENSITE_ACIER = 7.85;

  /** Lieux de stockage — chargés depuis Supabase, fallback codé en dur */
  const LIEUX_DEFAUT = ['Rack 1', 'Rack 2', 'Rack 3', 'Rack 4', 'Extérieur', 'Autre'];

  /** Classes acier disponibles */
  const CLASSES_ACIER = ['S235', 'S275', 'S355', 'S420', 'S460', 'S690'];

  /** Clé localStorage pour la visibilité des colonnes profilés */
  const CLE_COLS_PROFILS = 'lbf-stock-cols-profils';

  /** Définition des colonnes du tableau profilés */
  const COLS_PROFILS = [
    { key: 'id',          label: 'ID',              tri: 'id',          defaut: true  },
    { key: 'type',        label: 'Type',            tri: 'type',        defaut: true  },
    { key: 'designation', label: 'Désignation',     tri: 'designation', defaut: true  },
    { key: 'longueur',    label: 'Longueur (m)',    tri: 'longueur',    defaut: true  },
    { key: 'poids',       label: 'Poids (kg)',      tri: 'poids',       defaut: true  },
    { key: 'classe',      label: 'Classe',          tri: null,          defaut: true  },
    { key: 'dispo',       label: 'Statut',          tri: 'dispo',       defaut: true  },
    { key: 'date',        label: 'Dernière modif.', tri: 'date',        defaut: true  },
    { key: 'chantier',    label: 'Chantier',        tri: 'chantier',    defaut: true  },
    { key: 'lieu',        label: 'Stockage',        tri: 'lieu',        defaut: true  },
    { key: 'origine',     label: 'Origine',         tri: null,          defaut: false },
    { key: 'ref_cmd',     label: 'Réf. commande',   tri: null,          defaut: false },
    { key: 'fournisseur', label: 'Fournisseur',     tri: null,          defaut: false },
    { key: 'ajoute_par',  label: 'Ajouté par',      tri: null,          defaut: false },
    { key: 'commentaire', label: 'Commentaire',     tri: null,          defaut: false },
  ];

  /** Colonnes visibles en mode "Essentiel" */
  const COLS_ESSENTIELLES = new Set(['id','type','designation','longueur','dispo','chantier','lieu']);

  /** Colonnes éditables inline dans le tableau profilés */
  const COLS_EDITABLES_PROFIL = new Set(['longueur', 'lieu', 'dispo', 'chantier', 'commentaire']);

  /** Clé localStorage pour le mode de vue du tableau profilés */
  const CLE_VUE_PROFILS = 'lbf-stock-vue-profils';

  /** Définition des colonnes du tableau tôles */
  const COLS_TOLES = [
    { key: 'id',         label: 'ID',             tri: 'id',         defaut: true  },
    { key: 'type',       label: 'Type',           tri: 'type',       defaut: true  },
    { key: 'classe',     label: 'Classe acier',   tri: null,         defaut: false },
    { key: 'epaisseur',  label: 'Épaisseur (mm)', tri: 'epaisseur',  defaut: true  },
    { key: 'dimensions', label: 'Dimensions',     tri: 'dimensions', defaut: true  },
    { key: 'surf_unit',  label: 'Surface unit.',  tri: 'surf_unit',  defaut: true  },
    { key: 'quantite',   label: 'Quantité',       tri: 'quantite',   defaut: true  },
    { key: 'surf_tot',   label: 'Surface tot.',   tri: 'surf_tot',   defaut: true  },
    { key: 'poids',      label: 'Poids (kg)',     tri: 'poids',      defaut: false },
    { key: 'lieu',       label: 'Stockage',       tri: 'lieu',       defaut: true  },
    { key: 'date',       label: 'Date ajout',     tri: 'date',       defaut: false },
    { key: 'chantier',   label: 'Chantier',       tri: 'chantier',   defaut: true  },
    { key: 'dispo',      label: 'Statut',         tri: 'dispo',      defaut: true  },
    { key: 'ref_cmd',    label: 'Réf. commande',  tri: null,         defaut: false },
    { key: 'commentaire',label: 'Commentaire',    tri: null,         defaut: false },
  ];

  const COLS_ESSENTIELLES_TOLES = new Set(['id','type','epaisseur','dimensions','surf_unit','quantite','surf_tot','lieu','chantier','dispo']);

  const CLE_VUE_TOLES  = 'lbf-stock-vue-toles';
  const CLE_COLS_TOLES = 'lbf-stock-cols-toles';


  /** Plan provisoire embarqué en data URL — indépendant du serveur de fichiers */
  const PLAN_PROVISOIRE_SRC = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 520" font-family="Tahoma,Geneva,sans-serif">
  <rect width="820" height="520" fill="#f0f0f0"/>
  <rect x="14" y="14" width="792" height="492" fill="white" stroke="#b0b0b0" stroke-width="2.5" stroke-dasharray="10,5" rx="6"/>
  <text x="410" y="44" text-anchor="middle" font-size="12" fill="#999" font-weight="bold" letter-spacing="3">PLAN PROVISOIRE — ATELIER LBF</text>
  <g transform="translate(30,145)">
    <text x="0" y="0" font-size="22" font-weight="bold" fill="#2d5f32">A</text>
    <text x="0" y="18" font-size="11" fill="#2d5f32">allée</text>
    <line x1="26" y1="-9" x2="58" y2="-9" stroke="#2d5f32" stroke-width="2.5"/>
    <polygon points="58,-13 68,-9 58,-5" fill="#2d5f32"/>
  </g>
  <g transform="translate(100,75)">
    <rect width="170" height="150" rx="5" fill="#e8f5ea" stroke="#2d5f32" stroke-width="2.5"/>
    <line x1="10" y1="50" x2="160" y2="50" stroke="#2d5f32" stroke-width="1" stroke-dasharray="4,3" opacity=".5"/>
    <line x1="10" y1="100" x2="160" y2="100" stroke="#2d5f32" stroke-width="1" stroke-dasharray="4,3" opacity=".5"/>
    <rect x="0" y="0" width="22" height="150" rx="3" fill="#2d5f32" fill-opacity=".12"/>
    <text x="11" y="80" text-anchor="middle" font-size="11" font-weight="bold" fill="#2d5f32">A</text>
    <text x="96" y="80" text-anchor="middle" font-size="18" font-weight="bold" fill="#2d5f32">RACK 1</text>
    <text x="158" y="30" text-anchor="end" font-size="10" fill="#888">ét. 1</text>
    <text x="158" y="80" text-anchor="end" font-size="10" fill="#888">ét. 2</text>
    <text x="158" y="130" text-anchor="end" font-size="10" fill="#888">ét. 3</text>
  </g>
  <g transform="translate(320,75)">
    <rect width="170" height="150" rx="5" fill="#e8f5ea" stroke="#2d5f32" stroke-width="2.5"/>
    <line x1="10" y1="50" x2="160" y2="50" stroke="#2d5f32" stroke-width="1" stroke-dasharray="4,3" opacity=".5"/>
    <line x1="10" y1="100" x2="160" y2="100" stroke="#2d5f32" stroke-width="1" stroke-dasharray="4,3" opacity=".5"/>
    <rect x="0" y="0" width="22" height="150" rx="3" fill="#2d5f32" fill-opacity=".12"/>
    <text x="11" y="80" text-anchor="middle" font-size="11" font-weight="bold" fill="#2d5f32">A</text>
    <text x="96" y="80" text-anchor="middle" font-size="18" font-weight="bold" fill="#2d5f32">RACK 2</text>
    <text x="158" y="30" text-anchor="end" font-size="10" fill="#888">ét. 1</text>
    <text x="158" y="80" text-anchor="end" font-size="10" fill="#888">ét. 2</text>
    <text x="158" y="130" text-anchor="end" font-size="10" fill="#888">ét. 3</text>
  </g>
  <g transform="translate(540,75)">
    <rect width="170" height="150" rx="5" fill="#e8f5ea" stroke="#2d5f32" stroke-width="2.5"/>
    <line x1="10" y1="50" x2="160" y2="50" stroke="#2d5f32" stroke-width="1" stroke-dasharray="4,3" opacity=".5"/>
    <line x1="10" y1="100" x2="160" y2="100" stroke="#2d5f32" stroke-width="1" stroke-dasharray="4,3" opacity=".5"/>
    <rect x="0" y="0" width="22" height="150" rx="3" fill="#2d5f32" fill-opacity=".12"/>
    <text x="11" y="80" text-anchor="middle" font-size="11" font-weight="bold" fill="#2d5f32">A</text>
    <text x="96" y="80" text-anchor="middle" font-size="18" font-weight="bold" fill="#2d5f32">RACK 3</text>
    <text x="158" y="30" text-anchor="end" font-size="10" fill="#888">ét. 1</text>
    <text x="158" y="80" text-anchor="end" font-size="10" fill="#888">ét. 2</text>
    <text x="158" y="130" text-anchor="end" font-size="10" fill="#888">ét. 3</text>
  </g>
  <line x1="40" y1="262" x2="780" y2="262" stroke="#ccc" stroke-width="1.5" stroke-dasharray="6,4"/>
  <text x="410" y="277" text-anchor="middle" font-size="10" fill="#bbb" letter-spacing="2">ZONE EXTÉRIEURE</text>
  <g transform="translate(100,292)">
    <rect width="245" height="90" rx="5" fill="#fff3e0" stroke="#e65100" stroke-width="2.5"/>
    <line x1="0" y1="0" x2="30" y2="90" stroke="#e65100" stroke-width=".8" opacity=".2"/>
    <line x1="40" y1="0" x2="70" y2="90" stroke="#e65100" stroke-width=".8" opacity=".2"/>
    <line x1="80" y1="0" x2="110" y2="90" stroke="#e65100" stroke-width=".8" opacity=".2"/>
    <line x1="120" y1="0" x2="150" y2="90" stroke="#e65100" stroke-width=".8" opacity=".2"/>
    <line x1="160" y1="0" x2="190" y2="90" stroke="#e65100" stroke-width=".8" opacity=".2"/>
    <line x1="200" y1="0" x2="230" y2="90" stroke="#e65100" stroke-width=".8" opacity=".2"/>
    <text x="122" y="52" text-anchor="middle" font-size="20" font-weight="bold" fill="#e65100">EXT 1</text>
  </g>
  <g transform="translate(400,292)">
    <rect width="245" height="90" rx="5" fill="#fff3e0" stroke="#e65100" stroke-width="2.5"/>
    <line x1="0" y1="0" x2="30" y2="90" stroke="#e65100" stroke-width=".8" opacity=".2"/>
    <line x1="40" y1="0" x2="70" y2="90" stroke="#e65100" stroke-width=".8" opacity=".2"/>
    <line x1="80" y1="0" x2="110" y2="90" stroke="#e65100" stroke-width=".8" opacity=".2"/>
    <line x1="120" y1="0" x2="150" y2="90" stroke="#e65100" stroke-width=".8" opacity=".2"/>
    <line x1="160" y1="0" x2="190" y2="90" stroke="#e65100" stroke-width=".8" opacity=".2"/>
    <line x1="200" y1="0" x2="230" y2="90" stroke="#e65100" stroke-width=".8" opacity=".2"/>
    <text x="122" y="52" text-anchor="middle" font-size="20" font-weight="bold" fill="#e65100">EXT 2</text>
  </g>
  <g transform="translate(40,425)">
    <rect width="14" height="14" rx="2" fill="#e8f5ea" stroke="#2d5f32" stroke-width="1.5"/>
    <text x="20" y="11" font-size="11" fill="#555">Rack (stockage intérieur)</text>
    <rect x="200" width="14" height="14" rx="2" fill="#fff3e0" stroke="#e65100" stroke-width="1.5"/>
    <text x="220" y="11" font-size="11" fill="#555">Zone extérieure</text>
  </g>
  <text x="410" y="500" text-anchor="middle" font-size="10" fill="#bbb" font-style="italic">Plan provisoire — remplacer par le plan réel dans Administration › Stockage</text>
</svg>`);


  /* ──────────────────────────────────────────────────────────────
     ÉTAT INTERNE
     ────────────────────────────────────────────────────────────── */

  // Colonnes lisibles sans compte : tout sauf les adresses des opérateurs (droits identiques en base)
  const _COLS_VISITEUR = 'id,categorie,longueur_mm,largeur_mm,epaisseur_mm,quantite,poids_unitaire_kg,poids_total_kg,' +
    'type_tole,is_chute,seuil_surface_m2,seuil_min,classe_acier,ref_commande,fournisseur,chantier_origine,' +
    'chantier_affectation,lieu_stockage,disponibilite,statut,motif_refus,commentaire,code_barre,date_ajout,date_validation,date_modif';
  const COLONNES_VISITEUR = {
    stock:       _COLS_VISITEUR + ',section_type,designation,longueur_m,poids_ml,poids_barre_kg',
    stock_toles: _COLS_VISITEUR,
  };

  let _data      = null;        // { barres, compteur }
  let _sections  = null;        // données de sections.json (pour les modales)
  let _sectionActive = 'stock';  // 'stock' | 'admin'
  let _ongletAdmin   = 'stockage';
  let _onglet        = 'accueil';
  let _estVisiteurAnonyme = false; // visiteur "Consulter sans connexion" — accès très restreint
  let _synTab          = 'profils';
  let _synProfilsTous  = false;
  let _synTolesTous    = false;
  let _synSortiesDebut = null;   // 'YYYY-MM-DD' — borne basse période sorties tôles
  let _synSortiesFin   = null;   // 'YYYY-MM-DD' — borne haute (incluse)
  let _synSortiesCache = null;   // Array|null — lignes historique SORTIE chargées pour la période
  let _synSortiesChargement = false;
  let _bilanChantier   = '';
  let _bilanSort       = { col: 'chantier', dir: 'asc' };
  let _bilanFiltreSet  = new Set(); // empty = tous visibles
  let _bilanNiveau     = 'desig'; // 'type' | 'desig' | 'barre'
  let _archivesTab    = 'profils';  // sous-onglet de l'onglet Archivées
  let _selectionIds   = new Set();  // IDs sélectionnés pour actions groupées
  let _recentsVuLe    = (() => {    // timestamp de dernière consultation des Récents
    try { return parseInt(localStorage.getItem('lbf_recents_vu_le') || '0', 10); } catch { return 0; }
  })();
  let _racks     = [];  // { id, nom, nb_allees, nb_etages } depuis Supabase
  let _debits    = [];  // débits de barres (id, nom, chantier, etat, dates), pour le rappel des réservations
  let _lieux     = [...LIEUX_DEFAUT]; // calculés depuis _racks
  let _chantiers    = [];  // { id, nom, numero_affaire, ville } depuis Supabase
  let _fournisseurs = [];  // { id, nom } depuis Supabase
  let _consommables    = [];  // { id, categorie, reference, description, qte, seuil_alerte } depuis Supabase
  let _consoFiltreCat  = '';  // catégorie active du filtre ('' = toutes)
  let _consoRecherche  = '';
  let _tri       = { col: null, ordre: 'asc' };
  let _selection = null;        // élément sélectionné (partagé avec les modales)
  let _demandes  = [];          // demandes en_attente chargées depuis Supabase (Conv. 6)
  let _demandesToutes = [];     // dernier snapshot complet (toutes statuts confondus), pour Mes notifications
  let _demandCompteur = 0;      // compteur max des IDs DEM-XXXX connus (Supabase + localStorage)
  let _planImg   = null;        // image plan (base64), chargée au démarrage depuis Supabase
  let _planPos   = {};          // positions racks sur le plan {rackId:{x,y}}, chargées au démarrage
  let _filtreZone = null;        // { nom, allee } — zone ouverte par QR code
  let _filtreEnAttente = false; // true quand l'admin clique l'alerte pour voir les en_attente
  const _filtresP = { type: new Set(), desig: new Set(), chantier: new Set(), lieu: new Set(), dispo: new Set(), classe: new Set(), origine: new Set(), fournisseur: new Set() };
  const _filtresT = { type: new Set(), classe: new Set(), epaisseur: new Set(), chantier: new Set(), lieu: new Set(), dispo: new Set() };
  let _filtreActif = null; // { fid, btn } — panneau filtre multi-valeurs actuellement ouvert
  let _seuils = {};             // { [epaisseur_mm]: seuil_m2 } — persistés dans Supabase config

  const _SEUILS_CONFIG_KEY   = 'lbf_seuils_toles';
  const _SEUILS_STORAGE_KEY  = 'lbf_seuils_toles'; // clé localStorage (fallback offline)

  async function _chargerSeuils() {
    try {
      const raw = await window.SB.lireConfig(_SEUILS_CONFIG_KEY);
      _seuils = raw ? JSON.parse(raw) : {};
      // Mettre à jour le localStorage pour usage hors ligne
      try { localStorage.setItem(_SEUILS_STORAGE_KEY, raw || '{}'); } catch { /* rien */ }
    } catch {
      // Supabase indisponible — fallback localStorage
      try {
        const raw = localStorage.getItem(_SEUILS_STORAGE_KEY);
        _seuils = raw ? JSON.parse(raw) : {};
      } catch { _seuils = {}; }
    }
  }

  async function _sauvegarderSeuil(ep, valeur) {
    const v = parseFloat(valeur);
    if (isNaN(v) || v <= 0) {
      delete _seuils[ep];
    } else {
      _seuils[ep] = v;
    }
    const json = JSON.stringify(_seuils);
    // Persister dans Supabase et localStorage en parallèle
    try { await window.SB.sauvegarderConfig(_SEUILS_CONFIG_KEY, json); } catch { /* hors ligne */ }
    try { localStorage.setItem(_SEUILS_STORAGE_KEY, json); } catch { /* rien */ }
  }


  /* ──────────────────────────────────────────────────────────────
     INITIALISATION
     ────────────────────────────────────────────────────────────── */

  /**
   * Visiteur "Consulter sans connexion" : accès volontairement réduit à
   * Profilés + Tôles (pas de Synthèse, Plan stock ni Consommables — Archivées
   * est déjà masqué via data-require="can_validate"). La bannière "Mes
   * demandes" est aussi masquée : l'identifiant "visiteur" est partagé par
   * tous les anonymes, donc la fonction de demande d'attribution n'a pas de
   * sens sans identification individuelle.
   */
  function _restreindreVisiteurAnonyme() {
    const session = Auth.getSession();
    _estVisiteurAnonyme = session?.anonyme === true;
    if (!_estVisiteurAnonyme) return;

    document.querySelector('.sous-onglet[data-onglet="plan"]')?.style.setProperty('display', 'none');
    document.getElementById('stock-alerte-mes-demandes')?.style.setProperty('display', 'none');
  }

  /**
   * Point d'entrée — appelé au DOMContentLoaded
   */
  async function init() {
    await Auth.ready();
    _memoriserScan();
    Auth.requireAuth();
    Auth.afficherInfosSession('#header-user', '#header-badge');
    Auth.appliquerDroitsDOM();
    _restreindreVisiteurAnonyme();
    await _chargerSeuils();

    try {
      // Chargement stock depuis Supabase
      const [profils, toles] = await Promise.all(['stock', 'stock_toles'].map(t =>
        window.SB.lire(t, _estVisiteurAnonyme ? { colonnes: COLONNES_VISITEUR[t] } : {})));
      const barres = [...profils, ...toles];

      // Calculer le compteur depuis les IDs existants
      const nums = barres.map(b => parseInt((b.id||'').replace(/[^0-9]/g,''),10)).filter(n=>!isNaN(n));
      const compteur = nums.length ? Math.max(...nums) : 0;
      _data = { barres, compteur };

      // Charger les sections — sections.json toujours en base, Supabase complète
      let sectionsJson = null;
      try {
        const repSec = await fetch('../data/sections.json');
        if (repSec.ok) sectionsJson = await repSec.json();
      } catch(e2) { /* ignoré */ }

      try {
        const rows = await window.SB.lire('sections', { order: 'sort_order' });
        _sections = _sectionsFromRows(rows);
        // Ajouter les familles absentes de Supabase depuis sections.json
        if (sectionsJson) {
          sectionsJson.standard.forEach(famJson => {
            if (!_sections.standard.find(f => f.famille === famJson.famille)) {
              _sections.standard.push(famJson);
            }
          });
        }
      } catch(e) {
        _sections = sectionsJson || { standard: [], custom: [] };
      }

      // Charger les demandes depuis Supabase (toutes, pour calculer le compteur max)
      try {
        const demandes = await window.SB.lire('demandes');
        const nums = demandes.map(d => parseInt((d.id||'').replace(/[^0-9]/g,''), 10)).filter(n => !isNaN(n));
        _demandCompteur = nums.length ? Math.max(...nums) : 0;
        _demandesToutes = demandes;
        _demandes = demandes.filter(d => d.statut === 'en_attente');
      } catch(e) {
        console.warn('[Stock] Demandes inaccessibles :', e);
      }

      // Charger les référentiels administrables
      try {
        const rows = await window.SB.lire('racks', { order: 'created_at' });
        _racks = rows.filter(r => r.actif);
        if (_racks.length) _lieux = _majLieux();
      } catch(e) { /* garde LIEUX_DEFAUT */ }
      try {
        const rows = await window.SB.lire('chantiers', { order: 'nom' });
        _chantiers = rows.filter(c => c.actif);
      } catch(e) {}
      try {
        const rows = await window.SB.lire('fournisseurs', { order: 'nom' });
        _fournisseurs = rows.filter(f => f.actif);
      } catch(e) {}
      try {
        _consommables = await window.SB.lire('consommables', { order: 'description' });
      } catch(e) { _consommables = []; }
      try {
        _consoMouvements = await window.SB.lire('consommables_mouvements', { order: 'date_mouvement' });
      } catch(e) { _consoMouvements = []; }

      try {
        _debits = Auth.hasRight('can_edit') ? await window.SB.lire('debits', { colonnes: 'id,nom,chantier,etat,reserve_le,rappel_le' }) : [];
      } catch(e) { _debits = []; }

      // Charger les données du plan (positions + image) depuis Supabase
      await _chargerDonnesPlan();

    } catch (err) {
      _erreurChargement(err.message);
      return;
    }

    _peuplerFiltres();
    _filtrer();
    _majAlerteAttente();
    _majBannieresDemandes();
    _majDatalistChantiers();
    _attacherEvenements();
    _initialiserModales();
    _initStickyTop();

    const demande = window.location.hash.slice(1);
    if (demande) history.replaceState(null, '', window.location.pathname + window.location.search);
    _naviguer(demande || 'accueil');
    _ouvrirZoneScannee();
    _ouvrirProfilDemande();

    // Rafraîchissement automatique (demandes + ajouts en attente) pour les admins
    if (Auth.hasRight('can_validate')) {
      setInterval(async () => {
        try {
          const [demandes, profils, toles] = await Promise.all([
            window.SB.lire('demandes'),
            window.SB.lire('stock'),
            window.SB.lire('stock_toles'),
          ]);
          const barres = [...profils, ...toles];
          const nouvellesDemandes = demandes.filter(d => d.statut === 'en_attente');
          const avantDemandes = _demandes.length;
          const avantAjouts   = (_data?.barres || []).filter(b => b.statut === 'en_attente').length;
          const nouveauxAjouts = barres.filter(b => b.statut === 'en_attente').length;

          _demandesToutes = demandes;
          _demandes = nouvellesDemandes;
          if (_data) _data.barres = barres;

          if (nouvellesDemandes.length !== avantDemandes || nouveauxAjouts !== avantAjouts) {
            _filtrer();
            _majAlerteAttente();
            _majBannieresDemandes();
          }
        } catch(e) {}
      }, 10000);
    }
  }


  /* ──────────────────────────────────────────────────────────────
     PERSISTANCE LOCALSTORAGE
     ────────────────────────────────────────────────────────────── */

  /**
   * Génère un nouvel ID pour un profilé (PXXXX)
   * @returns {string}
   */
  function _genererIdBarre() {
    return CalculsStock.prochainsIds('P', _data.barres.map(b => b.id), 1)[0];
  }

  /**
   * Table Supabase réelle pour un élément ou un ID — les profilés restent
   * dans `stock`, les tôles vivent dans `stock_toles` (tables séparées,
   * schémas distincts). Se base sur la catégorie si connue, sinon sur le
   * préfixe de l'ID ("T" = tôle).
   */
  function _tableStock(elementOuId) {
    if (elementOuId && typeof elementOuId === 'object') {
      return elementOuId.categorie === 'tole' ? 'stock_toles' : 'stock';
    }
    return typeof elementOuId === 'string' && elementOuId.startsWith('T') ? 'stock_toles' : 'stock';
  }

  /** Prévient l'utilisateur qu'une écriture a échoué, puis interrompt l'opération en cours. */
  function _echecEnregistrement(e) {
    console.error('[Stock] Enregistrement refusé :', e);
    const reseau = !navigator.onLine || /fetch|network|load failed/i.test(e.message);
    _notif(reseau
      ? 'Non enregistré — connexion interrompue, réessayez'
      : `Non enregistré — ${e.message.replace(/^Erreur [^:]*: /, '')}`, 'erreur');
    throw e;
  }

  /** Reporte en mémoire des lignes renvoyées par la base. */
  function _integrerLignes(lignes) {
    lignes.forEach(l => {
      const idx = _data.barres.findIndex(b => b.id === l.id);
      if (idx !== -1) _data.barres[idx] = l; else _data.barres.push(l);
    });
  }

  /**
   * Enregistre un élément existant. Lève une erreur (déjà affichée) si la base refuse :
   * rien n'est alors modifié à l'écran.
   */
  async function _persisterElement(element) {
    try {
      await window.SB.upsert(_tableStock(element), element);
    } catch(e) { _echecEnregistrement(e); }
    _integrerLignes([element]);
  }

  /**
   * Crée des éléments en une seule écriture (tout ou rien) et leur attribue un numéro.
   * Si un autre utilisateur a pris le numéro entre-temps, relit la base et recommence.
   * @returns {Promise<Array>} éléments créés, dans l'ordre
   */
  async function _creerElements(elements) {
    const table   = _tableStock(elements[0]);
    const prefixe = table === 'stock_toles' ? 'T' : 'P';
    let ids = _data.barres.map(b => b.id);
    for (let essai = 1; ; essai++) {
      const nouveaux = CalculsStock.prochainsIds(prefixe, ids, elements.length);
      const lignes   = elements.map((el, i) => ({ ...el, id: nouveaux[i] }));
      try {
        await window.SB.insererPlusieurs(table, lignes);
        _integrerLignes(lignes);
        return lignes;
      } catch(e) {
        if (e.code !== '23505' || essai === 5) _echecEnregistrement(e);
        ids = (await window.SB.lire(table).catch(_echecEnregistrement)).map(b => b.id);
      }
    }
  }

  /** Exécute une opération de stock côté base (tout ou rien) et reporte le résultat en mémoire. */
  async function _operationStock(fonction, params) {
    try {
      _integrerLignes(await window.SB.rpc(fonction, params));
    } catch(e) { _echecEnregistrement(e); }
  }

  /* ──────────────────────────────────────────────────────────────
     VISIBILITÉ DES COLONNES
     ────────────────────────────────────────────────────────────── */

  function _getModeVue() {
    try { return localStorage.getItem(CLE_VUE_PROFILS) || 'essentiel'; } catch(e) { return 'essentiel'; }
  }

  function _setModeVue(mode) {
    try { localStorage.setItem(CLE_VUE_PROFILS, mode); } catch(e) {}
  }

  function _getModeVueToles() {
    try { return localStorage.getItem(CLE_VUE_TOLES) || 'essentiel'; } catch(e) { return 'essentiel'; }
  }
  function _setModeVueToles(mode) {
    try { localStorage.setItem(CLE_VUE_TOLES, mode); } catch(e) {}
  }
  function _chargerColsVisToles() {
    const mode = _getModeVueToles();
    const vis = {};
    if (mode === 'essentiel') {
      COLS_TOLES.forEach(c => { vis[c.key] = COLS_ESSENTIELLES_TOLES.has(c.key); });
    } else if (mode === 'complet') {
      COLS_TOLES.forEach(c => { vis[c.key] = true; });
    } else {
      try {
        const raw = localStorage.getItem(CLE_COLS_TOLES);
        const saved = raw ? JSON.parse(raw) : {};
        COLS_TOLES.forEach(c => { vis[c.key] = c.key in saved ? saved[c.key] : c.defaut; });
      } catch(e) {
        COLS_TOLES.forEach(c => { vis[c.key] = c.defaut; });
      }
    }
    return vis;
  }
  function _sauverColsVisToles(vis) {
    try { localStorage.setItem(CLE_COLS_TOLES, JSON.stringify(vis)); } catch(e) {}
  }

  function _chargerColsVis() {
    const mode = _getModeVue();
    const vis = {};
    if (mode === 'essentiel') {
      COLS_PROFILS.forEach(c => { vis[c.key] = COLS_ESSENTIELLES.has(c.key); });
    } else if (mode === 'complet') {
      COLS_PROFILS.forEach(c => { vis[c.key] = true; });
    } else {
      // personnalise
      try {
        const raw = localStorage.getItem(CLE_COLS_PROFILS);
        const saved = raw ? JSON.parse(raw) : {};
        COLS_PROFILS.forEach(c => { vis[c.key] = c.key in saved ? saved[c.key] : c.defaut; });
      } catch(e) {
        COLS_PROFILS.forEach(c => { vis[c.key] = c.defaut; });
      }
    }
    return vis;
  }

  function _sauverColsVis(vis) {
    try { localStorage.setItem(CLE_COLS_PROFILS, JSON.stringify(vis)); } catch(e) {}
  }

  /* ──────────────────────────────────────────────────────────────
     FILTRAGE
     ────────────────────────────────────────────────────────────── */

  function _filtrer() {
    if (!_data) return;
    if (_onglet === 'accueil')  { _rendreAccueil(); return; }
    if (_onglet === 'synthese') { _rendreSynthese(); return; }
    if (_onglet === 'consommables' || _onglet === 'plan') { _majBarreTel(); return; }

    // Récupérer le profil courant pour masquer les éléments refusés
    const session = window.Auth ? window.Auth.getSession() : null;
    const profil  = session ? session.profil : 'consultation';
    const voirRefus = (profil === 'administration');

    let source;
    if (_onglet === 'archivees') {
      const cat = _archivesTab === 'profils' ? 'profil' : 'tole';
      source = _data.barres.filter(b => b.statut === 'archivee' && b.categorie === cat);
    } else {
      // Onglets actifs : exclure les archivées et masquer les refusés selon le profil
      source = _data.barres.filter(b => {
        if (b.statut === 'archivee') return false;
        if (!voirRefus && b.statut === 'refuse') return false;
        if (_filtreZone && !CalculsStock.dansZone(b.lieu_stockage, _filtreZone.nom, _filtreZone.allee)) return false;
        return _onglet === 'profils' ? b.categorie === 'profil' : b.categorie === 'tole';
      });
    }
    _majBandeauZone();

    let resultats;
    if (_onglet === 'profils') {
      resultats = _filtrerProfils(source);
    } else if (_onglet === 'toles') {
      resultats = _filtrerToles(source);
    } else {
      resultats = _filtrerArchivees(source);
    }

    if (_tri.col) {
      resultats = _trier(resultats);
    } else if (_filtreZone && _onglet !== 'archivees') {
      const nom = b => `${b.section_type || ''} ${b.designation || ''}`;
      resultats = [...resultats].sort((a, b) => CalculsStock.comparerEmplacements(a.lieu_stockage, b.lieu_stockage)
        || nom(a).localeCompare(nom(b), 'fr', { numeric: true }) || (a.epaisseur_mm || 0) - (b.epaisseur_mm || 0));
    } else if (_onglet === 'toles') {
      // Tri par défaut : épaisseur croissante puis type
      resultats = [...resultats].sort((a, b) => {
        const ep = (a.epaisseur_mm || 0) - (b.epaisseur_mm || 0);
        if (ep !== 0) return ep;
        return (a.type_tole || '').localeCompare(b.type_tole || '', 'fr');
      });
    }

    _rendrTableau(resultats);
    _majBarreTel();
    _majCompteur(resultats.length, source.length);
    _majAlerteSeuil();

    if (_onglet === 'archivees') _peuplerDesignationsArchivees(_val('a-type'));
  }

  /* ── Zone ouverte par QR code (stock.html?zone=<id>&allee=C) ─────── */

  /** Garde la zone scannée pendant un éventuel passage par la page de connexion. */
  function _memoriserScan() {
    const p = new URLSearchParams(window.location.search);
    if (!p.get('zone')) return;
    try { sessionStorage.setItem('lbf_zone_scannee', JSON.stringify({ id: p.get('zone'), allee: p.get('allee') || '' })); } catch {}
  }

  function _ouvrirZoneScannee() {
    let scan = null;
    try {
      scan = JSON.parse(sessionStorage.getItem('lbf_zone_scannee'));
      sessionStorage.removeItem('lbf_zone_scannee');
    } catch {}
    if (!scan) return;
    const zone = _racks.find(r => r.id === scan.id);
    if (!zone) return _notif('Cette zone de stockage n\'existe plus — étiquette à remplacer', 'alerte');
    _ouvrirZone(zone, scan.allee);
  }

  /** Lien depuis la bibliothèque : ?type=IPE&desig=160 (plusieurs désignations possibles). */
  /* ── Menu commun (js/navigation.js) ──────────────────────────────── */

  const _entree = onglet => ({ accueil: 'accueil', synthese: 'suivi' })[onglet] || 'stock';

  function _naviguer(entree) {
    if (entree === 'admin' && Auth.hasRight('can_validate')) return _activerSectionAdmin();
    _activerSectionStock();
    if (_estVisiteurAnonyme || entree === 'stock') return _basculerOnglet(_ongletStock);
    _basculerOnglet(entree === 'suivi' ? 'synthese' : 'accueil');
    if (entree === 'mes-demandes') _ouvrirMesDemandes();
  }

  function _attacherMenu() {
    document.addEventListener('click', e => {
      const a = e.target.closest('[data-nav]');
      if (!a || a.dataset.nav === 'preparer' || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      _naviguer(a.dataset.nav);
    });

    const plus = document.querySelector('.plus-bouton');
    const menu = document.getElementById('plus-menu');
    document.addEventListener('click', e => {
      const ouvrir = e.target.closest('.plus-bouton') && !menu.classList.contains('ouvert');
      menu.classList.toggle('ouvert', !!ouvrir);
      plus.setAttribute('aria-expanded', !!ouvrir);
    });
    menu.querySelectorAll('[data-relais]').forEach(b => b.addEventListener('click', () =>
      document.getElementById(`btn-${b.dataset.relais}-${_onglet}`)?.click()));

    document.querySelector('[data-filtrer]').addEventListener('click', () => { _filtresOuverts = !_filtresOuverts; _rafraichirStock(); });
    _attacherBarreTel();
    _telephone.addEventListener('change', () => { if (_TYPES_ONGLET[_onglet]) _rafraichirStock(); });
  }

  /* ── Stock en fiches sur téléphone ───────────────────────────────── */

  const _telephone = window.matchMedia('(max-width: 768px)');
  let _filtresOuverts = false;
  let _ongletStock = 'profils';   // dernier onglet ouvert dans « Stock »

  const _FILTRES_FICHES = {
    profils: [['type', 'Type'], ['desig', 'Désignation'], ['classe', 'Nuance'], ['lieu', 'Emplacement'], ['chantier', 'Chantier'], ['dispo', 'Statut']],
    toles:   [['type', 'Type'], ['epaisseur', 'Épaisseur'], ['classe', 'Nuance'], ['lieu', 'Emplacement'], ['chantier', 'Chantier d\'origine'], ['dispo', 'Statut']],
  };
  const _TRIS_FICHES = {
    profils: [['designation', 'Désignation'], ['longueur', 'Longueur'], ['lieu', 'Emplacement'], ['date', 'Date']],
    toles:   [['epaisseur', 'Épaisseur'], ['dimensions', 'Dimensions'], ['quantite', 'Quantité'], ['lieu', 'Emplacement'], ['date', 'Date']],
  };

  const _filtresOnglet = () => _onglet === 'profils' ? _filtresP : _filtresT;

  function _htmlFiltresFiches() {
    const prefixe = _onglet === 'profils' ? 'p' : 't';
    const boutons = _FILTRES_FICHES[_onglet].map(([cle, nom]) => {
      const choix = _filtresOnglet()[cle];
      const libelles = choix.size ? _optionsFiltre(`${prefixe}-${cle}`).filter(o => choix.has(o.value)).map(o => o.label) : [];
      return `<div>${nom}<button type="button" class="th-filtre-btn${choix.size ? ' th-filtre-actif' : ''}" data-filtre="${prefixe}-${cle}" aria-label="${nom}">${choix.size ? _e(libelles.join(', ')) : 'Tous'}</button></div>`;
    }).join('');
    const tris = _TRIS_FICHES[_onglet].flatMap(([col, nom]) => [['asc', '↑'], ['desc', '↓']].map(([ordre, fl]) =>
      `<option value="${col}|${ordre}"${_tri.col === col && _tri.ordre === ordre ? ' selected' : ''}>${nom} ${fl}</option>`)).join('');
    return `<div class="fiches-filtres">${boutons}
      <label style="grid-column:1/-1">Trier par<select data-tri-fiches><option value="">Ordre habituel</option>${tris}</select></label>
      <button type="button" data-effacer-filtres>Effacer les filtres</button></div>`;
  }

  const _TYPES_ONGLET = { profils: 'profil', toles: 'tole', consommables: 'consommable' };
  const _champTexte = () => document.getElementById({ profils: 'p-recherche', toles: 't-recherche', consommables: 'conso-recherche' }[_onglet]);
  const _texteStock = () => (_champTexte()?.value || '').trim();

  /** Barre de recherche et filtres rapides du stock sur téléphone. */
  function _majBarreTel() {
    const type = _TYPES_ONGLET[_onglet];
    document.getElementById('stock-tel').hidden = !type;
    if (!type) return;
    const f = _filtresOnglet(), conso = type === 'consommable';
    const familles = conso ? new Set([_consoFiltreCat].filter(Boolean)) : type === 'profil' ? f.type : f.epaisseur;
    const precis = conso ? new Set() : type === 'profil' ? f.desig : f.type;
    const libelle = familles.size !== 1 ? '' : [...familles].map(x => type === 'tole' ? `${x} mm` : x)
      + (precis.size === 1 ? ` ${[...precis].map(x => type === 'tole' ? _LABEL_TYPE_TOLE[x] || x : x)}` : '');
    const champ = document.getElementById('stock-recherche');
    const valeur = _champTexte().value || libelle;
    if (champ.value !== valeur) champ.value = valeur;
    champ.placeholder = _CATEGORIES_ACCUEIL[type].exemple;
    document.getElementById('stock-vider').hidden = !valeur;

    const puce = (action, id, nom, actif) => `<button type="button" data-puce="${action}" data-id="${_e(id)}" aria-pressed="${actif}">${_e(nom)}</button>`;
    const autres = conso ? 0 : Object.entries(f).filter(([cle, set]) => set.size && set !== familles && set !== precis
      && !(cle === 'dispo' && set.size === 1 && set.has('disponible'))).length;
    const z = document.getElementById('stock-puces'), x = z.scrollLeft;
    z.innerHTML = (_filtreEnAttente ? puce('attente', '', 'À valider ✕', true) : '')
      + (autres || _filtresOuverts ? puce('filtres', '', autres ? `Filtres (${autres})` : 'Filtres', true) : '')
      + (conso ? '' : puce('dispo', '', 'Disponible', f.dispo.size === 1 && f.dispo.has('disponible')))
      + _famillesAccueil(type).map(([cle, nom]) => puce('famille', cle, nom, familles.has(cle))).join('');
    z.scrollLeft = x;
    const ajout = document.getElementById('stock-ajouter');
    ajout.setAttribute('aria-label', { profil: 'Ajouter un profilé', tole: 'Ajouter une tôle', consommable: 'Enregistrer une commande de consommables' }[type]);
  }

  /** Remplace le texte et la famille cherchés, puis réaffiche la liste. */
  function _chercherStock(texte) {
    const champ = _champTexte();
    if (_onglet === 'consommables') { _consoFiltreCat = ''; _consoRecherche = texte; }
    else if (_onglet === 'profils') { _filtresP.type.clear(); _filtresP.desig.clear(); }
    else { _filtresT.epaisseur.clear(); _filtresT.type.clear(); }
    champ.value = texte;
    _rafraichirStock();
  }

  function _rafraichirStock() {
    if (_onglet === 'consommables') _rendreConsommables(); else _filtrer();
    document.querySelector('.zone-tableau').scrollTop = 0;
  }

  function _attacherBarreTel() {
    const barre = document.getElementById('stock-tel'), champ = document.getElementById('stock-recherche');
    const guide = ouvert => {
      if (_guideOuvert === ouvert || _onglet === 'accueil') return;
      _guideOuvert = ouvert;
      _categorieAccueil = _familleAccueil = '';
      _rendreCategories(null);
    };
    ['focus', 'click'].forEach(ev => champ.addEventListener(ev, () => { if (!_texteStock()) guide(true); }));
    champ.addEventListener('input', () => { _chercherStock(champ.value); _guideOuvert = !champ.value.trim(); _rendreCategories(null); });
    champ.addEventListener('keydown', e => { if (e.key === 'Enter') champ.blur(); });
    barre.addEventListener('keydown', e => { if (e.key === 'Escape') guide(false); });
    document.addEventListener('click', e => {
      if (!e.composedPath().some(el => ['stock-recherche', 'stock-guide'].includes(el.id))) guide(false);
    });
    barre.addEventListener('click', e => {
      const choix = e.target.closest('[data-accueil]'), puce = e.target.closest('[data-puce]');
      if (choix) {
        const { accueil, id } = choix.dataset;
        if (accueil === 'categorie') return _choisirCategorie(id);
        if (accueil === 'retour-famille') { _familleAccueil = ''; return _rendreGuide(); }
        accueil === 'famille' ? _choisirFamille(id) : _choisirFamille(_familleAccueil, id);
        return _rendreCategories(null);
      }
      if (e.target.closest('#stock-vider')) return _chercherStock('');
      if (e.target.closest('#stock-ajouter'))
        return document.getElementById({ profils: 'btn-ajout-profil', toles: 'btn-ajout-tole-tab', consommables: 'btn-commande-consommables' }[_onglet]).click();
      if (!puce) return;
      const f = _filtresOnglet(), id = puce.dataset.id;
      switch (puce.dataset.puce) {
        case 'attente': return window._clearFiltreAttente();
        case 'filtres': _filtresOuverts = !_filtresOuverts; break;
        case 'dispo': {
          const actif = f.dispo.size === 1 && f.dispo.has('disponible');
          f.dispo.clear();
          if (!actif) f.dispo.add('disponible');
          break;
        }
        case 'famille': {
          const actif = puce.getAttribute('aria-pressed') === 'true';
          _chercherStock('');
          if (!actif) {
            if (_onglet === 'consommables') _consoFiltreCat = id;
            else (_onglet === 'profils' ? _filtresP.type : _filtresT.epaisseur).add(id);
          }
        }
      }
      _rafraichirStock();
    });
  }

  /* Groupes par section : repliés par défaut, dépliés pendant une recherche précise. */
  let _groupesBascules = new Set();
  let _groupesDeplies = false;

  const _nomGroupe = b => b.categorie === 'profil' ? _libelleElement(b) : `${b.epaisseur_mm} mm ${_LABEL_TYPE_TOLE[b.type_tole] || b.type_tole || ''}`.trim();
  const _fr = (v, dec = 1) => v.toLocaleString('fr-FR', { maximumFractionDigits: dec });

  /** Date du dernier changement dans tout l'onglet (entrée, modification, sortie), même si la liste est filtrée. */
  function _derniereMaj() {
    const type = _TYPES_ONGLET[_onglet];
    const dates = type === 'consommable'
      ? [..._consommables.flatMap(c => [c.updated_at, c.created_at]), ..._consoMouvements.map(m => m.created_at)]
      : _data.barres.filter(b => b.categorie === type).flatMap(b => [b.date_modif, b.date_validation, b.date_ajout]);
    const t = Math.max(0, ...dates.map(d => Date.parse(d) || 0));
    return t ? ` · màj le ${_fmtDate(new Date(t).toISOString())}` : '';
  }

  /** Nombre et métrage (ou surface) d'un ensemble de barres ou de tôles. */
  function _totaux(l) {
    const tole = l[0].categorie === 'tole';
    const nb = tole ? l.reduce((a, b) => a + (b.quantite || 0), 0) : l.length;
    return [`${nb} ${tole ? 'tôle' : 'barre'}${nb > 1 ? 's' : ''}`,
      tole ? `${_fr(l.reduce((a, b) => a + _surfaceTole(b) * (b.quantite || 0), 0))} m²` : `${_fr(l.reduce((a, b) => a + (b.longueur_m || 0), 0))} m`];
  }

  function _ligneGroupe(b) {
    const profil = b.categorie === 'profil';
    const etat = { ajout_en_attente: 'Ajout à valider', attribution_demandee: 'Demandée',
      affecte: _labelChantier(b.chantier_affectation) || 'Affectée' }[_statutAffiche(b)];
    const modif = Auth.hasRight('can_edit'), choisie = modif && _selectionIds.has(b.id);
    const details = [b.id, profil ? '' : `${b.largeur_mm}×${b.longueur_mm}`, b.classe_acier, b.is_chute ? 'chute' : ''].filter(Boolean).join(' · ');
    return `<div class="fiche${choisie ? ' ligne-selectee' : ''}">
      ${modif ? `<label><input type="checkbox" class="chk-barre" data-id="${_e(b.id)}" aria-label="Sélectionner ${_e(b.id)}"${choisie ? ' checked' : ''}></label>` : ''}
      <button type="button" data-fiche="${_e(b.id)}"><strong>${profil ? `${_fr(b.longueur_m || 0, 2)} m` : _totaux([b])[0]}</strong>
        <span>${_e(b.lieu_stockage || 'Sans emplacement')}<small>${_e(details)}</small></span>${etat ? `<em>${_e(etat)}</em>` : ''}</button></div>`;
  }

  function _htmlFiches(data) {
    const filtres = _filtresOuverts ? _htmlFiltresFiches() : '';
    if (!data.length) return `<div class="fiches">${filtres}<p class="fiches-vide">Rien en stock pour ces critères.</p></div>`;
    const groupes = new Map();
    data.forEach(b => { const g = _nomGroupe(b); groupes.set(g, [...(groupes.get(g) || []), b]); });
    let liste = [...groupes];
    if (!_tri.col) {
      liste.sort(([a], [b]) => a.localeCompare(b, 'fr', { numeric: true }));
      if (!_filtreZone) liste.forEach(([, l]) => l.sort((a, b) => (b.longueur_m || b.quantite || 0) - (a.longueur_m || a.quantite || 0)));
    }
    const deplies = liste.length === 1 || !!_texteStock() || _filtreEnAttente || !!_filtreZone;
    if (deplies !== _groupesDeplies) { _groupesDeplies = deplies; _groupesBascules.clear(); }
    const ouvert = g => deplies !== _groupesBascules.has(g), tous = liste.every(([g]) => ouvert(g));
    return `<div class="fiches">${filtres}
      <p class="fiches-total"><span>${_totaux(data).join(' · ')}${_derniereMaj()}</span>${liste.length > 1 ? `<button type="button" data-groupes="${tous ? 'replier' : 'deplier'}">${tous ? 'Tout replier' : 'Tout déplier'}</button>` : ''}</p>
      ${liste.map(([g, l]) => {
        const [nb, total] = _totaux(l), affectes = l.filter(b => _statutAffiche(b) !== 'disponible').length;
        const longueurs = l.map(b => b.longueur_m || 0);
        const resume = l.length === 1 ? l[0].lieu_stockage || '' : l[0].categorie === 'profil'
          ? `de ${_fr(Math.min(...longueurs), 2)} à ${_fr(Math.max(...longueurs), 2)} m`
          : [...new Set(l.map(b => `${b.largeur_mm}×${b.longueur_mm}`))].slice(0, 2).join(', ');
        return `<section class="groupe"><button type="button" class="groupe-titre" data-groupe="${_e(g)}" aria-expanded="${ouvert(g)}"><strong>${_e(g)}</strong><em>${nb}</em>
          <small>${_e([resume, affectes ? `${affectes} non libre${affectes > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · '))}</small><small>${total}</small></button>
          ${ouvert(g) ? l.map(_ligneGroupe).join('') : ''}</section>`;
      }).join('')}</div>`;
  }

  /** Fiche d'une barre ou d'une tôle sur téléphone : l'essentiel d'abord, le reste à la demande. */
  function _ficheTel(m, b, opts) {
    const tel = _telephone.matches;
    m.classList.toggle('fiche-tel', tel);
    m.classList.toggle('fiche-courte', tel);
    m.classList.remove('fiche-saisie');
    if (!tel) return;
    m.querySelector('.modale-titre').innerHTML = `${_e(_nomGroupe(b))}<small>${_e([b.id, b.is_chute ? 'chute' : ''].filter(Boolean).join(' · '))}</small>`;
    const p = b.categorie === 'profil' ? 'dprofil' : 'dtole';
    ['longueur', 'largeur', 'quantite', 'classe', 'chantier-aff', 'lieu'].forEach(k => m.querySelector(`#${p}-${k}`)?.closest('.fiche-info-item').classList.add('cle'));
    let z = m.querySelector('.fiche-actions');
    if (!z) { z = document.createElement('div'); z.className = 'fiche-actions'; m.querySelector('.modale-footer').after(z); }
    const modif = Auth.hasRight('can_edit') && !opts.readOnly && b.statut !== 'archivee';
    z.innerHTML = [
      modif && ['chantier', 'Affecter à un chantier'], modif && ['lieu', 'Déplacer'],
      b.lieu_stockage && !_estVisiteurAnonyme && ['plan', 'Voir sur le plan'], ['historique', 'Historique'], ['details', 'Plus de détails'],
    ].filter(Boolean).map(([a, nom]) => `<button type="button" data-fiche-action="${a}">${nom}</button>`).join('');
    z.onclick = e => {
      const action = e.target.closest('[data-fiche-action]')?.dataset.ficheAction;
      if (!action) return;
      if (action === 'plan') { _fermerModale(m.id); return _ouvrirCarte(b.lieu_stockage); }
      if (action === 'historique' || action === 'details') {
        m.classList.remove('fiche-courte');
        z.querySelectorAll('[data-fiche-action=historique],[data-fiche-action=details]').forEach(x => x.remove());
        return void m.querySelector(action === 'details' ? '.modale-titre' : `#${p}-historique`).scrollIntoView({ block: 'start' });
      }
      _fermerModale(m.id);
      _selectionIds.clear();
      _selectionIds.add(b.id);
      _selectionDeFiche = true;
      _ouvrirActionGroupee(action);
    };
  }
  let _selectionDeFiche = false;   // sélection d'un seul élément faite depuis sa fiche

  function _ouvrirProfilDemande() {
    const p = new URLSearchParams(window.location.search);
    if (!p.get('type')) return;
    _resetFiltres('profils');
    _basculerOnglet('profils');
    p.getAll('type').forEach(t => _filtresP.type.add(t));
    p.getAll('desig').forEach(d => _filtresP.desig.add(d));
    _filtrer();
    history.replaceState(null, '', window.location.pathname);
  }

  function _ouvrirZone(zone, allee = '') {
    _filtreZone = { nom: zone.nom, allee };
    const { profil, tole } = _contenuZone();
    _basculerOnglet(!profil && tole ? 'toles' : 'profils');
  }

  function _contenuZone() {
    const n = { profil: 0, tole: 0 };
    _data.barres.forEach(b => {
      if (b.statut !== 'archivee' && b.statut !== 'refuse' && CalculsStock.dansZone(b.lieu_stockage, _filtreZone.nom, _filtreZone.allee))
        n[b.categorie] += b.categorie === 'tole' ? (b.quantite || 1) : 1;
    });
    return n;
  }

  function _majBandeauZone() {
    const z = document.getElementById('bandeau-zone');
    if (!z) return;
    z.hidden = !_filtreZone || !['profils', 'toles'].includes(_onglet);
    if (z.hidden) return;
    const n = _contenuZone();
    const btn = (onglet, nb, mot) => `<button data-zone-onglet="${onglet}" class="${_onglet === onglet ? 'actif' : ''}">${nb} ${mot}${nb > 1 ? 's' : ''}</button>`;
    z.innerHTML = `
      <strong>📍 ${_e(_filtreZone.nom)}${_filtreZone.allee ? ` · allée ${_e(_filtreZone.allee)}` : ''}</strong>
      ${btn('profils', n.profil, 'profilé')}${btn('toles', n.tole, 'tôle')}
      <button data-zone-fermer>✕ Tout le stock</button>`;
  }

  /** Ouvre la liste des éléments en attente de validation. */
  function _traiterAttente() {
    _filtreZone = null;
    _activerSectionStock();
    // Onglets contenant un élément à traiter ; un nouveau clic passe au suivant
    const aTraiter = [['profils', 'profil'], ['toles', 'tole']].filter(([, cat]) => _data.barres.some(b =>
      b.categorie === cat && b.statut !== 'archivee' &&
      (b.statut === 'en_attente' || _demandes.some(d => d.id_barre === b.id)))).map(([o]) => o);
    const cible = aTraiter.find(o => !(_filtreEnAttente && o === _onglet)) || aTraiter[0] || 'profils';
    _resetFiltres(cible);
    _basculerOnglet(cible);
    _filtreEnAttente = true;
    _majBadgeAttente();
    _filtrer();
  }

  /* ── Accueil : recherche et alertes ──────────────────────────────── */

  const _MAX_RESULTATS = 8;

  function _libelleElement(b) {
    return b.categorie === 'profil'
      ? `${b.section_type || ''} ${b.designation || ''}`.trim()
      : `Tôle ${b.epaisseur_mm} mm ${_LABEL_TYPE_TOLE[b.type_tole] || b.type_tole || ''}`.trim();
  }

  function _tailleElement(b) {
    return b.categorie === 'profil' ? `${(b.longueur_m || 0).toFixed(2).replace('.', ',')} m`
      : `${b.largeur_mm}×${b.longueur_mm} · ${b.quantite} pièce${b.quantite > 1 ? 's' : ''}${b.is_chute ? ' · chute' : ''}`;
  }

  function _indexRecherche() {
    const index = _racks.map(r => ({ type: 'zone', id: r.id, titre: r.nom, detail: 'Voir le contenu', texte: r.nom }));
    _data.barres.filter(b => b.statut !== 'archivee' && b.statut !== 'refuse').forEach(b => {
      const titre = _libelleElement(b), chantier = _labelChantier(b.chantier_affectation) || b.chantier_affectation;
      index.push({
        type: b.categorie, id: b.id, titre,
        detail: [_tailleElement(b), b.lieu_stockage, chantier ? `→ ${chantier}` : ''].filter(Boolean).join(' · '),
        texte: [b.id, titre, `${b.section_type || ''}${b.designation || ''}`, b.categorie === 'tole' ? `${b.largeur_mm}x${b.longueur_mm} ${b.longueur_mm}` : '',
          b.is_chute ? 'chute' : '', b.classe_acier, b.lieu_stockage, chantier, b.ref_commande, b.fournisseur, b.commentaire].join(' '),
      });
    });
    if (Auth.hasRight('can_edit')) _consommables.forEach(c => index.push({
      type: 'consommable', id: c.id, titre: c.description, detail: `${c.qte ?? 0} en stock`,
      texte: [c.description, c.reference, c.categorie].join(' '),
    }));
    return index;
  }

  const _LIBELLES_RECHERCHE = { zone: 'Zones', profil: 'Profilés', tole: 'Tôles', consommable: 'Consommables' };

  let _categorieAccueil = '';   // catégorie choisie pour trier les résultats de la recherche

  function _rendreSalut() {
    const nom = Auth.getSession()?.nomComplet || '';
    document.getElementById('accueil-salut').textContent =
      `${new Date().getHours() < 18 ? 'Bonjour' : 'Bonsoir'}${nom && !nom.includes('@') ? ` ${nom}` : ''}, bienvenue dans votre stock.`;
  }

  let _familleAccueil = '';   // famille choisie : IPE… avant la section, ou épaisseur avant le type de tôle
  let _guideOuvert = false;   // liste de choix sous la barre de recherche

  const _CATEGORIES_ACCUEIL = {
    profil:      { nom: 'Profilés',     onglet: 'profils',      choix: 'Quel profil ?',     tous: 'Tous les profilés',     exemple: 'IPE 200, HEA 140, Rack 3…' },
    tole:        { nom: 'Tôles',        onglet: 'toles',        choix: 'Quelle épaisseur ?', tous: 'Toutes les tôles',      exemple: '10 mm, galvanisé, 1500x3000…' },
    consommable: { nom: 'Consommables', onglet: 'consommables', choix: 'Quelle famille ?',  tous: 'Tous les consommables', exemple: 'Buse, disque, électrode…' },
  };

  /** Familles présentes en stock pour une catégorie : [valeur, libellé, nombre]. */
  function _famillesAccueil(type) {
    const n = new Map();
    const ajouter = (cle, nb = 1) => { if (cle) n.set(cle, (n.get(cle) || 0) + nb); };
    if (type === 'consommable') _consommables.forEach(c => ajouter(c.categorie));
    else _data.barres.filter(b => b.categorie === type && b.statut !== 'archivee' && b.statut !== 'refuse')
      .forEach(b => type === 'profil' ? ajouter(b.section_type) : ajouter(String(b.epaisseur_mm), b.quantite || 1));
    const unite = { profil: 'barre', tole: 'tôle', consommable: 'référence' }[type];
    return [...n].sort((a, b) => a[0].localeCompare(b[0], 'fr', { numeric: true }))
      .map(([cle, nb]) => [cle, type === 'tole' ? `${cle} mm` : cle, `${nb} ${unite}${nb > 1 ? 's' : ''}`]);
  }

  /** Sections en stock pour une famille de profilés : [désignation, libellé, nombre et métrage]. */
  function _sectionsAccueil(famille) {
    const n = new Map();
    _data.barres.filter(b => b.categorie === 'profil' && b.section_type === famille && b.designation && b.statut !== 'archivee' && b.statut !== 'refuse')
      .forEach(b => { const x = n.get(b.designation) || { nb: 0, m: 0 }; x.nb++; x.m += b.longueur_m || 0; n.set(b.designation, x); });
    return [...n].sort((a, b) => a[0].localeCompare(b[0], 'fr', { numeric: true }))
      .map(([d, x]) => [d, `${famille} ${d}`, `${x.nb} barre${x.nb > 1 ? 's' : ''} · ${x.m.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} m`]);
  }

  /** Types en stock pour une épaisseur de tôle : [type, libellé, nombre et surface]. */
  function _typesAccueil(epaisseur) {
    const n = new Map();
    _data.barres.filter(b => b.categorie === 'tole' && String(b.epaisseur_mm) === epaisseur && b.type_tole && b.statut !== 'archivee' && b.statut !== 'refuse')
      .forEach(b => { const x = n.get(b.type_tole) || { nb: 0, m2: 0 }, q = b.quantite || 1; x.nb += q; x.m2 += _surfaceTole(b) * q; n.set(b.type_tole, x); });
    return [...n].map(([t, x]) => [t, `${epaisseur} mm ${_LABEL_TYPE_TOLE[t] || t}`, `${x.nb} tôle${x.nb > 1 ? 's' : ''} · ${x.m2.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} m²`])
      .sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  }

  /** Liste ouverte au clic dans la barre : la catégorie, sa famille, puis la section (profilé) ou le type (tôle). Pendant la saisie : tri des résultats. */
  function _rendreCategories(trouves) {
    const surAccueil = _onglet === 'accueil';
    const z = document.getElementById(surAccueil ? 'accueil-categories' : 'stock-guide');
    const types = Object.keys(_CATEGORIES_ACCUEIL).filter(t => t !== 'consommable' || Auth.hasRight('can_edit'));
    const cat = _CATEGORIES_ACCUEIL[_categorieAccueil];
    if (surAccueil) document.getElementById('accueil-recherche').placeholder = cat ? cat.exemple : 'IPE 200, tôle 10 mm, Rack 3…';
    z.className = trouves ? 'tri' : 'guide';
    z.hidden = !trouves && (!_guideOuvert || (!surAccueil && !!_texteStock()));
    const bouton = (action, id, nom, detail = '', plus = '') =>
      `<button type="button" data-accueil="${action}" data-id="${_e(id)}"${plus}><strong>${_e(nom)}</strong><small>${_e(detail)}</small></button>`;
    if (trouves) {
      z.innerHTML = types.map(t => {
        const n = trouves.filter(e => e.type === t).length;
        return bouton('categorie', t, _CATEGORIES_ACCUEIL[t].nom, `${n} trouvé${t === 'tole' ? 'e' : ''}${n > 1 ? 's' : ''}`,
          ` aria-pressed="${_categorieAccueil === t}"${n ? '' : ' disabled'}`);
      }).join('');
    } else if (_familleAccueil) {
      const tole = _categorieAccueil === 'tole';
      z.innerHTML = `<p><button type="button" data-accueil="retour-famille" data-id="" aria-label="Revenir au choix précédent">←</button>${tole ? 'Quel type ?' : 'Quelle section ?'}</p>`
        + bouton('section', '', tole ? `Toutes les ${_familleAccueil} mm` : `Tous les ${_familleAccueil}`, _famillesAccueil(_categorieAccueil).find(([cle]) => cle === _familleAccueil)?.[2])
        + (tole ? _typesAccueil : _sectionsAccueil)(_familleAccueil).map(([cle, nom, detail]) => bouton('section', cle, nom, detail)).join('');
    } else if (cat) {
      z.innerHTML = `<p><button type="button" data-accueil="categorie" data-id="" aria-label="Revenir au choix">←</button>${cat.choix}</p>`
        + bouton('famille', '', cat.tous)
        + _famillesAccueil(_categorieAccueil).map(([cle, nom, detail]) => bouton('famille', cle, nom, detail)).join('');
    } else {
      z.innerHTML = '<p>Que cherchez-vous ?</p>' + types.map(t => bouton('categorie', t, _CATEGORIES_ACCUEIL[t].nom,
        { profil: 'IPE, HEA, tubes, cornières…', tole: 'épaisseur, puis type', consommable: 'plasma, soudure…' }[t])).join('');
    }
  }

  const _rendreGuide = () => _onglet === 'accueil' ? _rendreRecherche() : _rendreCategories(null);

  function _choisirCategorie(type) {
    const enRecherche = _onglet === 'accueil' && document.getElementById('accueil-recherche').value.trim();
    _categorieAccueil = enRecherche && _categorieAccueil === type ? '' : type;
    _rendreGuide();
  }

  /** Ouvre la liste du stock sur la famille choisie. */
  function _choisirFamille(cle, section = null) {
    if (_categorieAccueil !== 'consommable' && cle && section === null) {
      _familleAccueil = cle;
      _rendreGuide();
      document.getElementById(_onglet === 'accueil' ? 'accueil-categories' : 'stock-guide').scrollTop = 0;
      return;
    }
    const type = _categorieAccueil, { onglet } = _CATEGORIES_ACCUEIL[type];
    _guideOuvert = false;
    _filtreZone = null;
    _resetFiltres(onglet);
    _basculerOnglet(onglet);
    if (!cle) return;
    if (type === 'consommable') {
      _consoFiltreCat = cle;
      document.querySelectorAll('.conso-cat-btn').forEach(b => b.classList.toggle('actif', b.dataset.consoCat === cle));
      return _rendreConsommables();
    }
    (type === 'profil' ? _filtresP.type : _filtresT.epaisseur).add(cle);
    if (section) (type === 'profil' ? _filtresP.desig : _filtresT.type).add(section);
    _filtrer();
  }

  function _rendreRecherche() {
    const z = document.getElementById('accueil-resultats');
    const requete = document.getElementById('accueil-recherche').value.trim();
    document.getElementById('accueil-alertes').hidden = !!requete;
    if (!requete) { z.innerHTML = ''; _rendreCategories(null); return; }
    let trouves = CalculsStock.chercher(_indexRecherche(), requete);
    if (trouves.length && !trouves.some(e => e.type === _categorieAccueil)) _categorieAccueil = '';
    _rendreCategories(trouves);
    if (_categorieAccueil) trouves = trouves.filter(e => e.type === _categorieAccueil);
    const max = _categorieAccueil ? 100 : _MAX_RESULTATS;
    if (!trouves.length) { z.innerHTML = `<p class="accueil-vide">Rien en stock pour « ${_e(requete)} »</p>`; return; }
    z.innerHTML = Object.entries(_LIBELLES_RECHERCHE).map(([type, libelle]) => {
      const groupe = trouves.filter(e => e.type === type);
      if (!groupe.length) return '';
      const reste = groupe.length - max;
      return `<h3>${libelle} (${groupe.length})</h3>${groupe.slice(0, max).map(e => _ligneAccueil({
        titre: e.titre, detail: e.detail, droite: ['profil', 'tole'].includes(type) ? e.id : '', action: type, id: e.id,
      })).join('')}${reste > 0 ? `<p class="accueil-vide">et ${reste} autre${reste > 1 ? 's' : ''} : ${_categorieAccueil ? 'précisez la recherche' : `touchez « ${libelle} » en haut pour tout voir`}</p>` : ''}`;
    }).join('');
  }

  function _ligneAccueil({ titre, detail, droite = '', action, id = '', classe = '' }) {
    return `<button class="accueil-ligne ${classe}" data-accueil="${action}" data-id="${_e(String(id))}">
      <span><strong>${_e(titre)}</strong><small>${_e(detail)}</small></span><em>${_e(droite)}</em></button>`;
  }

  function _rendreAccueil() {
    const z = document.getElementById('accueil-alertes');
    if (!z || !_data) return;
    const m2 = v => `${v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} m²`;
    const sections = [];

    if (Auth.hasRight('can_validate')) {
      const ajouts = _data.barres.filter(b => b.statut === 'en_attente').map(b => _ligneAccueil({
        titre: `Ajout : ${_libelleElement(b)}`, detail: `${_tailleElement(b)} · par ${b.ajoute_par || '—'}`, droite: b.id, action: 'attente' }));
      const demandes = _demandes.map(d => _ligneAccueil({
        titre: `Demande de ${d.demandeur || '—'}`, detail: `${d.id_barre} pour ${_labelChantier(d.chantier_demande) || d.chantier_demande}`, droite: d.id, action: 'attente' }));
      sections.push(['À valider', [...ajouts, ...demandes]]);
    } else {
      const libelle = { en_attente: 'En attente', valide: 'Acceptée', refuse: 'Refusée' };
      sections.push(['Mes demandes', _mesDemandesActives().map(d => _ligneAccueil({
        titre: `${libelle[d.statut]} : ${d.id_barre}`, detail: _labelChantier(d.chantier_demande) || d.chantier_demande, droite: d.id, action: 'mes-demandes' }))]);
    }

    if (Auth.hasRight('can_edit')) sections.push(['Débits réservés à confirmer', CalculsStock.debitsARappeler(_debits).map(d => _ligneAccueil({
      titre: d.nom, detail: `${_labelChantier(d.chantier) || d.chantier} : barres bloquées, coupe non validée`, droite: `${d.jours} jours`, action: 'debit', id: d.id }))]);

    // Compte consultation : seulement ses demandes
    if (Auth.hasRight('can_edit')) sections.push(['Tôles à réapprovisionner', _tolesSousSeuil().map(t => _ligneAccueil({
      titre: `${t.epaisseur} mm ${_LABEL_TYPE_TOLE[t.type] || t.type || ''}`.trim(),
      detail: t.surface ? `${m2(t.surface)} en stock, seuil ${m2(t.seuil)}` : `Plus rien en stock, seuil ${m2(t.seuil)}`,
      droite: t.surface ? `${Math.round(t.surface / t.seuil * 100)} %` : 'Rupture',
      action: 'seuil', id: `${t.epaisseur}|${t.type || ''}`, classe: t.surface ? '' : 'critique' }))]);

    if (Auth.hasRight('can_edit')) sections.push(['Consommables à racheter', _consommables
      .filter(c => c.seuil_alerte > 0 && (c.qte ?? 0) <= c.seuil_alerte)
      .sort((a, b) => a.qte / a.seuil_alerte - b.qte / b.seuil_alerte)
      .map(c => _ligneAccueil({
        titre: c.description, detail: `${c.qte ?? 0} en stock, seuil ${c.seuil_alerte}`, droite: c.qte ? '' : 'Rupture',
        action: 'consommable', id: c.id, classe: c.qte ? '' : 'critique' }))]);

    z.innerHTML = sections.filter(([, l]) => l.length).map(([titre, lignes]) =>
      `<section><h3>${titre} (${lignes.length})</h3>${lignes.join('')}</section>`).join('')
      || (Auth.hasRight('can_edit') ? '<p class="accueil-vide">Aucune alerte : rien à valider, rien sous les seuils.</p>'
        : '<section><h3>Mes demandes</h3><p class="accueil-vide">Aucune demande en cours.</p></section>');
    _rendreSalut();
    _rendreRecherche();
  }

  function _attacherAccueil() {
    document.getElementById('accueil-recherche')?.addEventListener('input', () => { _guideOuvert = true; _familleAccueil = ''; _rendreRecherche(); });
    const guide = ouvert => {
      if (_guideOuvert === ouvert || _onglet !== 'accueil') return;
      _guideOuvert = ouvert;
      if (!document.getElementById('accueil-recherche').value.trim()) { if (!ouvert) _categorieAccueil = _familleAccueil = ''; _rendreRecherche(); }
    };
    ['focus', 'click'].forEach(ev => document.getElementById('accueil-recherche')?.addEventListener(ev, () => guide(true)));
    document.addEventListener('click', e => {
      if (!e.composedPath().some(el => ['accueil-recherche', 'accueil-categories'].includes(el.id))) guide(false);
    });
    document.getElementById('zone-accueil')?.addEventListener('keydown', e => { if (e.key === 'Escape') guide(false); });
    document.getElementById('zone-accueil')?.addEventListener('click', e => {
      const l = e.target.closest('[data-accueil]');
      if (!l) return;
      const id = l.dataset.id;
      switch (l.dataset.accueil) {
        case 'profil':       return ouvrirDetailProfil(id);
        case 'tole':         return ouvrirDetailTole(id);
        case 'debit':        return void (window.location.href = `bibliotheque.html?debit=${encodeURIComponent(id)}`);
        case 'categorie':    return _choisirCategorie(id);
        case 'famille':      return _choisirFamille(id);
        case 'section':      return _choisirFamille(_familleAccueil, id);
        case 'retour-famille': _familleAccueil = ''; return _rendreGuide();
        case 'attente':      return _traiterAttente();
        case 'mes-demandes': return _ouvrirMesDemandes();
        case 'zone':         return _ouvrirZone(_racks.find(r => r.id === id));
        case 'seuil': {
          const [ep, type] = id.split('|');
          _resetFiltres('toles');
          _basculerOnglet('toles');
          _filtresT.epaisseur.add(ep);
          if (type) _filtresT.type.add(type);
          return _filtrer();
        }
        case 'consommable': {
          _basculerOnglet('consommables');
          const champ = document.getElementById('conso-recherche');
          champ.value = _consoRecherche = _consommables.find(c => c.id === id).description;
          return _rendreConsommables();
        }
      }
    });
  }

  function _filtrerProfils(source) {
    const { type, desig, chantier, lieu, dispo, classe, origine, fournisseur } = _filtresP;
    const texte = _val('p-recherche').toLowerCase().trim();
    return source.filter(b => {
      if (_filtreEnAttente) {
        const aDemande = _demandes.some(d => d.id_barre === b.id);
        if (b.statut !== 'en_attente' && !aDemande) return false;
      }
      if (type.size       && !type.has(b.section_type))             return false;
      if (desig.size      && !desig.has(b.designation))             return false;
      if (chantier.size   && !chantier.has(b.chantier_affectation)) return false;
      if (lieu.size       && !lieu.has(b.lieu_stockage))            return false;
      if (dispo.size      && !dispo.has(_statutAffiche(b)))         return false;
      if (classe.size     && !classe.has(b.classe_acier))           return false;
      if (origine.size    && !origine.has(b.chantier_origine))      return false;
      if (fournisseur.size && !fournisseur.has(b.fournisseur))      return false;
      if (texte) {
        const h = [b.section_type, b.designation, `${b.section_type}${b.designation}`, b.classe_acier, b.chantier_origine, _labelChantier(b.chantier_affectation),
          b.lieu_stockage, b.commentaire, b.id].join(' ').toLowerCase();
        if (!h.includes(texte)) return false;
      }
      return true;
    });
  }

  function _filtrerToles(source) {
    const { type, classe, epaisseur, chantier, lieu, dispo } = _filtresT;
    const texte = _val('t-recherche').toLowerCase().trim();
    return source.filter(b => {
      if (_filtreEnAttente) {
        const aDemande = _demandes.some(d => d.id_barre === b.id);
        if (b.statut !== 'en_attente' && !aDemande) return false;
      }
      if (type.size      && !type.has(b.type_tole))                return false;
      if (classe.size    && !classe.has(b.classe_acier))           return false;
      if (epaisseur.size && !epaisseur.has(String(b.epaisseur_mm))) return false;
      if (chantier.size  && !chantier.has(b.chantier_origine))     return false;
      if (lieu.size      && !lieu.has(b.lieu_stockage))            return false;
      if (dispo.size     && !dispo.has(_statutAffiche(b)))         return false;
      if (texte) {
        const h = [`${b.epaisseur_mm} mm`, _LABEL_TYPE_TOLE[b.type_tole], b.epaisseur_mm, b.largeur_mm, b.longueur_mm, `${b.largeur_mm}x${b.longueur_mm}`,
          b.type_tole, b.classe_acier, b.ref_commande, _labelChantier(b.chantier_affectation),
          b.chantier_origine, b.lieu_stockage, b.commentaire, b.id].join(' ').toLowerCase();
        if (!h.includes(texte)) return false;
      }
      return true;
    });
  }

  /**
   * Filtre les barres archivées selon les filtres de l'onglet "Archivées"
   * @param {Array} source — barres avec statut archivee
   * @returns {Array}
   */
  function _filtrerArchivees(source) {
    const texte    = _val('a-recherche').toLowerCase().trim();
    const chantier = _val('a-chantier');

    if (_archivesTab === 'profils') {
      const type  = _val('a-type');
      const desig = _val('a-desig');
      return source.filter(b => {
        if (type     && b.section_type          !== type)     return false;
        if (desig    && b.designation           !== desig)    return false;
        if (chantier && b.chantier_affectation  !== chantier) return false;
        if (texte) {
          const h = [b.section_type, b.designation, b.id,
            b.chantier_affectation, b.lieu_stockage, b.commentaire].join(' ').toLowerCase();
          if (!h.includes(texte)) return false;
        }
        return true;
      });
    } else {
      const ep       = _val('a-epaisseur');
      const typeTole = _val('a-type-tole');
      return source.filter(b => {
        if (ep       && String(b.epaisseur_mm) !== ep)        return false;
        if (typeTole && b.type_tole            !== typeTole)  return false;
        if (chantier && b.chantier_affectation !== chantier)  return false;
        if (texte) {
          const h = [b.id, b.epaisseur_mm, b.type_tole,
            b.largeur_mm, b.longueur_mm, b.chantier_affectation, b.lieu_stockage].join(' ').toLowerCase();
          if (!h.includes(texte)) return false;
        }
        return true;
      });
    }
  }


  /* ──────────────────────────────────────────────────────────────
     TRI
     ────────────────────────────────────────────────────────────── */

  function _clicTri(col) {
    _tri.ordre = (_tri.col === col && _tri.ordre === 'asc') ? 'desc' : 'asc';
    _tri.col   = col;
    _filtrer();
  }

  function _trier(data) {
    const mult = _tri.ordre === 'asc' ? 1 : -1;
    return [...data].sort((a, b) => {
      const va = _valTri(a), vb = _valTri(b);
      if (typeof va === 'string') return va.localeCompare(vb, 'fr') * mult;
      return (va - vb) * mult;
    });
  }

  function _valTri(item) {
    switch (_tri.col) {
      case 'id':          return item.id               || '';
      case 'type':        return item.categorie === 'tole' ? (item.type_tole || '') : (item.section_type || '');
      case 'designation': return item.designation      || '';
      case 'longueur':    return item.longueur_m       || 0;
      case 'poids':       return item.categorie === 'profil' ? _poidsEffectifProfil(item) : (item.poids_unitaire_kg || 0);
      case 'chantier':    return item.chantier_affectation || '';
      case 'lieu':        return item.lieu_stockage    || '';
      case 'dispo': {
        const ordre = { ajout_en_attente: 0, attribution_demandee: 1, disponible: 2, affecte: 3 };
        return ordre[_statutAffiche(item)] ?? 9;
      }
      case 'date':        return item.date_modif || item.date_validation || item.date_ajout || '';
      case 'epaisseur':   return item.epaisseur_mm     || 0;
      case 'dimensions':  return (item.largeur_mm || 0) * 100000 + (item.longueur_mm || 0);
      case 'surf_unit':   return _surfaceTole(item);
      case 'quantite':    return item.quantite         || 0;
      case 'surf_tot':    return _surfaceTole(item) * (item.quantite || 1);
      default:            return '';
    }
  }


  /* ──────────────────────────────────────────────────────────────
     RENDU DU TABLEAU
     ────────────────────────────────────────────────────────────── */

  function _rendrTableau(data) {
    const zone = document.getElementById('tableau-stock');
    if (!zone) return;

    let html;
    if (_telephone.matches && _onglet !== 'archivees') html = _htmlFiches(data);
    else if (_onglet === 'profils')       html = _htmlProfils(data);
    else if (_onglet === 'toles')         html = _htmlToles(data);
    else if (_archivesTab === 'profils')  html = _htmlArchiveesProfils(data);
    else                                  html = _htmlArchiveesToles(data);

    zone.innerHTML = html;

    zone.querySelector('[data-tri-fiches]')?.addEventListener('change', e => {
      const [col, ordre] = e.target.value.split('|');
      _tri = { col: col || null, ordre: ordre || 'asc' };
      _filtrer();
    });
    zone.querySelector('[data-effacer-filtres]')?.addEventListener('click', () => {
      _tri = { col: null, ordre: 'asc' };
      _resetFiltres(_onglet);
      _filtrer();
    });

    zone.querySelectorAll('thead th[data-col]').forEach(th => {
      th.addEventListener('click', e => {
        if (!e.target.closest('.th-filtre-btn')) _clicTri(th.dataset.col);
      });
    });

    zone.querySelectorAll('.th-filtre-btn').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        _ouvrirFiltrePanel(btn.dataset.filtre, btn);
      });
    });

  }

  function _htmlProfils(data) {
    const admin = Auth.hasRight('can_validate');
    const modif = Auth.hasRight('can_edit');
    const vis   = _chargerColsVis();
    const nbCols = COLS_PROFILS.filter(c => vis[c.key]).length + (modif ? 1 : 0); // +check si modif

    let h = `<table class="table-profils${modif ? '' : ' no-check'}"><thead><tr>`;
    if (modif) {
      h += '<th class="col-p-check"><input type="checkbox" id="chk-select-all-profils" title="Tout sélectionner"></th>';
    }
    COLS_PROFILS.forEach(c => {
      if (!vis[c.key]) return;
      const cls   = `col-p-${c.key}`;
      const actif = c.tri && _tri.col === c.tri;
      const ind   = actif ? (_tri.ordre === 'asc' ? '▲' : '▼') : '⇅';
      const label = c.tri
        ? `<span class="th-label">${c.label} <span class="tri-ind">${ind}</span></span>`
        : `<span class="th-label">${c.label}</span>`;
      let filtre = '';
      if (c.key === 'type') {
        const set = _filtresP.type; const n = set.size;
        const lbl = n === 0 ? '— type —' : n === 1 ? [...set][0] : `${n} ✓`;
        filtre = `<button type="button" class="th-filtre-btn${n ? ' th-filtre-actif' : ''}" data-filtre="p-type">${_e(lbl)}</button>`;
      } else if (c.key === 'designation') {
        const setD = _filtresP.desig; const nD = setD.size;
        const lblD = nD === 0 ? '— désig. —' : nD === 1 ? [...setD][0] : `${nD} ✓`;
        filtre = `<button type="button" class="th-filtre-btn${nD ? ' th-filtre-actif' : ''}" data-filtre="p-desig">${_e(lblD)}</button>`;
      } else if (c.key === 'dispo') {
        const setDp = _filtresP.dispo; const nDp = setDp.size;
        const lblDp = nDp === 0 ? '— statut —' : nDp === 1 ? ({ disponible: 'Dispo.', affecte: 'Affecté', attribution_demandee: 'Attrib. demandée', ajout_en_attente: 'Ajout en attente' }[[...setDp][0]] || [...setDp][0]) : `${nDp} ✓`;
        filtre = `<button type="button" class="th-filtre-btn${nDp ? ' th-filtre-actif' : ''}" data-filtre="p-dispo">${_e(lblDp)}</button>`;
      } else if (c.key === 'chantier') {
        const setCh = _filtresP.chantier; const nCh = setCh.size;
        const lblCh = nCh === 0 ? '— chantier —' : nCh === 1 ? _labelChantier([...setCh][0]) : `${nCh} ✓`;
        filtre = `<button type="button" class="th-filtre-btn${nCh ? ' th-filtre-actif' : ''}" data-filtre="p-chantier">${_e(lblCh)}</button>`;
      } else if (c.key === 'lieu') {
        const setL = _filtresP.lieu; const nL = setL.size;
        const lblL = nL === 0 ? '— lieu —' : nL === 1 ? [...setL][0] : `${nL} ✓`;
        filtre = `<button type="button" class="th-filtre-btn${nL ? ' th-filtre-actif' : ''}" data-filtre="p-lieu">${_e(lblL)}</button>`;
      } else if (c.key === 'classe') {
        const setCl = _filtresP.classe; const nCl = setCl.size;
        const lblCl = nCl === 0 ? '— classe —' : nCl === 1 ? [...setCl][0] : `${nCl} ✓`;
        filtre = `<button type="button" class="th-filtre-btn${nCl ? ' th-filtre-actif' : ''}" data-filtre="p-classe">${_e(lblCl)}</button>`;
      } else if (c.key === 'origine') {
        const setOr = _filtresP.origine; const nOr = setOr.size;
        const lblOr = nOr === 0 ? '— origine —' : nOr === 1 ? _labelChantier([...setOr][0]) : `${nOr} ✓`;
        filtre = `<button type="button" class="th-filtre-btn${nOr ? ' th-filtre-actif' : ''}" data-filtre="p-origine">${_e(lblOr)}</button>`;
      } else if (c.key === 'fournisseur') {
        const setFo = _filtresP.fournisseur; const nFo = setFo.size;
        const lblFo = nFo === 0 ? '— fournisseur —' : nFo === 1 ? [...setFo][0] : `${nFo} ✓`;
        filtre = `<button type="button" class="th-filtre-btn${nFo ? ' th-filtre-actif' : ''}" data-filtre="p-fournisseur">${_e(lblFo)}</button>`;
      }
      h += `<th class="${cls}${actif ? ' tri-actif' : ''}"${c.tri ? ` data-col="${c.tri}"` : ''}>${label}${filtre}</th>`;
    });
    h += '</tr></thead><tbody>';

    if (!data.length) {
      h += `<tr><td colspan="${nbCols}" class="vide">Aucun profilé ne correspond aux filtres.</td></tr>`;
    } else {
      data.forEach(b => {
        const attente  = b.statut === 'en_attente';
        const selectee = modif && _selectionIds.has(b.id);
        let rowClass = '';
        if (selectee) rowClass = 'ligne-selectee';
        else if (attente) rowClass = 'ligne-attente';
        h += `<tr${rowClass ? ` class="${rowClass}"` : ''} data-id="${_e(b.id)}">`;
        if (modif) {
          h += `<td class="col-p-check" onclick="event.stopPropagation()"><input type="checkbox" class="chk-barre" data-id="${_e(b.id)}"${selectee ? ' checked' : ''}></td>`;
        }
        COLS_PROFILS.forEach(c => {
          if (!vis[c.key]) return;
          const ed = modif && COLS_EDITABLES_PROFIL.has(c.key);
          h += `<td class="col-p-${c.key}${ed ? ' cell-editable' : ''}"${ed ? ` data-field="${c.key}"` : ''}>${_cellProfil(c.key, b)}</td>`;
        });
        h += '</tr>';
      });
    }

    return h + '</tbody></table>';
  }

  /** Retourne le contenu HTML d'une cellule du tableau profilés */
  function _cellProfil(key, b) {
    switch (key) {
      case 'id':
        return `<span class="chip-id">${_e(b.id)}</span>`;
      case 'type':
        return `<strong>${_e(b.section_type)}</strong>`;
      case 'designation':
        return `${_e(b.designation)}<button class="btn-inline" onclick="Stock.ouvrirFicheSection('${_e(b.section_type)}','${_e(b.designation)}')" title="Fiche section">🔍</button>`;
      case 'longueur':
        return b.longueur_m.toFixed(2);
      case 'poids': {
        const p = _poidsEffectifProfil(b);
        return p > 0 ? p.toFixed(1) : '—';
      }
      case 'classe':
        return b.classe_acier
          ? `<span class="badge-classe-acier">${_e(b.classe_acier)}</span>`
          : '—';
      case 'dispo':
        return _badgeDispo(b);
      case 'date':
        return _fmtDate(b.date_modif || b.date_validation || b.date_ajout);
      case 'chantier':
        return b.chantier_affectation ? _e(_labelChantier(b.chantier_affectation)) : '—';
      case 'lieu':
        return b.lieu_stockage
          ? `<span class="chip-lieu chip-lieu-btn" data-lieu="${_e(b.lieu_stockage)}" title="Voir sur le plan">${_e(b.lieu_stockage)} <span class="chip-plan-pin">📍</span></span>`
          : '—';
      case 'origine':
        return _e(_labelChantier(b.chantier_origine)) || '—';
      case 'ref_cmd':
        return _e(b.ref_commande) || '—';
      case 'fournisseur':
        return _e(b.fournisseur) || '—';
      case 'ajoute_par':
        return _e(b.ajoute_par) || '—';
      case 'commentaire':
        return `<span title="${_e(b.commentaire || '')}">${_e(b.commentaire) || '—'}</span>`;
      default:
        return '—';
    }
  }

  /**
   * Génère le HTML du tableau des profilés archivés
   */
  function _htmlArchiveesProfils(data) {
    const admin = Auth.hasRight('can_validate');
    const cols = [
      { col: 'id',          label: 'ID'              },
      { col: 'type',        label: 'Type'            },
      { col: 'designation', label: 'Désignation'     },
      { col: 'longueur',    label: 'Longueur'        },
      { col: 'poids',       label: 'Poids (kg)'      },
      { col: 'lieu',        label: 'Lieu stockage'   },
      { col: 'date',        label: 'Date archivage'  },
      { col: 'chantier',    label: 'Chantier'        },
    ];
    const nbCols = cols.length + 1;

    let h = '<table class="table-arc-profils"><thead><tr>';
    cols.forEach(c => {
      const actif = _tri.col === c.col;
      const ind   = actif ? (_tri.ordre === 'asc' ? '▲' : '▼') : '⇅';
      h += `<th data-col="${c.col}" class="${actif ? 'tri-actif' : ''}">${c.label} <span class="tri-ind">${ind}</span></th>`;
    });
    h += '<th>Actions</th></tr></thead><tbody>';

    if (!data.length) {
      h += `<tr><td colspan="${nbCols}" class="vide">Aucun profilé archivé.</td></tr>`;
    } else {
      data.forEach(b => {
        const poidsEff  = _poidsEffectifProfil(b);
        const dateLabel = _fmtDate(b.date_modif || b.date_ajout);
        const chantier  = _labelChantier(b.chantier_affectation) || '—';
        h += `<tr data-id="${_e(b.id)}">
          <td class="td-id"><span class="chip-id">${_e(b.id)}</span></td>
          <td><strong>${_e(b.section_type || '—')}</strong></td>
          <td>${_e(b.designation || '—')}</td>
          <td>${typeof b.longueur_m === 'number' ? b.longueur_m.toFixed(2) + ' m' : '—'}</td>
          <td>${poidsEff > 0 ? poidsEff.toFixed(1) : '—'}</td>
          <td>${_e(b.lieu_stockage || '—')}</td>
          <td>${dateLabel}</td>
          <td>${_e(chantier)}</td>
          <td class="td-actions">
            <button class="btn-historique" onclick="Stock.ouvrirHistoriqueBarre('${_e(b.id)}')" title="Historique">📋</button>
            ${admin ? `<button class="btn-ligne btn-supprimer-def" onclick="Stock.ouvrirSuppressionDefinitive('${_e(b.id)}')" title="Supprimer définitivement">🗑</button>` : ''}
          </td>
        </tr>`;
      });
    }
    return h + '</tbody></table>';
  }

  /**
   * Génère le HTML du tableau des tôles archivées
   */
  function _htmlArchiveesToles(data) {
    const admin = Auth.hasRight('can_validate');
    const cols = [
      { col: 'id',          label: 'ID'             },
      { col: 'type',        label: 'Type'           },
      { col: 'epaisseur',   label: 'Épaisseur'      },
      { col: 'designation', label: 'Dimensions'     },
      { col: 'longueur',    label: 'Quantité'       },
      { col: 'surf',        label: 'Surface'        },
      { col: 'poids',       label: 'Poids (kg)'     },
      { col: 'lieu',        label: 'Lieu stockage'  },
      { col: 'date',        label: 'Date archivage' },
      { col: 'chantier',    label: 'Chantier'       },
    ];
    const nbCols = cols.length + 1;

    let h = '<table class="table-arc-toles"><thead><tr>';
    cols.forEach(c => {
      const actif = _tri.col === c.col;
      const ind   = actif ? (_tri.ordre === 'asc' ? '▲' : '▼') : '⇅';
      h += `<th data-col="${c.col}" class="${actif ? 'tri-actif' : ''}">${c.label} <span class="tri-ind">${ind}</span></th>`;
    });
    h += '<th>Actions</th></tr></thead><tbody>';

    if (!data.length) {
      h += `<tr><td colspan="${nbCols}" class="vide">Aucune tôle archivée.</td></tr>`;
    } else {
      data.forEach(b => {
        const surf     = _surfaceTole(b);
        const surfTot  = surf * (b.quantite || 1);
        const poidsU   = b.poids_unitaire_kg || 0;
        const dateLabel = _fmtDate(b.date_modif || b.date_ajout);
        const chantier = _labelChantier(b.chantier_affectation) || '—';
        h += `<tr data-id="${_e(b.id)}">
          <td class="td-id"><span class="chip-id">${_e(b.id)}</span></td>
          <td>${_badgeTypeTole(b.type_tole)}${b.is_chute ? ' <span class="chip-chute">chute</span>' : ''}</td>
          <td><strong>${b.epaisseur_mm} mm</strong></td>
          <td>${b.largeur_mm} × ${b.longueur_mm} mm</td>
          <td>${b.quantite ?? 0} pièce${(b.quantite ?? 0) > 1 ? 's' : ''}</td>
          <td>${surfTot > 0 ? surfTot.toFixed(2) + ' m²' : '—'}</td>
          <td>${poidsU > 0 ? (b.poids_total_kg || poidsU).toFixed(1) : '—'}</td>
          <td>${_e(b.lieu_stockage || '—')}</td>
          <td>${dateLabel}</td>
          <td>${_e(chantier)}</td>
          <td class="td-actions">
            <button class="btn-historique" onclick="Stock.ouvrirHistoriqueTole('${_e(b.id)}')" title="Historique">📋</button>
            ${admin ? `<button class="btn-ligne btn-supprimer-def" onclick="Stock.ouvrirSuppressionDefinitive('${_e(b.id)}')" title="Supprimer définitivement">🗑</button>` : ''}
          </td>
        </tr>`;
      });
    }
    return h + '</tbody></table>';
  }

  const _LABEL_TYPE_TOLE = { noir: 'Noir', inox: 'Inox', larmee: 'Larmée', corten: 'Corten', galva: 'Galvanisé' };
  const _CLASSE_TYPE_TOLE = { noir: 'chip-tole-noir', inox: 'chip-tole-inox', larmee: 'chip-tole-larmee', corten: 'chip-tole-corten', galva: 'chip-tole-galva' };

  function _badgeTypeTole(type) {
    if (!type) return '<span style="color:#aaa">—</span>';
    const cls = _CLASSE_TYPE_TOLE[type] || '';
    return `<span class="chip-tole ${cls}">${_LABEL_TYPE_TOLE[type] || _e(type)}</span>`;
  }

  /** Surface en m² d'une tôle (largeur × longueur en mm² → m²) */
  function _surfaceTole(t) {
    if (!t.largeur_mm || !t.longueur_mm) return 0;
    return (t.largeur_mm / 1000) * (t.longueur_mm / 1000);
  }

  function _tolesSousSeuil() {
    return CalculsStock.tolesSousSeuil(_data.barres.filter(b => b.categorie === 'tole'), _seuils);
  }

  const COLS_EDITABLES_TOLE = new Set(['epaisseur', 'quantite', 'lieu', 'dispo']);

  function _cellTole(key, t, modif) {
    const surf = _surfaceTole(t);
    switch (key) {
      case 'id':
        return `<span class="chip-id">${_e(t.id)}</span>`;
      case 'type':
        return _badgeTypeTole(t.type_tole);
      case 'classe':
        return t.classe_acier ? `<span class="badge-classe-acier">${_e(t.classe_acier)}</span>` : '—';
      case 'epaisseur':
        return `<strong>${t.epaisseur_mm} mm</strong>`;
      case 'dimensions':
        return `${t.largeur_mm} × ${t.longueur_mm} mm`;
      case 'surf_unit':
        return surf > 0 ? `<span style="color:#555">${surf.toFixed(2)} m²</span>` : '—';
      case 'quantite':
        return `${t.quantite} pièce${t.quantite > 1 ? 's' : ''}`;
      case 'surf_tot':
        return surf > 0 ? `<span style="color:#555">${(surf * (t.quantite || 1)).toFixed(2)} m²</span>` : '—';
      case 'poids': {
        const u = t.poids_unitaire_kg != null ? Math.ceil(t.poids_unitaire_kg) : null;
        const tot = t.poids_total_kg  != null ? Math.ceil(t.poids_total_kg)    : null;
        return `${u ?? '—'} <span style="color:#999;font-size:11px">(tot.&nbsp;${tot ?? '—'})</span>`;
      }
      case 'lieu':
        return t.lieu_stockage
          ? `<span class="chip-lieu chip-lieu-btn" data-lieu="${_e(t.lieu_stockage)}" title="Voir sur le plan">${_e(t.lieu_stockage)} <span class="chip-plan-pin">📍</span></span>`
          : '—';
      case 'date':
        return _fmtDate(t.date_ajout);
      case 'chantier':
        return `${_e(_labelChantier(t.chantier_origine))}${t.chantier_affectation
          ? ` <span class="chip-chantier" title="Affecté à : ${_e(_labelChantier(t.chantier_affectation))}">→ ${_e(_labelChantier(t.chantier_affectation))}</span>`
          : ''}`;
      case 'dispo':
        return _badgeDispo(t);
      case 'ref_cmd':
        return t.ref_commande ? `<span style="font-size:11px;color:#666">${_e(t.ref_commande)}</span>` : '—';
      case 'commentaire':
        return `<span title="${_e(t.commentaire || '')}">${_e(t.commentaire) || '—'}</span>`;
      default:
        return '';
    }
  }

  function _htmlToles(data) {
    const admin = Auth.hasRight('can_validate');
    const modif = Auth.hasRight('can_edit');
    const vis   = _chargerColsVisToles();
    const colsVis = COLS_TOLES.filter(c => vis[c.key]);
    const nbCols  = colsVis.length + (modif ? 1 : 0); // +check si modif

    let h = `<table class="table-toles${modif ? '' : ' no-check'}"><thead><tr>`;
    if (modif) h += '<th class="col-t-check"><input type="checkbox" id="chk-select-all-toles" title="Tout sélectionner"></th>';
    colsVis.forEach(c => {
      const actif  = _tri.col === c.tri;
      const ind    = actif ? (_tri.ordre === 'asc' ? '▲' : '▼') : (c.tri ? '⇅' : '');
      const clsTri = actif ? ' tri-actif' : '';
      const label  = c.tri
        ? `<span class="th-label">${c.label} <span class="tri-ind">${ind}</span></span>`
        : `<span class="th-label">${c.label}</span>`;
      let filtre = '';
      if (c.key === 'type') {
        const set = _filtresT.type; const n = set.size;
        const lbl = n === 0 ? '— type —' : n === 1 ? (_LABEL_TYPE_TOLE[[...set][0]] || [...set][0]) : `${n} ✓`;
        filtre = `<button type="button" class="th-filtre-btn${n ? ' th-filtre-actif' : ''}" data-filtre="t-type">${_e(lbl)}</button>`;
      } else if (c.key === 'classe') {
        const setCl = _filtresT.classe; const nCl = setCl.size;
        const lblCl = nCl === 0 ? '— classe —' : nCl === 1 ? [...setCl][0] : `${nCl} ✓`;
        filtre = `<button type="button" class="th-filtre-btn${nCl ? ' th-filtre-actif' : ''}" data-filtre="t-classe">${_e(lblCl)}</button>`;
      } else if (c.key === 'epaisseur') {
        const setE = _filtresT.epaisseur; const nE = setE.size;
        const lblE = nE === 0 ? '— ép. —' : nE === 1 ? `${[...setE][0]} mm` : `${nE} ✓`;
        filtre = `<button type="button" class="th-filtre-btn${nE ? ' th-filtre-actif' : ''}" data-filtre="t-epaisseur">${_e(lblE)}</button>`;
      } else if (c.key === 'dispo') {
        const setDp = _filtresT.dispo; const nDp = setDp.size;
        const lblDp = nDp === 0 ? '— statut —' : nDp === 1 ? ({ disponible: 'Dispo.', affecte: 'Affecté', attribution_demandee: 'Attrib. demandée', ajout_en_attente: 'Ajout en attente' }[[...setDp][0]] || [...setDp][0]) : `${nDp} ✓`;
        filtre = `<button type="button" class="th-filtre-btn${nDp ? ' th-filtre-actif' : ''}" data-filtre="t-dispo">${_e(lblDp)}</button>`;
      } else if (c.key === 'chantier') {
        const setCh = _filtresT.chantier; const nCh = setCh.size;
        const lblCh = nCh === 0 ? '— chantier —' : nCh === 1 ? _labelChantier([...setCh][0]) : `${nCh} ✓`;
        filtre = `<button type="button" class="th-filtre-btn${nCh ? ' th-filtre-actif' : ''}" data-filtre="t-chantier">${_e(lblCh)}</button>`;
      } else if (c.key === 'lieu') {
        const setL = _filtresT.lieu; const nL = setL.size;
        const lblL = nL === 0 ? '— lieu —' : nL === 1 ? [...setL][0] : `${nL} ✓`;
        filtre = `<button type="button" class="th-filtre-btn${nL ? ' th-filtre-actif' : ''}" data-filtre="t-lieu">${_e(lblL)}</button>`;
      }
      h += `<th class="col-t-${c.key}${clsTri}"${c.tri ? ` data-col="${c.tri}"` : ''}>${label}${filtre}</th>`;
    });
    h += '</tr></thead><tbody>';

    // Combinaisons type+épaisseur dont la surface est sous le seuil configuré
    const _epSousSeuil = new Set();
    const _parTypeEpSurf = {};
    (_data?.barres || []).forEach(b => {
      if (b.categorie !== 'tole' || b.statut === 'archivee') return;
      const _k = `${b.type_tole || '?'}|${b.epaisseur_mm}`;
      if (!_parTypeEpSurf[_k]) _parTypeEpSurf[_k] = { surface: 0, ep: b.epaisseur_mm };
      _parTypeEpSurf[_k].surface += _surfaceTole(b) * (b.quantite || 1);
    });
    Object.entries(_parTypeEpSurf).forEach(([k, { surface, ep }]) => {
      const seuil = _seuils[ep] || 0;
      if (seuil > 0 && surface < seuil) _epSousSeuil.add(k);
    });

    if (!data.length) {
      h += `<tr><td colspan="${nbCols + 1}" class="vide">Aucune tôle ne correspond aux filtres.</td></tr>`;
    } else {
      data.forEach(t => {
        const attente    = t.statut === 'en_attente';
        const stockBas   = !attente && _epSousSeuil.has(`${t.type_tole || '?'}|${t.epaisseur_mm}`);
        const rowClass   = attente ? 'ligne-attente' : stockBas ? 'ligne-stock-bas' : t.is_chute ? 'ligne-chute' : '';
        const selectee = modif && _selectionIds.has(t.id);
        h += `<tr${rowClass || selectee ? ` class="${[rowClass, selectee ? 'ligne-selectee' : ''].filter(Boolean).join(' ')}"` : ''} data-id="${_e(t.id)}">`;
        if (modif) h += `<td class="col-t-check" onclick="event.stopPropagation()"><input type="checkbox" class="chk-barre" data-id="${_e(t.id)}"${selectee ? ' checked' : ''}></td>`;
        colsVis.forEach(c => {
          const editable = modif && COLS_EDITABLES_TOLE.has(c.key);
          const cls = `col-t-${c.key}${editable ? ' cell-editable' : ''}`;
          const dataField = editable ? ` data-field="${c.key}"` : '';
          h += `<td class="${cls}"${dataField}>${_cellTole(c.key, t, modif)}</td>`;
        });
        h += `</tr>`;
      });
    }

    return h + '</tbody></table>';
  }


  /* ──────────────────────────────────────────────────────────────
     HELPERS CALCUL
     ────────────────────────────────────────────────────────────── */

  /** Étiquette d'allée : 0→A, 25→Z, 26→AA, 27→AB … (style colonnes Excel) */
  function _labelAllee(i) {
    let s = '', n = i;
    do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
    return s;
  }

  /** Génère tous les emplacements d'un rack (ex. "Rack 1 - B4").
   *  Rack avec nb_allees=0 → zone plate : retourne juste [rack.nom]. */
  const _lieuxDuRack = CalculsStock.lieuxDuRack;

  /** Recalcule _lieux depuis _racks et retourne le tableau */
  function _majLieux() {
    const liste = _racks.flatMap(r => _lieuxDuRack(r));
    return liste.length ? liste : [...LIEUX_DEFAUT];
  }

  /** Poids effectif d'un profilé — poids_barre_kg prioritaire, sinon poids_ml × longueur,
   *  sinon lookup catalogue sections.json × longueur */
  function _poidsEffectifProfil(b) {
    if (b.poids_barre_kg > 0) return b.poids_barre_kg;
    const pml = b.poids_ml > 0 ? b.poids_ml : (_getDims(b.section_type, b.designation)?.pml || 0);
    if (pml > 0 && b.longueur_m > 0) return Math.round(pml * b.longueur_m * 10) / 10;
    return 0;
  }

  /* ──────────────────────────────────────────────────────────────
     BADGES ET BOUTONS LIGNE
     ────────────────────────────────────────────────────────────── */

  /**
   * Statut affiché synthétique d'un élément (barre/tôle), utilisé à la fois
   * pour le badge et pour le tri par colonne « Statut » — sans ça, une
   * demande d'attribution en cours restait indissociable de « Disponible »
   * au tri puisque disponibilite ne change qu'à la validation.
   */
  function _statutAffiche(item) {
    if (item.statut === 'en_attente') return 'ajout_en_attente';
    if (_demandes.find(d => d.id_barre === item.id)) return 'attribution_demandee';
    return item.disponibilite === 'disponible' ? 'disponible' : 'affecte';
  }

  function _badgeDispo(item) {
    const statut = _statutAffiche(item);
    if (statut === 'ajout_en_attente') return `<span class="badge badge-attente">⏳ En attente</span>`;
    if (statut === 'attribution_demandee') {
      const demandeEnCours = _demandes.find(d => d.id_barre === item.id);
      const destination = _labelChantier(demandeEnCours.chantier_demande) || demandeEnCours.chantier_demande || '—';
      return `<span class="badge badge-attente">⏳ Attribution demandée</span>
        <span class="infos-demande">
          👤 <b>${_e(demandeEnCours.demandeur || '—')}</b><br>
          📅 ${_e(_fmtDateHeure(demandeEnCours.date_demande))}<br>
          🏗 ${_e(destination)}
        </span>`;
    }
    if (statut === 'disponible') return `<span class="badge badge-dispo">Disponible</span>`;
    return                              `<span class="badge badge-affecte">Affecté</span>`;
  }

  /* ──────────────────────────────────────────────────────────────
     PEUPLEMENT DES FILTRES
     ────────────────────────────────────────────────────────────── */

  function _peuplerFiltres() {
    const archivees  = _data.barres.filter(b => b.statut === 'archivee');
    const arcProfils = archivees.filter(b => b.categorie === 'profil');
    const arcToles   = archivees.filter(b => b.categorie === 'tole');
    _remplirSelect('a-type',
      [...new Set(arcProfils.map(b => b.section_type))].sort()
    );
    _remplirSelect('a-epaisseur',
      [...new Set(arcToles.map(b => String(b.epaisseur_mm)))].sort((a, b) => +a - +b),
      'mm'
    );
    _remplirSelectChantiers('a-chantier',
      [...new Set(archivees.filter(b => b.chantier_affectation).map(b => b.chantier_affectation))]
    );
  }

  function _peuplerDesignations(type, keepValue) {
    const sel = document.getElementById('p-desig');
    if (!sel) return;
    const valAct = keepValue !== undefined ? keepValue : sel.value;
    sel.innerHTML = '<option value="">Toutes désignations</option>';
    if (!type) return;

    const desigs = [...new Set(
      _data.barres
        .filter(b => b.categorie === 'profil' && b.statut !== 'archivee' && b.section_type === type)
        .map(b => b.designation)
    )].sort((a, b) => {
      const na = parseFloat(a), nb = parseFloat(b);
      return isNaN(na) ? a.localeCompare(b) : na - nb;
    });

    desigs.forEach(d => {
      const o = document.createElement('option');
      o.value = d; o.textContent = d;
      if (d === valAct) o.selected = true;
      sel.appendChild(o);
    });
  }

  /**
   * Peuple la cascade désignation de l'onglet Archivées selon le type sélectionné
   * @param {string} type — valeur du select a-type
   */
  function _peuplerDesignationsArchivees(type) {
    const sel = document.getElementById('a-desig');
    if (!sel) return;
    const valAct = sel.value;
    sel.innerHTML = '<option value="">Toutes désignations</option>';
    if (!type) return;

    const desigs = [...new Set(
      _data.barres
        .filter(b => b.categorie === 'profil' && b.statut === 'archivee' && b.section_type === type)
        .map(b => b.designation)
    )].sort((a, b) => {
      const na = parseFloat(a), nb = parseFloat(b);
      return isNaN(na) ? a.localeCompare(b) : na - nb;
    });

    desigs.forEach(d => {
      const o = document.createElement('option');
      o.value = d; o.textContent = d;
      if (d === valAct) o.selected = true;
      sel.appendChild(o);
    });
  }

  function _remplirSelect(id, valeurs, suffixe = '') {
    const sel = document.getElementById(id);
    if (!sel) return;
    const premiere = sel.options[0];
    sel.innerHTML = '';
    sel.appendChild(premiere);
    valeurs.forEach(v => {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = suffixe ? `${v} ${suffixe}` : v;
      sel.appendChild(o);
    });
  }

  function _remplirSelectChantiers(id, noms) {
    const sel = document.getElementById(id);
    if (!sel) return;
    const premiere = sel.options[0];
    sel.innerHTML = '';
    sel.appendChild(premiere);
    const tries = [...noms].sort((a, b) => {
      const ca = _chantiers.find(c => c.nom === a);
      const cb = _chantiers.find(c => c.nom === b);
      return (ca?.numero_affaire || a).localeCompare(cb?.numero_affaire || b, 'fr', { numeric: true });
    });
    tries.forEach(nom => {
      const o = document.createElement('option');
      o.value = nom;
      o.textContent = _labelChantier(nom) || nom;
      sel.appendChild(o);
    });
  }


  /* ──────────────────────────────────────────────────────────────
     SYNTHÈSE
     ────────────────────────────────────────────────────────────── */

  /** Lignes HTML du récapitulatif des sorties (communes à l'écran et au PDF). */
  function _htmlSortiesToles() {
    const NB_COLS = 8;
    const kg = v => `${(Math.round(v * 10) / 10).toLocaleString('fr-FR')} kg`;
    const epLabel = ep => ep == null ? 'Tôle supprimée' : `${_e(String(ep))} mm`;
    const { chantiers, epaisseurs, total } =
      CalculsStock.regrouperSorties(_synSortiesCache || [], _data.barres.filter(b => b.categorie === 'tole'), _labelChantier);

    const rowsHtml = chantiers.map(c => `
      <tr class="syn-chantier-head">
        <td colspan="${NB_COLS}" style="background:#222;color:#fff;font-weight:bold;padding:6px 8px">${_e(c.nom)}</td>
      </tr>
      ${c.lignes.map(l => `<tr>
        <td>${_fmtDate(l.date_operation)}</td>
        <td>${_e(l.barre_id)}</td>
        <td>${_badgeTypeTole(l.tole?.type_tole)}</td>
        <td class="r">${epLabel(l.tole?.epaisseur_mm)}</td>
        <td>${l.tole ? `${l.tole.largeur_mm}×${l.tole.longueur_mm} mm` : '—'}</td>
        <td class="r">${l.qte}</td>
        <td class="r">${kg(l.poids)}</td>
        <td>${_e(l.operateur || '—')}</td>
      </tr>`).join('')}
      <tr class="syn-sous-total" style="background:#f0f0f0;font-weight:bold">
        <td colspan="5">Sous-total — ${_e(c.nom)}</td>
        <td class="r">${c.qte}</td>
        <td class="r">${kg(c.poids)}</td>
        <td></td>
      </tr>`).join(`<tr class="syn-espace"><td colspan="${NB_COLS}" style="border:none;padding:6px 0"></td></tr>`);

    const recapHtml = epaisseurs.length ? epaisseurs.map(e =>
      `<tr><td>${epLabel(e.epaisseur)}</td><td class="r">${e.qte}</td><td class="r">${kg(e.poids)}</td></tr>`).join('') + `
      <tr class="syn-sous-total" style="background:#f0f0f0;font-weight:bold">
        <td>Total</td><td class="r">${total.qte}</td><td class="r">${kg(total.poids)}</td>
      </tr>` : '';

    const nb = _synSortiesCache?.length || 0;
    const resume = `${nb} sortie${nb > 1 ? 's' : ''} · ${total.qte} pièce${total.qte > 1 ? 's' : ''} · ${kg(total.poids)}`;
    return {
      rowsHtml: rowsHtml || `<tr><td colspan="${NB_COLS}" style="color:#aaa;text-align:center;padding:14px">Aucune sortie sur cette période</td></tr>`,
      recapHtml, resume,
    };
  }

  async function _chargerSortiesToles() {
    if (!_synSortiesDebut || !_synSortiesFin) return;
    _synSortiesChargement = true;
    try {
      const { debut, finExclusive } = CalculsStock.bornesPeriode(_synSortiesDebut, _synSortiesFin);
      const rows = await window.SB.lireSortiesToles(debut, finExclusive);
      _synSortiesCache = rows || [];
    } catch(e) {
      console.error('[Stock] Erreur chargement sorties tôles :', e);
      _synSortiesCache = [];
      _notif('Impossible de charger les sorties', 'erreur');
    } finally {
      _synSortiesChargement = false;
      if (_synTab === 'sorties') _rendreSynthese();
    }
  }

  function _rendreSynthese() {
    const zone = document.getElementById('zone-synthese');
    if (!zone || !_data) return;

    // S'assurer que le toolbar statique est visible (peut être caché au premier chargement)
    const tsyn = document.getElementById('toolbar-synthese');
    if (tsyn) tsyn.style.display = '';

    const barres = _data.barres || [];

    // Segmentation
    const profilsDispo    = barres.filter(b => b.categorie === 'profil' && b.statut === 'valide' && b.disponibilite === 'disponible');
    const profilsAffectes = barres.filter(b => b.categorie === 'profil' && b.statut === 'valide' && b.disponibilite === 'affecte');
    const profilsAttente  = barres.filter(b => b.categorie === 'profil' && b.statut === 'en_attente');
    const tolesDispo      = barres.filter(b => b.categorie === 'tole'   && b.statut === 'valide' && b.disponibilite === 'disponible');
    const tolesAffectees  = barres.filter(b => b.categorie === 'tole'   && b.statut === 'valide' && b.disponibilite === 'affecte');
    const tolesAttente    = barres.filter(b => b.categorie === 'tole'   && b.statut === 'en_attente');

    // Métriques globales
    const mlDispo      = profilsDispo.reduce((s, b)    => s + (b.longueur_m     || 0), 0);
    const mlAffectes   = profilsAffectes.reduce((s, b) => s + (b.longueur_m     || 0), 0);
    const mlAttente    = profilsAttente.reduce((s, b)  => s + (b.longueur_m     || 0), 0);
    const poidsProfils = profilsDispo.reduce((s, b)    => s + _poidsEffectifProfil(b), 0);
    const poidsToles   = tolesDispo.reduce((s, b)      => s + (b.poids_total_kg || 0), 0);
    const nbAttente    = profilsAttente.length + tolesAttente.length;

    // Formatage français
    const fmt  = (n, d = 1) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
    const fmtT = (kg)       => kg >= 1000 ? `${fmt(kg / 1000)} t` : `${fmt(kg, 0)} kg`;

    // ── Contenu sous-onglet Profilés ──────────────────────────────
    const _contenuProfils = () => {
      const sourceType = _synProfilsTous
        ? [...profilsDispo, ...profilsAffectes]
        : profilsDispo;
      const parType = {};
      sourceType.forEach(b => {
        const t = b.section_type || '?';
        const d = b.designation  || '?';
        if (!parType[t]) parType[t] = { nb: 0, ml: 0, poids: 0, desigs: {} };
        parType[t].nb++;
        parType[t].ml    += b.longueur_m || 0;
        parType[t].poids += _poidsEffectifProfil(b);
        if (!parType[t].desigs[d]) parType[t].desigs[d] = { nb: 0, ml: 0, poids: 0 };
        parType[t].desigs[d].nb++;
        parType[t].desigs[d].ml    += b.longueur_m || 0;
        parType[t].desigs[d].poids += _poidsEffectifProfil(b);
      });
      const lignesType = Object.entries(parType).sort((a, b) => b[1].ml - a[1].ml);
      const mlMax = lignesType.length ? lignesType[0][1].ml : 1;

      const mlAffectes   = profilsAffectes.reduce((s, b) => s + (b.longueur_m || 0), 0);
      const mlAttente    = profilsAttente.reduce((s, b)  => s + (b.longueur_m || 0), 0);
      const mlTotal      = mlDispo + mlAffectes + mlAttente;
      const poidsAffectes = profilsAffectes.reduce((s, b) => s + _poidsEffectifProfil(b), 0);
      const poidsAttente  = profilsAttente.reduce((s, b)  => s + _poidsEffectifProfil(b), 0);
      const poidsTotal    = poidsProfils + poidsAffectes + poidsAttente;
      const nbTotal       = profilsDispo.length + profilsAffectes.length + profilsAttente.length;

      const cartes = `
        <div class="syn-kpi k-vert syn-kpi-table" style="margin-bottom:16px">
          <table class="syn-kpi-inner">
            <thead><tr>
              <th></th>
              <th>Barres</th><th>Métrage</th><th>Poids</th>
            </tr></thead>
            <tbody>
              <tr>
                <td><span class="syn-dot s-vert"></span> <span class="syn-lien" data-syn-action="voir-dispo" data-syn-onglet="profils" data-syn-dispo="disponible">Disponible →</span></td>
                <td><strong>${profilsDispo.length}</strong></td>
                <td>${fmt(mlDispo)} m</td>
                <td>${fmtT(poidsProfils)}</td>
              </tr>
              <tr>
                <td><span class="syn-dot s-rouge"></span> <span class="syn-lien" data-syn-action="voir-dispo" data-syn-onglet="profils" data-syn-dispo="affecte">Affecté →</span></td>
                <td><strong>${profilsAffectes.length}</strong></td>
                <td>${fmt(mlAffectes)} m</td>
                <td>${fmtT(poidsAffectes)}</td>
              </tr>
              <tr class="syn-kpi-inner-total">
                <td>Total</td>
                <td><strong>${nbTotal}</strong></td>
                <td>${fmt(mlTotal)} m</td>
                <td>${fmtT(poidsTotal)}</td>
              </tr>
            </tbody>
          </table>
        </div>`;

      const rowsType = lignesType.map(([type, d]) => {
        const pct = Math.round((d.ml / mlMax) * 100);
        const sousLignes = Object.entries(d.desigs)
          .sort((a, b) => b[1].ml - a[1].ml)
          .map(([desig, sd]) => `
            <tr class="syn-sous-ligne" data-syn-parent="${_e(type)}"
                data-syn-action="voir-desig" data-syn-type="${_e(type)}" data-syn-desig="${_e(desig)}"
                style="display:none" title="Filtrer ${_e(type)} ${_e(desig)}">
              <td class="syn-sous-cell">
                <span class="syn-sous-indent">└</span>
                ${_e(type)} <strong>${_e(desig)}</strong>
              </td>
              <td class="r syn-sous-val">${sd.nb}</td>
              <td class="r syn-sous-val">${fmt(sd.ml)} m</td>
              <td class="r syn-sous-val">${fmtT(sd.poids)}</td>
            </tr>`).join('');
        return `<tr class="syn-type-row">
          <td>
            <span class="syn-toggle-icon" data-syn-action="toggle-type" data-syn-type-group="${_e(type)}">▶</span>
            <span class="syn-type-chip" data-syn-action="voir-type" data-syn-type="${_e(type)}" title="Voir ${_e(type)} dans le stock">${_e(type)}</span>
          </td>
          <td class="r">${d.nb}</td>
          <td class="r">${fmt(d.ml)} m</td>
          <td class="r">${fmtT(d.poids)}</td>
        </tr>${sousLignes}`;
      }).join('');

      const nbTotal2   = sourceType.length;
      const mlTotal2   = sourceType.reduce((s, b) => s + (b.longueur_m || 0), 0);
      const poidsTotal2 = sourceType.reduce((s, b) => s + _poidsEffectifProfil(b), 0);
      const totalRow = lignesType.length > 1 ? `<tr class="syn-total">
        <td>Total</td><td class="r">${nbTotal2}</td>
        <td class="r">${fmt(mlTotal2)} m</td><td class="r">${fmtT(poidsTotal2)}</td>
      </tr>` : '';

      const scopeLabel = _synProfilsTous ? 'Tous' : 'Disponibles';
      return `
        ${cartes}
        <div class="syn-card syn-card-tbl">
          <div class="syn-table-title-row"><div style="display:flex;align-items:center;gap:6px;padding:7px 12px;background:#f7f7f7;border-bottom:1px solid #e8e8e8;font-size:12px;font-weight:bold;color:#444">
            <span class="syn-scope-btn" data-syn-action="toggle-all-types"
                  id="syn-btn-expand-all" title="Déployer ou réduire tous les types">▼ Déployer</span>
            <span class="syn-scope-btn" data-syn-action="toggle-profils-scope"
                  title="Basculer le périmètre">${scopeLabel} ▾</span>
            <span class="syn-scope-btn" data-syn-action="print-syn-profils"
                  title="Imprimer la synthèse profilés">📄 PDF</span>
          </div></div>
          <table class="syn-table" style="width:100%;table-layout:fixed">
            <colgroup>
              <col>
              <col style="width:58px">
              <col style="width:88px">
              <col style="width:78px">
            </colgroup>
            <thead>
              <tr>
                <th style="white-space:nowrap;overflow:hidden">Type</th>
                <th class="r" style="white-space:nowrap">Barres</th>
                <th class="r" style="white-space:nowrap">ML</th>
                <th class="r" style="white-space:nowrap">Poids</th>
              </tr>
            </thead>
            <tbody>
              ${rowsType || `<tr><td colspan="4" style="color:#aaa;text-align:center;padding:14px">Aucun profilé ${_synProfilsTous ? '' : 'disponible'}</td></tr>`}
              ${totalRow}
            </tbody>
          </table>
        </div>`;
    };

    // ── Contenu sous-onglet Tôles ─────────────────────────────────
    const _contenuToles = () => {
      const tolesActives  = barres.filter(b => b.categorie === 'tole' && b.statut !== 'archivee');
      const _sommeQte     = arr => arr.reduce((s, b) => s + (b.quantite || 1), 0);
      const surfaceDispo  = tolesDispo.reduce((s, b) => s + _surfaceTole(b) * (b.quantite || 1), 0);
      const surfaceAfft   = tolesAffectees.reduce((s, b) => s + _surfaceTole(b) * (b.quantite || 1), 0);
      const poidsTolesTot = tolesDispo.reduce((s, b) => s + (b.poids_total_kg || 0), 0);
      const pAfft         = tolesAffectees.reduce((s, b) => s + (b.poids_total_kg || 0), 0);
      const nbToleDispo   = _sommeQte(tolesDispo);
      const nbToleAfft    = _sommeQte(tolesAffectees);
      const nbTolTotal    = nbToleDispo + nbToleAfft + _sommeQte(tolesAttente);

      const canEdit = Auth.hasRight('can_validate');

      // Grouper par type_tole → épaisseur (périmètre selon scope)
      const sourceToles = _synTolesTous ? tolesActives : tolesDispo;
      const scopeLabelT = _synTolesTous ? 'Tous' : 'Disponibles';
      const parType = {};
      sourceToles.forEach(b => {
        const ty  = b.type_tole || '?';
        const ep  = b.epaisseur_mm || '?';
        const qte = b.quantite || 1;
        if (!parType[ty]) parType[ty] = { nb: 0, surface: 0, poids: 0, eps: {} };
        parType[ty].nb += qte;
        parType[ty].surface += _surfaceTole(b) * qte;
        parType[ty].poids   += b.poids_total_kg || 0;
        if (!parType[ty].eps[ep]) parType[ty].eps[ep] = { nb: 0, surface: 0, poids: 0 };
        parType[ty].eps[ep].nb += qte;
        parType[ty].eps[ep].surface += _surfaceTole(b) * qte;
        parType[ty].eps[ep].poids   += b.poids_total_kg || 0;
      });
      const lignesType = Object.entries(parType).sort((a, b) => b[1].surface - a[1].surface);
      const surfMax = lignesType.length ? lignesType[0][1].surface : 1;

      const rowsType = lignesType.map(([type, d]) => {
        const pct = Math.round((d.surface / surfMax) * 100);
        const epsEntries = Object.entries(d.eps).sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]));
        const typeHasAlert = epsEntries.some(([ep, sd]) => {
          const s = _seuils[ep] || 0;
          return s > 0 && sd.surface < s;
        });
        const sousLignes = epsEntries.map(([ep, sd]) => {
          const seuil  = _seuils[ep] || 0;
          const alerte = seuil > 0 && sd.surface < seuil;
          const alertIcon = seuil > 0
            ? (alerte
              ? `<span title="Sous le seuil (${fmt(seuil)} m²)" style="color:#c0392b;font-weight:700;margin-left:4px">⚠</span>`
              : `<span title="Au-dessus du seuil (${fmt(seuil)} m²)" style="color:var(--vert);margin-left:4px">✓</span>`)
            : '';
          const seuilInput = canEdit
            ? `<div style="margin-top:3px;white-space:nowrap">
                <input type="number" class="syn-seuil-input" data-ep="${_e(String(ep))}"
                       value="${seuil > 0 ? seuil : ''}" min="0" step="0.1" placeholder="seuil…"
                       title="Seuil d'alerte pour ${ep} mm (en m²)"
                       onclick="event.stopPropagation()"
                       style="width:54px;padding:1px 3px;border:1px solid #ddd;border-radius:3px;font-size:10px;text-align:right"> m²
              </div>`
            : '';
          return `
            <tr class="syn-sous-ligne${alerte ? ' ligne-stock-bas' : ''}" data-syn-parent="${_e(type)}"
                data-syn-action="voir-tole-ep" data-syn-type="${_e(type)}" data-syn-ep="${_e(String(ep))}"
                style="display:none" title="Filtrer ${_LABEL_TYPE_TOLE[type] || type} ${_e(String(ep))} mm">
              <td class="syn-sous-cell">
                <span class="syn-sous-indent">└</span>
                ${_e(String(ep))} mm
              </td>
              <td class="r syn-sous-val">${sd.nb}</td>
              <td class="r syn-sous-val" style="vertical-align:top">
                ${fmt(sd.surface)} m²${alertIcon}
                ${seuilInput}
              </td>
              <td class="r syn-sous-val">${fmtT(sd.poids)}</td>
            </tr>`;
        }).join('');
        return `<tr class="syn-type-row">
          <td>
            <span class="syn-toggle-icon" data-syn-action="toggle-type" data-syn-type-group="${_e(type)}">▶</span>
            <span class="chip-tole ${_CLASSE_TYPE_TOLE[type] || ''}" style="cursor:pointer"
                  data-syn-action="voir-type" data-syn-onglet="toles" data-syn-type="${_e(type)}"
                  title="Voir ${_LABEL_TYPE_TOLE[type] || _e(type)} dans le stock">${_LABEL_TYPE_TOLE[type] || _e(type)}</span>
          </td>
          <td class="r">${d.nb}</td>
          <td class="r">${fmt(d.surface)} m²${typeHasAlert ? ' <span style="color:#c0392b;font-weight:700">⚠</span>' : ''}</td>
          <td class="r">${fmtT(d.poids)}</td>
        </tr>${sousLignes}`;
      }).join('');

      const surfTot  = sourceToles.reduce((s, b) => s + _surfaceTole(b) * (b.quantite || 1), 0);
      const poidsTot = sourceToles.reduce((s, b) => s + (b.poids_total_kg || 0), 0);
      const nbTot    = sourceToles.reduce((s, b) => s + (b.quantite || 1), 0);
      const totalRow = lignesType.length > 1 ? `<tr class="syn-total">
        <td>Total</td>
        <td class="r">${nbTot}</td>
        <td class="r">${fmt(surfTot)} m²</td>
        <td class="r">${fmtT(poidsTot)}</td>
      </tr>` : '';

      // Bannière réappro — par combinaison type+épaisseur (chaque type est indépendant)
      const basStock = [];
      lignesType.forEach(([type, d]) => {
        Object.entries(d.eps).forEach(([ep, sd]) => {
          const seuil = _seuils[ep] || 0;
          if (seuil > 0 && sd.surface < seuil) basStock.push({ type, ep, surface: sd.surface, seuil });
        });
      });
      basStock.sort((a, b) => parseFloat(a.ep) - parseFloat(b.ep) || a.type.localeCompare(b.type, 'fr'));
      const reapproHtml = basStock.length ? `
        <div class="syn-reappro">
          <div class="syn-reappro-titre">⚠ À réapprovisionner — ${basStock.length} référence${basStock.length > 1 ? 's' : ''} sous le seuil</div>
          <table class="hist-table" style="margin:0;width:100%;table-layout:fixed">
            <colgroup>
              <col style="width:60px">
              <col style="width:50px">
              <col style="width:auto">
              <col style="width:auto">
              <col style="width:auto">
            </colgroup>
            <thead><tr><th>Type</th><th>Ép.</th><th>Stock</th><th>Seuil</th><th>Manque</th></tr></thead>
            <tbody>${basStock.map(({ type, ep, surface, seuil }) => `<tr>
                <td>${_badgeTypeTole(type)}</td>
                <td><strong>${_e(String(ep))} mm</strong></td>
                <td>${fmt(surface)} m²</td>
                <td>${fmt(seuil)} m²</td>
                <td style="color:#c0392b;font-weight:600">−${fmt(seuil - surface)} m²</td>
              </tr>`).join('')}</tbody>
          </table>
        </div>` : '';

      return `${reapproHtml}
        <div class="syn-kpi k-vert syn-kpi-table" style="margin-bottom:16px">
          <table class="syn-kpi-inner">
            <thead><tr>
              <th></th>
              <th>Tôles</th><th>Surface</th><th>Poids</th>
            </tr></thead>
            <tbody>
              <tr>
                <td><span class="syn-dot s-vert"></span> <span class="syn-lien" data-syn-action="voir-dispo" data-syn-onglet="toles" data-syn-dispo="disponible">Disponible →</span></td>
                <td><strong>${nbToleDispo}</strong></td>
                <td>${fmt(surfaceDispo)} m²</td>
                <td>${fmtT(poidsTolesTot)}</td>
              </tr>
              <tr>
                <td><span class="syn-dot s-rouge"></span> <span class="syn-lien" data-syn-action="voir-dispo" data-syn-onglet="toles" data-syn-dispo="affecte">Affecté →</span></td>
                <td><strong>${nbToleAfft}</strong></td>
                <td>${fmt(surfaceAfft)} m²</td>
                <td>${fmtT(pAfft)}</td>
              </tr>
              <tr class="syn-kpi-inner-total">
                <td>Total</td>
                <td><strong>${nbTolTotal}</strong></td>
                <td>${fmt(surfaceDispo + surfaceAfft)} m²</td>
                <td>${fmtT(poidsTolesTot + pAfft)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="syn-card syn-card-tbl">
          <div class="syn-table-title-row"><div style="display:flex;align-items:center;gap:6px;padding:7px 12px;background:#f7f7f7;border-bottom:1px solid #e8e8e8;font-size:12px;font-weight:bold;color:#444">
            <span class="syn-scope-btn" data-syn-action="toggle-all-types"
                  title="Déployer ou réduire tous les types">▼ Déployer</span>
            <span class="syn-scope-btn" data-syn-action="toggle-toles-scope"
                  title="Basculer le périmètre">${scopeLabelT} ▾</span>
            <span class="syn-scope-btn" data-syn-action="print-syn-toles"
                  title="Imprimer la synthèse tôles">📄 PDF</span>
          </div></div>
          <table class="syn-table" style="width:100%;table-layout:fixed">
            <colgroup>
              <col>
              <col style="width:58px">
              <col style="width:88px">
              <col style="width:78px">
            </colgroup>
            <thead>
              <tr>
                <th style="white-space:nowrap;overflow:hidden">Type</th>
                <th class="r" style="white-space:nowrap">Tôles</th>
                <th class="r" style="white-space:nowrap">Surface</th>
                <th class="r" style="white-space:nowrap">Poids</th>
              </tr>
            </thead>
            <tbody>
              ${rowsType || '<tr><td colspan="4" style="color:#aaa;text-align:center;padding:14px">Aucune tôle active</td></tr>'}
              ${totalRow}
            </tbody>
          </table>
        </div>`;
    };

    // ── Contenu onglet Bilan chantiers ────────────────────────────
    const _contenuBilan = () => {
      // ── Sources de données ────────────────────────────────────────
      const profils   = barres.filter(b => b.categorie === 'profil');
      const pAff      = profils.filter(b => b.statut === 'valide' && b.disponibilite === 'affecte' && b.chantier_affectation);
      const pArc      = profils.filter(b => b.statut === 'archivee' && b.chantier_affectation);

      const toles     = barres.filter(b => b.categorie === 'tole');
      const tAff      = toles.filter(b => b.statut === 'valide' && b.disponibilite === 'affecte' && b.chantier_affectation);
      const tArc      = toles.filter(b => b.statut === 'archivee' && b.chantier_affectation);

      const _surfTole = b => _surfaceTole(b) * (b.quantite || 1);
      const _poidsTole = b => b.poids_total_kg || 0;

      // Tous les chantiers présents (union profils + tôles)
      const tousChantiers = [...new Set([
        ...pAff.map(b => b.chantier_affectation),
        ...pArc.map(b => b.chantier_affectation),
        ...tAff.map(b => b.chantier_affectation),
        ...tArc.map(b => b.chantier_affectation),
      ])].sort((a, b) => {
        const ca = _chantiers.find(c => c.nom === a);
        const cb = _chantiers.find(c => c.nom === b);
        return (ca?.numero_affaire || a).localeCompare(cb?.numero_affaire || b, 'fr', { numeric: true });
      });

      if (_bilanChantier) {
        // ── Vue détail d'un chantier ──────────────────────────────
        const chPAff = pAff.filter(b => b.chantier_affectation === _bilanChantier);
        const chPArc = pArc.filter(b => b.chantier_affectation === _bilanChantier);
        const chTAff = tAff.filter(b => b.chantier_affectation === _bilanChantier);
        const chTArc = tArc.filter(b => b.chantier_affectation === _bilanChantier);

        // Chutes issues de ce chantier encore disponibles en stock
        const chutes = barres.filter(b =>
          b.categorie === 'tole' && b.is_chute &&
          b.statut !== 'archivee' && b.chantier_affectation === _bilanChantier
        );

        const mlAff      = chPAff.reduce((s, b) => s + (b.longueur_m || 0), 0);
        const mlArc      = chPArc.reduce((s, b) => s + (b.longueur_m || 0), 0);
        const surfAff    = chTAff.reduce((s, b) => s + _surfTole(b), 0);
        const surfArc    = chTArc.reduce((s, b) => s + _surfTole(b), 0);
        const poidsPAff  = chPAff.reduce((s, b) => s + _poidsEffectifProfil(b), 0);
        const poidsPArc  = chPArc.reduce((s, b) => s + _poidsEffectifProfil(b), 0);
        const poidsTAff  = chTAff.reduce((s, b) => s + _poidsTole(b), 0);
        const poidsTArc  = chTArc.reduce((s, b) => s + _poidsTole(b), 0);
        const poidsP     = poidsPAff + poidsPArc;
        const poidsT     = poidsTAff + poidsTArc;

        const chObj = _chantiers.find(c => c.nom === _bilanChantier);
        const titre = chObj ? [chObj.numero_affaire, chObj.ville, chObj.nom].filter(Boolean).join(' — ') : _bilanChantier;

        // ── Tableau profilés (type → désignation → barres) ───────────
        const nilD = '<span class=bilan-nil>—</span>';
        const parType = {};
        const accP = (list, sfx) => list.forEach(b => {
          const t = b.section_type || '?', d = b.designation || '?';
          if (!parType[t]) parType[t] = {};
          if (!parType[t][d]) parType[t][d] = { mlAff:0, poidsAff:0, mlArc:0, poidsArc:0, barsAff:[], barsArc:[] };
          parType[t][d][`ml${sfx}`]    += b.longueur_m || 0;
          parType[t][d][`poids${sfx}`] += _poidsEffectifProfil(b);
          parType[t][d][`bars${sfx}`].push(b);
        });
        accP(chPAff, 'Aff'); accP(chPArc, 'Arc');

        const profilRows = Object.entries(parType).sort((a, b) => a[0].localeCompare(b[0], 'fr')).map(([type, desigs]) => {
          const desigEntries = Object.entries(desigs).sort((a, b) => a[0].localeCompare(b[0], 'fr'));
          const tot = desigEntries.reduce((a, [, d]) => {
            a.mlArc += d.mlArc; a.poidsArc += d.poidsArc;
            a.mlAff += d.mlAff; a.poidsAff += d.poidsAff; return a;
          }, { mlArc:0, poidsArc:0, mlAff:0, poidsAff:0 });

          const desigRows = desigEntries.map(([desig, d]) => {
            const barRows = [...d.barsArc, ...d.barsAff]
              .sort((a, b) => a.id.localeCompare(b.id, 'fr', { numeric: true }))
              .map(b => {
                const isAff = b.statut !== 'archivee';
                const ml = b.longueur_m || 0;
                const po = _poidsEffectifProfil(b);
                return `<tr class="bilan-bar-row${isAff ? ' bilan-bar-aff' : ''}" data-syn-action="voir-barre-bilan" data-barre-id="${_e(b.id)}" data-barre-cat="profil" style="cursor:pointer" title="Voir la fiche">
                  <td class="bilan-bar-cell"><span class="bilan-bar-id">${_e(b.id)}</span></td>
                  <td class="r">${!isAff ? fmt(ml)+' m' : nilD}</td>
                  <td class="r">${!isAff ? fmtT(po) : nilD}</td>
                  <td class="r bilan-aff-cell">${isAff ? fmt(ml)+' m' : nilD}</td>
                  <td class="r bilan-aff-cell">${isAff ? fmtT(po) : nilD}</td>
                  <td class="r">${fmt(ml)} m</td>
                  <td class="r bilan-poids">${fmtT(po)}</td>
                </tr>`;
              }).join('');
            return `<tr class="bilan-desig-row">
              <td class="bilan-desig-cell"><span class="bilan-indent">└</span>${_e(desig)}</td>
              <td class="r">${d.mlArc > 0 ? fmt(d.mlArc)+' m' : nilD}</td>
              <td class="r">${d.poidsArc > 0 ? fmtT(d.poidsArc) : nilD}</td>
              <td class="r bilan-aff-cell">${d.mlAff > 0 ? fmt(d.mlAff)+' m' : nilD}</td>
              <td class="r bilan-aff-cell">${d.poidsAff > 0 ? fmtT(d.poidsAff) : nilD}</td>
              <td class="r"><strong>${fmt(d.mlAff + d.mlArc)} m</strong></td>
              <td class="r bilan-poids">${fmtT(d.poidsAff + d.poidsArc)}</td>
            </tr>${barRows}`;
          }).join('');

          return `<tr class="bilan-type-row">
            <td><span class="syn-type-chip">${_e(type)}</span></td>
            <td class="r">${tot.mlArc > 0 ? fmt(tot.mlArc)+' m' : nilD}</td>
            <td class="r">${tot.poidsArc > 0 ? fmtT(tot.poidsArc) : nilD}</td>
            <td class="r bilan-aff-cell">${tot.mlAff > 0 ? fmt(tot.mlAff)+' m' : nilD}</td>
            <td class="r bilan-aff-cell">${tot.poidsAff > 0 ? fmtT(tot.poidsAff) : nilD}</td>
            <td class="r"><strong>${fmt(tot.mlAff + tot.mlArc)} m</strong></td>
            <td class="r bilan-poids">${fmtT(tot.poidsAff + tot.poidsArc)}</td>
          </tr>${desigRows}`;
        }).join('');

        // ── Tableau tôles (type_tole → épaisseur → tôles individuelles) ─
        const parToleTy = {};
        const accT = (list, sfx) => list.forEach(b => {
          const ty = b.type_tole || '?';
          const ep = b.epaisseur_mm ?? '?';
          if (!parToleTy[ty]) parToleTy[ty] = {};
          if (!parToleTy[ty][ep]) parToleTy[ty][ep] = { surfAff:0, poidsAff:0, surfArc:0, poidsArc:0, barsAff:[], barsArc:[] };
          parToleTy[ty][ep][`surf${sfx}`]  += _surfTole(b);
          parToleTy[ty][ep][`poids${sfx}`] += _poidsTole(b);
          parToleTy[ty][ep][`bars${sfx}`].push(b);
        });
        accT(chTAff, 'Aff'); accT(chTArc, 'Arc');

        const toleRows = Object.entries(parToleTy)
          .sort((a, b) => a[0].localeCompare(b[0], 'fr'))
          .map(([ty, epMap]) => {
            const epEntries = Object.entries(epMap).sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]));
            const totTy = epEntries.reduce((acc, [, d]) => {
              acc.surfArc += d.surfArc; acc.poidsArc += d.poidsArc;
              acc.surfAff += d.surfAff; acc.poidsAff += d.poidsAff; return acc;
            }, { surfArc:0, poidsArc:0, surfAff:0, poidsAff:0 });

            const epRows = epEntries.map(([ep, d]) => {
              const barRows = [...d.barsArc, ...d.barsAff]
                .sort((a, b) => a.id.localeCompare(b.id, 'fr', { numeric: true }))
                .map(b => {
                  const isAff = b.statut !== 'archivee';
                  const su = _surfTole(b);
                  const po = _poidsTole(b);
                  const dims = b.largeur_mm && b.longueur_mm ? `${b.largeur_mm}×${b.longueur_mm} mm` : '';
                  return `<tr class="bilan-bar-row${isAff ? ' bilan-bar-aff' : ''}" data-syn-action="voir-barre-bilan" data-barre-id="${_e(b.id)}" data-barre-cat="tole" style="cursor:pointer" title="Voir la fiche">
                    <td class="bilan-bar-cell"><span class="bilan-bar-id">${_e(b.id)}</span>${dims ? ` <span style="color:#aaa;font-size:10px">${dims}</span>` : ''}</td>
                    <td class="r">${!isAff ? fmt(su)+' m²' : nilD}</td>
                    <td class="r">${!isAff ? fmtT(po) : nilD}</td>
                    <td class="r bilan-aff-cell">${isAff ? fmt(su)+' m²' : nilD}</td>
                    <td class="r bilan-aff-cell">${isAff ? fmtT(po) : nilD}</td>
                    <td class="r">${fmt(su)} m²</td>
                    <td class="r bilan-poids">${fmtT(po)}</td>
                  </tr>`;
                }).join('');
              return `<tr class="bilan-desig-row">
                <td class="bilan-desig-cell"><span class="bilan-indent">└</span>${_e(String(ep))} mm</td>
                <td class="r">${d.surfArc > 0 ? fmt(d.surfArc)+' m²' : nilD}</td>
                <td class="r">${d.poidsArc > 0 ? fmtT(d.poidsArc) : nilD}</td>
                <td class="r bilan-aff-cell">${d.surfAff > 0 ? fmt(d.surfAff)+' m²' : nilD}</td>
                <td class="r bilan-aff-cell">${d.poidsAff > 0 ? fmtT(d.poidsAff) : nilD}</td>
                <td class="r"><strong>${fmt(d.surfAff + d.surfArc)} m²</strong></td>
                <td class="r bilan-poids">${fmtT(d.poidsAff + d.poidsArc)}</td>
              </tr>${barRows}`;
            }).join('');

            return `<tr class="bilan-type-row">
              <td>${_badgeTypeTole(ty)}</td>
              <td class="r">${totTy.surfArc > 0 ? fmt(totTy.surfArc)+' m²' : nilD}</td>
              <td class="r">${totTy.poidsArc > 0 ? fmtT(totTy.poidsArc) : nilD}</td>
              <td class="r bilan-aff-cell">${totTy.surfAff > 0 ? fmt(totTy.surfAff)+' m²' : nilD}</td>
              <td class="r bilan-aff-cell">${totTy.poidsAff > 0 ? fmtT(totTy.poidsAff) : nilD}</td>
              <td class="r"><strong>${fmt(totTy.surfAff + totTy.surfArc)} m²</strong></td>
              <td class="r bilan-poids">${fmtT(totTy.poidsAff + totTy.poidsArc)}</td>
            </tr>${epRows}`;
          }).join('');

        const hasP = chPAff.length + chPArc.length > 0;
        const hasT = chTAff.length + chTArc.length > 0;

        return `
          <div class="bilan-retour" style="margin-bottom:12px">
            <span class="syn-lien" data-syn-action="retour-bilan">← Tous les chantiers</span>
          </div>
          <div class="syn-card syn-card-tbl" style="margin-bottom:16px">
            <table class="syn-table">
              <thead>
                <tr class="syn-table-title-row"><th colspan="11">${_e(titre)}<span class="syn-scope-btn" data-syn-action="export-bilan-pdf" title="Exporter en PDF" style="margin-left:8px">📄 PDF</span></th></tr>
                <tr class="bilan-group-hdr">
                  <th colspan="2" class="r bilan-grp-sep">Profilés utilisés</th>
                  <th colspan="2" class="r bilan-th-aff bilan-grp-sep">Profilés affectés</th>
                  <th colspan="2" class="r bilan-grp-sep">Tôles utilisées</th>
                  <th colspan="2" class="r bilan-th-aff bilan-grp-sep">Tôles affectées</th>
                  <th class="r">Utilisé</th>
                  <th class="r bilan-th-aff">Stock</th>
                  <th class="r">Total</th>
                </tr>
                <tr class="bilan-group-hdr">
                  <th class="r">ML</th><th class="r bilan-grp-sep">Poids</th>
                  <th class="r bilan-th-aff">ML</th><th class="r bilan-th-aff bilan-grp-sep">Poids</th>
                  <th class="r">m²</th><th class="r bilan-grp-sep">Poids</th>
                  <th class="r bilan-th-aff">m²</th><th class="r bilan-th-aff bilan-grp-sep">Poids</th>
                  <th class="r">Poids</th>
                  <th class="r bilan-th-aff">Poids</th>
                  <th class="r">Poids</th>
                </tr>
              </thead>
              <tbody><tr>
                <td class="r">${mlArc > 0 ? fmt(mlArc) + ' m' : '<span class=bilan-nil>—</span>'}</td>
                <td class="r bilan-grp-sep bilan-poids">${fmtT(poidsPArc)}</td>
                <td class="r bilan-aff-cell">${mlAff > 0 ? fmt(mlAff) + ' m' : '<span class=bilan-nil>—</span>'}</td>
                <td class="r bilan-aff-cell bilan-grp-sep">${fmtT(poidsPAff)}</td>
                <td class="r">${surfArc > 0 ? fmt(surfArc) + ' m²' : '<span class=bilan-nil>—</span>'}</td>
                <td class="r bilan-grp-sep bilan-poids">${fmtT(poidsTArc)}</td>
                <td class="r bilan-aff-cell">${surfAff > 0 ? fmt(surfAff) + ' m²' : '<span class=bilan-nil>—</span>'}</td>
                <td class="r bilan-aff-cell bilan-grp-sep">${fmtT(poidsTAff)}</td>
                <td class="r bilan-poids">${fmtT(poidsP - poidsPAff + poidsT - poidsTAff)}</td>
                <td class="r bilan-aff-cell">${fmtT(poidsPAff + poidsTAff)}</td>
                <td class="r"><strong>${fmtT(poidsP + poidsT)}</strong></td>
              </tr></tbody>
            </table>
          </div>
          ${hasP ? `
          <div class="syn-section-titre" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            Profilés
            <span class="bilan-niv-btns">
              <span class="bilan-niv-btn${_bilanNiveau==='desig'?' active':''}" data-syn-action="bilan-niveau" data-niveau="desig">Désignations</span><span class="bilan-niv-btn${_bilanNiveau==='barre'?' active':''}" data-syn-action="bilan-niveau" data-niveau="barre">Barres</span>
            </span>
          </div>
          <div class="syn-card syn-card-tbl" style="margin-bottom:12px">
            <table class="syn-table bilan-table-detail" data-niveau="${_bilanNiveau}">
              <thead>
                <tr class="bilan-group-hdr">
                  <th rowspan="2">Désignation / ID</th>
                  <th colspan="2" class="r bilan-grp-sep">Utilisés</th>
                  <th colspan="2" class="r bilan-th-aff bilan-grp-sep">Affectés (stock)</th>
                  <th colspan="2" class="r">Total</th>
                </tr>
                <tr class="bilan-group-hdr">
                  <th class="r">ML</th><th class="r bilan-grp-sep">Poids</th>
                  <th class="r bilan-th-aff">ML</th><th class="r bilan-th-aff bilan-grp-sep">Poids</th>
                  <th class="r">ML</th><th class="r">Poids</th>
                </tr>
              </thead>
              <tbody>${profilRows || '<tr><td colspan="7" class="bilan-vide">—</td></tr>'}</tbody>
              <tfoot><tr class="syn-total">
                <td>Total</td>
                <td class="r">${fmt(mlArc)} m</td>
                <td class="r">${fmtT(poidsPArc)}</td>
                <td class="r bilan-th-aff">${fmt(mlAff)} m</td>
                <td class="r bilan-th-aff">${fmtT(poidsPAff)}</td>
                <td class="r"><strong>${fmt(mlAff + mlArc)} m</strong></td>
                <td class="r bilan-poids">${fmtT(poidsP)}</td>
              </tr></tfoot>
            </table>
          </div>` : ''}
          ${hasT ? `
          <div class="syn-section-titre" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            Tôles
            <span class="bilan-niv-btns">
              <span class="bilan-niv-btn${_bilanNiveau==='desig'?' active':''}" data-syn-action="bilan-niveau" data-niveau="desig">Épaisseurs</span><span class="bilan-niv-btn${_bilanNiveau==='barre'?' active':''}" data-syn-action="bilan-niveau" data-niveau="barre">Tôles</span>
            </span>
          </div>
          <div class="syn-card syn-card-tbl">
            <table class="syn-table bilan-table-detail" data-niveau="${_bilanNiveau}">
              <thead>
                <tr class="bilan-group-hdr">
                  <th rowspan="2">Épaisseur / Type / ID</th>
                  <th colspan="2" class="r bilan-grp-sep">Utilisées</th>
                  <th colspan="2" class="r bilan-th-aff bilan-grp-sep">Affectées (stock)</th>
                  <th colspan="2" class="r">Total</th>
                </tr>
                <tr class="bilan-group-hdr">
                  <th class="r">m²</th><th class="r bilan-grp-sep">Poids</th>
                  <th class="r bilan-th-aff">m²</th><th class="r bilan-th-aff bilan-grp-sep">Poids</th>
                  <th class="r">m²</th><th class="r">Poids</th>
                </tr>
              </thead>
              <tbody>${toleRows || '<tr><td colspan="7" class="bilan-vide">—</td></tr>'}</tbody>
              <tfoot><tr class="syn-total">
                <td>Total</td>
                <td class="r">${fmt(surfArc)} m²</td>
                <td class="r">${fmtT(poidsTArc)}</td>
                <td class="r bilan-th-aff">${fmt(surfAff)} m²</td>
                <td class="r bilan-th-aff">${fmtT(poidsTAff)}</td>
                <td class="r"><strong>${fmt(surfAff + surfArc)} m²</strong></td>
                <td class="r bilan-poids">${fmtT(poidsT)}</td>
              </tr></tfoot>
            </table>
          </div>` : ''}
          ${chutes.length ? `
          <div class="syn-section-titre" style="margin-top:14px;color:#27ae60">Chutes réutilisables (${chutes.length})</div>
          <div class="syn-card syn-card-tbl">
            <table class="syn-table">
              <thead><tr><th>ID</th><th>Épaisseur / Type</th><th class="r">Dimensions</th><th class="r">Surface</th><th class="r">Lieu</th></tr></thead>
              <tbody>${chutes.sort((a, b) => (a.epaisseur_mm - b.epaisseur_mm) || a.id.localeCompare(b.id)).map(c => `<tr>
                <td style="font-family:monospace;font-size:12px">${_e(c.id)}</td>
                <td>${_e(String(c.epaisseur_mm))} mm ${_badgeTypeTole(c.type_tole)}</td>
                <td class="r" style="font-size:12px">${c.largeur_mm && c.longueur_mm ? `${c.largeur_mm}×${c.longueur_mm} mm` : '—'}</td>
                <td class="r">${fmt(_surfaceTole(c))} m²</td>
                <td style="font-size:12px">${_e(c.lieu_stockage || '—')}</td>
              </tr>`).join('')}</tbody>
            </table>
          </div>` : ''}`;
      }

      // ── Vue d'ensemble tous chantiers ─────────────────────────────
      const nil = '<span class=bilan-nil>—</span>';
      const adminBilan = Auth.hasRight('can_validate');

      // Calcul des stats par chantier (nécessaire avant le tri)
      const chData = tousChantiers.map(ch => {
        const chPa = pAff.filter(b => b.chantier_affectation === ch);
        const chPr = pArc.filter(b => b.chantier_affectation === ch);
        const chTa = tAff.filter(b => b.chantier_affectation === ch);
        const chTr = tArc.filter(b => b.chantier_affectation === ch);
        const mlUtil   = chPr.reduce((s, b) => s + (b.longueur_m || 0), 0);
        const mlAff    = chPa.reduce((s, b) => s + (b.longueur_m || 0), 0);
        const pProf    = chPr.reduce((s, b) => s + _poidsEffectifProfil(b), 0);
        const pProfAff = chPa.reduce((s, b) => s + _poidsEffectifProfil(b), 0);
        const surfUtil = chTr.reduce((s, b) => s + _surfTole(b), 0);
        const surfAff  = chTa.reduce((s, b) => s + _surfTole(b), 0);
        const pTole    = chTr.reduce((s, b) => s + _poidsTole(b), 0);
        const pToleAff = chTa.reduce((s, b) => s + _poidsTole(b), 0);
        const poidsUtil  = pProf + pTole;
        const poidsStock = pProfAff + pToleAff;
        const chObj = _chantiers.find(c => c.nom === ch);
        const meta = chObj ? [chObj.numero_affaire, chObj.ville].filter(Boolean).join(' · ') : '';
        return { ch, mlUtil, mlAff, pProf, pProfAff, surfUtil, surfAff, pTole, pToleAff, poidsUtil, poidsStock, meta };
      });

      // Tri
      const { col: sCol, dir: sDir } = _bilanSort;
      chData.sort((a, b) => {
        let cmp = 0;
        if      (sCol === 'chantier')        cmp = a.ch.localeCompare(b.ch, 'fr', { numeric: true });
        else if (sCol === 'ml-util')         cmp = a.mlUtil - b.mlUtil;
        else if (sCol === 'poids-prof-util') cmp = a.pProf - b.pProf;
        else if (sCol === 'ml-aff')          cmp = a.mlAff - b.mlAff;
        else if (sCol === 'poids-prof-aff')  cmp = a.pProfAff - b.pProfAff;
        else if (sCol === 'surf-util')       cmp = a.surfUtil - b.surfUtil;
        else if (sCol === 'poids-tole-util') cmp = a.pTole - b.pTole;
        else if (sCol === 'surf-aff')        cmp = a.surfAff - b.surfAff;
        else if (sCol === 'poids-tole-aff')  cmp = a.pToleAff - b.pToleAff;
        else if (sCol === 'poids-util')      cmp = a.poidsUtil - b.poidsUtil;
        else if (sCol === 'poids-stock')     cmp = a.poidsStock - b.poidsStock;
        else if (sCol === 'poids-tot')       cmp = (a.poidsUtil + a.poidsStock) - (b.poidsUtil + b.poidsStock);
        return sDir === 'asc' ? cmp : -cmp;
      });

      const si = c => ` <span class="bilan-sort-icon">${c === sCol ? (sDir === 'asc' ? '▲' : '▼') : '⇅'}</span>`;

      const rows = chData.map(({ ch, mlUtil, mlAff, pProf, pProfAff, surfUtil, surfAff, pTole, pToleAff, poidsUtil, poidsStock, meta }) =>
        `<tr class="${adminBilan ? 'bilan-ch-row' : ''}" data-bilan-ch="${_e(ch)}"
            data-v="${mlUtil},${pProf},${mlAff},${pProfAff},${surfUtil},${pTole},${surfAff},${pToleAff}"
            ${adminBilan ? `data-syn-action="voir-bilan-chantier" data-syn-chantier="${_e(ch)}" title="Voir le détail"` : ''}>
          <td onclick="event.stopPropagation()" style="width:1px;text-align:center;padding:0 2px;white-space:nowrap">
            <input type="checkbox" class="bilan-ch-check" data-ch="${_e(ch)}">
          </td>
          <td>${meta ? `<span class="bilan-meta">${_e(meta)}</span><br>` : ''}<strong>${_e(ch)}</strong></td>
          <td class="r">${mlUtil  > 0 ? fmt(mlUtil)  + ' m'  : nil}</td>
          <td class="r bilan-poids">${pProf    > 0 ? fmtT(pProf)    : nil}</td>
          <td class="r bilan-aff-cell">${mlAff   > 0 ? fmt(mlAff)   + ' m'  : nil}</td>
          <td class="r bilan-aff-cell">${pProfAff> 0 ? fmtT(pProfAff) : nil}</td>
          <td class="r">${surfUtil > 0 ? fmt(surfUtil) + ' m²' : nil}</td>
          <td class="r bilan-poids">${pTole    > 0 ? fmtT(pTole)    : nil}</td>
          <td class="r bilan-aff-cell">${surfAff > 0 ? fmt(surfAff) + ' m²' : nil}</td>
          <td class="r bilan-aff-cell">${pToleAff> 0 ? fmtT(pToleAff) : nil}</td>
          <td class="r bilan-poids">${poidsUtil  > 0 ? fmtT(poidsUtil)  : nil}</td>
          <td class="r bilan-aff-cell">${poidsStock > 0 ? fmtT(poidsStock) : nil}</td>
          <td class="r"><strong>${fmtT(poidsUtil + poidsStock)}</strong></td>
        </tr>`
      ).join('');

      // Totaux globaux
      const totMlUtil   = pArc.reduce((s, b) => s + (b.longueur_m || 0), 0);
      const totMlAff    = pAff.reduce((s, b) => s + (b.longueur_m || 0), 0);
      const totPProf    = pArc.reduce((s, b) => s + _poidsEffectifProfil(b), 0);
      const totPProfAff = pAff.reduce((s, b) => s + _poidsEffectifProfil(b), 0);
      const totSurfUtil = tArc.reduce((s, b) => s + _surfTole(b), 0);
      const totSurfAff  = tAff.reduce((s, b) => s + _surfTole(b), 0);
      const totPTole    = tArc.reduce((s, b) => s + _poidsTole(b), 0);
      const totPToleAff = tAff.reduce((s, b) => s + _poidsTole(b), 0);
      const totPoidsUtil  = totPProf  + totPTole;
      const totPoidsStock = totPProfAff + totPToleAff;
      const totalRow = tousChantiers.length > 1 ? `<tr class="syn-total">
        <td></td>
        <td>Total (${tousChantiers.length} chantier${tousChantiers.length > 1 ? 's' : ''})</td>
        <td class="r">${fmt(totMlUtil)} m</td>
        <td class="r bilan-poids">${fmtT(totPProf)}</td>
        <td class="r bilan-aff-cell">${fmt(totMlAff)} m</td>
        <td class="r bilan-aff-cell">${fmtT(totPProfAff)}</td>
        <td class="r">${fmt(totSurfUtil)} m²</td>
        <td class="r bilan-poids">${fmtT(totPTole)}</td>
        <td class="r bilan-aff-cell">${fmt(totSurfAff)} m²</td>
        <td class="r bilan-aff-cell">${fmtT(totPToleAff)}</td>
        <td class="r bilan-poids">${fmtT(totPoidsUtil)}</td>
        <td class="r bilan-aff-cell">${fmtT(totPoidsStock)}</td>
        <td class="r"><strong>${fmtT(totPoidsUtil + totPoidsStock)}</strong></td>
      </tr>` : '';

      return `
        <div class="syn-card syn-card-tbl">
          <div class="syn-table-title-row"><div style="display:flex;align-items:center;gap:6px;padding:7px 12px;background:#f7f7f7;border-bottom:1px solid #e8e8e8;font-size:12px;font-weight:bold;color:#444">
            Bilan chantiers
            <span class="syn-scope-btn" data-syn-action="print-bilan-selection"
                  title="Imprimer tous les chantiers ou la sélection cochée">📄 PDF</span>
          </div></div>
          <table class="syn-table">
            <thead>
              <tr class="bilan-group-hdr">
                <th rowspan="2" style="width:1px;text-align:center;padding:0 2px;white-space:nowrap">
                  <input type="checkbox" id="bilan-check-all" title="Tout sélectionner / désélectionner">
                </th>
                <th rowspan="2" class="bilan-sort-th" data-syn-action="bilan-sort" data-bilan-col="chantier">
                  <div style="display:flex;align-items:center;gap:4px">
                    Chantier${si('chantier')}
                  </div>
                  <button type="button" class="th-filtre-btn${_bilanFiltreSet.size > 0 ? ' th-filtre-actif' : ''}"
                          data-filtre="bilan-chantier" data-syn-action="toggle-bilan-filtre"
                          >${_bilanFiltreSet.size === 0 ? 'Tous' : `${_bilanFiltreSet.size} chantier${_bilanFiltreSet.size > 1 ? 's' : ''}`}</button>
                </th>
                <th colspan="2" class="r bilan-grp-sep">Profilés utilisés</th>
                <th colspan="2" class="r bilan-th-aff bilan-grp-sep">Profilés affectés</th>
                <th colspan="2" class="r bilan-grp-sep">Tôles utilisées</th>
                <th colspan="2" class="r bilan-th-aff bilan-grp-sep">Tôles affectées</th>
                <th colspan="3" class="r">Total poids</th>
              </tr>
              <tr class="bilan-group-hdr">
                <th class="r bilan-sort-th" data-syn-action="bilan-sort" data-bilan-col="ml-util">ML${si('ml-util')}</th>
                <th class="r bilan-sort-th" data-syn-action="bilan-sort" data-bilan-col="poids-prof-util">Poids${si('poids-prof-util')}</th>
                <th class="r bilan-th-aff bilan-sort-th" data-syn-action="bilan-sort" data-bilan-col="ml-aff">ML${si('ml-aff')}</th>
                <th class="r bilan-th-aff bilan-sort-th bilan-grp-sep" data-syn-action="bilan-sort" data-bilan-col="poids-prof-aff">Poids${si('poids-prof-aff')}</th>
                <th class="r bilan-sort-th" data-syn-action="bilan-sort" data-bilan-col="surf-util">m²${si('surf-util')}</th>
                <th class="r bilan-sort-th" data-syn-action="bilan-sort" data-bilan-col="poids-tole-util">Poids${si('poids-tole-util')}</th>
                <th class="r bilan-th-aff bilan-sort-th" data-syn-action="bilan-sort" data-bilan-col="surf-aff">m²${si('surf-aff')}</th>
                <th class="r bilan-th-aff bilan-sort-th bilan-grp-sep" data-syn-action="bilan-sort" data-bilan-col="poids-tole-aff">Poids${si('poids-tole-aff')}</th>
                <th class="r bilan-sort-th" data-syn-action="bilan-sort" data-bilan-col="poids-util">Utilisé${si('poids-util')}</th>
                <th class="r bilan-th-aff bilan-sort-th" data-syn-action="bilan-sort" data-bilan-col="poids-stock">Stock${si('poids-stock')}</th>
                <th class="r bilan-sort-th" data-syn-action="bilan-sort" data-bilan-col="poids-tot">Total${si('poids-tot')}</th>
              </tr>
            </thead>
            <tbody>
              ${rows || '<tr><td colspan="13" class="bilan-vide">Aucun profilé ou tôle affecté ou archivé</td></tr>'}
              ${totalRow}
            </tbody>
          </table>
        </div>`;
    };

    // ── Contenu sous-onglet Sorties tôles ──────────────────────────
    const _contenuSorties = () => {
      const today = new Date();
      const premierDuMois = new Date(today.getFullYear(), today.getMonth(), 1);
      if (!_synSortiesDebut) _synSortiesDebut = CalculsStock.dateLocale(premierDuMois);
      if (!_synSortiesFin)   _synSortiesFin   = CalculsStock.dateLocale(today);

      const toolbarHtml = `
        <div class="syn-card" style="padding:10px 12px;margin-bottom:12px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <label style="font-size:12px;color:#555">Du <input type="date" id="syn-sorties-debut" value="${_e(_synSortiesDebut)}" class="sel-filtre" style="width:140px"></label>
          <label style="font-size:12px;color:#555">au <input type="date" id="syn-sorties-fin" value="${_e(_synSortiesFin)}" class="sel-filtre" style="width:140px"></label>
          <button class="btn-action btn-gris" data-syn-action="rechercher-sorties">🔍 Rechercher</button>
          <span class="syn-scope-btn" data-syn-action="print-syn-sorties" title="Imprimer les sorties de la période">📄 PDF</span>
        </div>`;

      if (_synSortiesCache === null || _synSortiesChargement) {
        if (_synSortiesCache === null && !_synSortiesChargement) _chargerSortiesToles();
        return toolbarHtml + `<div class="syn-card" style="padding:24px;text-align:center;color:#aaa;font-style:italic">Chargement des sorties…</div>`;
      }

      const { rowsHtml, recapHtml, resume } = _htmlSortiesToles();

      return `
        ${toolbarHtml}
        <div class="syn-card syn-card-tbl">
          <div style="padding:7px 12px;background:#f7f7f7;border-bottom:1px solid #e8e8e8;font-size:12px;color:#888">
            ${resume}
          </div>
          <table class="syn-table" style="width:100%">
            <thead><tr>
              <th>Date</th><th>Référence</th><th>Type</th><th class="r">Épaisseur</th><th>Dimensions</th>
              <th class="r">Qté</th><th class="r">Poids</th><th>Opérateur</th>
            </tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        ${recapHtml ? `
        <div class="syn-card syn-card-tbl" style="margin-top:12px;max-width:360px">
          <div style="padding:7px 12px;background:#f7f7f7;border-bottom:1px solid #e8e8e8;font-size:12px;font-weight:bold;color:#444">Récapitulatif par épaisseur — tous chantiers</div>
          <table class="syn-table" style="width:100%">
            <thead><tr><th>Épaisseur</th><th class="r">Qté</th><th class="r">Poids</th></tr></thead>
            <tbody>
              ${recapHtml}
            </tbody>
          </table>
        </div>` : ''}
      `;
    };

    // ── Rendu final ───────────────────────────────────────────────
    const adminSyn = Auth.hasRight('can_validate');
    if (_synTab === 'bilan' && !adminSyn) _synTab = 'profils';

    // Mettre à jour les boutons statiques du toolbar-synthese
    document.querySelectorAll('#toolbar-synthese .sous-onglet-arc').forEach(btn => {
      btn.classList.toggle('actif', btn.dataset.synTab === _synTab);
    });
    const btnBilan = document.getElementById('syn-btn-bilan');
    if (btnBilan) btnBilan.style.display = adminSyn ? '' : 'none';

    zone.innerHTML = `<div class="syn-page">${
      _synTab === 'bilan'   ? _contenuBilan()   :
      _synTab === 'profils' ? _contenuProfils() :
      _synTab === 'sorties' ? _contenuSorties() : _contenuToles()
    }</div>`;

    if (_bilanFiltreSet.size > 0 && _synTab === 'bilan' && !_bilanChantier) _appliquerFiltreChBilan(zone);
  }

  function _appliquerFiltreChBilan(zone) {
    const allRows = [...zone.querySelectorAll('tr[data-bilan-ch]')];
    const fmt  = v => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');
    const fmtT = CalculsStock.formatPoids;

    let n = 0, totals = [0, 0, 0, 0, 0, 0, 0, 0];
    allRows.forEach(tr => {
      const ch  = tr.dataset.bilanCh || '';
      const vis = _bilanFiltreSet.size === 0 || _bilanFiltreSet.has(ch);
      tr.style.display = vis ? '' : 'none';
      if (vis && tr.dataset.v) {
        n++;
        tr.dataset.v.split(',').forEach((v, i) => { totals[i] += parseFloat(v) || 0; });
      }
    });

    const totRow = zone.querySelector('tr.syn-total');
    if (!totRow) return;
    if (n < 2) { totRow.style.display = 'none'; return; }
    totRow.style.display = '';

    const [mlU, pPr, mlA, pPA, sU, pTl, sA, pTA] = totals;
    const pUtil  = pPr + pTl;
    const pStock = pPA + pTA;
    const cells  = totRow.querySelectorAll('td');
    cells[1].textContent  = `Total (${n} chantier${n > 1 ? 's' : ''})`;
    cells[2].textContent  = fmt(mlU) + ' m';
    cells[3].textContent  = fmtT(pPr);
    cells[4].textContent  = fmt(mlA) + ' m';
    cells[5].textContent  = fmtT(pPA);
    cells[6].textContent  = fmt(sU) + ' m²';
    cells[7].textContent  = fmtT(pTl);
    cells[8].textContent  = fmt(sA) + ' m²';
    cells[9].textContent  = fmtT(pTA);
    cells[10].textContent = fmtT(pUtil);
    cells[11].textContent = fmtT(pStock);
    cells[12].innerHTML   = `<strong>${fmtT(pUtil + pStock)}</strong>`;
  }


  /* ──────────────────────────────────────────────────────────────
     IMPRESSION PDF SYNTHÈSES
     ────────────────────────────────────────────────────────────── */

  function _imprimerSynProfils() {
    const logoUrl = new URL('../assets/Logo_LBF.png', window.location.href).href;
    const barres   = _data.barres || [];
    const dispo    = barres.filter(b => b.categorie === 'profil' && b.statut === 'valide' && b.disponibilite === 'disponible');
    const affectes = barres.filter(b => b.categorie === 'profil' && b.statut === 'valide' && b.disponibilite === 'affecte');
    const source   = _synProfilsTous ? [...dispo, ...affectes] : dispo;

    const parType = {};
    source.forEach(b => {
      const t = b.section_type || '?', d = b.designation || '?';
      if (!parType[t]) parType[t] = { nb: 0, ml: 0, poids: 0, desigs: {} };
      parType[t].nb++;
      parType[t].ml    += b.longueur_m || 0;
      parType[t].poids += _poidsEffectifProfil(b);
      if (!parType[t].desigs[d]) parType[t].desigs[d] = { nb: 0, ml: 0, poids: 0 };
      parType[t].desigs[d].nb++;
      parType[t].desigs[d].ml    += b.longueur_m || 0;
      parType[t].desigs[d].poids += _poidsEffectifProfil(b);
    });
    const lignesType = Object.entries(parType).sort((a, b) => b[1].ml - a[1].ml);

    const mlDispo   = dispo.reduce((s, b) => s + (b.longueur_m || 0), 0);
    const mlAff     = affectes.reduce((s, b) => s + (b.longueur_m || 0), 0);
    const pDispo    = dispo.reduce((s, b) => s + _poidsEffectifProfil(b), 0);
    const pAff      = affectes.reduce((s, b) => s + _poidsEffectifProfil(b), 0);

    const f2  = v => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');
    const fP  = CalculsStock.formatPoids;
    const date = new Date().toLocaleString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const perimetre = _synProfilsTous ? 'Tous (disponibles + affectés)' : 'Disponibles uniquement';

    const rowsHtml = lignesType.map(([type, d]) => {
      const sousLignes = Object.entries(d.desigs).sort((a, b) => b[1].ml - a[1].ml)
        .map(([desig, sd]) => `<tr>
          <td style="padding:4px 8px 4px 24px;font-size:12px;color:#555">└ ${_e(desig)}</td>
          <td style="text-align:right;padding:4px 8px">${sd.nb}</td>
          <td style="text-align:right;padding:4px 8px">${f2(sd.ml)} m</td>
          <td style="text-align:right;padding:4px 8px;color:#888">${fP(sd.poids)}</td>
        </tr>`).join('');
      return `<tr style="background:#f5f5f5;font-weight:bold">
          <td colspan="4" style="padding:5px 8px">${_e(type)}
            <span style="font-weight:normal;color:#888;font-size:11px;margin-left:8px">${d.nb} barre${d.nb>1?'s':''} · ${f2(d.ml)} m · ${fP(d.poids)}</span>
          </td></tr>${sousLignes}`;
    }).join('');

    const mlTot = source.reduce((s, b) => s + (b.longueur_m || 0), 0);
    const pTot  = source.reduce((s, b) => s + _poidsEffectifProfil(b), 0);
    const totalRow = lignesType.length > 1
      ? `<tr style="font-weight:bold;background:#f9f9f9;border-top:2px solid #ccc">
          <td style="padding:5px 8px">Total</td>
          <td style="text-align:right;padding:5px 8px">${source.length}</td>
          <td style="text-align:right;padding:5px 8px">${f2(mlTot)} m</td>
          <td style="text-align:right;padding:5px 8px">${fP(pTot)}</td>
        </tr>` : '';

    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
<title>Synthèse Profilés — LBF</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:Arial,sans-serif;font-size:12px;color:#222;padding:20px 28px}
  h2{font-size:13px;font-weight:bold;margin:16px 0 6px;border-bottom:1px solid #ddd;padding-bottom:3px}
  table{width:100%;border-collapse:collapse;margin-bottom:14px}
  th{background:#f0f0f0;padding:5px 8px;text-align:left;font-size:11px;border:1px solid #ddd}
  th.r{text-align:right}
  td{padding:4px 8px;border:1px solid #eee;vertical-align:middle}
  .kpi-tot td{font-weight:bold;background:#f9f9f9;border-top:2px solid #ccc}
  .hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;border-bottom:3px solid #d22323;padding-bottom:10px}
  .hdr>div{flex:1}
  .hdr>div:nth-child(2){text-align:center}
  .hdr>div:nth-child(2) .hdr-titre{font-size:15px;font-weight:bold;color:#222}
  .hdr>div:nth-child(2) .hdr-sous{font-size:11px;color:#666;margin-top:2px}
  .hdr>div:last-child{text-align:right;font-size:10px;color:#888}
  @media print{body{padding:10px 16px}@page{margin:1cm}}
</style></head><body>
<div class="hdr">
  <div><img src="${logoUrl}" alt="LBF" style="height:38px;object-fit:contain;display:block"></div>
  <div><div class="hdr-titre">Stock Métallerie</div><div class="hdr-sous">Synthèse Profilés · ${perimetre}</div></div>
  <div>Imprimé le<br>${date}</div>
</div>
<h2>Récapitulatif</h2>
<table>
  <thead><tr><th>Statut</th><th class="r">Barres</th><th class="r">Métrage</th><th class="r">Poids</th></tr></thead>
  <tbody>
    <tr><td>Disponible</td><td style="text-align:right">${dispo.length}</td><td style="text-align:right">${f2(mlDispo)} m</td><td style="text-align:right">${fP(pDispo)}</td></tr>
    <tr><td>Affecté chantier</td><td style="text-align:right">${affectes.length}</td><td style="text-align:right">${f2(mlAff)} m</td><td style="text-align:right">${fP(pAff)}</td></tr>
    <tr class="kpi-tot"><td>Total</td><td style="text-align:right">${dispo.length+affectes.length}</td><td style="text-align:right">${f2(mlDispo+mlAff)} m</td><td style="text-align:right">${fP(pDispo+pAff)}</td></tr>
  </tbody>
</table>
<h2>Par type de section</h2>
<table>
  <thead><tr><th>Type / Désignation</th><th class="r">Barres</th><th class="r">ML</th><th class="r">Poids</th></tr></thead>
  <tbody>
    ${rowsHtml || '<tr><td colspan="4" style="color:#aaa;text-align:center;padding:10px">Aucun profilé</td></tr>'}
    ${totalRow}
  </tbody>
</table>
<script>window.onload=function(){window.print()}<\/script>
</body></html>`;

    const win = window.open('', '_blank', 'width=900,height=700');
    if (win) { win.document.write(html); win.document.close(); }
    else _notif('Fenêtre bloquée — autorisez les pop-ups', 'alerte');
  }

  function _imprimerSynToles() {
    const logoUrl = new URL('../assets/Logo_LBF.png', window.location.href).href;
    const barres   = _data.barres || [];
    const dispo    = barres.filter(b => b.categorie === 'tole' && b.statut === 'valide' && b.disponibilite === 'disponible');
    const affectes = barres.filter(b => b.categorie === 'tole' && b.statut === 'valide' && b.disponibilite === 'affecte');
    const actives  = barres.filter(b => b.categorie === 'tole' && b.statut !== 'archivee');

    const nbPieces = arr => arr.reduce((s, b) => s + (b.quantite || 1), 0);
    const surfDispo = dispo.reduce((s, b) => s + _surfaceTole(b) * (b.quantite || 1), 0);
    const surfAff   = affectes.reduce((s, b) => s + _surfaceTole(b) * (b.quantite || 1), 0);
    const pDispo    = dispo.reduce((s, b) => s + (b.poids_total_kg || 0), 0);
    const pAff      = affectes.reduce((s, b) => s + (b.poids_total_kg || 0), 0);

    const parEp = {};
    actives.forEach(b => {
      const ep = b.epaisseur_mm;
      if (!parEp[ep]) parEp[ep] = { surface: 0, poids: 0, types: new Set(), nb: 0 };
      parEp[ep].surface += _surfaceTole(b) * (b.quantite || 1);
      parEp[ep].poids   += b.poids_total_kg || 0;
      parEp[ep].nb      += b.quantite || 1;
      if (b.type_tole) parEp[ep].types.add(b.type_tole);
    });
    const lignesEp = Object.entries(parEp).sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]));

    const f2  = v => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');
    const fP  = CalculsStock.formatPoids;
    const date = new Date().toLocaleString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

    const rowsHtml = lignesEp.map(([ep, d]) => {
      const seuil  = _seuils[ep] || 0;
      const alerte = seuil > 0 && d.surface < seuil;
      const types  = [...d.types].map(t => _LABEL_TYPE_TOLE[t] || t).join(', ');
      return `<tr${alerte ? ' class="alerte"' : ''}>
        <td style="padding:4px 8px;font-weight:bold">${_e(String(ep))} mm
          ${types ? `<span style="font-weight:normal;color:#666;font-size:11px"> (${_e(types)})</span>` : ''}
        </td>
        <td style="text-align:right;padding:4px 8px">${d.nb}</td>
        <td style="text-align:right;padding:4px 8px">${f2(d.surface)} m²</td>
        <td style="text-align:right;padding:4px 8px">${fP(d.poids)}</td>
        <td style="text-align:right;padding:4px 8px;color:#aaa">${seuil > 0 ? f2(seuil)+' m²' : '—'}</td>
        <td style="text-align:center;padding:4px 8px;font-size:11px">${alerte ? '⚠ À réappro.' : '✓ OK'}</td>
      </tr>`;
    }).join('');

    const surfTot = actives.reduce((s, b) => s + _surfaceTole(b) * (b.quantite || 1), 0);
    const totalRow = lignesEp.length > 1
      ? `<tr style="font-weight:bold;background:#f9f9f9;border-top:2px solid #ccc">
          <td style="padding:5px 8px">Total (${lignesEp.length} épaisseur${lignesEp.length>1?'s':''})</td>
          <td style="text-align:right;padding:5px 8px">${actives.reduce((s,b)=>s+(b.quantite||1),0)}</td>
          <td style="text-align:right;padding:5px 8px">${f2(surfTot)} m²</td>
          <td colspan="3"></td>
        </tr>` : '';

    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
<title>Synthèse Tôles — LBF</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  tr.alerte td{background:#fdd;color:#c0392b !important;font-weight:bold}
  body{font-family:Arial,sans-serif;font-size:12px;color:#222;padding:20px 28px}
  h2{font-size:13px;font-weight:bold;margin:16px 0 6px;border-bottom:1px solid #ddd;padding-bottom:3px}
  table{width:100%;border-collapse:collapse;margin-bottom:14px}
  th{background:#f0f0f0;padding:5px 8px;text-align:left;font-size:11px;border:1px solid #ddd}
  th.r{text-align:right}
  td{padding:4px 8px;border:1px solid #eee;vertical-align:middle}
  .kpi-tot td{font-weight:bold;background:#f9f9f9;border-top:2px solid #ccc}
  .hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;border-bottom:3px solid #d22323;padding-bottom:10px}
  .hdr>div{flex:1}
  .hdr>div:nth-child(2){text-align:center}
  .hdr>div:nth-child(2) .hdr-titre{font-size:15px;font-weight:bold;color:#222}
  .hdr>div:nth-child(2) .hdr-sous{font-size:11px;color:#666;margin-top:2px}
  .hdr>div:last-child{text-align:right;font-size:10px;color:#888}
  @media print{body{padding:10px 16px}@page{margin:1cm}}
</style></head><body>
<div class="hdr">
  <div><img src="${logoUrl}" alt="LBF" style="height:38px;object-fit:contain;display:block"></div>
  <div><div class="hdr-titre">Stock Métallerie</div><div class="hdr-sous">Synthèse Tôles</div></div>
  <div>Imprimé le<br>${date}</div>
</div>
<h2>Récapitulatif</h2>
<table>
  <thead><tr><th>Statut</th><th class="r">Tôles</th><th class="r">Surface</th><th class="r">Poids</th></tr></thead>
  <tbody>
    <tr><td>Disponible</td><td style="text-align:right">${nbPieces(dispo)}</td><td style="text-align:right">${f2(surfDispo)} m²</td><td style="text-align:right">${fP(pDispo)}</td></tr>
    <tr><td>Affecté chantier</td><td style="text-align:right">${nbPieces(affectes)}</td><td style="text-align:right">${f2(surfAff)} m²</td><td style="text-align:right">${fP(pAff)}</td></tr>
    <tr class="kpi-tot"><td>Total</td><td style="text-align:right">${nbPieces(dispo)+nbPieces(affectes)}</td><td style="text-align:right">${f2(surfDispo+surfAff)} m²</td><td style="text-align:right">${fP(pDispo+pAff)}</td></tr>
  </tbody>
</table>
<h2>Par épaisseur</h2>
<table>
  <thead><tr>
    <th>Épaisseur / Type</th><th class="r">Qté</th><th class="r">Surface en stock</th>
    <th class="r">Poids</th><th class="r">Seuil alerte</th><th style="text-align:center;width:90px">État</th>
  </tr></thead>
  <tbody>
    ${rowsHtml || '<tr><td colspan="6" style="color:#aaa;text-align:center;padding:10px">Aucune tôle active</td></tr>'}
    ${totalRow}
  </tbody>
</table>
<script>window.onload=function(){window.print()}<\/script>
</body></html>`;

    const win = window.open('', '_blank', 'width=900,height=700');
    if (win) { win.document.write(html); win.document.close(); }
    else _notif('Fenêtre bloquée — autorisez les pop-ups', 'alerte');
  }


  /* ──────────────────────────────────────────────────────────────
     EXPORT PDF BILAN CHANTIER
     ────────────────────────────────────────────────────────────── */

  function _imprimerBilanChantiers(chantiersList) {
    if (!chantiersList || !chantiersList.length) return;
    const logoUrl = new URL('../assets/Logo_LBF.png', window.location.href).href;

    const barres    = _data.barres || [];
    const profils   = barres.filter(b => b.categorie === 'profil');
    const toles     = barres.filter(b => b.categorie === 'tole');
    const surfTole  = b => _surfaceTole(b) * (b.quantite || 1);
    const poidsTole = b => b.poids_total_kg || 0;
    const f2   = v => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');
    const fP   = CalculsStock.formatPoids;
    const nilD = '—';
    const date = new Date().toLocaleString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

    const sections = chantiersList.map((ch, idx) => {
      const chObj  = _chantiers.find(c => c.nom === ch);
      const titre  = chObj ? [chObj.numero_affaire, chObj.ville, chObj.nom].filter(Boolean).join(' — ') : ch;

      const pUtil = profils.filter(b => b.statut === 'archivee' && b.chantier_affectation === ch);
      const pAff  = profils.filter(b => b.statut === 'valide' && b.disponibilite === 'affecte' && b.chantier_affectation === ch);
      const tUtil = toles.filter(b   => b.statut === 'archivee' && b.chantier_affectation === ch);
      const tAff  = toles.filter(b   => b.statut === 'valide' && b.disponibilite === 'affecte' && b.chantier_affectation === ch);

      const mlUtil     = pUtil.reduce((s, b) => s + (b.longueur_m || 0), 0);
      const mlAff      = pAff.reduce((s,  b) => s + (b.longueur_m || 0), 0);
      const surfUtil   = tUtil.reduce((s, b) => s + surfTole(b), 0);
      const surfAff    = tAff.reduce((s,  b) => s + surfTole(b), 0);
      const poidsPUtil = pUtil.reduce((s, b) => s + _poidsEffectifProfil(b), 0);
      const poidsPAff  = pAff.reduce((s,  b) => s + _poidsEffectifProfil(b), 0);
      const poidsTUtil = tUtil.reduce((s, b) => s + poidsTole(b), 0);
      const poidsTAff  = tAff.reduce((s,  b) => s + poidsTole(b), 0);
      const hasP = pUtil.length + pAff.length > 0;
      const hasT = tUtil.length + tAff.length > 0;

      // Profilés par type → désignation
      const parType = {};
      const accP = (list, sfx) => list.forEach(b => {
        const t = b.section_type || '?', d = b.designation || '?';
        if (!parType[t]) parType[t] = {};
        if (!parType[t][d]) parType[t][d] = { mlUtil:0, poidsUtil:0, mlAff:0, poidsAff:0 };
        parType[t][d][`ml${sfx}`]    += b.longueur_m || 0;
        parType[t][d][`poids${sfx}`] += _poidsEffectifProfil(b);
      });
      accP(pUtil, 'Util'); accP(pAff, 'Aff');

      const profilRows = Object.entries(parType).sort((a, b) => a[0].localeCompare(b[0], 'fr')).map(([type, desigs]) => {
        const de  = Object.entries(desigs).sort((a, b) => a[0].localeCompare(b[0], 'fr'));
        const tot = de.reduce((a, [, d]) => { a.mlU += d.mlUtil; a.pU += d.poidsUtil; a.mlA += d.mlAff; a.pA += d.poidsAff; return a; }, {mlU:0,pU:0,mlA:0,pA:0});
        return `<tr style="background:#f5f5f5;font-weight:bold">
            <td colspan="7" style="padding:5px 8px">${_e(type)}
              <span style="font-weight:normal;color:#888;font-size:10px;margin-left:6px">${f2(tot.mlU+tot.mlA)} m · ${fP(tot.pU+tot.pA)}</span>
            </td></tr>` +
          de.map(([desig, d]) => `<tr>
            <td style="padding:3px 8px 3px 20px;font-size:11px;color:#555">└ ${_e(desig)}</td>
            <td style="text-align:right;padding:3px 6px">${d.mlUtil>0?f2(d.mlUtil)+' m':nilD}</td>
            <td style="text-align:right;padding:3px 6px;color:#888">${fP(d.poidsUtil)}</td>
            <td style="text-align:right;padding:3px 6px;color:#2471a3">${d.mlAff>0?f2(d.mlAff)+' m':nilD}</td>
            <td style="text-align:right;padding:3px 6px;color:#2471a3">${fP(d.poidsAff)}</td>
            <td style="text-align:right;padding:3px 6px;font-weight:bold">${f2(d.mlUtil+d.mlAff)} m</td>
            <td style="text-align:right;padding:3px 6px;color:#888">${fP(d.poidsUtil+d.poidsAff)}</td>
          </tr>`).join('');
      }).join('');

      // Tôles par épaisseur → type_tole
      const parEp = {};
      const accT = (list, sfx) => list.forEach(b => {
        const k = `${b.epaisseur_mm??'?'}__${b.type_tole||'?'}`;
        if (!parEp[k]) parEp[k] = { ep: b.epaisseur_mm, ty: b.type_tole||'?', surfUtil:0, poidsUtil:0, surfAff:0, poidsAff:0 };
        parEp[k][`surf${sfx}`]  += surfTole(b);
        parEp[k][`poids${sfx}`] += poidsTole(b);
      });
      accT(tUtil, 'Util'); accT(tAff, 'Aff');

      const toleRows = Object.values(parEp).sort((a, b) => a.ep - b.ep || a.ty.localeCompare(b.ty,'fr'))
        .map(d => `<tr>
          <td style="padding:3px 8px;font-size:11px"><strong>${_e(String(d.ep))} mm</strong> ${_e(d.ty)}</td>
          <td style="text-align:right;padding:3px 6px">${d.surfUtil>0?f2(d.surfUtil)+' m²':nilD}</td>
          <td style="text-align:right;padding:3px 6px;color:#888">${fP(d.poidsUtil)}</td>
          <td style="text-align:right;padding:3px 6px;color:#2471a3">${d.surfAff>0?f2(d.surfAff)+' m²':nilD}</td>
          <td style="text-align:right;padding:3px 6px;color:#2471a3">${fP(d.poidsAff)}</td>
          <td style="text-align:right;padding:3px 6px;font-weight:bold">${f2(d.surfUtil+d.surfAff)} m²</td>
          <td style="text-align:right;padding:3px 6px;color:#888">${fP(d.poidsUtil+d.poidsAff)}</td>
        </tr>`).join('');

      const pageBreak = idx > 0 ? 'page-break-before:always;' : '';
      return `
        <div style="${pageBreak}padding-top:${idx>0?'16px':'0'}">
          <h2 style="font-size:14px;font-weight:bold;border-bottom:2px solid #222;padding-bottom:6px;margin-bottom:10px">${_e(titre)}</h2>
          <table style="width:100%;border-collapse:collapse;margin-bottom:10px;font-size:11px">
            <thead>
              <tr style="background:#f0f0f0">
                <th style="padding:4px 8px;text-align:left;border:1px solid #ddd" rowspan="2">Catégorie</th>
                <th style="padding:4px 8px;text-align:center;border:1px solid #ddd" colspan="2">Utilisés</th>
                <th style="padding:4px 8px;text-align:center;border:1px solid #ddd;background:#ddeaf8;color:#2471a3" colspan="2">Affectés (stock)</th>
                <th style="padding:4px 8px;text-align:right;border:1px solid #ddd" rowspan="2">Total poids</th>
              </tr>
              <tr style="background:#f0f0f0">
                <th style="padding:3px 6px;text-align:right;border:1px solid #ddd;font-weight:normal">Métrage</th>
                <th style="padding:3px 6px;text-align:right;border:1px solid #ddd;font-weight:normal">Poids</th>
                <th style="padding:3px 6px;text-align:right;border:1px solid #ddd;font-weight:normal;background:#eef4fc;color:#2471a3">Métrage</th>
                <th style="padding:3px 6px;text-align:right;border:1px solid #ddd;font-weight:normal;background:#eef4fc;color:#2471a3">Poids</th>
              </tr>
            </thead>
            <tbody>
              ${hasP ? `<tr>
                <td style="padding:3px 8px;border:1px solid #eee">Profilés</td>
                <td style="text-align:right;padding:3px 8px;border:1px solid #eee">${f2(mlUtil)} m</td>
                <td style="text-align:right;padding:3px 8px;border:1px solid #eee">${fP(poidsPUtil)}</td>
                <td style="text-align:right;padding:3px 8px;border:1px solid #eee;color:#2471a3">${mlAff>0?f2(mlAff)+' m':nilD}</td>
                <td style="text-align:right;padding:3px 8px;border:1px solid #eee;color:#2471a3">${fP(poidsPAff)}</td>
                <td style="text-align:right;padding:3px 8px;border:1px solid #eee"></td>
              </tr>` : ''}
              ${hasT ? `<tr>
                <td style="padding:3px 8px;border:1px solid #eee">Tôles</td>
                <td style="text-align:right;padding:3px 8px;border:1px solid #eee">${f2(surfUtil)} m²</td>
                <td style="text-align:right;padding:3px 8px;border:1px solid #eee">${fP(poidsTUtil)}</td>
                <td style="text-align:right;padding:3px 8px;border:1px solid #eee;color:#2471a3">${surfAff>0?f2(surfAff)+' m²':nilD}</td>
                <td style="text-align:right;padding:3px 8px;border:1px solid #eee;color:#2471a3">${fP(poidsTAff)}</td>
                <td style="text-align:right;padding:3px 8px;border:1px solid #eee"></td>
              </tr>` : ''}
              <tr style="font-weight:bold;background:#f9f9f9">
                <td style="padding:4px 8px;border:1px solid #ddd">Total poids engagé</td>
                <td style="padding:4px 8px;border:1px solid #ddd"></td>
                <td style="text-align:right;padding:4px 8px;border:1px solid #ddd">${fP(poidsPUtil+poidsTUtil)}</td>
                <td style="padding:4px 8px;border:1px solid #ddd"></td>
                <td style="text-align:right;padding:4px 8px;border:1px solid #ddd;color:#2471a3">${fP(poidsPAff+poidsTAff)}</td>
                <td style="text-align:right;padding:4px 8px;border:1px solid #ddd">${fP(poidsPUtil+poidsTUtil+poidsPAff+poidsTAff)}</td>
              </tr>
            </tbody>
          </table>
          ${hasP ? `
          <div style="font-size:11px;font-weight:bold;margin:8px 0 4px;color:#444;text-transform:uppercase;letter-spacing:.5px">Profilés</div>
          <table style="width:100%;border-collapse:collapse;margin-bottom:10px;font-size:11px">
            <thead><tr style="background:#f0f0f0">
              <th style="padding:4px 8px;text-align:left;border:1px solid #ddd">Type / Désignation</th>
              <th style="padding:4px 6px;text-align:right;border:1px solid #ddd">Util. ML</th>
              <th style="padding:4px 6px;text-align:right;border:1px solid #ddd">Util. Poids</th>
              <th style="padding:4px 6px;text-align:right;border:1px solid #ddd;background:#ddeaf8;color:#2471a3">Aff. ML</th>
              <th style="padding:4px 6px;text-align:right;border:1px solid #ddd;background:#ddeaf8;color:#2471a3">Aff. Poids</th>
              <th style="padding:4px 6px;text-align:right;border:1px solid #ddd">Total ML</th>
              <th style="padding:4px 6px;text-align:right;border:1px solid #ddd">Total Poids</th>
            </tr></thead>
            <tbody>${profilRows||'<tr><td colspan="7" style="text-align:center;color:#aaa;padding:6px">—</td></tr>'}</tbody>
          </table>` : ''}
          ${hasT ? `
          <div style="font-size:11px;font-weight:bold;margin:8px 0 4px;color:#444;text-transform:uppercase;letter-spacing:.5px">Tôles</div>
          <table style="width:100%;border-collapse:collapse;margin-bottom:10px;font-size:11px">
            <thead><tr style="background:#f0f0f0">
              <th style="padding:4px 8px;text-align:left;border:1px solid #ddd">Épaisseur / Type</th>
              <th style="padding:4px 6px;text-align:right;border:1px solid #ddd">Util. m²</th>
              <th style="padding:4px 6px;text-align:right;border:1px solid #ddd">Util. Poids</th>
              <th style="padding:4px 6px;text-align:right;border:1px solid #ddd;background:#ddeaf8;color:#2471a3">Aff. m²</th>
              <th style="padding:4px 6px;text-align:right;border:1px solid #ddd;background:#ddeaf8;color:#2471a3">Aff. Poids</th>
              <th style="padding:4px 6px;text-align:right;border:1px solid #ddd">Total m²</th>
              <th style="padding:4px 6px;text-align:right;border:1px solid #ddd">Total Poids</th>
            </tr></thead>
            <tbody>${toleRows||'<tr><td colspan="7" style="text-align:center;color:#aaa;padding:6px">—</td></tr>'}</tbody>
          </table>` : ''}
          ${!hasP && !hasT ? '<p style="color:#aaa;font-style:italic;font-size:11px">Aucune matière enregistrée pour ce chantier.</p>' : ''}
        </div>`;
    }).join('<hr style="border:none;border-top:1px solid #ccc;margin:20px 0">');

    // Table de synthèse multi-chantiers
    const summaryRows = chantiersList.map(ch => {
      const chObj = _chantiers.find(c => c.nom === ch);
      const meta  = chObj ? [chObj.numero_affaire, chObj.ville].filter(Boolean).join(' · ') : '';
      const pU = profils.filter(b => b.statut === 'archivee' && b.chantier_affectation === ch);
      const pA = profils.filter(b => b.statut === 'valide' && b.disponibilite === 'affecte' && b.chantier_affectation === ch);
      const tU = toles.filter(b   => b.statut === 'archivee' && b.chantier_affectation === ch);
      const tA = toles.filter(b   => b.statut === 'valide' && b.disponibilite === 'affecte' && b.chantier_affectation === ch);
      const mlU  = pU.reduce((s, b) => s + (b.longueur_m || 0), 0);
      const mlA  = pA.reduce((s, b) => s + (b.longueur_m || 0), 0);
      const sU   = tU.reduce((s, b) => s + surfTole(b), 0);
      const sA   = tA.reduce((s, b) => s + surfTole(b), 0);
      const ppU  = pU.reduce((s, b) => s + _poidsEffectifProfil(b), 0);
      const ppA  = pA.reduce((s, b) => s + _poidsEffectifProfil(b), 0);
      const ptU  = tU.reduce((s, b) => s + poidsTole(b), 0);
      const ptA  = tA.reduce((s, b) => s + poidsTole(b), 0);
      return `<tr>
        <td style="padding:4px 8px;border:1px solid #eee">${meta?`<span style="font-size:10px;color:#999">${_e(meta)}</span> `:''}${_e(ch)}</td>
        <td style="text-align:right;padding:4px 6px;border:1px solid #eee">${mlU>0?f2(mlU)+' m':nilD}</td>
        <td style="text-align:right;padding:4px 6px;border:1px solid #eee">${fP(ppU)}</td>
        <td style="text-align:right;padding:4px 6px;border:1px solid #eee;color:#2471a3">${mlA>0?f2(mlA)+' m':nilD}</td>
        <td style="text-align:right;padding:4px 6px;border:1px solid #eee;color:#2471a3">${fP(ppA)}</td>
        <td style="text-align:right;padding:4px 6px;border:1px solid #eee">${sU>0?f2(sU)+' m²':nilD}</td>
        <td style="text-align:right;padding:4px 6px;border:1px solid #eee">${fP(ptU)}</td>
        <td style="text-align:right;padding:4px 6px;border:1px solid #eee;color:#2471a3">${sA>0?f2(sA)+' m²':nilD}</td>
        <td style="text-align:right;padding:4px 6px;border:1px solid #eee;color:#2471a3">${fP(ptA)}</td>
        <td style="text-align:right;padding:4px 6px;border:1px solid #eee">${fP(ppU+ptU)}</td>
        <td style="text-align:right;padding:4px 6px;border:1px solid #eee;color:#2471a3">${fP(ppA+ptA)}</td>
        <td style="text-align:right;padding:4px 6px;border:1px solid #eee;font-weight:bold">${fP(ppU+ppA+ptU+ptA)}</td>
      </tr>`;
    }).join('');

    const titreDoc = chantiersList.length === 1
      ? (() => { const c = _chantiers.find(x => x.nom === chantiersList[0]); return c ? [c.numero_affaire, c.ville, c.nom].filter(Boolean).join(' — ') : chantiersList[0]; })()
      : `${chantiersList.length} chantiers`;

    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
<title>Bilan chantiers — LBF</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:Arial,sans-serif;font-size:12px;color:#222;padding:20px 28px}
  .hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;border-bottom:3px solid #d22323;padding-bottom:10px}
  .hdr>div{flex:1}
  .hdr>div:nth-child(2){text-align:center}
  .hdr>div:nth-child(2) .hdr-titre{font-size:15px;font-weight:bold;color:#222}
  .hdr>div:nth-child(2) .hdr-sous{font-size:11px;color:#666;margin-top:2px}
  .hdr>div:last-child{text-align:right;font-size:10px;color:#888}
  @media print{body{padding:10px 16px}@page{size:landscape;margin:1cm}}
</style></head><body>
<div class="hdr">
  <div><img src="${logoUrl}" alt="LBF" style="height:38px;object-fit:contain;display:block"></div>
  <div><div class="hdr-titre">Stock Métallerie</div><div class="hdr-sous">Bilan consommation matière</div></div>
  <div>Imprimé le<br>${date}</div>
</div>

${chantiersList.length > 1 ? `
<h2 style="font-size:13px;font-weight:bold;margin:0 0 8px;border-bottom:1px solid #ddd;padding-bottom:3px">Synthèse — ${chantiersList.length} chantiers</h2>
<table style="width:100%;border-collapse:collapse;margin-bottom:20px;font-size:11px">
  <thead>
    <tr style="background:#f0f0f0">
      <th style="padding:5px 8px;text-align:left;border:1px solid #ddd" rowspan="3">Chantier</th>
      <th style="padding:5px 6px;text-align:center;border:1px solid #ddd" colspan="4">Profilés</th>
      <th style="padding:5px 6px;text-align:center;border:1px solid #ddd" colspan="4">Tôles</th>
      <th style="padding:5px 6px;text-align:center;border:1px solid #ddd" colspan="3">Total poids</th>
    </tr>
    <tr style="background:#f0f0f0">
      <th style="padding:3px 6px;text-align:center;border:1px solid #ddd" colspan="2">Utilisés</th>
      <th style="padding:3px 6px;text-align:center;border:1px solid #ddd;background:#ddeaf8;color:#2471a3" colspan="2">Affectés (stock)</th>
      <th style="padding:3px 6px;text-align:center;border:1px solid #ddd" colspan="2">Utilisées</th>
      <th style="padding:3px 6px;text-align:center;border:1px solid #ddd;background:#ddeaf8;color:#2471a3" colspan="2">Affectées (stock)</th>
      <th style="padding:3px 6px;text-align:center;border:1px solid #ddd" rowspan="2">Utilisé</th>
      <th style="padding:3px 6px;text-align:center;border:1px solid #ddd;background:#ddeaf8;color:#2471a3" rowspan="2">Stock</th>
      <th style="padding:3px 6px;text-align:center;border:1px solid #ddd" rowspan="2">Total</th>
    </tr>
    <tr style="background:#f0f0f0">
      <th style="padding:3px 6px;text-align:right;border:1px solid #ddd;font-weight:normal">ML</th>
      <th style="padding:3px 6px;text-align:right;border:1px solid #ddd;font-weight:normal">Poids</th>
      <th style="padding:3px 6px;text-align:right;border:1px solid #ddd;font-weight:normal;background:#eef4fc;color:#2471a3">ML</th>
      <th style="padding:3px 6px;text-align:right;border:1px solid #ddd;font-weight:normal;background:#eef4fc;color:#2471a3">Poids</th>
      <th style="padding:3px 6px;text-align:right;border:1px solid #ddd;font-weight:normal">m²</th>
      <th style="padding:3px 6px;text-align:right;border:1px solid #ddd;font-weight:normal">Poids</th>
      <th style="padding:3px 6px;text-align:right;border:1px solid #ddd;font-weight:normal;background:#eef4fc;color:#2471a3">m²</th>
      <th style="padding:3px 6px;text-align:right;border:1px solid #ddd;font-weight:normal;background:#eef4fc;color:#2471a3">Poids</th>
    </tr>
  </thead>
  <tbody>${summaryRows}</tbody>
</table>
<h2 style="font-size:13px;font-weight:bold;margin:0 0 12px;border-bottom:1px solid #ddd;padding-bottom:3px">Détail par chantier</h2>
` : ''}

${sections}
<script>window.onload=function(){window.print()}<\/script>
</body></html>`;

    const win = window.open('', '_blank', 'width=960,height=720');
    if (win) { win.document.write(html); win.document.close(); }
    else _notif('Fenêtre bloquée — autorisez les pop-ups', 'alerte');
  }


  function _exporterBilanPDF() {
    if (!_bilanChantier) return;
    const logoUrl = new URL('../assets/Logo_LBF.png', window.location.href).href;

    const barres    = _data.barres;
    const profils   = barres.filter(b => b.categorie === 'profil');
    const toles     = barres.filter(b => b.categorie === 'tole');
    const surfTole  = b => _surfaceTole(b) * (b.quantite || 1);
    const poidsTole = b => b.poids_total_kg || 0;
    const f2   = v => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');
    const fP   = CalculsStock.formatPoids;
    const nilD = '—';

    const ch    = _bilanChantier;
    const chObj = _chantiers.find(c => c.nom === ch);
    const titre = chObj ? [chObj.numero_affaire, chObj.ville, chObj.nom].filter(Boolean).join(' — ') : ch;

    const pUtil = profils.filter(b => b.statut === 'archivee' && b.chantier_affectation === ch);
    const pAff  = profils.filter(b => b.statut === 'valide' && b.disponibilite === 'affecte' && b.chantier_affectation === ch);
    const tUtil = toles.filter(b   => b.statut === 'archivee' && b.chantier_affectation === ch);
    const tAff  = toles.filter(b   => b.statut === 'valide' && b.disponibilite === 'affecte' && b.chantier_affectation === ch);

    const mlUtil     = pUtil.reduce((s, b) => s + (b.longueur_m || 0), 0);
    const mlAff      = pAff.reduce((s,  b) => s + (b.longueur_m || 0), 0);
    const surfUtil   = tUtil.reduce((s, b) => s + surfTole(b), 0);
    const surfAff    = tAff.reduce((s,  b) => s + surfTole(b), 0);
    const poidsPUtil = pUtil.reduce((s, b) => s + _poidsEffectifProfil(b), 0);
    const poidsPAff  = pAff.reduce((s,  b) => s + _poidsEffectifProfil(b), 0);
    const poidsTUtil = tUtil.reduce((s, b) => s + poidsTole(b), 0);
    const poidsTAff  = tAff.reduce((s,  b) => s + poidsTole(b), 0);
    const hasP = pUtil.length + pAff.length > 0;
    const hasT = tUtil.length + tAff.length > 0;

    // Profilés par type → désignation
    const parType = {};
    const accP = (list, sfx) => list.forEach(b => {
      const t = b.section_type || '?', d = b.designation || '?';
      if (!parType[t]) parType[t] = {};
      if (!parType[t][d]) parType[t][d] = { mlUtil:0, poidsUtil:0, mlAff:0, poidsAff:0 };
      parType[t][d][`ml${sfx}`]    += b.longueur_m || 0;
      parType[t][d][`poids${sfx}`] += _poidsEffectifProfil(b);
    });
    accP(pUtil, 'Util'); accP(pAff, 'Aff');

    const profilRowsHtml = Object.entries(parType).sort((a, b) => a[0].localeCompare(b[0], 'fr')).map(([type, desigs]) => {
      const de  = Object.entries(desigs).sort((a, b) => a[0].localeCompare(b[0], 'fr'));
      const tot = de.reduce((a, [, d]) => { a.mlU += d.mlUtil; a.pU += d.poidsUtil; a.mlA += d.mlAff; a.pA += d.poidsAff; return a; }, {mlU:0,pU:0,mlA:0,pA:0});
      return `<tr style="background:#f5f5f5;font-weight:bold">
          <td colspan="7" style="padding:5px 8px">${_e(type)}
            <span style="font-weight:normal;color:#888;font-size:11px;margin-left:8px">${f2(tot.mlU+tot.mlA)} m · ${fP(tot.pU+tot.pA)}</span>
          </td></tr>` +
        de.map(([desig, d]) => `<tr>
          <td style="padding:4px 8px 4px 20px;font-size:12px;color:#555">└ ${_e(desig)}</td>
          <td style="text-align:right;padding:4px 8px">${d.mlUtil>0?f2(d.mlUtil)+' m':nilD}</td>
          <td style="text-align:right;padding:4px 8px;color:#888">${fP(d.poidsUtil)}</td>
          <td style="text-align:right;padding:4px 8px;color:#2471a3">${d.mlAff>0?f2(d.mlAff)+' m':nilD}</td>
          <td style="text-align:right;padding:4px 8px;color:#2471a3">${fP(d.poidsAff)}</td>
          <td style="text-align:right;padding:4px 8px;font-weight:bold">${f2(d.mlUtil+d.mlAff)} m</td>
          <td style="text-align:right;padding:4px 8px;color:#888">${fP(d.poidsUtil+d.poidsAff)}</td>
        </tr>`).join('');
    }).join('');

    // Tôles par épaisseur → type_tole
    const parEp = {};
    const accT = (list, sfx) => list.forEach(b => {
      const ep = b.epaisseur_mm ?? '?', ty = b.type_tole || '?';
      const k  = `${ep}__${ty}`;
      if (!parEp[k]) parEp[k] = { ep, ty, surfUtil:0, poidsUtil:0, surfAff:0, poidsAff:0 };
      parEp[k][`surf${sfx}`]  += surfTole(b);
      parEp[k][`poids${sfx}`] += poidsTole(b);
    });
    accT(tUtil, 'Util'); accT(tAff, 'Aff');

    const toleRowsHtml = Object.values(parEp)
      .sort((a, b) => (a.ep - b.ep) || a.ty.localeCompare(b.ty, 'fr'))
      .map(d => `<tr>
        <td style="padding:4px 8px;font-size:12px"><strong>${_e(String(d.ep))} mm</strong> ${_e(d.ty)}</td>
        <td style="text-align:right;padding:4px 8px">${d.surfUtil>0?f2(d.surfUtil)+' m²':nilD}</td>
        <td style="text-align:right;padding:4px 8px;color:#888">${fP(d.poidsUtil)}</td>
        <td style="text-align:right;padding:4px 8px;color:#2471a3">${d.surfAff>0?f2(d.surfAff)+' m²':nilD}</td>
        <td style="text-align:right;padding:4px 8px;color:#2471a3">${fP(d.poidsAff)}</td>
        <td style="text-align:right;padding:4px 8px;font-weight:bold">${f2(d.surfUtil+d.surfAff)} m²</td>
        <td style="text-align:right;padding:4px 8px;color:#888">${fP(d.poidsUtil+d.poidsAff)}</td>
      </tr>`).join('');

    const date = new Date().toLocaleString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

    const html = `<!DOCTYPE html>
<html lang="fr"><head>
<meta charset="utf-8">
<title>Bilan — ${_e(titre)}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, sans-serif; font-size: 12px; color: #222; padding: 20px 28px; }
  h1 { font-size: 16px; font-weight: bold; margin-bottom: 4px; }
  .subtitle { color: #666; font-size: 11px; margin-bottom: 20px; }
  h2 { font-size: 13px; font-weight: bold; margin: 16px 0 6px; border-bottom: 1px solid #ddd; padding-bottom: 3px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th { background: #f0f0f0; padding: 5px 8px; text-align: left; font-size: 11px; border: 1px solid #ddd; }
  th.r { text-align: right; }
  td { padding: 4px 8px; border: 1px solid #eee; vertical-align: middle; }
  td.r { text-align: right; }
  .kpi-total td { font-weight: bold; background: #f9f9f9; border-top: 2px solid #ccc; }
  .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; border-bottom: 3px solid #d22323; padding-bottom: 10px; }
  .header>div { flex: 1; }
  .header>div:nth-child(2) { text-align: center; }
  .hdr-titre { font-size: 15px; font-weight: bold; color: #222; }
  .hdr-sous  { font-size: 11px; color: #666; margin-top: 2px; }
  .date { font-size: 10px; color: #888; text-align: right; }
  @media print { body { padding: 10px 16px; } @page { margin: 1cm; } }
</style>
</head><body>
<div class="header">
  <div><img src="${logoUrl}" alt="LBF" style="height:38px;object-fit:contain;display:block"></div>
  <div><div class="hdr-titre">Stock Métallerie</div><div class="hdr-sous">Bilan de consommation</div></div>
  <div class="date">Imprimé le<br>${date}</div>
</div>

<h1>${_e(titre)}</h1>
<div class="subtitle">Bilan matière — profilés &amp; tôles</div>

<h2>Résumé</h2>
<table>
  <thead>
    <tr><th rowspan="2">Catégorie</th><th class="r" colspan="2">Utilisés</th><th class="r" colspan="2" style="background:#ddeaf8;color:#2471a3">Affectés (stock)</th><th class="r" rowspan="2">Total poids</th></tr>
    <tr><th class="r">Métrage</th><th class="r">Poids</th><th class="r" style="background:#eef4fc;color:#2471a3">Métrage</th><th class="r" style="background:#eef4fc;color:#2471a3">Poids</th></tr>
  </thead>
  <tbody>
    ${hasP ? `<tr><td>Profilés</td><td class="r">${f2(mlUtil)} m</td><td class="r">${fP(poidsPUtil)}</td><td class="r" style="color:#2471a3">${mlAff>0?f2(mlAff)+' m':nilD}</td><td class="r" style="color:#2471a3">${fP(poidsPAff)}</td><td class="r"></td></tr>` : ''}
    ${hasT ? `<tr><td>Tôles</td><td class="r">${f2(surfUtil)} m²</td><td class="r">${fP(poidsTUtil)}</td><td class="r" style="color:#2471a3">${surfAff>0?f2(surfAff)+' m²':nilD}</td><td class="r" style="color:#2471a3">${fP(poidsTAff)}</td><td class="r"></td></tr>` : ''}
    <tr class="kpi-total"><td>Total poids engagé</td><td class="r"></td><td class="r">${fP(poidsPUtil+poidsTUtil)}</td><td class="r"></td><td class="r" style="color:#2471a3">${fP(poidsPAff+poidsTAff)}</td><td class="r">${fP(poidsPUtil+poidsPAff+poidsTUtil+poidsTAff)}</td></tr>
  </tbody>
</table>

${hasP ? `
<h2>Profilés</h2>
<table>
  <thead><tr>
    <th>Type / Désignation</th>
    <th class="r">Util. ML</th><th class="r">Util. Poids</th>
    <th class="r" style="background:#ddeaf8;color:#2471a3">Aff. ML</th><th class="r" style="background:#ddeaf8;color:#2471a3">Aff. Poids</th>
    <th class="r">Total ML</th><th class="r">Total Poids</th>
  </tr></thead>
  <tbody>${profilRowsHtml || '<tr><td colspan="7" style="color:#aaa;text-align:center">—</td></tr>'}</tbody>
</table>
` : ''}

${hasT ? `
<h2>Tôles</h2>
<table>
  <thead><tr>
    <th>Épaisseur / Type</th>
    <th class="r">Util. m²</th><th class="r">Util. Poids</th>
    <th class="r" style="background:#ddeaf8;color:#2471a3">Aff. m²</th><th class="r" style="background:#ddeaf8;color:#2471a3">Aff. Poids</th>
    <th class="r">Total m²</th><th class="r">Total Poids</th>
  </tr></thead>
  <tbody>${toleRowsHtml || '<tr><td colspan="7" style="color:#aaa;text-align:center">—</td></tr>'}</tbody>
</table>
` : ''}

<script>window.onload = function() { window.print(); }<\/script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=900,height=700');
    if (win) { win.document.write(html); win.document.close(); }
    else _notif('Fenêtre bloquée — autorisez les pop-ups pour ce site', 'alerte');
  }


  /* ──────────────────────────────────────────────────────────────
     ONGLETS
     ────────────────────────────────────────────────────────────── */

  function _basculerOnglet(onglet) {
    if (onglet === 'archivees' && !Auth.hasRight('can_validate')) return;
    const precedent = _onglet;
    _onglet = onglet;
    _tri    = { col: null, ordre: 'asc' };

    _filtreEnAttente = false;
    _majBadgeAttente();
    if (!['profils', 'toles'].includes(onglet)) _filtreZone = null;

    document.querySelectorAll('#section-stock .sous-onglet').forEach(b => {
      b.classList.toggle('actif', b.dataset.onglet === onglet);
    });
    const entree = _entree(onglet);
    document.body.dataset.entree = entree;
    _guideOuvert = false;
    if (onglet === 'accueil') _categorieAccueil = _familleAccueil = '';
    if (['profils', 'toles', 'consommables'].includes(onglet)) _ongletStock = onglet;
    Navigation.activer(entree);
    const plus = document.querySelector('.plus-bouton');
    plus.textContent = { plan: 'Plan', archivees: 'Archives' }[onglet] || 'Plus';
    plus.classList.toggle('actif', plus.textContent !== 'Plus');
    document.getElementById('stock-tel').hidden = !_TYPES_ONGLET[onglet];
    document.querySelector('[data-filtrer]').hidden = !['profils', 'toles'].includes(onglet);
    document.querySelectorAll('[data-relais]').forEach(b => { b.hidden = !document.getElementById(`btn-${b.dataset.relais}-${onglet}`); });
    if (precedent !== onglet) { _filtresOuverts = false; document.querySelector('.zone-tableau').scrollTop = 0; }

    const tpro = document.getElementById('toolbar-profils');
    const ttol = document.getElementById('toolbar-toles');
    const tarc = document.getElementById('toolbar-archivees');
    const tsyn = document.getElementById('toolbar-synthese');
    const tcon = document.getElementById('toolbar-consommables');
    if (tpro) tpro.style.display = onglet === 'profils'      ? '' : 'none';
    if (ttol) ttol.style.display = onglet === 'toles'        ? '' : 'none';
    if (tarc) tarc.style.display = onglet === 'archivees'    ? '' : 'none';
    if (tsyn) tsyn.style.display = onglet === 'synthese'     ? '' : 'none';
    if (tcon) tcon.style.display = onglet === 'consommables' ? '' : 'none';

    // Basculer entre tableau, zone synthèse, zone plan et zone consommables
    const ztab  = document.getElementById('tableau-stock');
    const zpied = document.querySelector('.pied-tableau');
    const zsyn  = document.getElementById('zone-synthese');
    const zplan = document.getElementById('zone-plan');
    const zcon  = document.getElementById('zone-consommables');
    const estAcc  = onglet === 'accueil';
    const zacc    = document.getElementById('zone-accueil');
    if (zacc) zacc.hidden = !estAcc;
    document.body.classList.toggle('sur-accueil', estAcc);
    const estSyn  = onglet === 'synthese';
    const estPlan = onglet === 'plan';
    const estCon  = onglet === 'consommables';
    const sansTableau = estAcc || estSyn || estPlan || estCon;
    if (ztab)  ztab.style.display  = sansTableau ? 'none' : '';
    if (zpied) zpied.style.display = sansTableau ? 'none' : '';
    if (zsyn)  zsyn.style.display  = estSyn  ? '' : 'none';
    if (zplan) zplan.style.display = estPlan ? '' : 'none';
    if (zcon)  zcon.style.display  = estCon  ? '' : 'none';
    if (estPlan) _rendrePlanStock();
    if (estCon)  _rendreConsommables();

    requestAnimationFrame(_ajusterStickyTop);

    // Titre dynamique selon l'onglet
    const titres = {
      accueil: 'Accueil — Stock LBF',
      profils: 'Stock Profilés — LBF', toles: 'Stock Tôles — LBF',
      archivees: 'Stock Archivées — LBF', synthese: 'Synthèse Stock — LBF',
      plan: 'Plan stock — LBF', consommables: 'Consommables — LBF'
    };
    document.title = titres[onglet] || 'Stock — LBF';

    // Vider la sélection multiple en changeant d'onglet
    if (precedent !== onglet && _selectionIds.size) {
      _selectionIds.clear();
      const barre = document.getElementById('barre-selection');
      if (barre) barre.classList.remove('visible');
    }

    // Réinitialiser les filtres de l'onglet quitté
    if (precedent !== onglet) _resetFiltres(precedent);
    _filtrer();
  }

  function _resetFiltres(onglet) {
    if (onglet === 'profils') {
      Object.values(_filtresP).forEach(s => s.clear());
      const el = document.getElementById('p-recherche');
      if (el) el.value = '';
      _filtreEnAttente = false;
      _majBadgeAttente();
    } else if (onglet === 'toles') {
      Object.values(_filtresT).forEach(s => s.clear());
      const el = document.getElementById('t-recherche');
      if (el) el.value = '';
      _filtreEnAttente = false;
      _majBadgeAttente();
    } else if (onglet === 'archivees') {
      ['a-type','a-desig','a-epaisseur','a-type-tole','a-chantier','a-recherche'].forEach(id => {
        const el = document.getElementById(id); if (el) el.value = '';
      });
    } else if (onglet === 'consommables') {
      _consoFiltreCat = '';
      _consoRecherche = '';
      const el = document.getElementById('conso-recherche');
      if (el) el.value = '';
      document.querySelectorAll('.conso-cat-btn').forEach(b => b.classList.toggle('actif', b.dataset.consoCat === ''));
    }
  }

  function _majBadgeAttente() {
    document.querySelectorAll('.badge-filtre-attente').forEach(badge => {
      badge.style.display = _filtreEnAttente ? 'inline-flex' : 'none';
    });
  }

  window._clearFiltreAttente = function() {
    _filtreEnAttente = false;
    _majBadgeAttente();
    _filtrer();
  };

  /* ──────────────────────────────────────────────────────────────
     PANNEAU FILTRE MULTI-VALEURS (checkbox dropdown)
     ────────────────────────────────────────────────────────────── */

  function _optionsFiltre(fid) {
    if (!_data) return [];
    const profils = _data.barres.filter(b => b.categorie === 'profil' && b.statut !== 'archivee');
    const toles   = _data.barres.filter(b => b.categorie === 'tole'   && b.statut !== 'archivee');
    const uniq  = arr => [...new Set(arr.filter(Boolean))].sort();
    const uniqN = arr => [...new Set(arr.filter(v => v != null))].sort((a, b) => +a - +b);
    switch (fid) {
      case 'p-type':
        return uniq(profils.map(b => b.section_type)).map(v => ({ value: v, label: v }));
      case 'p-desig': {
        const src = _filtresP.type.size
          ? profils.filter(b => _filtresP.type.has(b.section_type))
          : profils;
        return [...new Set(src.map(b => b.designation).filter(Boolean))]
          .sort((a, b) => { const na = parseFloat(a), nb = parseFloat(b); return isNaN(na) || isNaN(nb) ? a.localeCompare(b, 'fr') : na - nb; })
          .map(v => ({ value: v, label: v }));
      }
      case 'p-dispo': case 't-dispo':
        return [
          { value: 'disponible',           label: 'Disponible' },
          { value: 'affecte',              label: 'Affecté' },
          { value: 'attribution_demandee', label: 'Attribution demandée' },
          { value: 'ajout_en_attente',     label: 'Ajout en attente' },
        ];
      case 'p-chantier':
        return uniq(profils.filter(b => b.chantier_affectation).map(b => b.chantier_affectation))
          .map(v => ({ value: v, label: _labelChantier(v) }));
      case 'p-lieu':
        return uniq(profils.filter(b => b.lieu_stockage).map(b => b.lieu_stockage))
          .map(v => ({ value: v, label: v }));
      case 'p-classe':
        return uniq(profils.filter(b => b.classe_acier).map(b => b.classe_acier))
          .map(v => ({ value: v, label: v }));
      case 'p-origine':
        return uniq(profils.filter(b => b.chantier_origine).map(b => b.chantier_origine))
          .map(v => ({ value: v, label: _labelChantier(v) }));
      case 'p-fournisseur':
        return uniq(profils.filter(b => b.fournisseur).map(b => b.fournisseur))
          .map(v => ({ value: v, label: v }));
      case 't-type':
        return [{ value: 'noir', label: 'Noir' }, { value: 'inox', label: 'Inox' }, { value: 'larmee', label: 'Larmée' }, { value: 'corten', label: 'Corten' }, { value: 'galva', label: 'Galvanisé' }];
      case 't-classe':
        return uniq(toles.filter(b => b.classe_acier).map(b => b.classe_acier))
          .map(v => ({ value: v, label: v }));
      case 't-epaisseur':
        return uniqN(toles.map(b => b.epaisseur_mm)).map(v => ({ value: String(v), label: `${v} mm` }));
      case 't-chantier':
        return uniq(toles.filter(b => b.chantier_origine).map(b => b.chantier_origine))
          .map(v => ({ value: v, label: _labelChantier(v) }));
      case 't-lieu':
        return uniq(toles.filter(b => b.lieu_stockage).map(b => b.lieu_stockage))
          .map(v => ({ value: v, label: v }));
      case 'bilan-chantier': {
        const all = _data.barres || [];
        const chs = [...new Set(all
          .filter(b => b.chantier_affectation && (b.statut === 'archivee' || (b.statut === 'valide' && b.disponibilite === 'affecte')))
          .map(b => b.chantier_affectation)
        )].sort((a, b) => a.localeCompare(b, 'fr'));
        return chs.map(v => ({ value: v, label: _labelChantier(v) }));
      }
      default: return [];
    }
  }

  function _getSet(fid) {
    if (fid === 'bilan-chantier') return _bilanFiltreSet;
    const sets = fid.startsWith('p-') ? _filtresP : _filtresT;
    return sets[fid.slice(2)] || new Set();
  }

  function _ouvrirFiltrePanel(fid, btn, onUpdate) {
    const panel = document.getElementById('filtre-panel');
    if (!panel) return;
    if (_filtreActif && _filtreActif.fid === fid) { _fermerFiltrePanel(); return; }
    _filtreActif = { fid, btn };

    const apply = onUpdate || _filtrer;
    const options = _optionsFiltre(fid);
    const sel = _getSet(fid);
    const allSelected = sel.size === 0;
    const someSelected = sel.size > 0 && sel.size < options.length;

    let html = `<div class="fp-item fp-tout"><label><input type="checkbox" id="fp-tout"${allSelected ? ' checked' : ''}> Tous</label></div>`;
    options.forEach(o => {
      const chk = sel.has(o.value) ? ' checked' : '';
      html += `<div class="fp-item"><label><input type="checkbox" value="${_e(o.value)}"${chk}> ${_e(o.label)}</label></div>`;
    });
    panel.innerHTML = html;

    const toutEl = panel.querySelector('#fp-tout');
    if (toutEl && someSelected) { toutEl.indeterminate = true; toutEl.checked = false; }

    const rect = btn.getBoundingClientRect();
    panel.style.top  = Math.min(rect.bottom + 4, window.innerHeight - 270) + 'px';
    panel.style.left = Math.min(rect.left, window.innerWidth - 180) + 'px';
    panel.style.display = 'block';

    toutEl?.addEventListener('change', () => {
      if (toutEl.checked) _getSet(fid).clear();
      else options.forEach(o => _getSet(fid).add(o.value));
      apply();
      requestAnimationFrame(() => _ouvrirFiltrePanel(fid, document.querySelector(`.th-filtre-btn[data-filtre="${fid}"]`) || btn, onUpdate));
    });

    panel.querySelectorAll('.fp-item:not(.fp-tout) input').forEach(cb => {
      cb.addEventListener('change', () => {
        if (cb.checked) _getSet(fid).add(cb.value);
        else            _getSet(fid).delete(cb.value);
        const s = _getSet(fid);
        if (toutEl) {
          toutEl.checked = s.size === 0;
          toutEl.indeterminate = s.size > 0 && s.size < options.length;
        }
        apply();
      });
    });
  }

  function _fermerFiltrePanel() {
    const p = document.getElementById('filtre-panel');
    if (p) p.style.display = 'none';
    _filtreActif = null;
  }


  /* ──────────────────────────────────────────────────────────────
     COMPTEUR ET ALERTE
     ────────────────────────────────────────────────────────────── */

  function _majCompteur(nb, total) {
    const z = document.getElementById('stock-compteur');
    if (!z) return;
    let s;
    if (_onglet === 'profils')        s = ['profilé', 'profilés'];
    else if (_onglet === 'toles')     s = ['tôle', 'tôles'];
    else                              s = ['barre archivée', 'barres archivées'];
    z.textContent = nb === total
      ? `${nb} ${nb > 1 ? s[1] : s[0]}`
      : `${nb} ${nb > 1 ? s[1] : s[0]} affichées sur ${total}`;
  }

  function _majAlerteSeuil() {
    const badge = document.getElementById('badge-stock-bas');
    if (!badge || !_data) return;
    const nb = _tolesSousSeuil().length;
    badge.style.display = nb > 0 ? 'inline-flex' : 'none';
    const span = badge.querySelector('.stock-bas-nb');
    if (span) span.textContent = nb;
    badge.onclick = () => { _synTab = 'toles'; _basculerOnglet('synthese'); };
  }

  function _majAlerteAttente() { _majBanniereRecents(); _majBannieresDemandes(); }

  function _majBannieresDemandes() {
    const z = document.getElementById('stock-alerte-demandes');
    if (z) {
      const nbAjoutsEnAttente = (_data?.barres || []).filter(b => b.statut === 'en_attente').length;
      const nb = _demandes.length + nbAjoutsEnAttente;
      if (!Auth.hasRight('can_validate') || nb === 0) {
        z.style.display = 'none';
      } else {
        z.style.display = 'flex';
        const span = z.querySelector('.alerte-nb-demandes');
        if (span) span.textContent = nb;
      }
      Navigation.compter(Auth.hasRight('can_validate') ? nb : _mesDemandesActives().length);
    }
    _majBanniereMesDemandes();
  }

  /* ──────────────────────────────────────────────────────────────
     MES NOTIFICATIONS — mes demandes personnelles :
     - en_attente : toujours affichées (rien à "lire", on suit juste
       leur statut, elles disparaissent d'elles-mêmes une fois traitées)
     - valide/refuse : affichées tant que non "vues" (mémorisé en
       local, sans passer par l'email pour ne pas surcharger la boîte)
     ────────────────────────────────────────────────────────────── */

  const CLE_NOTIFS_VUES = 'lbf_notifs_demandes_vues';

  function _idsNotifsVus() {
    try { return JSON.parse(localStorage.getItem(CLE_NOTIFS_VUES) || '[]'); }
    catch { return []; }
  }

  function _marquerNotifsVues(ids) {
    const vus = new Set(_idsNotifsVus());
    ids.forEach(id => vus.add(id));
    try { localStorage.setItem(CLE_NOTIFS_VUES, JSON.stringify([...vus])); } catch {}
  }

  function _mesDemandesActives() {
    const session = Auth.getSession();
    if (!session || session.anonyme) return [];
    const identifiant = session.identifiant;
    const vus = _idsNotifsVus();
    return _demandesToutes.filter(d =>
      d.demande_par === identifiant &&
      (d.statut === 'en_attente' || ((d.statut === 'valide' || d.statut === 'refuse') && !vus.includes(d.id)))
    );
  }

  function _majBanniereMesDemandes() {
    const z = document.getElementById('stock-alerte-mes-demandes');
    if (!z) return;
    const mesNotifs = _mesDemandesActives();
    if (mesNotifs.length === 0) {
      z.style.display = 'none';
    } else {
      z.style.display = 'flex';
      const span = z.querySelector('.alerte-nb-mes-demandes');
      if (span) span.textContent = mesNotifs.length;
    }
  }

  function _ouvrirMesDemandes() {
    _rendreMesDemandes();
    _ouvrirModale('m-mes-demandes');
  }

  function _rendreMesDemandes() {
    const zone   = document.getElementById('mdem-liste');
    const btnTout = document.getElementById('mdem-btn-tout-lu');
    if (!zone) return;
    const notifs   = _mesDemandesActives();
    const traitees = notifs.filter(d => d.statut === 'valide' || d.statut === 'refuse');
    if (btnTout) btnTout.style.display = traitees.length > 1 ? '' : 'none';
    if (!notifs.length) {
      zone.innerHTML = '<div style="padding:20px;text-align:center;color:#aaa">Aucune demande à afficher.</div>';
      return;
    }
    zone.innerHTML = notifs.map(d => {
      const traitee = d.statut === 'valide' || d.statut === 'refuse';
      let badge;
      if (d.statut === 'en_attente') badge = '<span class="badge badge-attente">⏳ En attente</span>';
      else if (d.statut === 'valide') badge = '<span class="statut-actif">✔ Acceptée</span>';
      else badge = '<span style="color:var(--rouge);font-weight:bold">✘ Refusée</span>';
      return `<div style="padding:10px 4px;border-bottom:1px solid #eee">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
          <strong>${_e(d.id)}</strong> ${badge}
        </div>
        <div style="font-size:13px;color:#555">Chantier : ${_e(_labelChantier(d.chantier_demande) || d.chantier_demande || '—')}</div>
        ${d.statut === 'refuse' && d.motif_refus ? `<div style="font-size:13px;color:#555">Motif : ${_e(d.motif_refus)}</div>` : ''}
        <div style="font-size:11px;color:#aaa">${_e(_fmtDateHeure(d.date_traitement || d.date_demande))}</div>
        ${traitee ? `<div style="text-align:right;margin-top:4px">
          <button class="btn-ligne" style="background:#e8e8e8;color:var(--noir)" onclick="Stock.marquerDemandeLue('${_e(d.id)}')">Marquer comme lu</button>
        </div>` : ''}
      </div>`;
    }).join('');
  }

  function marquerDemandeLue(id) {
    _marquerNotifsVues([id]);
    _rendreMesDemandes();
    _majBanniereMesDemandes();
  }

  function marquerToutesDemandesLues() {
    const traitees = _mesDemandesActives().filter(d => d.statut === 'valide' || d.statut === 'refuse');
    _marquerNotifsVues(traitees.map(d => d.id));
    _rendreMesDemandes();
    _majBanniereMesDemandes();
  }

  function fermerMesDemandes() {
    _fermerModale('m-mes-demandes');
  }

  function _majBanniereRecents() {
    const z = document.getElementById('stock-alerte-attente');
    if (!z || !Auth.hasRight('can_validate')) {
      if (z) z.style.display = 'none';
      return;
    }
    // Compter uniquement les éléments modifiés DEPUIS la dernière consultation
    // (au maximum sur les 24 dernières heures pour éviter d'accumuler indéfiniment)
    const depuis = Math.max(_recentsVuLe, Date.now() - 24 * 60 * 60 * 1000);
    const nb = (_data?.barres || []).filter(b => {
      const d = b.date_modif || b.date_ajout;
      return d && new Date(d).getTime() > depuis;
    }).length;
    if (nb === 0) {
      z.style.display = 'none';
    } else {
      z.style.display = 'flex';
      const span = z.querySelector('.alerte-nb');
      if (span) span.textContent = nb;
    }
  }


  /* ──────────────────────────────────────────────────────────────
     ÉVÉNEMENTS PRINCIPAUX
     ────────────────────────────────────────────────────────────── */

  /* ──────────────────────────────────────────────────────────────
     SÉLECTION MULTIPLE
     ────────────────────────────────────────────────────────────── */

  function _majBarreSelection() {
    const barre = document.getElementById('barre-selection');
    const nb    = document.getElementById('barre-sel-nb');
    if (!barre) return;
    if (!Auth.hasRight('can_edit')) { barre.classList.remove('visible'); return; }
    const btnSortir = document.getElementById('btn-sel-sortir');
    if (btnSortir) btnSortir.style.display = _onglet === 'toles' ? '' : 'none';
    const n = _selectionIds.size;
    if (n > 0) {
      barre.classList.add('visible');
      if (nb) nb.textContent = n;
    } else {
      barre.classList.remove('visible');
    }
    // Sync case "tout sélectionner"
    const total = document.querySelectorAll('.chk-barre').length;
    ['chk-select-all-profils', 'chk-select-all-toles'].forEach(id => {
      const chkAll = document.getElementById(id);
      if (chkAll) {
        chkAll.checked       = total > 0 && n === total;
        chkAll.indeterminate = n > 0 && n < total;
      }
    });
  }

  function _ouvrirActionGroupee(type) {
    const titre     = document.getElementById('ag-titre');
    const label     = document.getElementById('ag-label');
    const desc      = document.getElementById('ag-desc');
    const container = document.getElementById('ag-champ-container');
    const modale    = document.getElementById('m-action-groupee');
    if (!modale || !container) return;

    modale.dataset.agType = type;
    container.innerHTML = '';
    const n = _selectionIds.size;
    if (desc) desc.textContent = `Appliquer à ${n} barre(s) sélectionnée(s).`;

    if (type === 'chantier') {
      if (titre) titre.textContent = 'Changer le chantier';
      if (label) label.textContent = 'Chantier d\'affectation';
      const sel = document.createElement('select');
      sel.id = 'ag-ctrl'; sel.className = 'champ-input';
      sel.innerHTML = `<option value="">— Aucun —</option>` +
        (_chantiers || []).map(c => {
          const lbl = [c.numero_affaire, c.ville, c.nom].filter(Boolean).join(' — ');
          return `<option value="${_e(c.nom)}">${_e(lbl)}</option>`;
        }).join('');
      container.appendChild(sel);
      setTimeout(() => sel.focus(), 80);

    } else if (type === 'statut') {
      if (titre) titre.textContent = 'Changer le statut';
      if (label) label.textContent = 'Disponibilité';
      const sel = document.createElement('select');
      sel.id = 'ag-ctrl'; sel.className = 'champ-input';
      sel.innerHTML = `<option value="disponible">Disponible</option>
                       <option value="affecte">Affecté</option>`;
      container.appendChild(sel);
      setTimeout(() => sel.focus(), 80);

    } else if (type === 'lieu') {
      if (titre) titre.textContent = 'Changer le lieu de stockage';
      if (label) label.textContent = 'Lieu de stockage';
      const wrapper = document.createElement('span');
      wrapper.id = 'ag-ctrl'; wrapper.className = 'lieu-cascade';
      _monterSelecteurLieu(wrapper, '');
      container.appendChild(wrapper);
      setTimeout(() => wrapper.querySelector('.lieu-sel-rack')?.focus(), 80);

    } else {
      if (titre) titre.textContent = 'Modifier le commentaire';
      if (label) label.textContent = 'Commentaire';
      if (desc)  desc.textContent  = `Appliquer à ${n} barre(s). Laisser vide pour effacer.`;
      const inp = document.createElement('input');
      inp.id = 'ag-ctrl'; inp.type = 'text'; inp.className = 'champ-input';
      inp.placeholder = 'Commentaire…';
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); _appliquerActionGroupee(); } });
      container.appendChild(inp);
      setTimeout(() => inp.focus(), 80);
    }

    _ouvrirModale('m-action-groupee');
  }

  async function _appliquerActionGroupee() {
    if (!Auth.hasRight('can_edit')) return;
    const modale    = document.getElementById('m-action-groupee');
    const container = document.getElementById('ag-champ-container');
    if (!modale || !container) return;

    const type  = modale.dataset.agType;
    const ctrl  = container.querySelector('#ag-ctrl');

    // Lire la valeur selon le type de contrôle
    let valeur;
    if (type === 'lieu') {
      valeur = _lireLieu(ctrl) || '';
    } else {
      valeur = ctrl?.value?.trim() ?? '';
    }

    if (!valeur && type !== 'commentaire') {
      ctrl?.focus();
      return;
    }

    const ids = [..._selectionIds];
    _fermerModale('m-action-groupee');

    let patch;
    if (type === 'commentaire') {
      patch = { commentaire: valeur || null };
    } else if (type === 'statut') {
      patch = valeur === 'disponible'
        ? { disponibilite: 'disponible', chantier_affectation: null }
        : { disponibilite: 'affecte' };
    } else if (type === 'chantier') {
      patch = { chantier_affectation: valeur || null, disponibilite: valeur ? 'affecte' : 'disponible' };
    } else {
      patch = { lieu_stockage: valeur };
    }

    const operateur = Auth.getSession()?.identifiant || 'inconnu';
    const dateMaj   = _dateAujourdhui();

    const typeHist = type === 'chantier'
      ? (valeur ? 'AFFECTATION' : 'RETOUR')
      : 'MODIFICATION';

    let n = 0, echecs = 0;
    for (const id of ids) {
      const barre = _parId(id);
      if (!barre) continue;
      try {
        await _persisterElement({
          ...barre,
          ...patch,
          date_modif:  dateMaj,
          modifie_par: operateur,
        });
        let details = null;
        if (type === 'chantier') {
          details = _diffChamps([['Chantier affect.', _labelChantier(barre.chantier_affectation) || barre.chantier_affectation, _labelChantier(valeur) || valeur]]);
        } else if (type === 'lieu') {
          details = _diffChamps([['Lieu', barre.lieu_stockage, valeur]]);
        } else if (type === 'statut') {
          details = _diffChamps([['Disponibilité', barre.disponibilite === 'affecte' ? 'Affecté' : 'Disponible', valeur === 'disponible' ? 'Disponible' : 'Affecté']]);
        }
        await _enregistrerHistorique(
          id, typeHist,
          barre.longueur_m, barre.longueur_m,
          type === 'chantier' ? (valeur || barre.chantier_affectation || null) : (barre.chantier_affectation || null),
          operateur, operateur, type === 'commentaire' ? (valeur || null) : null,
          type === 'lieu' ? valeur : (barre.lieu_stockage || null),
          details || null
        );
        n++;
      } catch { echecs++; }
    }

    _selectionIds.clear();
    _majBarreSelection();
    _filtrer();
    _notif(`${n} barre(s) mise(s) à jour.` + (echecs ? ` ${echecs} non enregistrée(s).` : ''), echecs ? 'erreur' : 'succes');
  }

  function _attacherEvenements() {
    // Onglets
    _attacherMenu();
    document.querySelectorAll('#section-stock .sous-onglet').forEach(b => {
      b.addEventListener('click', () => _basculerOnglet(b.dataset.onglet));
    });

    _attacherEvenementsConsommables();

    // Bannière admin : clic pour ouvrir le panneau modifications récentes
    document.getElementById('stock-alerte-attente')?.addEventListener('click', () => {
      _activerSectionAdmin('recents');
    });

    // Bannière demandes : clic pour basculer sur Profilés filtré sur les en_attente
    document.getElementById('stock-alerte-demandes')?.addEventListener('click', _traiterAttente);
    _attacherAccueil();

    // Bannière personnelle : mes demandes traitées
    document.getElementById('stock-alerte-mes-demandes')?.addEventListener('click', _ouvrirMesDemandes);

    // Liens de navigation depuis la synthèse (event delegation — toolbar + contenu)
    const zsyn = document.getElementById('zone-synthese');
    const _synHandler = e => {
      const el = e.target.closest('[data-syn-action]');
      if (!el) return;
      const action = el.dataset.synAction;
      const onglet = el.dataset.synOnglet || 'profils';
      const type   = el.dataset.synType   || '';
      const dispo  = el.dataset.synDispo  || '';
        if (action === 'changer-syn-tab') {
          if (el.dataset.synTab === 'bilan' && !Auth.hasRight('can_validate')) return;
          _synTab = el.dataset.synTab;
          _bilanChantier = '';
          _rendreSynthese();
        } else if (action === 'toggle-profils-scope') {
          _synProfilsTous = !_synProfilsTous;
          _rendreSynthese();
        } else if (action === 'toggle-toles-scope') {
          _synTolesTous = !_synTolesTous;
          _rendreSynthese();
        } else if (action === 'toggle-type') {
          const grp      = el.dataset.synTypeGroup;
          const expanded = el.textContent.trim() === '▶';
          el.textContent = expanded ? '▼' : '▶';
          el.style.color = expanded ? 'var(--vert)' : '';
          const row = el.closest('tr');
          if (row) row.classList.toggle('expanded', expanded);
          zsyn.querySelectorAll(`[data-syn-parent="${CSS.escape(grp)}"]`).forEach(tr => {
            tr.style.display = expanded ? '' : 'none';
          });
        } else if (action === 'toggle-all-types') {
          const icons = zsyn.querySelectorAll('.syn-toggle-icon');
          const anyCollapsed = [...icons].some(i => i.textContent.trim() === '▶');
          icons.forEach(icon => {
            const grp = icon.dataset.synTypeGroup;
            icon.textContent = anyCollapsed ? '▼' : '▶';
            icon.style.color = anyCollapsed ? 'var(--vert)' : '';
            const row = icon.closest('tr');
            if (row) row.classList.toggle('expanded', anyCollapsed);
            zsyn.querySelectorAll(`[data-syn-parent="${CSS.escape(grp)}"]`).forEach(tr => {
              tr.style.display = anyCollapsed ? '' : 'none';
            });
          });
          el.textContent = anyCollapsed ? '▲ Réduire' : '▼ Déployer';
        } else if (action === 'export-bilan-pdf') {
          _exporterBilanPDF();
        } else if (action === 'print-bilan-selection') {
          const checked = [...zsyn.querySelectorAll('.bilan-ch-check:checked')].map(cb => cb.dataset.ch);
          const tous    = [...zsyn.querySelectorAll('.bilan-ch-check')].map(cb => cb.dataset.ch);
          _imprimerBilanChantiers(checked.length > 0 ? checked : tous);
        } else if (action === 'print-syn-profils') {
          _imprimerSynProfils();
        } else if (action === 'print-syn-toles') {
          _imprimerSynToles();
        } else if (action === 'rechercher-sorties') {
          const deb = zsyn.querySelector('#syn-sorties-debut')?.value;
          const fin = zsyn.querySelector('#syn-sorties-fin')?.value;
          if (deb) _synSortiesDebut = deb;
          if (fin) _synSortiesFin   = fin;
          _synSortiesCache = null;
          _rendreSynthese();
        } else if (action === 'print-syn-sorties') {
          _imprimerSortiesToles();
        } else if (action === 'voir-desig') {
          const desig = el.dataset.synDesig || '';
          _basculerOnglet('profils');
          if (type)  { _filtresP.type.clear();  _filtresP.type.add(type); }
          if (desig) { _filtresP.desig.clear(); _filtresP.desig.add(desig); }
          _filtrer();
        } else if (action === 'voir-type') {
          _basculerOnglet(onglet);
          if (onglet === 'profils' && type) { _filtresP.type.clear(); _filtresP.type.add(type); }
          else if (onglet === 'toles' && type) { _filtresT.type.clear(); _filtresT.type.add(type); }
          _filtrer();
        } else if (action === 'voir-dispo') {
          _basculerOnglet(onglet);
          if (dispo) {
            const sets = onglet === 'profils' ? _filtresP : _filtresT;
            sets.dispo.clear(); sets.dispo.add(dispo);
          }
          _filtrer();
        } else if (action === 'voir-epaisseur') {
          _basculerOnglet('toles');
          const ep = el.dataset.synEp;
          if (ep) { _filtresT.epaisseur.clear(); _filtresT.epaisseur.add(ep); }
          _filtrer();
        } else if (action === 'voir-tole-ep') {
          _basculerOnglet('toles');
          const ep = el.dataset.synEp;
          const ty = el.dataset.synType;
          if (ty) { _filtresT.type.clear(); _filtresT.type.add(ty); }
          if (ep) { _filtresT.epaisseur.clear(); _filtresT.epaisseur.add(ep); }
          _filtrer();
        } else if (action === 'voir-barre-bilan') {
          const barreId  = el.dataset.barreId;
          const barreCat = el.dataset.barreCat;
          if (!barreId) return;
          if (barreCat === 'tole') ouvrirDetailTole(barreId, { readOnly: true });
          else ouvrirDetailProfil(barreId, { readOnly: true });
        } else if (action === 'voir-bilan-chantier') {
          if (!Auth.hasRight('can_validate')) return;
          _bilanChantier = el.dataset.synChantier;
          _rendreSynthese();
        } else if (action === 'retour-bilan') {
          _bilanChantier = '';
          _bilanFiltreSet = new Set();
          _rendreSynthese();
        } else if (action === 'bilan-niveau') {
          const niv = el.dataset.niveau;
          if (niv) {
            _bilanNiveau = niv;
            document.querySelectorAll('.bilan-table-detail').forEach(t => t.dataset.niveau = niv);
            document.querySelectorAll('.bilan-niv-btn').forEach(b => b.classList.toggle('active', b.dataset.niveau === niv));
          }
        } else if (action === 'bilan-sort') {
          const c = el.dataset.bilanCol;
          if (c) {
            if (_bilanSort.col === c) {
              _bilanSort.dir = _bilanSort.dir === 'asc' ? 'desc' : 'asc';
            } else {
              _bilanSort.col = c;
              _bilanSort.dir = c === 'chantier' ? 'asc' : 'desc';
            }
            _rendreSynthese();
          }
        } else if (action === 'toggle-bilan-filtre') {
          e.stopPropagation();
          _ouvrirFiltrePanel('bilan-chantier', el, () => {
            _appliquerFiltreChBilan(zsyn);
            const btn = zsyn?.querySelector('.th-filtre-btn[data-filtre="bilan-chantier"]');
            if (btn) {
              const n = _bilanFiltreSet.size;
              btn.textContent = n === 0 ? 'Tous' : `${n} chantier${n > 1 ? 's' : ''}`;
              btn.classList.toggle('th-filtre-actif', n > 0);
            }
          });
        }
    };
    if (zsyn) zsyn.addEventListener('click', _synHandler);
    document.getElementById('toolbar-synthese')?.addEventListener('click', _synHandler);

    // Seuils d'alerte tôles — sauvegarde au changement de la valeur
    zsyn?.addEventListener('change', e => {
      const inp = e.target.closest('.syn-seuil-input');
      if (inp) {
        const ep = parseFloat(inp.dataset.ep);
        if (!isNaN(ep)) { _sauvegarderSeuil(ep, inp.value).then(() => { _majAlerteSeuil(); _rendreSynthese(); }); }
        return;
      }
      if (e.target.id === 'bilan-check-all') {
        const checked = e.target.checked;
        zsyn.querySelectorAll('.bilan-ch-check').forEach(cb => { cb.checked = checked; });
        return;
      }
      if (e.target.classList.contains('bilan-ch-check')) {
        const all = zsyn.querySelectorAll('.bilan-ch-check');
        const n   = [...all].filter(cb => cb.checked).length;
        const ca  = zsyn.querySelector('#bilan-check-all');
        if (ca) { ca.checked = n === all.length; ca.indeterminate = n > 0 && n < all.length; }
      }
    });


    // Les filtres dans le thead sont gérés par des listeners directs attachés dans _rendrTableau()

    // Champs recherche (restent dans la toolbar, listeners directs)
    const prech = document.getElementById('p-recherche');
    if (prech) prech.addEventListener('input', _filtrer);
    const trech = document.getElementById('t-recherche');
    if (trech) trech.addEventListener('input', _filtrer);

    // Filtres archivées — cascade type → désignation
    const selAType = document.getElementById('a-type');
    if (selAType) selAType.addEventListener('change', () => {
      _peuplerDesignationsArchivees(selAType.value);
      _filtrer();
    });
    const selADesig = document.getElementById('a-desig');
    if (selADesig) selADesig.addEventListener('change', _filtrer);
    const arech = document.getElementById('a-recherche');
    if (arech) arech.addEventListener('input', _filtrer);

    // Reset filtres
    const rp = document.getElementById('btn-reset-profils');
    if (rp) rp.addEventListener('click', () => { _resetFiltres('profils'); _filtrer(); });
    const rt = document.getElementById('btn-reset-toles');
    if (rt) rt.addEventListener('click', () => { _resetFiltres('toles'); _filtrer(); });
    const ra = document.getElementById('btn-reset-archivees');
    if (ra) ra.addEventListener('click', () => { _resetFiltres('archivees'); _filtrer(); });

    // Sous-onglets Profilés / Tôles dans l'onglet Archivées
    document.querySelectorAll('[data-arc-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        _archivesTab = btn.dataset.arcTab;
        document.querySelectorAll('[data-arc-tab]').forEach(b => b.classList.toggle('actif', b.dataset.arcTab === _archivesTab));
        // Afficher/masquer les filtres spécifiques
        document.querySelectorAll('.arc-filtre-profil').forEach(el => el.style.display = _archivesTab === 'profils' ? '' : 'none');
        document.querySelectorAll('.arc-filtre-tole').forEach(el => el.style.display = _archivesTab === 'toles' ? '' : 'none');
        _resetFiltres('archivees');
        _tri = { col: null, ordre: 'asc' };
        _filtrer();
      });
    });

    // Export CSV (toolbar profilés / tôles)
    document.getElementById('btn-exporter-profils')?.addEventListener('click', () => _exporterCSV('profil'));
    document.getElementById('btn-exporter-toles')?.addEventListener('click', () => _exporterCSV('tole'));

    // Boutons impression PDF (toolbar de chaque onglet)
    ['btn-imprimer-profils', 'btn-imprimer-toles', 'btn-imprimer-archivees'].forEach(id => {
      document.getElementById(id)?.addEventListener('click', _imprimerListe);
    });

    // Boutons ajout → ouvrir modales
    // Focus ligne au clic cellule
    const zoneTab = document.getElementById('tableau-stock');
    if (zoneTab) {
      zoneTab.addEventListener('click', e => {
        // Chip lieu → ouvrir plan
        const chipLieu = e.target.closest('.chip-lieu-btn');
        if (chipLieu) { e.stopPropagation(); _ouvrirCarte(chipLieu.dataset.lieu); return; }

        const groupe = e.target.closest('[data-groupe]')?.dataset.groupe;
        if (groupe) {
          if (!_groupesBascules.delete(groupe)) _groupesBascules.add(groupe);
          _filtrer();
          return zoneTab.querySelector(`[data-groupe="${CSS.escape(groupe)}"]`)?.focus({ preventScroll: true });
        }
        const tous = e.target.closest('[data-groupes]')?.dataset.groupes;
        if (tous) {
          _groupesBascules.clear();
          if ((tous === 'deplier') !== _groupesDeplies) zoneTab.querySelectorAll('[data-groupe]').forEach(b => _groupesBascules.add(b.dataset.groupe));
          return _filtrer();
        }
        const fiche = e.target.closest('[data-fiche]')?.dataset.fiche;
        if (fiche) return _onglet === 'toles' ? ouvrirDetailTole(fiche) : ouvrirDetailProfil(fiche);

        if (e.target.closest('button')) return;
        const tdEd = e.target.closest('td.cell-editable');
        if (tdEd) {
          if (!tdEd.classList.contains('editing')) _activerEditionInline(tdEd);
          return;
        }
        const td = e.target.closest('td');
        if (!td) return;
        const tr = td.closest('tr');
        if (!tr || tr.closest('thead')) return;
        const deja = tr.classList.contains('ligne-focus');
        zoneTab.querySelectorAll('tr.ligne-focus').forEach(r => r.classList.remove('ligne-focus'));
        if (!deja) tr.classList.add('ligne-focus');
        // Ligne tôle → ouvre la fiche détail (accès actions sur mobile)
        if (tr.closest('.table-toles') && tr.dataset.id) ouvrirDetailTole(tr.dataset.id);
        // Ligne profilé → ouvre la fiche détail
        if (tr.closest('.table-profils') && tr.dataset.id) ouvrirDetailProfil(tr.dataset.id);
        // Archives → ouvre l'historique
        if (tr.closest('.table-arc-profils') && tr.dataset.id) ouvrirHistoriqueBarre(tr.dataset.id);
        if (tr.closest('.table-arc-toles') && tr.dataset.id) ouvrirHistoriqueTole(tr.dataset.id);
      });
    }

    // Sélecteur de vue (Essentiel / Complet / Personnalisé)
    const panelCols = document.getElementById('panel-cols-profils');

    function _ouvrirPanelCols() {
      if (!panelCols) return;
      // Même source de vérité que le rendu du tableau
      const vis = _chargerColsVis();
      panelCols.innerHTML = '<div class="panel-cols-titre">Colonnes visibles</div>'
        + COLS_PROFILS.map(c =>
          `<label><input type="checkbox" data-col="${c.key}"${vis[c.key] ? ' checked' : ''}> ${c.label}</label>`
        ).join('');
      panelCols.classList.add('open');
    }

    function _syncBoutonsVue() {
      const mode = _getModeVue();
      ['essentiel','complet','personnalise'].forEach(m => {
        const el = document.getElementById(`btn-vue-${m}`);
        if (el) el.classList.toggle('active', m === mode);
      });
      if (panelCols) panelCols.classList.remove('open');
    }

    ['essentiel','complet','personnalise'].forEach(mode => {
      const btn = document.getElementById(`btn-vue-${mode}`);
      if (!btn) return;
      btn.addEventListener('click', e => {
        if (mode === 'personnalise') {
          e.stopPropagation();
          // Si déjà actif → toggle panel
          if (_getModeVue() === 'personnalise') {
            panelCols?.classList.contains('open')
              ? panelCols.classList.remove('open')
              : _ouvrirPanelCols();
            return;
          }
          // Passage en mode perso : snapshot de l'affichage courant
          // pour que les checkboxes soient toujours en accord avec ce qui est affiché
          _sauverColsVis(_chargerColsVis());
          _setModeVue('personnalise');
          _syncBoutonsVue();
          _filtrer();
          _ouvrirPanelCols();
          return;
        }
        _setModeVue(mode);
        _syncBoutonsVue();
        _filtrer();
      });
    });

    if (panelCols) {
      panelCols.addEventListener('change', e => {
        if (e.target.type !== 'checkbox') return;
        const vis = _chargerColsVis();
        vis[e.target.dataset.col] = e.target.checked;
        _sauverColsVis(vis);
        _filtrer();
      });
      document.addEventListener('click', e => {
        if (!panelCols.contains(e.target) && !e.target.closest('#btn-vue-personnalise')) {
          panelCols.classList.remove('open');
        }
      });
    }

    _syncBoutonsVue();

    // ── Sélecteur de vue tôles (Essentiel / Complet / Personnalisé) ──
    const panelColsToles = document.getElementById('panel-cols-toles');

    function _ouvrirPanelColsToles() {
      if (!panelColsToles) return;
      const vis = _chargerColsVisToles();
      panelColsToles.innerHTML = '<div class="panel-cols-titre">Colonnes visibles</div>'
        + COLS_TOLES.map(c =>
          `<label><input type="checkbox" data-col-t="${c.key}"${vis[c.key] ? ' checked' : ''}> ${c.label}</label>`
        ).join('');
      panelColsToles.classList.add('open');
    }

    function _syncBoutonsVueToles() {
      const mode = _getModeVueToles();
      ['essentiel','complet','personnalise'].forEach(m => {
        const el = document.getElementById(`btn-t-vue-${m}`);
        if (el) el.classList.toggle('active', m === mode);
      });
      if (panelColsToles) panelColsToles.classList.remove('open');
    }

    ['essentiel','complet','personnalise'].forEach(mode => {
      const btn = document.getElementById(`btn-t-vue-${mode}`);
      if (!btn) return;
      btn.addEventListener('click', e => {
        if (mode === 'personnalise') {
          e.stopPropagation();
          if (_getModeVueToles() === 'personnalise') {
            panelColsToles?.classList.contains('open')
              ? panelColsToles.classList.remove('open')
              : _ouvrirPanelColsToles();
            return;
          }
          _sauverColsVisToles(_chargerColsVisToles());
          _setModeVueToles('personnalise');
          _syncBoutonsVueToles();
          _filtrer();
          _ouvrirPanelColsToles();
          return;
        }
        _setModeVueToles(mode);
        _syncBoutonsVueToles();
        _filtrer();
      });
    });

    if (panelColsToles) {
      panelColsToles.addEventListener('change', e => {
        if (e.target.type !== 'checkbox') return;
        const vis = _chargerColsVisToles();
        vis[e.target.dataset.colT] = e.target.checked;
        _sauverColsVisToles(vis);
        _filtrer();
      });
      document.addEventListener('click', e => {
        if (!panelColsToles.contains(e.target) && !e.target.closest('#btn-t-vue-personnalise')) {
          panelColsToles.classList.remove('open');
        }
      });
    }

    _syncBoutonsVueToles();

    const btnProfil = document.getElementById('btn-ajout-profil');
    if (btnProfil) btnProfil.addEventListener('click', () => _ouvrirModaleAjoutProfil());

    ['btn-ajout-tole','btn-ajout-tole-tab'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', () => _ouvrirModaleAjoutTole());
    });

    // ── Sélection multiple — checkboxes (délégation sur le tableau) ──
    if (zoneTab) {
      zoneTab.addEventListener('change', e => {
        // Case individuelle
        if (e.target.classList.contains('chk-barre')) {
          const id = e.target.dataset.id;
          if (e.target.checked) _selectionIds.add(id);
          else _selectionIds.delete(id);
          const tr = e.target.closest('tr, .fiche');
          if (tr) tr.classList.toggle('ligne-selectee', e.target.checked);
          _majBarreSelection();
          return;
        }
        // Case "tout sélectionner"
        if (e.target.id === 'chk-select-all-profils' || e.target.id === 'chk-select-all-toles') {
          const cases = zoneTab.querySelectorAll('.chk-barre');
          cases.forEach(cb => {
            cb.checked = e.target.checked;
            const id = cb.dataset.id;
            if (e.target.checked) _selectionIds.add(id);
            else _selectionIds.delete(id);
            const tr = cb.closest('tr');
            if (tr) tr.classList.toggle('ligne-selectee', e.target.checked);
          });
          _majBarreSelection();
        }
      });
    }

    // ── Barre d'actions groupées ──
    document.getElementById('bandeau-zone')?.addEventListener('click', e => {
      const onglet = e.target.closest('[data-zone-onglet]')?.dataset.zoneOnglet;
      if (onglet) return _basculerOnglet(onglet);
      if (!e.target.closest('[data-zone-fermer]')) return;
      _filtreZone = null;
      window.history.replaceState(null, '', window.location.pathname);
      _filtrer();
    });
    document.getElementById('btn-etiquettes-zones')?.addEventListener('click', () =>
      _imprimerEtiquettes([..._racks].sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true })).map(r => ({ rack: r, allee: '' }))));
    document.getElementById('admin-racks-liste')?.addEventListener('click', e => {
      const rack = _racks.find(r => r.id === e.target.closest('[data-rack-qr]')?.dataset.rackQr);
      if (rack) _imprimerEtiquettes([{ rack, allee: '' },
        ...(rack.nb_allees > 1 ? Array.from({ length: rack.nb_allees }, (_, i) => ({ rack, allee: _labelAllee(i) })) : [])]);
    });
    document.getElementById('btn-sel-sortir')?.addEventListener('click', () => {
      const ids = [..._selectionIds].filter(id => { const t = _parId(id); return t?.statut === 'valide' && t.quantite > 0; });
      if (!ids.length) return _notif('Aucune tôle sélectionnée n\'est en stock', 'alerte');
      _ouvrirSortiesToles(ids);
    });
    document.getElementById('btn-sorties-toles')?.addEventListener('click', () => _ouvrirSortiesToles());
    document.getElementById('sts-btn-ajouter')?.addEventListener('click', () => _ajouterLigneSortie());
    document.querySelector('.btn-confirmer-sorties')?.addEventListener('click', _confirmerSortiesToles);
    const stsLignes = document.getElementById('sts-lignes');
    stsLignes?.addEventListener('input', e => {
      if (e.target.classList.contains('sts-avec-chute'))
        e.target.closest('.sts-ligne').querySelector('.sts-chute').hidden = !e.target.checked;
      _majBilanSorties();
    });
    stsLignes?.addEventListener('click', e => {
      if (!e.target.closest('.cco-btn-suppr')) return;
      e.target.closest('.sts-ligne').remove();
      _majBilanSorties();
    });
    document.getElementById('btn-sel-chantier')?.addEventListener('click',    () => _ouvrirActionGroupee('chantier'));
    document.getElementById('btn-sel-lieu')?.addEventListener('click',        () => _ouvrirActionGroupee('lieu'));
    document.getElementById('btn-sel-statut')?.addEventListener('click',      () => _ouvrirActionGroupee('statut'));
    document.getElementById('btn-sel-commentaire')?.addEventListener('click', () => _ouvrirActionGroupee('commentaire'));
    document.getElementById('btn-sel-annuler')?.addEventListener('click',  () => {
      _selectionIds.clear();
      // Décocher toutes les cases sans refiltrer tout le tableau
      document.querySelectorAll('.chk-barre').forEach(cb => {
        cb.checked = false;
        const tr = cb.closest('tr, .fiche');
        if (tr) tr.classList.remove('ligne-selectee');
      });
      ['chk-select-all-profils', 'chk-select-all-toles'].forEach(id => {
        const chkAll = document.getElementById(id);
        if (chkAll) { chkAll.checked = false; chkAll.indeterminate = false; }
      });
      _majBarreSelection();
    });

    // ── Modale action groupée ──
    document.getElementById('ag-btn-annuler')?.addEventListener('click',   () => _fermerModale('m-action-groupee'));
    document.getElementById('ag-btn-confirmer')?.addEventListener('click', () => _appliquerActionGroupee());
  }


  /* ──────────────────────────────────────────────────────────────
     STICKY HEADERS (mobile)
     ────────────────────────────────────────────────────────────── */

  function _ajusterStickyTop() {
    const h = el => (el ? el.getBoundingClientRect().height : 0);
    const navTop = h(document.querySelector('header'));
    const tabsTop = navTop
      + h(document.getElementById('stock-alerte-attente'))
      + h(document.getElementById('stock-alerte-demandes'))
      + h(document.getElementById('stock-alerte-mes-demandes'));
    const toolbarTop = tabsTop + h(document.querySelector('#section-stock .sous-onglets'));
    const activeToolbar = [...document.querySelectorAll('.toolbar')].find(el => el.offsetHeight > 0);
    const theadTop = toolbarTop + (activeToolbar ? activeToolbar.offsetHeight : 0);

    const s = document.documentElement.style;
    s.setProperty('--sticky-nav',     navTop     + 'px');
    s.setProperty('--sticky-tabs',    tabsTop    + 'px');
    s.setProperty('--sticky-toolbar', toolbarTop + 'px');
    s.setProperty('--sticky-thead',   theadTop   + 'px');
  }

  function _initStickyTop() {
    _ajusterStickyTop();
    const obs = new ResizeObserver(() => requestAnimationFrame(_ajusterStickyTop));
    [
      document.querySelector('header'),
      document.getElementById('stock-alerte-attente'),
      document.getElementById('stock-alerte-demandes'),
      document.getElementById('stock-alerte-mes-demandes'),
      document.querySelector('#section-stock .sous-onglets'),
      ...document.querySelectorAll('.toolbar'),
    ].filter(Boolean).forEach(el => obs.observe(el));
  }

  /* ──────────────────────────────────────────────────────────────
     INITIALISATION DES MODALES
     ────────────────────────────────────────────────────────────── */

  /**
   * Branche tous les écouteurs des modales après le chargement du DOM
   */
  function _initialiserModales() {
    // Fermeture au clic sur le fond
    document.querySelectorAll('.modale-bg').forEach(bg => {
      bg.addEventListener('click', e => {
        if (e.target === bg) _fermerModale(bg.id);
      });
    });

    // Fermer le panneau filtre multi-valeurs en cliquant en dehors
    document.addEventListener('click', e => {
      if (!_filtreActif) return;
      const panel = document.getElementById('filtre-panel');
      if (!panel || panel.style.display === 'none') return;
      if (!panel.contains(e.target) && !e.target.closest('.th-filtre-btn')) _fermerFiltrePanel();
    });

    // ── Modale ajout profilé ──────────────────────────────────
    const mAP = document.getElementById('m-ajout-profil');
    if (mAP) {
      // Tabs inventaire / commande
      mAP.querySelectorAll('.mode-tab').forEach(tab => {
        tab.addEventListener('click', () => {
          mAP.querySelectorAll('.mode-tab').forEach(t => t.classList.remove('active'));
          tab.classList.add('active');
          const mode = tab.dataset.mode;
          mAP.dataset.modeAjout = mode;
          document.getElementById('ap-panel-inventaire').style.display = mode === 'inventaire' ? '' : 'none';
          document.getElementById('ap-panel-commande').style.display   = mode === 'commande'   ? '' : 'none';
        });
      });

      // Bouton "+ Ajouter une barre" (inventaire) — reprend la section de la dernière ligne
      const btnAjLigneInv = mAP.querySelector('#ap-inv-ajouter-ligne');
      if (btnAjLigneInv) btnAjLigneInv.addEventListener('click', () => {
        const list = mAP.querySelector('#ap-inv-list');
        const lignesExistantes = list?.querySelectorAll('.inv-ligne');
        const derniereLigne = lignesExistantes?.length ? lignesExistantes[lignesExistantes.length - 1] : null;
        _ajouterLigneInventaire(list, derniereLigne);
      });

      // Délégation sur les lignes inventaire
      const invList = mAP.querySelector('#ap-inv-list');
      if (invList) {
        invList.addEventListener('change', e => {
          const ligne = e.target.closest('.inv-ligne');
          if (!ligne) return;
          if (e.target.classList.contains('inv-type')) _apMajDesigLigneInv(ligne);
          else if (e.target.classList.contains('inv-desig')) _majPoidsLigneInv(ligne);
        });
        invList.addEventListener('input', e => {
          const ligne = e.target.closest('.inv-ligne');
          if (!ligne) return;
          if (e.target.classList.contains('inv-long') || e.target.classList.contains('inv-qte')) _majPoidsLigneInv(ligne);
        });
      }

      // Bouton "+ Ajouter une référence" (commande) — reprend la section de la dernière ligne
      const btnAjLigne = mAP.querySelector('#ap-cmd-ajouter-ligne');
      if (btnAjLigne) btnAjLigne.addEventListener('click', () => {
        const list = mAP.querySelector('#ap-cmd-list');
        const lignesExistantes = list?.querySelectorAll('.inv-ligne');
        const derniereLigne = lignesExistantes?.length ? lignesExistantes[lignesExistantes.length - 1] : null;
        _ajouterLigneCommandeCard(list, derniereLigne);
      });

      // Délégation type/désig/long/qté sur les cartes commande
      const cmdList = mAP.querySelector('#ap-cmd-list');
      if (cmdList) {
        cmdList.addEventListener('change', e => {
          const ligne = e.target.closest('.inv-ligne');
          if (!ligne) return;
          if (e.target.classList.contains('inv-type')) _apMajDesigLigneInv(ligne);
          else if (e.target.classList.contains('inv-desig')) _majPoidsLigneInv(ligne);
        });
        cmdList.addEventListener('input', e => {
          const ligne = e.target.closest('.inv-ligne');
          if (!ligne) return;
          if (e.target.classList.contains('inv-long') || e.target.classList.contains('cmd-qte')) _majPoidsLigneInv(ligne);
        });
      }

      const btnSoumettre = mAP.querySelector('.btn-soumettre');
      if (btnSoumettre) btnSoumettre.addEventListener('click', () => _soumettreAjoutProfil(mAP));
    }

    // ── Modale ajout tôle ─────────────────────────────────────
    const mAT = document.getElementById('m-ajout-tole');
    if (mAT) {
      ['#at-epaisseur','#at-largeur','#at-longueur','#at-quantite'].forEach(sel => {
        const el = mAT.querySelector(sel);
        if (el) el.addEventListener('input', () => _atMajApercu(mAT));
      });
      const btnSoumettre = mAT.querySelector('.btn-soumettre');
      if (btnSoumettre) btnSoumettre.addEventListener('click', () => _soumettreAjoutTole(mAT));
    }

    // ── Modale sortie tôle ────────────────────────────────────
    const mST = document.getElementById('m-sortie-tole');
    if (mST) {
      const chkChute = mST.querySelector('#st-avec-chute');
      const zoneCh   = mST.querySelector('#st-zone-chute');
      if (chkChute && zoneCh) {
        chkChute.addEventListener('change', () => {
          zoneCh.style.display = chkChute.checked ? '' : 'none';
        });
      }
      const btnConfirmer = mST.querySelector('.btn-confirmer-sortie');
      if (btnConfirmer) btnConfirmer.addEventListener('click', _confirmerSortieTole);
      mST.addEventListener('click', e => { if (e.target === mST) _fermerModale('m-sortie-tole'); });
    }

    // ── Modale modification ───────────────────────────────────
    const mMod = document.getElementById('m-modification');
    if (mMod) {
      const inpLong = mMod.querySelector('#mod-longueur');
      if (inpLong) inpLong.addEventListener('input', () => _apMajPoids(mMod, '#mod-longueur'));

      const btnSoumettre = mMod.querySelector('.btn-soumettre');
      if (btnSoumettre) btnSoumettre.addEventListener('click', () => _soumettreModification(mMod));
    }

    // ── Modal résumé réception commande ──────────────────────
    const mResume = document.getElementById('m-reception-resume');
    if (mResume) {
      const btnFermer = mResume.querySelector('#btn-resume-fermer');
      if (btnFermer) btnFermer.addEventListener('click', () => _fermerModale('m-reception-resume'));
    }

    // ── Modale demande d'attribution ──────────────────────────
    const mDem = document.getElementById('m-demande');
    if (mDem) {
      const btnSoumettre = mDem.querySelector('.btn-soumettre');
      if (btnSoumettre) btnSoumettre.addEventListener('click', () => _soumettreDemande(mDem));
    }

    // ── Modale validation stock (Conv. 6) ─────────────────────
    const mVS = document.getElementById('m-valider-stock');
    if (mVS) {
      const btnValider = mVS.querySelector('.btn-valider-confirmer');
      const btnRefuser = mVS.querySelector('.btn-refuser-depuis-valider');
      if (btnValider) btnValider.addEventListener('click', _confirmerValidationStock);
      if (btnRefuser) btnRefuser.addEventListener('click', () => {
        const id = mVS.dataset.idEnCours;
        _fermerModale('m-valider-stock');
        refuserElement(id);
      });
    }

    // ── Modale validation demande (Conv. 6) ───────────────────
    const mVD = document.getElementById('m-valider-demande');
    if (mVD) {
      const btnValider = mVD.querySelector('.btn-valider-confirmer');
      const btnRefuser = mVD.querySelector('.btn-refuser-depuis-valider');
      if (btnValider) btnValider.addEventListener('click', _confirmerValidationDemande);
      if (btnRefuser) btnRefuser.addEventListener('click', () => {
        const id = mVD.dataset.idEnCours;
        _fermerModale('m-valider-demande');
        refuserElement(id);
      });
    }

    // ── Modale confirmation refus (Conv. 6) ───────────────────
    const mConf = document.getElementById('m-confirmation');
    if (mConf) {
      const btnConfirmer = mConf.querySelector('.btn-confirmer-refus');
      const btnAnnuler   = mConf.querySelector('.btn-annuler-refus');
      if (btnConfirmer) btnConfirmer.addEventListener('click', _confirmerRefus);
      if (btnAnnuler)   btnAnnuler.addEventListener('click',   () => _fermerModale('m-confirmation'));
    }

    // ── Modale suppression ────────────────────────────────────
    const mModSup = document.getElementById('m-modification');
    if (mModSup) {
      const btnSup = mModSup.querySelector('.btn-supprimer-barre');
      if (btnSup) btnSup.addEventListener('click', () => {
        const id = mModSup.dataset.idEnCours;
        if (id) _ouvrirConfirmationSuppression(id);
      });
    }

    const mSup = document.getElementById('m-supprimer');
    if (mSup) {
      const btnConfirmer = mSup.querySelector('.btn-confirmer-sup');
      const btnAnnuler   = mSup.querySelector('.btn-annuler-sup');
      if (btnConfirmer) btnConfirmer.addEventListener('click', _confirmerSuppression);
      if (btnAnnuler)   btnAnnuler.addEventListener('click',   () => _fermerModale('m-supprimer'));
    }

    // ── Modale historique barre ───────────────────────────────
    const mHist = document.getElementById('m-historique-barre');
    if (mHist) {
      const btnFermer = mHist.querySelector('.btn-fermer-hist');
      if (btnFermer) btnFermer.addEventListener('click', () => _fermerModale('m-historique-barre'));
      // Navigation inter-portions : clic sur un badge data-hist-id
      const contenuHist = document.getElementById('hist-contenu');
      if (contenuHist) {
        contenuHist.addEventListener('click', e => {
          const badge = e.target.closest('[data-hist-id]');
          if (!badge) return;
          const targetId = badge.dataset.histId;
          if (!targetId) return;
          const barre = _parId(targetId);
          if (barre && barre.categorie === 'tole') ouvrirHistoriqueTole(targetId);
          else ouvrirHistoriqueBarre(targetId);
        });
      }
    }

    // ── Modale utiliser barre ─────────────────────────────────
    const mUB = document.getElementById('m-utiliser-barre');
    if (mUB) {
      const btnAnnuler = mUB.querySelector('#ub-btn-annuler');
      const btnValider = mUB.querySelector('#ub-btn-valider');
      if (btnAnnuler) btnAnnuler.addEventListener('click', () => _fermerModale('m-utiliser-barre'));
      if (btnValider) btnValider.addEventListener('click', _confirmerUtiliserBarre);
      // Live preview : longueur input + changement de mode
      const inpLong = mUB.querySelector('#ub-longueur');
      if (inpLong) inpLong.addEventListener('input', _majPreviewUtiliserBarre);
      mUB.querySelectorAll('input[name="ub-mode"]').forEach(r => {
        r.addEventListener('change', _majPreviewUtiliserBarre);
      });
      // Fermeture au clic sur le fond
      mUB.addEventListener('click', e => { if (e.target === mUB) _fermerModale('m-utiliser-barre'); });
    }

    // ── Modale import CSV ─────────────────────────────────────
    const mImport = document.getElementById('m-import');
    if (mImport) {
      // Fermeture fond + bouton annuler
      mImport.addEventListener('click', e => { if (e.target === mImport) _fermerModale('m-import'); });
      const btnAnnuler = mImport.querySelector('#import-btn-annuler');
      if (btnAnnuler) btnAnnuler.addEventListener('click', () => _fermerModale('m-import'));

      // Sélection fichier → activer bouton Analyser
      const fichierInput = mImport.querySelector('#import-fichier');
      if (fichierInput) {
        fichierInput.addEventListener('change', () => {
          const nom = fichierInput.files[0]?.name || '';
          mImport.querySelector('#import-nom-fichier').textContent = nom;
          mImport.querySelector('#import-btn-analyser').disabled = !nom;
          // Réinitialiser l'état d'analyse si on change de fichier
          mImport.querySelector('#import-resume').style.display        = 'none';
          mImport.querySelector('#import-avertissement').style.display = 'none';
          mImport.querySelector('#import-erreur').style.display        = 'none';
          mImport.querySelector('#import-btn-confirmer').style.display = 'none';
          mImport.querySelector('#import-btn-analyser').style.display  = '';
          _importData = null;
        });
      }

      // Drag & drop sur la zone
      const dropzone = mImport.querySelector('#import-dropzone');
      if (dropzone) {
        dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('drag-over'); });
        dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
        dropzone.addEventListener('drop', e => {
          e.preventDefault();
          dropzone.classList.remove('drag-over');
          const f = e.dataTransfer.files[0];
          if (f && fichierInput) {
            // Affecter le fichier glissé à l'input
            const dt = new DataTransfer();
            dt.items.add(f);
            fichierInput.files = dt.files;
            fichierInput.dispatchEvent(new Event('change'));
          }
        });
      }

      // Boutons Analyser / Confirmer
      const btnAnalyser  = mImport.querySelector('#import-btn-analyser');
      const btnConfirmer = mImport.querySelector('#import-btn-confirmer');
      if (btnAnalyser)  btnAnalyser.addEventListener('click',  _analyserImport);
      if (btnConfirmer) btnConfirmer.addEventListener('click', _confirmerImport);
    }

    _attacherAdminStockage();
    _attacherAdminPlan();
    _attacherAdminChantiers();
    _attacherAdminFournisseurs();
    _attacherNavAdmin();

    // ── Modale modification — dispo ↔ chantier ────────────────────
    const mModAff = document.getElementById('m-modification');
    if (mModAff) {
      const selDispo   = mModAff.querySelector('#mod-dispo');
      const affWrap    = mModAff.querySelector('#mod-affectation-wrap');
      const inpAff     = mModAff.querySelector('#mod-affectation');
      const btnCreer   = mModAff.querySelector('#mod-btn-creer-chantier');
      const formNouv      = mModAff.querySelector('#mod-nouveau-chantier-form');
      const inpNomNouv    = mModAff.querySelector('#mod-new-chantier-nom');
      const inpAffaireNouv = mModAff.querySelector('#mod-new-chantier-affaire');
      const inpVilleNouv  = mModAff.querySelector('#mod-new-chantier-ville');
      const btnConf       = mModAff.querySelector('#mod-btn-confirmer-chantier');
      const btnAnn        = mModAff.querySelector('#mod-btn-annuler-chantier');

      function _majVisibiliteChantierMod() {
        const estAffecte = selDispo?.value === 'affecte';
        if (affWrap) affWrap.style.display = estAffecte ? '' : 'none';
        if (!estAffecte && inpAff) inpAff.value = '';
        if (formNouv) formNouv.style.display = 'none';
      }

      if (selDispo) selDispo.addEventListener('change', _majVisibiliteChantierMod);

      if (btnCreer) btnCreer.addEventListener('click', () => {
        if (formNouv) formNouv.style.display = '';
        if (inpAffaireNouv) inpAffaireNouv.value = '';
        if (inpVilleNouv)  inpVilleNouv.value  = '';
        if (inpNomNouv)    { inpNomNouv.value = ''; inpNomNouv.focus(); }
      });

      if (btnAnn) btnAnn.addEventListener('click', () => {
        if (formNouv) formNouv.style.display = 'none';
      });

      if (btnConf) btnConf.addEventListener('click', async () => {
        const nom     = inpNomNouv?.value?.trim();
        const affaire = inpAffaireNouv?.value?.trim() || null;
        const ville   = inpVilleNouv?.value?.trim()   || null;
        if (!nom) return;
        const res = await window.SB.inserer('chantiers', { nom, numero_affaire: affaire, ville, actif: true });
        if (res?.error) { alert('Erreur création chantier : ' + res.error.message); return; }
        const rows = await window.SB.lire('chantiers', { order: 'nom' });
        _chantiers = rows.filter(c => c.actif);
        _majDatalistChantiers();
        _peuplerSelectAffectation(inpAff, nom);
        if (formNouv) formNouv.style.display = 'none';
      });

      // ── Zone de correction (repliable) ──
      const btnToggleCorr = mModAff.querySelector('#mod-btn-toggle-correction');
      const zoneCorr       = mModAff.querySelector('#mod-zone-correction');
      if (btnToggleCorr && zoneCorr) {
        btnToggleCorr.addEventListener('click', () => {
          const ouvert = zoneCorr.style.display !== 'none';
          zoneCorr.style.display = ouvert ? 'none' : '';
          btnToggleCorr.textContent = ouvert
            ? '✎ Corriger le profilé, la classe, le fournisseur…'
            : '✕ Fermer la correction';
        });
      }
      const selCorrType  = mModAff.querySelector('#mod-correction-type');
      const selCorrDesig = mModAff.querySelector('#mod-correction-desig');
      if (selCorrType) {
        selCorrType.addEventListener('change', () => _remplirDesignationSelect(selCorrType, selCorrDesig));
      }
    }
  }


  /* ──────────────────────────────────────────────────────────────
     MODALE AJOUT PROFILÉ
     ────────────────────────────────────────────────────────────── */

  /**
   * Ouvre la modale d'ajout de profilé et initialise le formulaire
   */
  function _ouvrirModaleAjoutProfil() {
    const m = document.getElementById('m-ajout-profil');
    if (!m) return;

    // Revenir au mode inventaire
    m.dataset.modeAjout = 'inventaire';
    m.querySelectorAll('.mode-tab').forEach(t => t.classList.toggle('active', t.dataset.mode === 'inventaire'));
    document.getElementById('ap-panel-inventaire').style.display = '';
    document.getElementById('ap-panel-commande').style.display   = 'none';

    // Réinitialiser le formulaire inventaire
    _monterSelecteurLieu(m.querySelector('#ap-lieu'));
    const invList = m.querySelector('#ap-inv-list');
    if (invList) { invList.innerHTML = ''; _ajouterLigneInventaire(invList); }

    // Réinitialiser le panel commande
    const refEl = m.querySelector('#ap-cmd-ref');
    if (refEl) refEl.value = '';
    _monterPickerFournisseur('ap-cmd-fournisseur-picker', 'ap-cmd-fournisseur');
    const cmdList = m.querySelector('#ap-cmd-list');
    if (cmdList) { cmdList.innerHTML = ''; _ajouterLigneCommandeCard(cmdList); }

    // Note de statut
    _ouvrirModale('m-ajout-profil');
  }

  /**
   * Met à jour les désignations selon le type sélectionné (modale ajout/modif)
   * @param {HTMLElement} m — modale
   * @param {string} selTypeId — sélecteur CSS du select type
   * @param {string} selDesigId — sélecteur CSS du select désignation
   */
  function _apMajDesig(m, selTypeId = '#ap-type', selDesigId = '#ap-desig') {
    const selType  = m.querySelector(selTypeId);
    const selDesig = m.querySelector(selDesigId);
    if (!selType || !selDesig) return;

    const type = selType.value;
    selDesig.innerHTML = '<option value="">— Désignation —</option>';

    if (!type) {
      const schema = m.querySelector('div[id$="-schema"]');
      if (schema) schema.style.display = 'none';
      return;
    }

    // Chercher les désignations dans sections.json — taille seule (ex: "140", "200")
    // sections.json stocke desig = "IPE A 140" → on extrait la partie après la série
    let desigs = [];
    if (_sections) {
      _sections.standard.forEach(f => {
        f.sections.forEach(s => {
          if (s.serie === type) {
            // Extraire la taille : supprimer le préfixe série + espace
            const taille = s.desig.startsWith(type + ' ')
              ? s.desig.slice(type.length + 1)
              : s.desig;
            if (!desigs.includes(taille)) desigs.push(taille);
          }
        });
      });
    }

    if (!desigs.length) {
      // Fallback : désignations déjà en stock
      desigs = [...new Set(
        _data.barres
          .filter(b => b.categorie === 'profil' && b.section_type === type)
          .map(b => b.designation)
      )].sort((a, b) => parseFloat(a) - parseFloat(b));
    }

    desigs.forEach(d => {
      const o = document.createElement('option');
      o.value = d; o.textContent = d;
      selDesig.appendChild(o);
    });

    // Mettre à jour le schéma/poids : désignation vient d'être réinitialisée
    _apMajSchema(m, selTypeId, selDesigId);
  }

  /**
   * Affiche le schéma SVG et les dimensions selon type + désignation
   * @param {HTMLElement} m — modale
   * @param {string} selTypeId
   * @param {string} selDesigId
   */
  function _apMajSchema(m, selTypeId = '#ap-type', selDesigId = '#ap-desig') {
    const type  = m.querySelector(selTypeId)?.value;
    const desig = m.querySelector(selDesigId)?.value;

    const zoneSchema  = m.querySelector('div[id$="-schema"]');
    const btnToggle   = m.querySelector('#ap-toggle-schema');
    if (!zoneSchema || !type || !desig) {
      if (zoneSchema)  zoneSchema.style.display = 'none';
      if (btnToggle)   btnToggle.style.display  = 'none';
      m.dataset.poidsml = '';
      _apMajPoids(m);
      return;
    }

    // Afficher le bouton toggle, garder le schéma masqué par défaut
    zoneSchema.style.display = 'none';
    if (btnToggle) {
      btnToggle.style.display = 'block';
      btnToggle.textContent   = '▶ Voir schéma et caractéristiques';
    }

    // Libellé
    const label = zoneSchema.querySelector('[id$="-schema-label"]');
    if (label) label.textContent = `${type} ${desig}`;

    // Image / SVG — même logique que la fiche section
    const SERIES_IMAGES = {
      'IPE': 'IPE.png', 'IPE A': 'IPEA.png', 'IPE O': 'IPEO.png',
      'IPE 750': 'IPE750.png', 'IPN': 'IPN.png',
      'HEA': 'HEA.png', 'HEA A': 'HEAA.png', 'HEB': 'HEB.png', 'HEM': 'HEM.png',
      'UPN': 'UPN.png', 'UPE': 'UPE.png',
      'L égale': 'Le.png', 'L inégale': 'Li.png',
      'SHS': 'SHS chaud.png', 'RHS': 'RHS chaud.png', 'CHS': 'CHS chaud.png',
      'Rond': 'Rond.png', 'Carré': 'Carre.png',
    };
    const nomFichier = SERIES_IMAGES[type] || null;
    const visuel = zoneSchema.querySelector('[id$="-visuel"]');

    if (visuel) {
      if (nomFichier) {
        visuel.innerHTML = `<img alt="${type} ${desig}" data-zoom="0"
          style="max-width:130px;max-height:130px;object-fit:contain;display:block;margin:0 auto;
                 cursor:zoom-in;border:1px solid var(--gris-clair);border-radius:3px;background:#f7f7f7;"
          onclick="profilZoomImage(this)">`;
        const imgEl = visuel.querySelector('img');
        if (imgEl) {
          imgEl.onerror = () => {
            visuel.innerHTML = profilSvgCote({ serie: type }, 130, 130);
          };
          imgEl.src = `../assets/profils/${nomFichier}`;
        }
      } else {
        visuel.innerHTML = profilSvgCote({ serie: type }, 130, 130);
      }
    }

    // Dimensions
    const dimsList = zoneSchema.querySelector('[id$="-dims-list"]');
    if (dimsList) {
      const dims = _getDims(type, desig);
      dimsList.innerHTML = dims
        ? profilDimsTableau(dims)
        : '<div style="color:#aaa;font-size:12px">Non disponible</div>';
      m.dataset.poidsml = dims ? dims.pml : '';
    }

    // Recalcul poids barre
    _apMajPoids(m);

    // Afficher l'ID généré si c'est la modale d'ajout (pas de modification)
    const zoneId  = document.getElementById('ap-zone-id');
    const spanId  = document.getElementById('ap-id-genere');
    if (zoneId && spanId && m.id === 'm-ajout-profil') {
      const nouvelId = _genererIdBarre();
      spanId.textContent    = nouvelId;
      m.dataset.idPrevu     = nouvelId; // mémorisé pour la soumission
      zoneId.style.display  = 'block';
    }
  }

  /**
   * Recalcule et affiche le poids de la barre
   * @param {HTMLElement} m — modale
   * @param {string} inpId — sélecteur de l'input longueur
   */
  function _apMajPoids(m, inpId = '#ap-longueur') {
    const inpLong = m.querySelector(inpId);
    const spanPoids = m.querySelector('[id$="-poids-calc"]');
    if (!inpLong || !spanPoids) return;

    const longueur = parseFloat(inpLong.value);
    const poidsml  = parseFloat(m.dataset.poidsml);

    if (!isNaN(longueur) && longueur > 0 && !isNaN(poidsml) && poidsml > 0) {
      spanPoids.textContent = `${(longueur * poidsml).toFixed(1)} kg`;
      spanPoids.style.color = 'var(--vert)';
    } else {
      spanPoids.textContent = '—';
      spanPoids.style.color = '#aaa';
    }
  }

  /**
   * Soumet le formulaire d'ajout de profilé
   * @param {HTMLElement} m — modale
   */
  async function _soumettreAjoutProfil(m) {
    if ((m.dataset.modeAjout || 'inventaire') === 'commande') {
      return _soumettreAjoutCommande(m);
    }

    const lieu   = _lireLieu(m.querySelector('#ap-lieu'));
    const lignes = [...m.querySelectorAll('#ap-inv-list .inv-ligne')];

    if (!lignes.length) return _notif('Ajoutez au moins une barre', 'erreur');

    // Valider toutes les lignes avant de persister
    for (const l of lignes) {
      const type     = l.querySelector('.inv-type')?.value?.trim();
      const desig    = l.querySelector('.inv-desig')?.value?.trim();
      const longueur = parseFloat(l.querySelector('.inv-long')?.value);
      if (!type)                      return _notif('Type manquant sur une ligne', 'erreur');
      if (!desig)                     return _notif('Désignation manquante sur une ligne', 'erreur');
      if (!longueur || longueur <= 0) return _notif('Longueur invalide sur une ligne', 'erreur');
    }

    const session = Auth.getSession();
    const resumeLignes = [];
    const aCreer = [];
    const fournisseursPris = new Set();

    for (const l of lignes) {
      const type       = l.querySelector('.inv-type')?.value?.trim();
      const desig      = l.querySelector('.inv-desig')?.value?.trim();
      const longueur   = parseFloat(l.querySelector('.inv-long')?.value);
      const qte         = Math.max(1, parseInt(l.querySelector('.inv-qte')?.value, 10) || 1);
      const classe      = l.querySelector('.inv-classe')?.value?.trim() || '';
      const fournisseur = l.querySelector('.inv-fournisseur')?.value?.trim() || null;
      const origine     = await _resoudreChantierSaisi(l.querySelector('.inv-origine')?.value?.trim()) || null;
      const refCmd      = l.querySelector('.inv-ref')?.value?.trim() || null;
      const commentaire = l.querySelector('.inv-commentaire')?.value?.trim() || '';
      const dims       = _getDims(type, desig);
      const poidsml    = dims?.pml || 0;
      const poidsBarre = poidsml > 0 ? Math.round(longueur * poidsml * 10) / 10 : null;

      if (fournisseur) fournisseursPris.add(fournisseur);
      for (let i = 0; i < qte; i++) {
        aCreer.push({
            categorie: 'profil',
            section_type: type,
            designation: desig,
            longueur_m: longueur,
            poids_ml: poidsml,
            poids_barre_kg: poidsBarre,
            chantier_origine: origine,
            lieu_stockage: lieu,
            disponibilite: 'disponible',
            chantier_affectation: null,
            classe_acier: classe || null,
            ref_commande: refCmd,
            fournisseur: fournisseur,
            ..._statutNouvelAjout(session),
            date_ajout: _dateAujourdhui(),
            ajoute_par: session?.identifiant || 'inconnu',
            commentaire,
        });
      }
      resumeLignes.push({ type, desig, classe, longueur, qte });
    }

    const crees = await _creerElements(aCreer);
    for (const b of crees) {
      await _enregistrerHistorique(b.id, 'ENTREE', null, b.longueur_m, null, session?.identifiant || null, null, b.commentaire || null, b.lieu_stockage || null);
    }
    let rang = 0;
    resumeLignes.forEach(r => { r.ids = crees.slice(rang, rang += r.qte).map(b => b.id); });

    _fermerModale('m-ajout-profil');
    _peuplerFiltres();
    _filtrer();
    _majBanniereRecents();

    const enteteParts = [];
    if (lieu) enteteParts.push(`Rangement : <strong>${_e(lieu)}</strong>`);
    if (fournisseursPris.size) enteteParts.push(`Fournisseur : <strong>${_e([...fournisseursPris].join(', '))}</strong>`);
    _afficherResumeReception(resumeLignes, {
      titre: 'Ajout en stock enregistré',
      enteteParts,
      filtreChamp: 'lieu',
      filtreValeur: lieu || null,
    });
  }

  /**
   * Soumet le formulaire en mode réception commande :
   * crée une barre individuelle pour chaque unité de chaque ligne.
   */
  async function _soumettreAjoutCommande(m) {
    const refCmd      = m.querySelector('#ap-cmd-ref')?.value?.trim()         || '';
    const fournisseur = m.querySelector('#ap-cmd-fournisseur')?.value?.trim() || '';

    const lignes = [...m.querySelectorAll('#ap-cmd-list .inv-ligne')];
    if (!lignes.length) return _notif('Ajoutez au moins une ligne', 'erreur');

    // Validation globale avant création
    for (const [i, ligne] of lignes.entries()) {
      const type  = ligne.querySelector('.inv-type')?.value?.trim();
      const desig = ligne.querySelector('.inv-desig')?.value?.trim();
      const lng   = parseFloat(ligne.querySelector('.inv-long')?.value);
      const qte   = parseInt(ligne.querySelector('.cmd-qte')?.value) || 0;
      if (!type || !desig) return _notif(`Ligne ${i+1} : type et désignation obligatoires`, 'erreur');
      if (!lng || lng <= 0) return _notif(`Ligne ${i+1} : longueur invalide`, 'erreur');
      if (qte < 1)         return _notif(`Ligne ${i+1} : quantité invalide`, 'erreur');
    }

    const session = Auth.getSession();

    // Résumé par ligne pour affichage post-soumission
    const resumeLignes = [];
    const aCreer = [];

    for (const ligne of lignes) {
      const type     = ligne.querySelector('.inv-type')?.value?.trim();
      const desig    = ligne.querySelector('.inv-desig')?.value?.trim();
      const classe   = ligne.querySelector('.cmd-classe')?.value?.trim() || '';
      const chantier = await _resoudreChantierSaisi(ligne.querySelector('.cmd-chantier')?.value?.trim()) || '';
      const longueur = parseFloat(ligne.querySelector('.inv-long')?.value);
      const qte      = parseInt(ligne.querySelector('.cmd-qte')?.value) || 1;
      const lieu     = _lireLieu(ligne.querySelector('.cmd-lieu')) || '';

      const dims    = _getDims(type, desig);
      const poidsml = dims?.pml || 0;

      for (let i = 0; i < qte; i++) {
        const poidsBarre = poidsml > 0 ? Math.round(longueur * poidsml * 10) / 10 : null;

        aCreer.push({
          categorie: 'profil',
          section_type: type,
          designation: desig,
          longueur_m: longueur,
          poids_ml: poidsml,
          poids_barre_kg: poidsBarre,
          chantier_origine: chantier || null,
          lieu_stockage: lieu,
          disponibilite: chantier ? 'affecte' : 'disponible',
          chantier_affectation: chantier || null,
          classe_acier: classe || null,
          ref_commande: refCmd || null,
          fournisseur: fournisseur || null,
          ..._statutNouvelAjout(session),
          date_ajout: _dateAujourdhui(),
          ajoute_par: session?.identifiant || 'inconnu',
          commentaire: '',
        });
      }

      resumeLignes.push({ type, desig, classe, chantier, longueur, qte });
    }

    const crees = await _creerElements(aCreer);
    for (const b of crees) {
      await _enregistrerHistorique(b.id, 'ENTREE', null, b.longueur_m, b.chantier_affectation, session?.identifiant || null, null, b.ref_commande, b.lieu_stockage || null);
    }
    let rang = 0;
    resumeLignes.forEach(r => { r.ids = crees.slice(rang, rang += r.qte).map(b => b.id); });

    _fermerModale('m-ajout-profil');
    _peuplerFiltres();
    _filtrer();
    _majBanniereRecents();

    // Afficher le résumé interactif
    const chantiersPris = [...new Set(resumeLignes.map(l => l.chantier).filter(Boolean))];
    const chantier = chantiersPris.join(', ');
    const enteteParts = [];
    if (chantier)    enteteParts.push(`Chantier : <strong>${_e(chantier)}</strong>`);
    if (refCmd)      enteteParts.push(`Réf. : <strong>${_e(refCmd)}</strong>`);
    if (fournisseur) enteteParts.push(`Fournisseur : <strong>${_e(fournisseur)}</strong>`);
    _afficherResumeReception(resumeLignes, {
      titre: 'Réception enregistrée',
      enteteParts,
      filtreChamp: 'chantier',
      filtreValeur: chantiersPris.length === 1 ? chantiersPris[0] : null,
    });
  }

  /**
   * Affiche le modal de résumé après un ajout de barres (réception de commande
   * ou ajout direct en inventaire). Permet à l'opérateur de noter les IDs et
   * de filtrer directement dans le stock.
   * @param {Array} resumeLignes — [{ type, desig, classe, longueur, qte, ids }]
   * @param {Object} opts — { titre, enteteParts: [string], filtreChamp: 'chantier'|'lieu', filtreValeur }
   */
  function _afficherResumeReception(resumeLignes, opts = {}) {
    const { titre = 'Réception enregistrée', enteteParts = [], filtreChamp, filtreValeur } = opts;
    const m = document.getElementById('m-reception-resume');
    if (!m) return;

    const titreEl = m.querySelector('.modale-titre');
    if (titreEl) titreEl.textContent = titre;

    // En-tête récapitulatif
    const entete = m.querySelector('#resume-entete');
    entete.innerHTML = enteteParts.length
      ? enteteParts.join(' &nbsp;·&nbsp; ')
      : '<em>Aucune information complémentaire</em>';

    // Tableau des lignes
    const tbody = m.querySelector('#resume-tbody');
    tbody.innerHTML = '';
    resumeLignes.forEach(({ type, desig, classe, longueur, qte, ids }) => {
      const tr = document.createElement('tr');
      const idBadges = ids.map(id => `<span class="chip-id">${_e(id)}</span>`).join(' ');
      tr.innerHTML = `
        <td><strong>${_e(type)}</strong></td>
        <td>${_e(desig)}</td>
        <td>${classe ? `<span class="badge-classe-acier">${_e(classe)}</span>` : '—'}</td>
        <td>${longueur.toFixed(2)} m</td>
        <td style="text-align:center">${qte}</td>
        <td class="td-ids-resume">${idBadges}</td>
      `;
      tbody.appendChild(tr);
    });

    // Bouton "Voir dans le stock"
    const btnFiltrer = m.querySelector('#btn-resume-filtrer');
    if (btnFiltrer) {
      if (filtreChamp && filtreValeur && _filtresP[filtreChamp]) {
        btnFiltrer.style.display = '';
        btnFiltrer.onclick = () => {
          _fermerModale('m-reception-resume');
          _basculerOnglet('profils');
          _filtresP[filtreChamp].clear(); _filtresP[filtreChamp].add(filtreValeur);
          _filtrer();
        };
      } else {
        btnFiltrer.style.display = 'none';
      }
    }

    _ouvrirModale('m-reception-resume');
  }

  /**
   * Ajoute une ligne vide dans le tableau de saisie commande.
   * @param {HTMLTableSectionElement} tbody
   */
  function _ajouterLigneCommande(tbody) {
    if (!tbody) return;
    const tr = document.createElement('tr');
    tr.className = 'cmd-ligne';

    // Select type
    const selType = document.createElement('select');
    selType.className = 'cmd-type';
    _remplirSelectType(selType);

    // Select désignation (vide au départ)
    const selDesig = document.createElement('select');
    selDesig.className = 'cmd-desig';
    selDesig.innerHTML = '<option value="">— d\'abord le type —</option>';

    // Select classe acier
    const selClasse = document.createElement('select');
    selClasse.className = 'cmd-classe';
    ['', 'S235', 'S275', 'S355', 'S420', 'S460', 'S690'].forEach(v => {
      const o = document.createElement('option');
      o.value = v; o.textContent = v || '—';
      selClasse.appendChild(o);
    });

    // Input longueur
    const inpLong = document.createElement('input');
    inpLong.type = 'number'; inpLong.className = 'cmd-longueur';
    inpLong.placeholder = '6.00'; inpLong.step = '0.01'; inpLong.min = '0.01';

    // Input quantité
    const inpQte = document.createElement('input');
    inpQte.type = 'number'; inpQte.className = 'cmd-qte';
    inpQte.value = '1'; inpQte.min = '1'; inpQte.step = '1';

    // Sélecteur lieu en cascade
    const selLieu = document.createElement('span');
    selLieu.className = 'cmd-lieu-csc lieu-cascade';
    _monterSelecteurLieu(selLieu);

    // Bouton suppression
    const btnDel = document.createElement('button');
    btnDel.type = 'button'; btnDel.className = 'btn-suppr-ligne'; btnDel.title = 'Supprimer';
    btnDel.textContent = '✕';
    btnDel.addEventListener('click', () => {
      tr.remove();
      // Toujours garder au moins une ligne
      if (!tbody.querySelector('.cmd-ligne')) _ajouterLigneCommande(tbody);
    });

    [selType, selDesig, selClasse, inpLong, inpQte, selLieu, btnDel].forEach(el => {
      const td = document.createElement('td');
      td.appendChild(el);
      tr.appendChild(td);
    });

    tbody.appendChild(tr);
  }

  /**
   * Met à jour le select désignation d'une ligne commande après changement de type.
   * @param {HTMLTableRowElement} tr
   */
  function _apMajDesigLigne(tr) {
    const type     = tr.querySelector('.cmd-type')?.value;
    const selDesig = tr.querySelector('.cmd-desig');
    if (!selDesig) return;

    selDesig.innerHTML = '<option value="">— Désignation —</option>';
    if (!type) return;

    let desigs = [];
    if (_sections?.standard) {
      _sections.standard.forEach(f => {
        f.sections.forEach(s => {
          if (s.serie === type) {
            const taille = s.desig.startsWith(type + ' ') ? s.desig.slice(type.length + 1) : s.desig;
            if (!desigs.includes(taille)) desigs.push(taille);
          }
        });
      });
    }
    if (!desigs.length) {
      desigs = [...new Set(_data.barres.filter(b => b.categorie === 'profil' && b.section_type === type).map(b => b.designation))].sort((a, b) => parseFloat(a) - parseFloat(b));
    }
    desigs.forEach(d => {
      const o = document.createElement('option');
      o.value = d; o.textContent = d;
      selDesig.appendChild(o);
    });
  }


  /* ──────────────────────────────────────────────────────────────
     INVENTAIRE — LIGNE PAR LIGNE
     ────────────────────────────────────────────────────────────── */

  function _ajouterLigneInventaire(list, modele) {
    if (!list) return;
    const ligne = document.createElement('div');
    ligne.className = 'inv-ligne';

    // ── Ligne 1 : Type | Désig | 🔍 | Longueur | Qté | Poids unitaire | ✕ ──
    const row1 = document.createElement('div');
    row1.className = 'inv-row-1';

    const selType = document.createElement('select');
    selType.className = 'inv-type inv-sel-type inv-ctrl';
    selType.innerHTML = '<option value="">— Type —</option>';
    _remplirSelectType(selType);

    const selDesig = document.createElement('select');
    selDesig.className = 'inv-desig inv-sel-desig inv-ctrl';
    selDesig.innerHTML = '<option value="">— Désignation —</option>';

    const btnSchema = document.createElement('button');
    btnSchema.type = 'button'; btnSchema.className = 'btn-inv-schema';
    btnSchema.title = 'Voir schéma'; btnSchema.textContent = '🔍';
    btnSchema.disabled = true;

    const inpLong = document.createElement('input');
    inpLong.type = 'number'; inpLong.className = 'inv-long inv-inp-long inv-ctrl';
    inpLong.placeholder = 'Long. (m)'; inpLong.step = '0.1'; inpLong.min = '0.1';

    const inpQte = document.createElement('input');
    inpQte.type = 'number'; inpQte.className = 'inv-qte inv-ctrl';
    inpQte.value = '1'; inpQte.min = '1'; inpQte.step = '1'; inpQte.title = 'Nombre de barres identiques';

    const spanPoids = document.createElement('span');
    spanPoids.className = 'inv-poids-cell';

    const btnDel = document.createElement('button');
    btnDel.type = 'button'; btnDel.className = 'btn-suppr-ligne'; btnDel.title = 'Supprimer';
    btnDel.textContent = '✕';
    btnDel.addEventListener('click', () => {
      ligne.remove();
      if (!list.querySelector('.inv-ligne')) _ajouterLigneInventaire(list);
    });

    [selType, selDesig, btnSchema, inpLong, inpQte, spanPoids, btnDel].forEach(el => row1.appendChild(el));

    // ── Ligne 2 : Classe | Commentaire | Origine | Fournisseur | Réf. BL ──
    const row2 = document.createElement('div');
    row2.className = 'inv-row-2';

    const selClasse = document.createElement('select');
    selClasse.className = 'inv-classe inv-ctrl';
    ['', 'S235', 'S275', 'S355', 'S420', 'S460', 'S690'].forEach(v => {
      const o = document.createElement('option');
      o.value = v; o.textContent = v || '— Classe —';
      selClasse.appendChild(o);
    });

    const inpComm = document.createElement('input');
    inpComm.type = 'text'; inpComm.className = 'inv-commentaire inv-ctrl';
    inpComm.placeholder = 'Commentaire…';

    const selOrigine = _creerPickerChantierCompact('inv-origine inv-ctrl');

    const selFourn = document.createElement('select');
    selFourn.className = 'inv-fournisseur inv-ctrl';
    const fopts = `<option value="">— Fournisseur —</option>` +
      [..._fournisseurs].sort((a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr', { sensitivity: 'base' }))
        .map(f => `<option value="${_e(f.nom)}">${_e(f.nom)}</option>`).join('');
    selFourn.innerHTML = fopts;

    const inpRef = document.createElement('input');
    inpRef.type = 'text'; inpRef.className = 'inv-ref inv-ctrl';
    inpRef.placeholder = 'Réf. BL / commande';

    [selClasse, inpComm, selOrigine, selFourn, inpRef].forEach(el => row2.appendChild(el));

    // ── Ligne 3 : N° prévu ──
    const row3 = document.createElement('div');
    row3.className = 'inv-row-3';

    const spanId = document.createElement('span');
    spanId.className = 'inv-id-cell';

    row3.appendChild(spanId);

    ligne.appendChild(row1);
    ligne.appendChild(row2);
    ligne.appendChild(row3);
    list.appendChild(ligne);

    // Reprend la section (type + désignation) de la ligne modèle, si fournie
    if (modele) {
      const typeModele  = modele.querySelector('.inv-type')?.value;
      const desigModele = modele.querySelector('.inv-desig')?.value;
      if (typeModele) {
        selType.value = typeModele;
        _apMajDesigLigneInv(ligne);
        if (desigModele) {
          selDesig.value = desigModele;
          _majPoidsLigneInv(ligne);
        }
      }
    }
  }

  function _ajouterLigneCommandeCard(list, modele) {
    if (!list) return;
    const ligne = document.createElement('div');
    ligne.className = 'inv-ligne';

    // ── Ligne 1 : Type | Désig | 🔍 | Long (m) | ✕ ──
    const row1 = document.createElement('div');
    row1.className = 'inv-row-1';

    const selType = document.createElement('select');
    selType.className = 'inv-type inv-sel-type inv-ctrl';
    selType.innerHTML = '<option value="">— Type —</option>';
    _remplirSelectType(selType);

    const selDesig = document.createElement('select');
    selDesig.className = 'inv-desig inv-sel-desig inv-ctrl';
    selDesig.innerHTML = '<option value="">— Désignation —</option>';

    const btnSchema = document.createElement('button');
    btnSchema.type = 'button'; btnSchema.className = 'btn-inv-schema';
    btnSchema.title = 'Voir schéma'; btnSchema.textContent = '🔍';
    btnSchema.disabled = true;

    const inpLong = document.createElement('input');
    inpLong.type = 'number'; inpLong.className = 'inv-long inv-inp-long inv-ctrl';
    inpLong.placeholder = 'Long. (m)'; inpLong.step = '0.1'; inpLong.min = '0.1';

    const inpQte = document.createElement('input');
    inpQte.type = 'number'; inpQte.className = 'cmd-qte inv-ctrl';
    inpQte.value = '1'; inpQte.min = '1'; inpQte.step = '1';
    inpQte.placeholder = 'Qté';

    const spanPoids = document.createElement('span');
    spanPoids.className = 'inv-poids-cell';

    const btnDel = document.createElement('button');
    btnDel.type = 'button'; btnDel.className = 'btn-suppr-ligne'; btnDel.title = 'Supprimer';
    btnDel.textContent = '✕';
    btnDel.addEventListener('click', () => {
      ligne.remove();
      if (!list.querySelector('.inv-ligne')) _ajouterLigneCommandeCard(list);
    });

    [selType, selDesig, btnSchema, inpLong, inpQte, spanPoids, btnDel].forEach(el => row1.appendChild(el));

    // ── Ligne 2 : Classe acier | Commentaire | Destination ──
    const row2 = document.createElement('div');
    row2.className = 'inv-row-2';

    const selClasse = document.createElement('select');
    selClasse.className = 'cmd-classe inv-ctrl';
    ['', 'S235', 'S275', 'S355', 'S420', 'S460', 'S690'].forEach(v => {
      const o = document.createElement('option');
      o.value = v; o.textContent = v || '— Classe acier —';
      selClasse.appendChild(o);
    });

    const inpComm = document.createElement('input');
    inpComm.type = 'text'; inpComm.className = 'cmd-commentaire inv-ctrl';
    inpComm.placeholder = 'Commentaire…';

    const selChantier = _creerPickerChantierCompact('cmd-chantier inv-ctrl');

    [selClasse, inpComm, selChantier].forEach(el => row2.appendChild(el));

    // ── Ligne 3 : N° barre | Rangement ──
    const row3 = document.createElement('div');
    row3.className = 'inv-row-3';

    const spanId = document.createElement('span');
    spanId.className = 'inv-id-cell';

    const lieuDiv = document.createElement('div');
    lieuDiv.className = 'lieu-cascade cmd-lieu';
    _monterSelecteurLieu(lieuDiv);

    [spanId, lieuDiv].forEach(el => row3.appendChild(el));

    ligne.appendChild(row1);
    ligne.appendChild(row2);
    ligne.appendChild(row3);
    list.appendChild(ligne);

    // Reprend la section (type + désignation) de la ligne modèle, si fournie
    if (modele) {
      const typeModele  = modele.querySelector('.inv-type')?.value;
      const desigModele = modele.querySelector('.inv-desig')?.value;
      if (typeModele) {
        selType.value = typeModele;
        _apMajDesigLigneInv(ligne);
        if (desigModele) {
          selDesig.value = desigModele;
          _majPoidsLigneInv(ligne);
        }
      }
    }
  }

  /**
   * Remplit un select de désignations pour un select type donné (hors ligne dynamique
   * inventaire/commande) — utilisé par la zone de correction de la modale de modification.
   */
  function _remplirDesignationSelect(selType, selDesig, valeurCourante = '') {
    const type = selType?.value;
    if (!selDesig) return;
    selDesig.innerHTML = '<option value="">— Désignation —</option>';
    if (!type) return;
    let desigs = [];
    if (_sections?.standard) {
      _sections.standard.forEach(f => {
        f.sections.forEach(s => {
          if (s.serie === type) {
            const t = s.desig.startsWith(type + ' ') ? s.desig.slice(type.length + 1) : s.desig;
            if (!desigs.includes(t)) desigs.push(t);
          }
        });
      });
    }
    if (!desigs.length) {
      desigs = [...new Set(
        _data.barres.filter(b => b.categorie === 'profil' && b.section_type === type).map(b => b.designation)
      )].sort((a, b) => parseFloat(a) - parseFloat(b));
    }
    desigs.forEach(d => {
      const o = document.createElement('option');
      o.value = d; o.textContent = d;
      if (d === valeurCourante) o.selected = true;
      selDesig.appendChild(o);
    });
  }

  function _apMajDesigLigneInv(ligne) {
    const type     = ligne.querySelector('.inv-type')?.value;
    const selDesig = ligne.querySelector('.inv-desig');
    if (!selDesig) return;
    selDesig.innerHTML = '<option value="">— Désignation —</option>';
    if (!type) { _majPoidsLigneInv(ligne); return; }
    let desigs = [];
    if (_sections?.standard) {
      _sections.standard.forEach(f => {
        f.sections.forEach(s => {
          if (s.serie === type) {
            const t = s.desig.startsWith(type + ' ') ? s.desig.slice(type.length + 1) : s.desig;
            if (!desigs.includes(t)) desigs.push(t);
          }
        });
      });
    }
    if (!desigs.length) {
      desigs = [...new Set(
        _data.barres.filter(b => b.categorie === 'profil' && b.section_type === type).map(b => b.designation)
      )].sort((a, b) => parseFloat(a) - parseFloat(b));
    }
    desigs.forEach(d => { const o = document.createElement('option'); o.value = d; o.textContent = d; selDesig.appendChild(o); });
    _majPoidsLigneInv(ligne);
  }

  function _majPoidsLigneInv(ligne) {
    const type      = ligne.querySelector('.inv-type')?.value;
    const desig     = ligne.querySelector('.inv-desig')?.value;
    const long      = parseFloat(ligne.querySelector('.inv-long')?.value);
    const spanPoids = ligne.querySelector('.inv-poids-cell');
    const spanId    = ligne.querySelector('.inv-id-cell');
    const btnSchema = ligne.querySelector('.btn-inv-schema');

    if (btnSchema) {
      btnSchema.disabled = !(type && desig);
      if (type && desig) btnSchema.onclick = () => Stock.ouvrirFicheSection(type, desig);
    }

    // Poids (dans ligne 3)
    if (spanPoids) {
      const pml = _getDims(type, desig)?.pml || 0;
      if (pml > 0 && !isNaN(long) && long > 0) {
        spanPoids.textContent = (long * pml).toFixed(1) + ' kg';
        spanPoids.style.color = 'var(--vert)';
      } else {
        spanPoids.textContent = '';
        spanPoids.style.color = '#777';
      }
    }

    // ID(s) — généré(s) dès que Type + Désig + Long sont remplis, mémorisé sur la carte
    if (spanId) {
      const pret = type && desig && !isNaN(long) && long > 0;
      const qte  = Math.max(1, parseInt(ligne.querySelector('.inv-qte, .cmd-qte')?.value, 10) || 1);
      if (pret) {
        if (!ligne.dataset.idPrevu) {
          const list = ligne.closest('.inv-barres-list');
          const autresLignes = list
            ? [...list.querySelectorAll('.inv-ligne')].filter(l => l !== ligne)
            : [];
          // Réserve la plage complète (base + qté-1) de chaque autre ligne déjà numérotée
          const finsReservees = autresLignes
            .filter(l => l.dataset.idPrevu)
            .map(l => {
              const base = parseInt(l.dataset.idPrevu.slice(1).split('-')[0], 10);
              const q    = Math.max(1, parseInt(l.querySelector('.inv-qte, .cmd-qte')?.value, 10) || 1);
              return isNaN(base) ? 0 : base + q - 1;
            });
          const numsExist = _data.barres
            .filter(b => b.id && /^P\d/.test(b.id))
            .map(b => parseInt(b.id.slice(1).split('-')[0], 10))
            .filter(n => !isNaN(n));
          const max = Math.max(0, ...numsExist, ...finsReservees);
          ligne.dataset.idPrevu = `P${String(max + 1).padStart(4, '0')}`;
        }
        const base = parseInt(ligne.dataset.idPrevu.slice(1), 10);
        if (qte > 1) {
          const dernier = `P${String(base + qte - 1).padStart(4, '0')}`;
          spanId.innerHTML = `<span class="inv-id-chip">${ligne.dataset.idPrevu} → ${dernier}</span>`;
          spanId.title = Array.from({ length: qte }, (_, i) => `P${String(base + i).padStart(4, '0')}`).join(', ');
        } else {
          spanId.innerHTML = `<span class="inv-id-chip">${ligne.dataset.idPrevu}</span>`;
          spanId.title = '';
        }
      } else {
        delete ligne.dataset.idPrevu;
        spanId.innerHTML = '';
        spanId.title = '';
      }
    }
  }

  function _majSchemaBtn(ligne) {
    const type  = ligne.querySelector('.inv-type')?.value;
    const desig = ligne.querySelector('.inv-desig')?.value;
    const btn   = ligne.querySelector('.btn-inv-schema');
    if (!btn) return;
    btn.disabled = !(type && desig);
    if (type && desig) btn.onclick = () => Stock.ouvrirFicheSection(type, desig);
  }

  /* ──────────────────────────────────────────────────────────────
     MODALE AJOUT TÔLE
     ────────────────────────────────────────────────────────────── */

  function _ouvrirModaleAjoutTole() {
    const m = document.getElementById('m-ajout-tole');
    if (!m) return;

    // Réinitialiser
    m.querySelectorAll('input[type="text"], input[type="number"], textarea').forEach(el => { el.value = ''; });
    m.querySelectorAll('select').forEach(el => { el.selectedIndex = 0; });
    const chute = m.querySelector('#at-chute');
    if (chute) chute.checked = false;
    // Remettre quantite à 1
    const qty = m.querySelector('#at-quantite');
    if (qty) qty.value = '1';

    _monterSelecteurLieu(m.querySelector('#at-lieu'));
    _monterPickerChantier('at-chantier-picker', 'at-chantier');
    _majNoteStatut(m, '.at-note-statut');
    _atMajApercu(m);

    _ouvrirModale('m-ajout-tole');
  }

  /**
   * Met à jour l'aperçu poids et dimensions dans la modale tôle
   * @param {HTMLElement} m
   */
  function _atMajApercu(m) {
    const ep  = parseFloat(m.querySelector('#at-epaisseur')?.value);
    const lrg = parseFloat(m.querySelector('#at-largeur')?.value);
    const lng = parseFloat(m.querySelector('#at-longueur')?.value);
    const qty = parseInt(m.querySelector('#at-quantite')?.value) || 1;

    const spanEp   = m.querySelector('#at-aff-ep');
    const spanLrg  = m.querySelector('#at-aff-lrg');
    const spanLng  = m.querySelector('#at-aff-lng');
    const spanQty  = m.querySelector('#at-aff-qty');
    const spanSurf = m.querySelector('#at-aff-surf');
    const spanPds  = m.querySelector('#at-aff-poids');
    const spanTot  = m.querySelector('#at-aff-total');

    if (spanEp)  spanEp.textContent  = !isNaN(ep)  ? `${ep} mm`  : '—';
    if (spanLrg) spanLrg.textContent = !isNaN(lrg) ? `${lrg} mm` : '—';
    if (spanLng) spanLng.textContent = !isNaN(lng) ? `${lng} mm` : '—';
    if (spanQty) spanQty.textContent = `${qty} pièce${qty > 1 ? 's' : ''}`;

    if (!isNaN(lrg) && !isNaN(lng)) {
      const sU = (lrg / 1000) * (lng / 1000);
      if (spanSurf) { spanSurf.textContent = `${(sU * qty).toFixed(2)} m² (${sU.toFixed(2)}/pièce)`; spanSurf.style.color = 'var(--vert)'; }
    } else {
      if (spanSurf) { spanSurf.textContent = '—'; spanSurf.style.color = '#aaa'; }
    }

    // Poids = épaisseur(m) × largeur(m) × longueur(m) × densité acier (kg/m³ = 7850)
    if (!isNaN(ep) && !isNaN(lrg) && !isNaN(lng)) {
      const pU = (ep / 1000) * (lrg / 1000) * (lng / 1000) * 7850;
      const pT = pU * qty;
      if (spanPds) { spanPds.textContent = `${pU.toFixed(1)} kg`; spanPds.style.color = 'var(--vert)'; }
      if (spanTot) { spanTot.textContent = `${pT.toFixed(1)} kg`; spanTot.style.color = 'var(--vert)'; }
    } else {
      if (spanPds) { spanPds.textContent = '—'; spanPds.style.color = '#aaa'; }
      if (spanTot) { spanTot.textContent = '—'; spanTot.style.color = '#aaa'; }
    }
  }

  /**
   * Soumet le formulaire d'ajout de tôle
   * @param {HTMLElement} m
   */
  async function _soumettreAjoutTole(m) {
    const ep   = parseFloat(m.querySelector('#at-epaisseur')?.value);
    const lrg  = parseFloat(m.querySelector('#at-largeur')?.value);
    const lng  = parseFloat(m.querySelector('#at-longueur')?.value);
    const qty  = parseInt(m.querySelector('#at-quantite')?.value) || 1;
    const type    = m.querySelector('#at-type-tole')?.value?.trim() || '';
    const classe  = m.querySelector('#at-classe')?.value?.trim() || null;
    const refCmd  = m.querySelector('#at-ref-cmd')?.value?.trim() || '';
    const isChute = m.querySelector('#at-chute')?.checked || false;
    const chantier    = m.querySelector('#at-chantier')?.value?.trim();
    const lieu        = _lireLieu(m.querySelector('#at-lieu'));
    const dispo       = m.querySelector('#at-dispo')?.value || 'disponible';
    const commentaire = m.querySelector('#at-commentaire')?.value?.trim() || '';

    // Validation
    if (isNaN(ep)  || ep  <= 0) return _signalerErreur(m, '#at-epaisseur',   'L\'épaisseur est obligatoire');
    if (isNaN(lrg) || lrg <= 0) return _signalerErreur(m, '#at-largeur',     'La largeur est obligatoire');
    if (isNaN(lng) || lng <= 0) return _signalerErreur(m, '#at-longueur',    'La longueur est obligatoire');
    if (!type)                   return _signalerErreur(m, '#at-type-tole',   'Le type de tôle est obligatoire');

    const session = Auth.getSession();

    const poidsU = Math.round(((ep/1000)*(lrg/1000)*(lng/1000)*7850)*10)/10;
    const poidsT = Math.round(poidsU * qty * 10) / 10;

    const tole = {
      categorie: 'tole',
      type_tole: type,
      classe_acier: classe,
      epaisseur_mm: ep,
      largeur_mm: lrg,
      longueur_mm: lng,
      quantite: qty,
      is_chute: isChute,
      ref_commande: refCmd || null,
      poids_unitaire_kg: poidsU,
      poids_total_kg: poidsT,
      chantier_origine: chantier || 'Non renseigné',
      lieu_stockage: lieu,
      disponibilite: dispo,
      chantier_affectation: null,
      ..._statutNouvelAjout(session),
      date_ajout: _dateAujourdhui(),
      ajoute_par: session?.identifiant || 'inconnu',
      commentaire
    };

    const [{ id: nouvelleId }] = await _creerElements([tole]);
    await _enregistrerHistoriqueTole(nouvelleId, 'ENTREE', null, qty, chantier || null, session?.identifiant || null, commentaire || null, lieu || null);
    _fermerModale('m-ajout-tole');
    _peuplerFiltres();
    _filtrer();
    _majBanniereRecents();
    _majAlerteSeuil();

    _notif(`Tôle ${ep}mm (${_LABEL_TYPE_TOLE[type] || type}) ajoutée (${nouvelleId})`, 'succes');
  }


  /* ──────────────────────────────────────────────────────────────
     MODALE SORTIE CHANTIER (tôle)
     ────────────────────────────────────────────────────────────── */

  let _sortieToleId = null;

  /* ──────────────────────────────────────────────────────────────
     MODALE UTILISER UNE BARRE PROFILÉE
     ────────────────────────────────────────────────────────────── */

  let _utiliserBarreId = null;

  function _ouvrirUtiliserBarre(id) {
    const barre = _parId(id);
    if (!barre) return;
    _utiliserBarreId = id;

    const m = document.getElementById('m-utiliser-barre');
    if (!m) return;

    // Titre
    const titreEl = m.querySelector('#ub-titre');
    if (titreEl) {
      titreEl.textContent = `Utiliser — ${barre.section_type} ${barre.designation} (${barre.id})`;
    }

    // Info barre (chips lecture seule)
    const infoEl = m.querySelector('#ub-info');
    if (infoEl) {
      const chips = [];
      chips.push(`<span class="mod-meta-chip"><strong>Longueur :</strong>&nbsp;${barre.longueur_m.toFixed(2)} m</span>`);
      if (barre.lieu_stockage) chips.push(`<span class="mod-meta-chip"><strong>Lieu :</strong>&nbsp;${_e(barre.lieu_stockage)}</span>`);
      const dispLabel = barre.disponibilite === 'disponible' ? 'Disponible' : (barre.disponibilite === 'affecte' ? 'Affectée' : _e(barre.disponibilite));
      chips.push(`<span class="mod-meta-chip"><strong>Statut :</strong>&nbsp;${dispLabel}</span>`);
      if (barre.disponibilite === 'affecte' && barre.chantier_affectation) {
        chips.push(`<span class="mod-meta-chip"><strong>Chantier :</strong>&nbsp;${_e(_labelChantier(barre.chantier_affectation))}</span>`);
      }
      infoEl.innerHTML = chips.join('');
    }

    // Réinitialiser le mode et la saisie
    const radModeUtilisee = m.querySelector('input[name="ub-mode"][value="utilisee"]');
    if (radModeUtilisee) radModeUtilisee.checked = true;
    const inpLong = m.querySelector('#ub-longueur');
    if (inpLong) inpLong.value = '';

    // Afficher/masquer les zones selon la disponibilité
    const zoneChantier = m.querySelector('#ub-zone-chantier');
    const zoneChute    = m.querySelector('#ub-zone-chute');
    if (barre.disponibilite === 'disponible') {
      if (zoneChantier) zoneChantier.style.display = '';
      if (zoneChute)    zoneChute.style.display    = 'none';
      _monterPickerChantier('ub-chantier-picker', 'ub-chantier');
    } else {
      if (zoneChantier) zoneChantier.style.display = 'none';
      if (zoneChute)    zoneChute.style.display    = '';
      const nomEl = m.querySelector('#ub-chantier-nom');
      if (nomEl) nomEl.textContent = _labelChantier(barre.chantier_affectation) || barre.chantier_affectation || '';
      // Réinitialiser la radio chute
      const radChuteChantier = m.querySelector('input[name="ub-chute"][value="chantier"]');
      if (radChuteChantier) radChuteChantier.checked = true;
    }

    // Preview vide initial
    const previewEl = m.querySelector('#ub-preview');
    if (previewEl) previewEl.textContent = `Barre actuelle : ${barre.longueur_m.toFixed(2)} m — saisissez une longueur`;

    _ouvrirModale('m-utiliser-barre');
  }

  function _majPreviewUtiliserBarre() {
    const m = document.getElementById('m-utiliser-barre');
    const barre = _utiliserBarreId ? _parId(_utiliserBarreId) : null;
    const previewEl = m?.querySelector('#ub-preview');
    if (!m || !barre || !previewEl) return;

    const mode = m.querySelector('input[name="ub-mode"]:checked')?.value || 'utilisee';
    const raw  = m.querySelector('#ub-longueur')?.value;
    const val  = parseFloat(raw);

    if (raw === '' || raw === null || raw === undefined || isNaN(val)) {
      previewEl.textContent = `Barre actuelle : ${barre.longueur_m.toFixed(2)} m — saisissez une longueur`;
      previewEl.style.color = '#555';
      return;
    }

    let utilisee, restante;
    if (mode === 'utilisee') {
      utilisee = val;
      restante = barre.longueur_m - val;
    } else {
      restante = val;
      utilisee = barre.longueur_m - val;
    }

    if (utilisee <= 0 || restante < 0) {
      previewEl.textContent = `⚠ Valeur invalide (max ${barre.longueur_m.toFixed(2)} m, min > 0 utilisé)`;
      previewEl.style.color = 'var(--rouge)';
    } else if (restante === 0) {
      previewEl.textContent = `Utilisé : ${utilisee.toFixed(2)} m → Reste : 0 m (barre entièrement consommée — sera archivée)`;
      previewEl.style.color = '#555';
    } else {
      previewEl.textContent = `Utilisé : ${utilisee.toFixed(2)} m → Reste : ${restante.toFixed(2)} m`;
      previewEl.style.color = '#555';
    }
  }

  async function _confirmerUtiliserBarre() {
    const m = document.getElementById('m-utiliser-barre');
    const barre = _parId(_utiliserBarreId);
    if (!m || !barre) return;

    const mode = m.querySelector('input[name="ub-mode"]:checked')?.value || 'utilisee';
    const val  = parseFloat(m.querySelector('#ub-longueur')?.value);

    if (isNaN(val) || val < 0) return _signalerErreur(m, '#ub-longueur', 'Longueur invalide');

    const utilisee = mode === 'utilisee' ? val : barre.longueur_m - val;
    const restante = barre.longueur_m - utilisee;

    if (utilisee <= 0) return _signalerErreur(m, '#ub-longueur', 'La longueur utilisée doit être > 0');
    if (restante < 0)  return _signalerErreur(m, '#ub-longueur', `Longueur max : ${barre.longueur_m} m`);

    let chantier          = null;
    let garderAffectation = false;
    if (barre.disponibilite === 'disponible') {
      chantier = m.querySelector('#ub-chantier')?.value?.trim();
      if (!chantier) return _signalerErreur(m, '#ub-chantier-picker', 'Le chantier est requis');
    } else {
      garderAffectation = (m.querySelector('input[name="ub-chute"]:checked')?.value || 'chantier') === 'chantier';
    }

    const estArchivage = Math.abs(restante) < 0.0005;
    await _operationStock('utiliser_barre', {
      p_id: barre.id, p_utilisee: utilisee, p_chantier: chantier, p_garder_affectation: garderAffectation,
    });

    _fermerModale('m-utiliser-barre');
    _utiliserBarreId = null;
    _peuplerFiltres();
    _filtrer();
    _majBanniereRecents();

    const msg = estArchivage
      ? `Barre utilisée entièrement — archivée`
      : `${utilisee.toFixed(2)} m utilisés — chute de ${restante.toFixed(2)} m`;
    _notif(msg, 'succes');
  }

  function _ouvrirSortieTole(id) {
    const tole = _data?.barres.find(b => b.id === id && b.categorie === 'tole');
    if (!tole) return;
    _sortieToleId = id;

    const m = document.getElementById('m-sortie-tole');
    if (!m) return;

    // Info tôle
    const info = m.querySelector('#st-info-tole');
    if (info) {
      const surf = _surfaceTole(tole);
      info.innerHTML = `
        <strong>${_e(tole.id)}</strong> —
        ${_badgeTypeTole(tole.type_tole)}
        <strong>${tole.epaisseur_mm} mm</strong>,
        ${tole.largeur_mm} × ${tole.longueur_mm} mm${tole.ref_commande ? ` — Réf. <em>${_e(tole.ref_commande)}</em>` : ''}<br>
        Quantité disponible : <strong>${tole.quantite} pièce${tole.quantite > 1 ? 's' : ''}</strong>
        (surface : ${(surf * tole.quantite).toFixed(2)} m²)
      `;
    }

    // Quantité max
    const inputQty = m.querySelector('#st-qty-sortie');
    const spanMax  = m.querySelector('#st-qty-max');
    if (inputQty) { inputQty.value = '1'; inputQty.max = tole.quantite; }
    if (spanMax)  spanMax.textContent = `max ${tole.quantite}`;

    // Chute
    const chkChute = m.querySelector('#st-avec-chute');
    const zoneCh   = m.querySelector('#st-zone-chute');
    if (chkChute) chkChute.checked = false;
    if (zoneCh)   zoneCh.style.display = 'none';
    const cLrg = m.querySelector('#st-chute-lrg');
    const cLng = m.querySelector('#st-chute-lng');
    if (cLrg) { cLrg.value = ''; cLrg.max = tole.largeur_mm;   cLrg.placeholder = `max ${tole.largeur_mm} mm`; }
    if (cLng) { cLng.value = ''; cLng.max = tole.longueur_mm;  cLng.placeholder = `max ${tole.longueur_mm} mm`; }

    // Chantier
    _monterPickerChantier('st-chantier-picker', 'st-chantier');

    _ouvrirModale('m-sortie-tole');
  }

  /* ── Sortie groupée : plusieurs tôles vers un même chantier ─────── */

  function _ouvrirSortiesToles(ids = []) {
    _monterPickerChantier('sts-chantier-picker', 'sts-chantier');
    document.getElementById('sts-lignes').innerHTML = '';
    document.getElementById('sts-erreur').classList.remove('visible');
    (ids.length ? ids : ['']).forEach(_ajouterLigneSortie);
    _ouvrirModale('m-sorties-toles');
  }

  function _ajouterLigneSortie(id = '') {
    const options = _data.barres
      .filter(b => b.categorie === 'tole' && b.statut === 'valide' && b.quantite > 0)
      .sort((a, b) => a.epaisseur_mm - b.epaisseur_mm || a.id.localeCompare(b.id))
      .map(t => `<option value="${_e(t.id)}"${t.id === id ? ' selected' : ''}>${[
        `${t.epaisseur_mm} mm`, _LABEL_TYPE_TOLE[t.type_tole] || t.type_tole, `${t.largeur_mm}×${t.longueur_mm}`,
        t.is_chute ? 'chute' : '', `${t.quantite} dispo`, t.id, t.lieu_stockage].filter(Boolean).map(_e).join(' · ')}</option>`).join('');
    const ligne = document.createElement('div');
    ligne.className = 'cco-ligne sts-ligne';
    ligne.innerHTML = `
      <div class="cco-cell-ref">
        <label class="cco-mobile-label">Tôle</label>
        <select class="sts-tole" aria-label="Tôle"><option value="">— Choisir une tôle —</option>${options}</select>
        <div class="sts-info"></div>
        <label class="sts-chute-label"><input type="checkbox" class="sts-avec-chute"> Il reste une chute utilisable</label>
        <div class="sts-chute" hidden>
          <input type="number" class="sts-chute-lrg" min="1" placeholder="Largeur (mm)" aria-label="Largeur de la chute">
          <input type="number" class="sts-chute-lng" min="1" placeholder="Longueur (mm)" aria-label="Longueur de la chute">
        </div>
      </div>
      <div class="cco-cell-qte">
        <label class="cco-mobile-label">Qté</label>
        <input type="number" class="sts-qte" min="1" step="1" value="1" aria-label="Quantité">
      </div>
      <div class="cco-cell-suppr"><button type="button" class="cco-btn-suppr" title="Retirer cette ligne">🗑</button></div>`;
    document.getElementById('sts-lignes').appendChild(ligne);
    _majBilanSorties();
  }

  function _lireSortiesToles() {
    return [...document.querySelectorAll('#sts-lignes .sts-ligne')].map(l => {
      const chute = l.querySelector('.sts-avec-chute').checked;
      return {
        tole: _parId(l.querySelector('.sts-tole').value),
        qte:  parseInt(l.querySelector('.sts-qte').value, 10) || 0,
        chute,
        chute_largeur:  chute ? parseFloat(l.querySelector('.sts-chute-lrg').value) : null,
        chute_longueur: chute ? parseFloat(l.querySelector('.sts-chute-lng').value) : null,
      };
    });
  }

  function _majBilanSorties() {
    document.getElementById('sts-erreur').classList.remove('visible');
    document.querySelectorAll('#sts-lignes .sts-ligne').forEach(l => {
      const t = _parId(l.querySelector('.sts-tole').value);
      l.querySelector('.sts-info').textContent = t ? [t.id, `${t.quantite} en stock`, t.lieu_stockage].filter(Boolean).join(' · ') : '';
    });
    const choisies = _lireSortiesToles().filter(l => l.tole);
    const nb = choisies.reduce((s, l) => s + l.qte, 0);
    const kg = choisies.reduce((s, l) => s + l.qte * (l.tole.poids_unitaire_kg || 0), 0);
    document.getElementById('sts-bilan').textContent = nb ? `${nb} pièce${nb > 1 ? 's' : ''} · ${CalculsStock.formatPoids(kg)}` : '';
  }

  async function _confirmerSortiesToles() {
    const err = document.getElementById('sts-erreur');
    const refuser = msg => { err.textContent = msg; err.classList.add('visible'); };
    err.classList.remove('visible');

    const chantier = document.getElementById('sts-chantier')?.value?.trim();
    const lignes   = _lireSortiesToles();
    if (!chantier) return refuser('Choisissez le chantier de destination.');
    const probleme = CalculsStock.verifierSorties(lignes);
    if (probleme) return refuser(probleme);

    const btn = document.querySelector('.btn-confirmer-sorties');
    btn.disabled = true;
    try {
      await _operationStock('sortir_toles', {
        p_chantier: chantier,
        p_sorties: lignes.map(l => ({
          id: l.tole.id, qte: l.qte, chute_largeur: l.chute_largeur, chute_longueur: l.chute_longueur,
        })),
      });
    } catch(e) {
      return refuser(`Rien n'a été enregistré. ${e.message.replace(/^Erreur [^:]*: /, '')}`);
    } finally { btn.disabled = false; }

    _fermerModale('m-sorties-toles');
    _selectionIds.clear();
    _majBarreSelection();
    _peuplerFiltres();
    _filtrer();
    _majAlerteSeuil();
    _synSortiesCache = null;
    const nb = lignes.reduce((s, l) => s + l.qte, 0);
    _notif(`${nb} pièce${nb > 1 ? 's sorties' : ' sortie'} → ${_labelChantier(chantier) || chantier}`, 'succes');
  }

  async function _confirmerSortieTole() {
    const m = document.getElementById('m-sortie-tole');
    if (!m || !_sortieToleId) return;

    const tole = _data?.barres.find(b => b.id === _sortieToleId);
    if (!tole) return;

    const chantierDest = m.querySelector('#st-chantier')?.value?.trim();
    const qtySortie    = parseInt(m.querySelector('#st-qty-sortie')?.value) || 0;
    const avecChute    = m.querySelector('#st-avec-chute')?.checked || false;
    const chuteLrg     = parseFloat(m.querySelector('#st-chute-lrg')?.value);
    const chuteLng     = parseFloat(m.querySelector('#st-chute-lng')?.value);

    if (!chantierDest) return _signalerErreur(m, '#st-chantier', 'Chantier destination requis');
    if (qtySortie <= 0 || qtySortie > tole.quantite)
      return _signalerErreur(m, '#st-qty-sortie', `Quantité invalide (max ${tole.quantite})`);
    if (avecChute) {
      if (isNaN(chuteLrg) || chuteLrg <= 0) return _signalerErreur(m, '#st-chute-lrg', 'Largeur chute requise');
      if (isNaN(chuteLng) || chuteLng <= 0) return _signalerErreur(m, '#st-chute-lng', 'Longueur chute requise');
      if (chuteLrg > tole.largeur_mm)  return _signalerErreur(m, '#st-chute-lrg', `Largeur max : ${tole.largeur_mm} mm (tôle d'origine)`);
      if (chuteLng > tole.longueur_mm) return _signalerErreur(m, '#st-chute-lng', `Longueur max : ${tole.longueur_mm} mm (tôle d'origine)`);
    }

    const nouvelleQty = tole.quantite - qtySortie;
    await _operationStock('sortir_tole', {
      p_id: _sortieToleId, p_qte: qtySortie, p_chantier: chantierDest,
      p_chute_largeur:  avecChute ? chuteLrg : null,
      p_chute_longueur: avecChute ? chuteLng : null,
    });

    _fermerModale('m-sortie-tole');
    _sortieToleId = null;
    _synSortiesCache = null;
    _peuplerFiltres();
    _filtrer();
    _majAlerteSeuil();

    const msg = nouvelleQty <= 0
      ? `Tôle sortie et archivée (stock épuisé)`
      : `Sortie de ${qtySortie} pièce${qtySortie > 1 ? 's' : ''} — reste ${nouvelleQty}`;
    _notif(msg + (avecChute ? ' + chute créée' : ''), 'succes');
  }


  /* ──────────────────────────────────────────────────────────────
     MODALE MODIFICATION
     ────────────────────────────────────────────────────────────── */

  /* ──────────────────────────────────────────────────────────────
     ÉDITION INLINE
     ────────────────────────────────────────────────────────────── */

  function _activerEditionInline(td) {
    const tr    = td.closest('tr');
    const id    = tr?.dataset.id;
    const field = td.dataset.field;
    if (!id || !field) return;
    const item = _parId(id);
    if (!item) return;

    td.classList.add('editing');
    const originalHtml = td.innerHTML;

    // ── Cas particulier : lieu (cascade Rack → Allée → Étage) ──────
    if (field === 'lieu') {
      const wrapper = document.createElement('span');
      wrapper.className = 'lieu-cascade lieu-cascade-inline';
      _monterSelecteurLieu(wrapper, item.lieu_stockage || '');

      const annulerL = () => { td.innerHTML = originalHtml; td.classList.remove('editing'); };
      let savedL = false;
      const sauvegarderL = () => {
        if (savedL) return; savedL = true;
        td.classList.remove('editing');
        _sauvegarderInline(id, field, _lireLieu(wrapper), item.categorie);
      };

      // Zone plate : sauvegarder dès la sélection du rack
      wrapper.querySelector('.lieu-sel-rack')?.addEventListener('change', () => {
        const rNom = wrapper.querySelector('.lieu-sel-rack')?.value;
        const rack = _racks.find(r => r.nom === rNom);
        if (rack && (!rack.nb_allees || !rack.nb_etages)) sauvegarderL();
      });
      wrapper.querySelector('.lieu-sel-etage')?.addEventListener('change', sauvegarderL);
      wrapper.addEventListener('keydown', e => {
        if (e.key === 'Enter')  { e.preventDefault(); sauvegarderL(); }
        if (e.key === 'Escape') { e.preventDefault(); annulerL(); }
      });

      td.innerHTML = '';
      td.appendChild(wrapper);
      wrapper.querySelector('.lieu-sel-rack')?.focus();
      return;
    }

    let ctrl;
    if (field === 'dispo') {
      ctrl = document.createElement('select');
      ctrl.className = 'cell-inline-input';
      ctrl.innerHTML = `
          <option value="disponible"${item.disponibilite === 'disponible' ? ' selected' : ''}>Disponible</option>
          <option value="affecte"${item.disponibilite === 'affecte' ? ' selected' : ''}>Affecté</option>`;
    } else {
      ctrl = document.createElement('input');
      ctrl.className = 'cell-inline-input';
      if (field === 'longueur') {
        ctrl.type = 'number'; ctrl.step = '0.01'; ctrl.min = '0';
        ctrl.value = item.longueur_m ?? '';
      } else if (field === 'epaisseur') {
        ctrl.type = 'number'; ctrl.step = '0.5'; ctrl.min = '1';
        ctrl.value = item.epaisseur_mm ?? '';
      } else if (field === 'quantite') {
        ctrl.type = 'number'; ctrl.min = '1'; ctrl.step = '1';
        ctrl.value = item.quantite ?? 1;
      } else if (field === 'chantier') {
        ctrl = document.createElement('select');
        ctrl.className = 'cell-inline-input';
        ctrl.innerHTML = `<option value="">— Aucun —</option>` +
          _chantiers.map(c => {
            const label = [c.numero_affaire, c.ville, c.nom].filter(Boolean).join(' — ');
            const sel   = c.nom === item.chantier_affectation ? ' selected' : '';
            return `<option value="${_e(c.nom)}"${sel}>${_e(label)}</option>`;
          }).join('');
      } else if (field === 'commentaire') {
        ctrl.type = 'text';
        ctrl.value = item.commentaire ?? '';
        ctrl.placeholder = 'Commentaire…';
      }
    }

    const annuler = () => {
      td.innerHTML = originalHtml;
      td.classList.remove('editing');
    };

    let sauvegarde = false;
    const sauvegarder = () => {
      if (sauvegarde) return;
      sauvegarde = true;
      td.classList.remove('editing');
      _sauvegarderInline(id, field, ctrl.value, item.categorie);
    };

    ctrl.addEventListener('keydown', e => {
      if (e.key === 'Enter')  { e.preventDefault(); sauvegarder(); }
      if (e.key === 'Escape') { e.preventDefault(); annuler(); }
    });
    if (ctrl.tagName === 'SELECT') {
      ctrl.addEventListener('change', sauvegarder);
    } else {
      ctrl.addEventListener('blur', sauvegarder);
    }

    td.innerHTML = '';
    td.appendChild(ctrl);
    ctrl.focus();
    if (ctrl.select) ctrl.select();
  }

  async function _sauvegarderInline(id, field, rawVal, categorie) {
    const original = _parId(id);
    if (!original) return;
    const session = Auth.getSession();

    let patch = {};
    if (categorie === 'profil') {
      if (field === 'longueur') {
        const longueur = parseFloat(rawVal);
        if (isNaN(longueur) || longueur < 0) { _filtrer(); return; }
        const poidsml = original.poids_ml || 0;
        const poidsBarre = poidsml > 0 ? Math.round(longueur * poidsml * 10) / 10 : original.poids_barre_kg;
        patch = { longueur_m: longueur, poids_barre_kg: poidsBarre };
      } else if (field === 'lieu') {
        patch = { lieu_stockage: rawVal || original.lieu_stockage };
      } else if (field === 'dispo') {
        if (rawVal === 'affecte') {
          // Chantier requis — ouvrir la modale, pré-sélectionner affecté, surbrillance chantier
          _filtrer();
          Stock.ouvrirModification(id);
          const mAff = document.getElementById('m-modification');
          if (mAff) {
            const selDispo = mAff.querySelector('#mod-dispo');
            const affWrap  = mAff.querySelector('#mod-affectation-wrap');
            const inpAff   = mAff.querySelector('#mod-affectation');
            if (selDispo) selDispo.value = 'affecte';
            if (affWrap)  affWrap.style.display = '';
            if (inpAff) {
              inpAff.style.background   = '#fffde7';
              inpAff.style.borderColor  = '#f9a825';
              inpAff.style.outline      = '2px solid #f9a825';
              inpAff.focus();
            }
          }
          return;
        }
        // Passage à disponible : effacer le chantier d'affectation
        patch = { disponibilite: rawVal, chantier_affectation: null };
      } else if (field === 'chantier') {
        patch = { chantier_affectation: rawVal || null };
      } else if (field === 'commentaire') {
        patch = { commentaire: rawVal };
      }
    } else {
      // tôle
      if (field === 'epaisseur') {
        const ep = parseFloat(rawVal);
        if (isNaN(ep) || ep <= 0) { _filtrer(); return; }
        const poidsU = Math.round(((ep/1000)*(original.largeur_mm/1000)*(original.longueur_mm/1000)*7850)*10)/10;
        patch = { epaisseur_mm: ep, poids_unitaire_kg: poidsU, poids_total_kg: Math.round(poidsU*(original.quantite||1)*10)/10 };
      } else if (field === 'quantite') {
        const qty = parseInt(rawVal) ?? 0;
        if (qty <= 0) {
          patch = { quantite: 0, statut: 'archivee' };
        } else {
          patch = { quantite: qty, poids_total_kg: Math.round(original.poids_unitaire_kg*qty*10)/10 };
        }
      } else if (field === 'lieu') {
        patch = { lieu_stockage: rawVal };
      } else if (field === 'dispo') {
        patch = { disponibilite: rawVal };
      }
    }

    if (!Object.keys(patch).length) { _filtrer(); return; }

    const modif = {
      ...original,
      ...patch,
      statut: original.statut === 'en_attente' ? 'valide' : 'valide',
      valide_par:      session?.identifiant || null,
      date_validation: _dateAujourdhui(),
      date_modif:      _dateAujourdhui(),
      modifie_par:     session?.identifiant || 'inconnu'
    };

    try {
      await _persisterElement(modif);
    } catch { _filtrer(); return; }
    _notif('Modification enregistrée', 'succes');

    if (original.categorie === 'profil') {
      const op  = session?.identifiant || null;
      const lieuActuel = original.lieu_stockage || null;
      if (field === 'longueur') {
        const longAvant = original.longueur_m;
        const longueur  = modif.longueur_m;
        if (longueur === 0) {
          await _enregistrerHistorique(id, 'ARCHIVAGE', longAvant, 0,
            original.chantier_origine || null, op, null, null, lieuActuel);
        } else if (longueur < longAvant) {
          await _enregistrerHistorique(id, 'RETOUR', longAvant, longueur,
            original.chantier_origine || null, op, null, null, lieuActuel);
        } else if (longueur !== longAvant) {
          await _enregistrerHistorique(id, 'MODIFICATION', longAvant, longueur,
            original.chantier_affectation || null, op, null, null, lieuActuel);
        }
      } else if (field === 'chantier') {
        const chantier = rawVal || null;
        const type = chantier ? 'AFFECTATION' : 'RETOUR';
        const details = _diffChamps([
          ['Chantier affect.', _labelChantier(original.chantier_affectation) || original.chantier_affectation, _labelChantier(chantier) || chantier],
        ]);
        await _enregistrerHistorique(id, type, original.longueur_m, original.longueur_m,
          chantier, op, null, null, lieuActuel, details || null);
      } else if (field === 'dispo') {
        const type = rawVal === 'affecte' ? 'AFFECTATION' : 'RETOUR';
        const details = _diffChamps([
          ['Disponibilité', original.disponibilite === 'affecte' ? 'Affecté' : 'Disponible', rawVal === 'affecte' ? 'Affecté' : 'Disponible'],
        ]);
        await _enregistrerHistorique(id, type, original.longueur_m, original.longueur_m,
          original.chantier_affectation || null, op, null, null, lieuActuel, details || null);
      } else if (field === 'lieu') {
        const nouveauLieu = rawVal || null;
        const details = _diffChamps([['Lieu', original.lieu_stockage, nouveauLieu]]);
        await _enregistrerHistorique(id, 'MODIFICATION', original.longueur_m, original.longueur_m,
          original.chantier_affectation || null, op, null, null, nouveauLieu, details || null);
      }
    }

    _filtrer();
  }

  /**
   * Ouvre la modale de modification et pré-remplit les champs
   * @param {string} id — id de la barre ou tôle
   */
  function ouvrirModification(id) {
    _selection = _parId(id);
    if (!_selection) return;

    if (_selection.categorie === 'profil') {
      _ouvrirModificationProfil(_selection);
    } else {
      _ouvrirModificationTole(_selection);
    }
  }

  function _ouvrirModificationProfil(barre) {
    const m = document.getElementById('m-modification');
    if (!m) return;

    // Titre modale
    const titre = m.querySelector('.modale-titre');
    if (titre) titre.textContent = 'Modifier la barre';

    // ── En-tête lecture seule ──
    const elId    = m.querySelector('#mod-display-id');
    const elType  = m.querySelector('#mod-display-type');
    const elDesig = m.querySelector('#mod-display-desig');
    const elLong  = m.querySelector('#mod-display-longueur');
    if (elId)    elId.textContent    = barre.id;
    if (elType)  elType.textContent  = barre.section_type;
    if (elDesig) elDesig.textContent = barre.designation;
    if (elLong)  elLong.textContent  = barre.longueur_m.toFixed(2) + ' m';

    // Bouton fiche section
    const btnFiche = m.querySelector('#mod-btn-fiche');
    if (btnFiche) btnFiche.onclick = () => Stock.ouvrirFicheSection(barre.section_type, barre.designation);

    // Chips métadonnées
    const metaDiv = m.querySelector('#mod-barre-meta');
    if (metaDiv) {
      const chips = [];
      if (barre.chantier_origine) chips.push(`<span class="mod-meta-chip"><strong>Origine :</strong>&nbsp;${_e(_labelChantier(barre.chantier_origine))}</span>`);
      if (barre.classe_acier)     chips.push(`<span class="mod-meta-chip"><strong>Classe :</strong>&nbsp;${_e(barre.classe_acier)}</span>`);
      if (barre.ref_commande)     chips.push(`<span class="mod-meta-chip"><strong>Réf :</strong>&nbsp;${_e(barre.ref_commande)}</span>`);
      if (barre.fournisseur)      chips.push(`<span class="mod-meta-chip"><strong>Fourn. :</strong>&nbsp;${_e(barre.fournisseur)}</span>`);
      metaDiv.innerHTML = chips.join('');
    }

    // ── Champs éditables ──
    _monterSelecteurLieu(m.querySelector('#mod-lieu'), barre.lieu_stockage || '');
    _setVal(m, '#mod-longueur',    barre.longueur_m);
    _setVal(m, '#mod-dispo',       barre.disponibilite);
    const selAff = m.querySelector('#mod-affectation');
    _peuplerSelectAffectation(selAff, barre.chantier_affectation || '');
    // Réinitialiser le highlight éventuel laissé par l'inline edit
    if (selAff) { selAff.style.background = ''; selAff.style.borderColor = ''; selAff.style.outline = ''; }
    _setVal(m, '#mod-commentaire', barre.commentaire || '');
    _apMajPoids(m, '#mod-longueur');
    const affWrapMod = m.querySelector('#mod-affectation-wrap');
    if (affWrapMod) affWrapMod.style.display = barre.disponibilite === 'affecte' ? '' : 'none';
    const formNouvMod = m.querySelector('#mod-nouveau-chantier-form');
    if (formNouvMod) formNouvMod.style.display = 'none';

    // ── Zone de correction (repliée par défaut) ──
    const zoneCorr = m.querySelector('#mod-zone-correction');
    const btnCorr  = m.querySelector('#mod-btn-toggle-correction');
    if (zoneCorr) zoneCorr.style.display = 'none';
    if (btnCorr)  btnCorr.textContent = '✎ Corriger le profilé, la classe, le fournisseur…';

    const selCorrType  = m.querySelector('#mod-correction-type');
    const selCorrDesig = m.querySelector('#mod-correction-desig');
    if (selCorrType) {
      _remplirSelectType(selCorrType);
      selCorrType.value = barre.section_type || '';
      _remplirDesignationSelect(selCorrType, selCorrDesig, barre.designation || '');
    }
    _setVal(m, '#mod-correction-classe', barre.classe_acier || '');
    _setVal(m, '#mod-correction-ref',    barre.ref_commande || '');

    const selCorrFourn = m.querySelector('#mod-correction-fournisseur');
    if (selCorrFourn) {
      const fopts = `<option value="">— Fournisseur —</option>` +
        [..._fournisseurs].sort((a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr', { sensitivity: 'base' }))
          .map(f => `<option value="${_e(f.nom)}"${f.nom === barre.fournisseur ? ' selected' : ''}>${_e(f.nom)}</option>`).join('');
      selCorrFourn.innerHTML = fopts;
    }
    _monterPickerChantier(m.querySelector('#mod-correction-origine-picker'), 'mod-correction-origine', barre.chantier_origine || '');

    // Stocker l'id et les données immuables
    m.dataset.idEnCours         = barre.id;
    m.dataset.categorieEnCours  = 'profil';
    m.dataset.poidsml           = barre.poids_ml || '';

    _majNoteStatut(m, '.mod-note-statut');
    _ouvrirModale('m-modification');
  }

  function _ouvrirModificationTole(tole) {
    const m = document.getElementById('m-modification');
    if (!m) return;

    // Utiliser le même formulaire mais en mode tôle
    const titre = m.querySelector('.modale-titre');
    if (titre) titre.textContent = `Modifier — Tôle ${tole.epaisseur_mm}mm (${tole.id})`;

    // Masquer les champs profilé, afficher les champs tôle
    const zoneProfil = m.querySelector('.mod-zone-profil');
    const zoneTole   = m.querySelector('.mod-zone-tole');
    if (zoneProfil) zoneProfil.style.display = 'none';
    if (zoneTole)   zoneTole.style.display   = 'block';

    _monterSelecteurLieu(m.querySelector('#mod-t-lieu'), tole.lieu_stockage || '');

    _setVal(m, '#mod-t-epaisseur',     tole.epaisseur_mm);
    _setVal(m, '#mod-t-largeur',       tole.largeur_mm);
    _setVal(m, '#mod-t-longueur',      tole.longueur_mm);
    _setVal(m, '#mod-t-type',          tole.type_tole || '');
    _setVal(m, '#mod-t-classe',        tole.classe_acier || '');
    _setVal(m, '#mod-t-quantite',      tole.quantite);
    _setVal(m, '#mod-t-ref-cmd',  tole.ref_commande || '');
    _monterPickerChantier('mod-t-chantier-picker', 'mod-t-chantier', tole.chantier_origine || '');
    _setVal(m, '#mod-t-dispo',         tole.disponibilite);
    _setVal(m, '#mod-t-commentaire',   tole.commentaire || '');

    m.dataset.idEnCours = tole.id;
    m.dataset.categorieEnCours = 'tole';

    _majNoteStatut(m, '.mod-note-statut');
    _ouvrirModale('m-modification');
  }

  /**
   * Soumet la modification
   * @param {HTMLElement} m
   */
  async function _soumettreModification(m) {
    const categorie = m.dataset.categorieEnCours;
    const id        = m.dataset.idEnCours;
    const original  = _parId(id);
    if (!original) return;

    const session = Auth.getSession();

    if (categorie === 'profil') {
      const longueur    = parseFloat(m.querySelector('#mod-longueur')?.value);
      const lieu        = _lireLieu(m.querySelector('#mod-lieu'));
      const dispo       = m.querySelector('#mod-dispo')?.value || 'disponible';
      const affectation = dispo === 'affecte' ? (m.querySelector('#mod-affectation')?.value?.trim() || null) : null;
      const commentaire = m.querySelector('#mod-commentaire')?.value?.trim() || '';

      // Zone de correction (type/désignation, classe, origine, fournisseur, réf.)
      const corrType   = m.querySelector('#mod-correction-type')?.value?.trim() || original.section_type;
      const corrDesig  = m.querySelector('#mod-correction-desig')?.value?.trim() || original.designation;
      const corrClasse = m.querySelector('#mod-correction-classe')?.value?.trim() || null;
      const corrOrigine = m.querySelector('#mod-correction-origine')?.value?.trim() || null;
      const corrFourn  = m.querySelector('#mod-correction-fournisseur')?.value?.trim() || null;
      const corrRef    = m.querySelector('#mod-correction-ref')?.value?.trim() || null;

      // La longueur 0 est autorisée (déclenchera un archivage)
      if (isNaN(longueur) || longueur < 0) return _signalerErreur(m, '#mod-longueur', 'La longueur est obligatoire');
      if (dispo === 'affecte' && !affectation) return _signalerErreur(m, '#mod-affectation', 'Le chantier d\'affectation est obligatoire');

      const sectionChangee = corrType !== original.section_type || corrDesig !== original.designation;
      const dims       = sectionChangee ? _getDims(corrType, corrDesig) : null;
      const poidsml    = sectionChangee ? (dims?.pml || 0) : (parseFloat(m.dataset.poidsml) || original.poids_ml || 0);
      const poidsBarre = poidsml > 0 ? Math.round(longueur * poidsml * 10) / 10 : original.poids_barre_kg;
      const estArchivage = longueur === 0;

      const modif = {
        ...original,
        section_type: corrType,
        designation: corrDesig,
        classe_acier: corrClasse,
        chantier_origine: corrOrigine,
        fournisseur: corrFourn,
        ref_commande: corrRef,
        poids_ml: poidsml || original.poids_ml,
        longueur_m: longueur,
        poids_barre_kg: poidsBarre,
        lieu_stockage: lieu,
        disponibilite: dispo,
        chantier_affectation: affectation,
        commentaire,
        statut: estArchivage ? 'archivee' : 'valide',
        valide_par: session?.identifiant || null,
        date_validation: _dateAujourdhui(),
        date_modif: _dateAujourdhui(),
        modifie_par: session?.identifiant || 'inconnu'
      };

      await _persisterElement(modif);

      const longAvant = original.longueur_m;
      const op = session?.identifiant || null;

      const detailsDiff = _diffChamps([
        ['Lieu',            original.lieu_stockage,  lieu],
        ['Chantier affect.', _labelChantier(original.chantier_affectation) || original.chantier_affectation, _labelChantier(affectation) || affectation],
        ['Disponibilité',   original.disponibilite === 'affecte' ? 'Affecté' : 'Disponible', dispo === 'affecte' ? 'Affecté' : 'Disponible'],
        ['Type',            original.section_type,  corrType],
        ['Désignation',     original.designation,   corrDesig],
        ['Classe',          original.classe_acier,  corrClasse],
        ['Chantier origine', _labelChantier(original.chantier_origine) || original.chantier_origine, _labelChantier(corrOrigine) || corrOrigine],
        ['Fournisseur',     original.fournisseur,   corrFourn],
        ['Réf. commande',   original.ref_commande,  corrRef],
      ]);
      if (estArchivage) {
        await _enregistrerHistorique(original.id, 'ARCHIVAGE', longAvant, 0,
          affectation || original.chantier_origine || null, op, null, commentaire || null, lieu || null, detailsDiff || null);
      } else if (longueur < longAvant) {
        await _enregistrerHistorique(original.id, 'RETOUR', longAvant, longueur,
          original.chantier_origine || null, op, null, commentaire || null, lieu || null, detailsDiff || null);
      } else if (longueur > longAvant) {
        await _enregistrerHistorique(original.id, 'MODIFICATION', longAvant, longueur,
          affectation || original.chantier_affectation || null, op, null, commentaire || null, lieu || null, detailsDiff || null);
      } else if (dispo === 'affecte' && original.disponibilite !== 'affecte') {
        await _enregistrerHistorique(original.id, 'AFFECTATION', longAvant, longueur,
          affectation || null, op, null, commentaire || null, lieu || null, detailsDiff || null);
      } else if (dispo === 'disponible' && original.disponibilite === 'affecte') {
        await _enregistrerHistorique(original.id, 'RETOUR', longAvant, longueur,
          original.chantier_affectation || null, op, null, commentaire || null, lieu || null, detailsDiff || null);
      } else if (detailsDiff || commentaire !== (original.commentaire || '')) {
        await _enregistrerHistorique(original.id, 'MODIFICATION', longAvant, longueur,
          affectation || original.chantier_affectation || null, op, null, commentaire || null, lieu || null, detailsDiff || null);
      }

    } else {
      // Modification tôle
      const ep   = parseFloat(m.querySelector('#mod-t-epaisseur')?.value);
      const lrg  = parseFloat(m.querySelector('#mod-t-largeur')?.value);
      const lng  = parseFloat(m.querySelector('#mod-t-longueur')?.value);
      const qty  = parseInt(m.querySelector('#mod-t-quantite')?.value) || 1;
      const type    = m.querySelector('#mod-t-type')?.value?.trim() || '';
      const classe  = m.querySelector('#mod-t-classe')?.value?.trim() || null;
      const refCmd  = m.querySelector('#mod-t-ref-cmd')?.value?.trim() || '';
      const chantier = m.querySelector('#mod-t-chantier')?.value?.trim();
      const lieu        = _lireLieu(m.querySelector('#mod-t-lieu'));
      const dispo       = m.querySelector('#mod-t-dispo')?.value || 'disponible';
      const commentaire = m.querySelector('#mod-t-commentaire')?.value?.trim() || '';

      if (isNaN(ep)  || ep  <= 0) return _signalerErreur(m, '#mod-t-epaisseur', 'L\'épaisseur est obligatoire');
      if (isNaN(lrg) || lrg <= 0) return _signalerErreur(m, '#mod-t-largeur',   'La largeur est obligatoire');
      if (isNaN(lng) || lng <= 0) return _signalerErreur(m, '#mod-t-longueur',  'La longueur est obligatoire');
      if (!type)                   return _signalerErreur(m, '#mod-t-type',      'Le type de tôle est obligatoire');

      const poidsU = Math.round(((ep/1000)*(lrg/1000)*(lng/1000)*7850)*10)/10;
      const poidsT = Math.round(poidsU * qty * 10) / 10;

      const modif = {
        ...original,
        type_tole: type,
        classe_acier: classe,
        epaisseur_mm: ep,
        largeur_mm: lrg,
        longueur_mm: lng,
        quantite: qty,
        ref_commande: refCmd || null,
        poids_unitaire_kg: poidsU,
        poids_total_kg: poidsT,
        chantier_origine: chantier || original.chantier_origine,
        lieu_stockage: lieu,
        disponibilite: dispo,
        commentaire,
        statut: 'valide',
        valide_par: session?.identifiant || null,
        date_validation: _dateAujourdhui(),
        date_modif: _dateAujourdhui(),
        modifie_par: session?.identifiant || 'inconnu'
      };

      await _persisterElement(modif);

      const detailsDiffT = _diffChamps([
        ['Épaisseur',      original.epaisseur_mm, ep],
        ['Largeur',        original.largeur_mm,   lrg],
        ['Longueur',       original.longueur_mm,  lng],
        ['Type',           original.type_tole,    type],
        ['Classe acier',   original.classe_acier,  classe],
        ['Réf. commande',  original.ref_commande,  refCmd || null],
        ['Chantier',       _labelChantier(original.chantier_origine) || original.chantier_origine, _labelChantier(modif.chantier_origine) || modif.chantier_origine],
        ['Lieu',           original.lieu_stockage, lieu],
        ['Disponibilité',  original.disponibilite === 'affecte' ? 'Affecté' : 'Disponible', dispo === 'affecte' ? 'Affecté' : 'Disponible'],
      ]);
      await _enregistrerHistoriqueTole(id, 'MODIFICATION', original.quantite, qty, modif.chantier_origine || null, session?.identifiant || null, commentaire || null, lieu || null, detailsDiffT || null);
      _majAlerteSeuil();
    }

    // Réafficher la zone correcte
    const zoneProfil = m.querySelector('.mod-zone-profil');
    const zoneTole   = m.querySelector('.mod-zone-tole');
    if (zoneProfil) zoneProfil.style.display = '';
    if (zoneTole)   zoneTole.style.display   = 'none';

    _fermerModale('m-modification');
    _peuplerFiltres();
    _filtrer();
    _majBanniereRecents();

    const estArch = categorie === 'profil' && parseFloat(m.querySelector('#mod-longueur')?.value) === 0;
    const msgBase = estArch ? 'Barre archivée' : 'Modification enregistrée';
    _notif(msgBase, 'succes');
  }


  /* ──────────────────────────────────────────────────────────────
     MODALE DEMANDE D'ATTRIBUTION
     ────────────────────────────────────────────────────────────── */

  /**
   * Ouvre la modale de demande d'attribution
   * @param {string} id
   */
  function ouvrirDemande(id) {
    _selection = _parId(id);
    if (!_selection) return;

    const m = document.getElementById('m-demande');
    if (!m) return;

    // Réinitialiser les champs
    m.querySelectorAll('input, textarea').forEach(el => el.value = '');

    // Pré-remplir le résumé de la barre
    const infoZone = m.querySelector('#dem-info-barre');
    if (infoZone) {
      if (_selection.categorie === 'profil') {
        infoZone.innerHTML = `
          <strong>${_e(_selection.section_type)} ${_e(_selection.designation)}</strong>
          — ${_selection.longueur_m.toFixed(2)} m
          — ${_e(_selection.lieu_stockage)}
          <span class="badge badge-dispo" style="margin-left:6px">Disponible</span>`;
      } else {
        infoZone.innerHTML = `
          <strong>Tôle ${_selection.epaisseur_mm} mm</strong>
          — ${_selection.largeur_mm} × ${_selection.longueur_mm} mm
          — Qté : ${_selection.quantite}
          — ${_e(_selection.lieu_stockage)}
          <span class="badge badge-dispo" style="margin-left:6px">Disponible</span>`;
      }
    }

    // Picker demandeur
    const session = Auth.getSession();
    const pickWrap = m.querySelector('#dem-demandeur-picker');
    _monterPickerDemandeur(pickWrap);

    // Picker chantier
    _monterPickerChantier('dem-chantier-picker', 'dem-chantier');

    m.dataset.idBarre = id;

    _ouvrirModale('m-demande');
  }

  /**
   * Soumet la demande d'attribution
   * @param {HTMLElement} m
   */
  async function _soumettreDemande(m) {
    const demandeurInfo = _lireDemandeurPicker(m);
    const chantier      = m.querySelector('#dem-chantier')?.value?.trim();
    const commentaire   = m.querySelector('#dem-commentaire')?.value?.trim() || '';
    const idBarre       = m.dataset.idBarre;

    if (!demandeurInfo) return _notif('Le demandeur est obligatoire', 'erreur');
    if (!chantier)      return _signalerErreur(m, '#dem-chantier', 'Le chantier est obligatoire');

    const nomComplet = [demandeurInfo.prenom, demandeurInfo.nom].filter(Boolean).join(' ');

    const demande = {
      id_barre:         idBarre,
      demandeur:        nomComplet,
      demandeur_email:  demandeurInfo.email || null,
      demandeur_id:     demandeurInfo.id    || null,
      demandeur_nom:    demandeurInfo.nom   || null,
      demandeur_prenom: demandeurInfo.prenom || null,
      chantier_demande: chantier,
      commentaire,
      statut:      'en_attente',
      date_demande: _dateAujourdhui(),
      demande_par:  Auth.getSession()?.identifiant || 'visiteur'
    };

    for (let essai = 1; ; essai++) {
      demande.id = `DEM-${String(_demandCompteur + 1).padStart(4, '0')}`;
      try {
        await window.SB.inserer('demandes', demande);
        _demandCompteur++;
        break;
      } catch(e) {
        if (e.code !== '23505' || essai === 5) _echecEnregistrement(e);
        const ids = (await window.SB.lire('demandes').catch(_echecEnregistrement)).map(d => parseInt(d.id.replace(/\D/g, ''), 10) || 0);
        _demandCompteur = Math.max(_demandCompteur, ...ids);
      }
    }
    _demandes.push(demande);
    _demandesToutes.push(demande);
    _fermerModale('m-demande');
    _filtrer();
    _majAlerteAttente();
    _notif(`Demande ${demande.id} envoyée — en attente de validation admin`, 'info');
  }


  /* ──────────────────────────────────────────────────────────────
     MODALE DÉTAIL TÔLE
     ────────────────────────────────────────────────────────────── */

  /**
   * Ouvre la fiche détail d'une tôle
   * @param {string} id
   */
  async function ouvrirDetailTole(id, opts = {}) {
    _selection = _parId(id);
    if (!_selection) return;
    const m = document.getElementById('m-detail-tole');
    if (!m) return;
    const t = _selection;

    // Reset all fiche-info-item visibility
    m.querySelectorAll('.fiche-info-item').forEach(el => el.style.display = '');

    // Titre
    const titre = m.querySelector('.modale-titre');
    if (titre) titre.textContent = `Fiche tôle — ${t.id}`;

    // Badge dispo + chute
    const zoneDispo = m.querySelector('#dtole-dispo');
    if (zoneDispo) {
      const chuteChip = t.is_chute ? ' <span class="chip-chute">chute</span>' : '';
      zoneDispo.innerHTML = _badgeDispo(t) + chuteChip;
    }

    // Détail de la demande d'attribution en cours, s'il y en a une
    const demZoneT = m.querySelector('#dtole-demande-info');
    const demandeEnCoursT = _demandes.find(d => d.id_barre === t.id);
    if (demZoneT) {
      demZoneT.style.display = demandeEnCoursT ? '' : 'none';
      if (demandeEnCoursT) {
        _afficherInfo(m, '#dtole-dem-demandeur',   demandeEnCoursT.demandeur || '—');
        _afficherInfo(m, '#dtole-dem-destination', _labelChantier(demandeEnCoursT.chantier_demande) || demandeEnCoursT.chantier_demande || '—');
        _afficherInfo(m, '#dtole-dem-date',        _fmtDateHeure(demandeEnCoursT.date_demande));
        _afficherInfo(m, '#dtole-dem-commentaire', demandeEnCoursT.commentaire || '—');
      }
    }

    // Infos (textContent pour le texte, innerHTML pour le badge type)
    const surf = _surfaceTole(t);
    const typeEl = m.querySelector('#dtole-type');
    if (typeEl) typeEl.innerHTML = _badgeTypeTole(t.type_tole);
    const classeEl = m.querySelector('#dtole-classe');
    if (classeEl) classeEl.innerHTML = t.classe_acier ? `<span class="badge-classe-acier">${_e(t.classe_acier)}</span>` : '—';
    _afficherInfo(m, '#dtole-epaisseur',    `${t.epaisseur_mm} mm`);
    _afficherInfo(m, '#dtole-largeur',      `${t.largeur_mm} mm`);
    _afficherInfo(m, '#dtole-longueur',     `${t.longueur_mm} mm`);
    _afficherInfo(m, '#dtole-quantite',     `${t.quantite} pièce${t.quantite !== 1 ? 's' : ''}`);
    _afficherInfo(m, '#dtole-surface',      `${(surf * (t.quantite || 1)).toFixed(2)} m²  (${surf.toFixed(2)} m²/pièce)`);
    _afficherInfo(m, '#dtole-poids-u',      t.poids_unitaire_kg != null ? `${t.poids_unitaire_kg.toFixed(1)} kg` : '—');
    _afficherInfo(m, '#dtole-poids-t',      t.poids_total_kg    != null ? `${t.poids_total_kg.toFixed(1)} kg`    : '—');
    _afficherInfo(m, '#dtole-chantier',     t.chantier_origine     ? (_labelChantier(t.chantier_origine)     || t.chantier_origine)     : '—');
    _afficherInfo(m, '#dtole-chantier-aff', t.chantier_affectation ? (_labelChantier(t.chantier_affectation) || t.chantier_affectation) : '—');
    _afficherInfo(m, '#dtole-lieu',         t.lieu_stockage  || '—');
    _afficherInfo(m, '#dtole-ref',          t.ref_commande   || '—');
    _afficherInfo(m, '#dtole-date',         _fmtDateHeure(t.date_ajout));
    _afficherInfo(m, '#dtole-commentaire',  t.commentaire    || '—');

    // Boutons
    const canModif = Auth.hasRight('can_edit');
    const btnModif = m.querySelector('#dtole-btn-modifier');
    if (btnModif) {
      btnModif.style.display = (!opts.readOnly && canModif) ? '' : 'none';
      btnModif.onclick = () => { _fermerModale('m-detail-tole'); ouvrirModification(id); };
    }
    const btnSortie = m.querySelector('#dtole-btn-sortie');
    if (btnSortie) {
      const canSortie = !opts.readOnly && canModif && (t.quantite ?? 0) > 0;
      btnSortie.style.display = canSortie ? '' : 'none';
      btnSortie.onclick = () => { _fermerModale('m-detail-tole'); _ouvrirSortieTole(id); };
    }

    // Nouvel ajout en attente OU demande d'attribution en cours : Valider / Refuser (admin)
    const ajoutEnAttenteT = t.statut === 'en_attente';
    const idAValiderT = ajoutEnAttenteT ? t.id : demandeEnCoursT?.id;
    const adminT = Auth.hasRight('can_validate');
    const btnValiderT = m.querySelector('#dtole-btn-valider');
    if (btnValiderT) {
      btnValiderT.style.display = (!opts.readOnly && adminT && idAValiderT) ? '' : 'none';
      btnValiderT.onclick = () => { _fermerModale('m-detail-tole'); validerElement(idAValiderT); };
    }
    const btnRefuserT = m.querySelector('#dtole-btn-refuser');
    if (btnRefuserT) {
      btnRefuserT.style.display = (!opts.readOnly && adminT && idAValiderT) ? '' : 'none';
      btnRefuserT.onclick = () => { _fermerModale('m-detail-tole'); refuserElement(idAValiderT); };
    }

    // Champs conditionnels en mode lecture seule (depuis bilan)
    if (opts.readOnly) {
      if (t.statut === 'archivee') {
        const lieuEl = m.querySelector('#dtole-lieu');
        if (lieuEl) lieuEl.closest('.fiche-info-item').style.display = 'none';
        const chAffEl = m.querySelector('#dtole-chantier-aff');
        if (chAffEl) chAffEl.closest('.fiche-info-item').style.display = 'none';
      }
    }

    // Ouvre la modale et charge l'historique en bas
    _ficheTel(m, t, opts);
    const zoneHist = m.querySelector('#dtole-historique');
    if (zoneHist) zoneHist.innerHTML = '<div style="padding:10px 0;text-align:center;color:#aaa;font-style:italic;font-size:12px">Chargement de l\'historique…</div>';
    _ouvrirModale('m-detail-tole');
    if (zoneHist) {
      try {
        const racineId = _trouverRacineTole(id);
        const racine   = _parId(racineId);
        const arbre    = _construireArbreTole(racineId);
        const lignes   = await window.SB.lireHistoriqueParBarre(id);
        zoneHist.innerHTML = _htmlFamilleTole(racine || { id: racineId }, arbre, id)
                           + _htmlSectionJournalTole(id, lignes);
      } catch {
        zoneHist.innerHTML = '<div style="padding:10px 0;text-align:center;color:var(--rouge);font-size:12px">Impossible de charger l\'historique.</div>';
      }
    }
  }


  async function ouvrirDetailProfil(id, opts = {}) {
    _selection = _parId(id);
    if (!_selection) return;
    const m = document.getElementById('m-detail-profil');
    if (!m) return;
    const b = _selection;

    // Reset all fiche-info-item visibility
    m.querySelectorAll('.fiche-info-item').forEach(el => el.style.display = '');
    // Reset display from edit/utiliser modes
    ['#dprofil-dispo', '.fiche-infos', '#dprofil-historique'].forEach(sel => {
      const el = m.querySelector(sel); if (el) el.style.display = '';
    });
    const ubZone = m.querySelector('#dprofil-utiliser-zone');
    if (ubZone) ubZone.style.display = 'none';

    const titre = m.querySelector('.modale-titre');
    if (titre) titre.textContent = `Fiche profilé — ${b.id}`;

    const zoneDispo = m.querySelector('#dprofil-dispo');
    if (zoneDispo) zoneDispo.innerHTML = _badgeDispo(b);

    // Détail de la demande d'attribution en cours, s'il y en a une
    const demZone = m.querySelector('#dprofil-demande-info');
    const demandeEnCours = _demandes.find(d => d.id_barre === b.id);
    if (demZone) {
      demZone.style.display = demandeEnCours ? '' : 'none';
      if (demandeEnCours) {
        _afficherInfo(m, '#dprofil-dem-demandeur',   demandeEnCours.demandeur || '—');
        _afficherInfo(m, '#dprofil-dem-destination', _labelChantier(demandeEnCours.chantier_demande) || demandeEnCours.chantier_demande || '—');
        _afficherInfo(m, '#dprofil-dem-date',        _fmtDateHeure(demandeEnCours.date_demande));
        _afficherInfo(m, '#dprofil-dem-commentaire', demandeEnCours.commentaire || '—');
      }
    }

    const typeEl = m.querySelector('#dprofil-type');
    if (typeEl) typeEl.textContent = b.section_type || '—';
    _afficherInfo(m, '#dprofil-designation', b.designation || '—');
    _afficherInfo(m, '#dprofil-longueur',    b.longueur_m != null ? `${parseFloat(b.longueur_m).toFixed(2)} m` : '—');
    const poids = _poidsEffectifProfil(b);
    _afficherInfo(m, '#dprofil-poids',       poids > 0 ? `${poids.toFixed(1)} kg` : '—');
    const classeEl = m.querySelector('#dprofil-classe');
    if (classeEl) classeEl.innerHTML = b.classe_acier ? `<span class="badge-classe-acier">${_e(b.classe_acier)}</span>` : '—';
    _afficherInfo(m, '#dprofil-chantier-aff',  b.chantier_affectation ? (_labelChantier(b.chantier_affectation) || b.chantier_affectation) : '—');
    _afficherInfo(m, '#dprofil-chantier-orig', b.chantier_origine     ? (_labelChantier(b.chantier_origine)     || b.chantier_origine)     : '—');
    _afficherInfo(m, '#dprofil-lieu',          b.lieu_stockage  || '—');
    _afficherInfo(m, '#dprofil-ref',           b.ref_commande   || '—');
    _afficherInfo(m, '#dprofil-fournisseur',   b.fournisseur    || '—');
    _afficherInfo(m, '#dprofil-ajoute-par',    b.ajoute_par     || '—');
    _afficherInfo(m, '#dprofil-date',          _fmtDateHeure(b.date_ajout));
    _afficherInfo(m, '#dprofil-commentaire',   b.commentaire    || '—');

    // Schéma collapsible
    const btnToggle = m.querySelector('#dprofil-toggle-schema');
    const zoneSchema = m.querySelector('#dprofil-schema');
    const svgZone   = m.querySelector('#dprofil-svg-zone');
    const dimsZone  = m.querySelector('#dprofil-dims-zone');
    if (btnToggle && zoneSchema) {
      const sec = _getDims(b.section_type, b.designation);
      if (sec || b.section_type) {
        btnToggle.style.display = '';
        // Reset to collapsed state on each open
        zoneSchema.style.display = 'none';
        btnToggle.textContent = '▶ Voir schéma et caractéristiques';
        if (svgZone) { svgZone.dataset.loaded = ''; svgZone.innerHTML = ''; }
        if (dimsZone) dimsZone.innerHTML = '';
        btnToggle.onclick = () => {
          const open = zoneSchema.style.display !== 'none';
          zoneSchema.style.display = open ? 'none' : 'flex';
          btnToggle.textContent = open ? '▶ Voir schéma et caractéristiques' : '▼ Masquer schéma et caractéristiques';
          if (!open && svgZone && !svgZone.dataset.loaded) {
            const PHOTOS = {
              'IPE':'../assets/profils/IPE.png','IPE A':'../assets/profils/IPEA.png',
              'IPE AA':'../assets/profils/IPEAA.png','IPE O':'../assets/profils/IPEO.png',
              'IPN':'../assets/profils/IPN.png','HEA':'../assets/profils/HEA.png',
              'HEA A':'../assets/profils/HEAA.png','HEB':'../assets/profils/HEB.png',
              'HEM':'../assets/profils/HEM.png','UPN':'../assets/profils/UPN.png',
              'UPE':'../assets/profils/UPE.png','L égale':'../assets/profils/Le.png',
              'L inégale':'../assets/profils/Li.png','Plat':'../assets/profils/Plat.png',
              'SHS':'../assets/profils/SHS chaud.png','SHS chaud':'../assets/profils/SHS chaud.png',
              'SHS froid':'../assets/profils/SHS froid.png','RHS':'../assets/profils/RHS chaud.png',
              'RHS chaud':'../assets/profils/RHS chaud.png','RHS froid':'../assets/profils/RHS froid.png',
              'CHS':'../assets/profils/CHS chaud.png','CHS chaud':'../assets/profils/CHS chaud.png',
              'CHS froid':'../assets/profils/CHS froid.png',
            };
            const imgKey = sec?.fabrication ? `${b.section_type} ${sec.fabrication}` : b.section_type;
            const imgSrc = PHOTOS[imgKey] || PHOTOS[b.section_type] || null;
            const showSvg = () => { svgZone.innerHTML = profilSvgCote(sec || { serie: b.section_type }, 190, 190); };
            if (imgSrc) {
              svgZone.innerHTML = `<img alt="${_e(b.section_type)}" style="max-width:100%;max-height:190px;object-fit:contain;display:block;margin:0 auto;cursor:zoom-in;" onclick="profilZoomImage(this)">`;
              const img = svgZone.querySelector('img');
              if (img) { img.onerror = showSvg; img.src = imgSrc; }
            } else { showSvg(); }
            if (dimsZone) dimsZone.innerHTML = sec ? profilDimsTableau(sec) : '<div style="color:#aaa;font-size:12px">Dimensions non disponibles</div>';
            svgZone.dataset.loaded = '1';
          }
        };
      } else {
        btnToggle.style.display = 'none';
        zoneSchema.style.display = 'none';
      }
    }

    const canModif = Auth.hasRight('can_edit');
    const btnModif = m.querySelector('#dprofil-btn-modifier');
    if (btnModif) {
      btnModif.style.display = (!opts.readOnly && canModif) ? '' : 'none';
      btnModif.onclick = () => _entrerEditionFicheProfil(id, m);
    }
    const btnUtiliser = m.querySelector('#dprofil-btn-utiliser');
    if (btnUtiliser) {
      const canUtiliser = !opts.readOnly && canModif && b.statut === 'valide' && (b.longueur_m || 0) > 0;
      btnUtiliser.style.display = canUtiliser ? '' : 'none';
      btnUtiliser.onclick = () => _entrerModeUtiliserFicheProfil(id, m);
    }
    // Nouvel ajout en attente OU demande d'attribution en cours : Valider / Refuser (admin)
    const demandeActif  = _demandes.find(d => d.id_barre === b.id);
    const ajoutEnAttente = b.statut === 'en_attente';
    const idAValider = ajoutEnAttente ? b.id : demandeActif?.id;
    const admin = Auth.hasRight('can_validate');
    const btnValider = m.querySelector('#dprofil-btn-valider');
    if (btnValider) {
      btnValider.style.display = (!opts.readOnly && admin && idAValider) ? '' : 'none';
      btnValider.onclick = () => { _fermerModale('m-detail-profil'); validerElement(idAValider); };
    }
    const btnRefuser = m.querySelector('#dprofil-btn-refuser');
    if (btnRefuser) {
      btnRefuser.style.display = (!opts.readOnly && admin && idAValider) ? '' : 'none';
      btnRefuser.onclick = () => { _fermerModale('m-detail-profil'); refuserElement(idAValider); };
    }
    const btnDemander = m.querySelector('#dprofil-btn-demander');
    if (btnDemander) {
      const sessionDp = Auth.getSession();
      const canDemander = !opts.readOnly && !canModif && b.statut !== 'en_attente' && !demandeActif
        && sessionDp && !sessionDp.anonyme;
      btnDemander.style.display = canDemander ? '' : 'none';
      btnDemander.disabled = b.disponibilite !== 'disponible';
      btnDemander.onclick = () => { _fermerModale('m-detail-profil'); ouvrirDemande(id); };
    }
    // Boutons mode édition (toujours cachés à l'ouverture)
    ['dprofil-btn-annuler', 'dprofil-btn-enregistrer'].forEach(bid => {
      const el = m.querySelector('#' + bid);
      if (el) el.style.display = 'none';
    });

    // Champs conditionnels en mode lecture seule (depuis bilan)
    if (opts.readOnly) {
      if (b.statut === 'archivee') {
        const lieuEl = m.querySelector('#dprofil-lieu');
        if (lieuEl) lieuEl.closest('.fiche-info-item').style.display = 'none';
        const chAffEl = m.querySelector('#dprofil-chantier-aff');
        if (chAffEl) chAffEl.closest('.fiche-info-item').style.display = 'none';
      }
    }

    _ficheTel(m, b, opts);
    const zoneHist = m.querySelector('#dprofil-historique');
    if (zoneHist) zoneHist.innerHTML = '<div style="padding:10px 0;text-align:center;color:#aaa;font-style:italic;font-size:12px">Chargement de l\'historique…</div>';
    _ouvrirModale('m-detail-profil');
    if (zoneHist) {
      try {
        const racineId = _trouverRacineTole(id);
        const racine   = _parId(racineId);
        const arbre    = _construireArbreTole(racineId);
        const lignes   = await window.SB.lireHistoriqueParBarre(id);
        zoneHist.innerHTML =
          _htmlFamilleBarre(racine || { id: racineId }, arbre, id) +
          `<div class="tole-journal-section">
            <div class="tole-journal-titre">Journal des opérations — ${_e(id)}</div>
            ${_htmlTableauHistorique(lignes)}
          </div>`;
      } catch {
        zoneHist.innerHTML = '<div style="padding:10px 0;text-align:center;color:var(--rouge);font-size:12px">Impossible de charger l\'historique.</div>';
      }
    }
  }

  /* ──────────────────────────────────────────────────────────────
     ÉDITION INLINE FICHE PROFILÉ
     ────────────────────────────────────────────────────────────── */

  function _entrerEditionFicheProfil(id, m) {
    const b = _parId(id);
    if (!b) return;

    m.classList.remove('fiche-courte');
    m.classList.add('fiche-saisie');

    // Passer les boutons en mode édition
    ['dprofil-btn-fermer', 'dprofil-btn-modifier', 'dprofil-btn-utiliser', 'dprofil-btn-demander']
      .forEach(bid => { const el = m.querySelector('#' + bid); if (el) el.style.display = 'none'; });
    const btnEnreg = m.querySelector('#dprofil-btn-enregistrer');
    const btnAnn   = m.querySelector('#dprofil-btn-annuler');
    if (btnEnreg) { btnEnreg.style.display = ''; btnEnreg.onclick = () => _enregistrerEditionFicheProfil(id, m); }
    if (btnAnn)   { btnAnn.style.display   = ''; btnAnn.onclick   = () => ouvrirDetailProfil(id); }

    const styleCtrl = 'width:100%;padding:4px 6px;border:1px solid #bbb;border-radius:3px;font-size:13px;box-sizing:border-box';

    // Longueur → input number
    const longEl = m.querySelector('#dprofil-longueur');
    if (longEl) longEl.innerHTML = `<input type="number" min="0" step="0.01" value="${b.longueur_m ?? ''}" style="${styleCtrl}">`;

    // Lieu stockage → sélecteurs cascade
    const lieuEl = m.querySelector('#dprofil-lieu');
    if (lieuEl) {
      lieuEl.innerHTML = '';
      const wrap = document.createElement('div');
      wrap.className = 'lieu-cascade';
      lieuEl.appendChild(wrap);
      _monterSelecteurLieu(wrap, b.lieu_stockage || '');
      m._editLieuWrap = wrap;
    }

    // Chantier affecté → select
    const chAffEl = m.querySelector('#dprofil-chantier-aff');
    if (chAffEl) {
      const sel = document.createElement('select');
      sel.style.cssText = styleCtrl;
      chAffEl.innerHTML = '';
      chAffEl.appendChild(sel);
      _peuplerSelectAffectation(sel, b.chantier_affectation || '');
    }

    // Commentaire → textarea
    const commEl = m.querySelector('#dprofil-commentaire');
    if (commEl) commEl.innerHTML = `<textarea style="${styleCtrl};resize:vertical;min-height:52px;font-family:inherit">${_e(b.commentaire || '')}</textarea>`;

    // Type / Désignation → selects en cascade
    const typeEl  = m.querySelector('#dprofil-type');
    const desigEl = m.querySelector('#dprofil-designation');
    if (typeEl && desigEl) {
      const selType  = document.createElement('select');
      const selDesig = document.createElement('select');
      selType.style.cssText  = styleCtrl;
      selDesig.style.cssText = styleCtrl;
      typeEl.innerHTML = ''; typeEl.appendChild(selType);
      desigEl.innerHTML = ''; desigEl.appendChild(selDesig);
      _remplirSelectType(selType);
      selType.value = b.section_type || '';
      _remplirDesignationSelect(selType, selDesig, b.designation || '');
      selType.addEventListener('change', () => _remplirDesignationSelect(selType, selDesig));
    }

    // Classe d'acier → select
    const classeEl = m.querySelector('#dprofil-classe');
    if (classeEl) {
      const sel = document.createElement('select');
      sel.style.cssText = styleCtrl;
      ['', 'S235', 'S275', 'S355', 'S420', 'S460', 'S690'].forEach(v => {
        const o = document.createElement('option');
        o.value = v; o.textContent = v || '— Classe —';
        if (v === (b.classe_acier || '')) o.selected = true;
        sel.appendChild(o);
      });
      classeEl.innerHTML = '';
      classeEl.appendChild(sel);
    }

    // Chantier d'origine → picker (select + Nouveau)
    const origEl = m.querySelector('#dprofil-chantier-orig');
    if (origEl) {
      origEl.innerHTML = '';
      _monterPickerChantier(origEl, 'dprofil-origine-sel', b.chantier_origine || '');
    }

    // Fournisseur → select
    const fournEl = m.querySelector('#dprofil-fournisseur');
    if (fournEl) {
      const sel = document.createElement('select');
      sel.style.cssText = styleCtrl;
      const fopts = `<option value="">— Fournisseur —</option>` +
        [..._fournisseurs].sort((a, b2) => (a.nom || '').localeCompare(b2.nom || '', 'fr', { sensitivity: 'base' }))
          .map(f => `<option value="${_e(f.nom)}"${f.nom === b.fournisseur ? ' selected' : ''}>${_e(f.nom)}</option>`).join('');
      sel.innerHTML = fopts;
      fournEl.innerHTML = '';
      fournEl.appendChild(sel);
    }

    // Réf. commande → input texte
    const refEl = m.querySelector('#dprofil-ref');
    if (refEl) refEl.innerHTML = `<input type="text" value="${_e(b.ref_commande || '')}" style="${styleCtrl}">`;
  }

  async function _enregistrerEditionFicheProfil(id, m) {
    const original = _parId(id);
    if (!original) return;

    const longueur    = parseFloat(m.querySelector('#dprofil-longueur input')?.value);
    const lieu        = _lireLieu(m._editLieuWrap);
    const chAff       = (m.querySelector('#dprofil-chantier-aff select')?.value || '').trim() || null;
    const commentaire = (m.querySelector('#dprofil-commentaire textarea')?.value || '').trim();
    const dispo       = chAff ? 'affecte' : 'disponible';

    const corrType    = m.querySelector('#dprofil-type select')?.value?.trim() || original.section_type;
    const corrDesig   = m.querySelector('#dprofil-designation select')?.value?.trim() || original.designation;
    const corrClasse  = m.querySelector('#dprofil-classe select')?.value?.trim() || null;
    const corrOrigine = m.querySelector('#dprofil-chantier-orig select')?.value?.trim() || null;
    const corrFourn   = m.querySelector('#dprofil-fournisseur select')?.value?.trim() || null;
    const corrRef     = m.querySelector('#dprofil-ref input')?.value?.trim() || null;

    if (isNaN(longueur) || longueur < 0) {
      const inp = m.querySelector('#dprofil-longueur input');
      if (inp) { inp.style.outline = '2px solid var(--rouge)'; inp.focus(); }
      return;
    }

    const session    = Auth.getSession();
    const sectionChangee = corrType !== original.section_type || corrDesig !== original.designation;
    const dims       = sectionChangee ? _getDims(corrType, corrDesig) : null;
    const poidsml    = sectionChangee ? (dims?.pml || 0) : (original.poids_ml || 0);
    const poidsBarre = poidsml > 0 ? Math.round(longueur * poidsml * 10) / 10 : original.poids_barre_kg;
    const estArch    = longueur === 0;
    const longAvant  = original.longueur_m;
    const op         = session?.identifiant || null;

    const modif = {
      ...original,
      section_type: corrType, designation: corrDesig, classe_acier: corrClasse,
      chantier_origine: corrOrigine, fournisseur: corrFourn, ref_commande: corrRef,
      poids_ml: poidsml || original.poids_ml,
      longueur_m: longueur, poids_barre_kg: poidsBarre,
      lieu_stockage: lieu, disponibilite: dispo, chantier_affectation: chAff,
      commentaire,
      statut: estArch ? 'archivee' : 'valide',
      valide_par: op, date_validation: _dateAujourdhui(),
      date_modif: _dateAujourdhui(), modifie_par: op || 'inconnu',
    };

    await _persisterElement(modif);

    const detailsFiche = _diffChamps([
      ['Lieu',             original.lieu_stockage, lieu],
      ['Chantier affect.', _labelChantier(original.chantier_affectation) || original.chantier_affectation, _labelChantier(chAff) || chAff],
      ['Disponibilité',    original.disponibilite === 'affecte' ? 'Affecté' : 'Disponible', dispo === 'affecte' ? 'Affecté' : 'Disponible'],
      ['Type',             original.section_type, corrType],
      ['Désignation',      original.designation,  corrDesig],
      ['Classe',           original.classe_acier, corrClasse],
      ['Chantier origine', _labelChantier(original.chantier_origine) || original.chantier_origine, _labelChantier(corrOrigine) || corrOrigine],
      ['Fournisseur',      original.fournisseur,  corrFourn],
      ['Réf. commande',    original.ref_commande, corrRef],
    ]);

    if (estArch) {
      await _enregistrerHistorique(id, 'ARCHIVAGE', longAvant, 0,
        chAff || original.chantier_origine || null, op, null, commentaire || null, lieu || null, detailsFiche || null);
    } else if (longueur !== longAvant) {
      await _enregistrerHistorique(id, longueur < longAvant ? 'RETOUR' : 'MODIFICATION', longAvant, longueur,
        chAff || original.chantier_affectation || null, op, null, commentaire || null, lieu || null, detailsFiche || null);
    } else if (dispo === 'affecte' && original.disponibilite !== 'affecte') {
      await _enregistrerHistorique(id, 'AFFECTATION', longAvant, longueur,
        chAff, op, null, commentaire || null, lieu || null, detailsFiche || null);
    } else if (dispo === 'disponible' && original.disponibilite === 'affecte') {
      await _enregistrerHistorique(id, 'RETOUR', longAvant, longueur,
        original.chantier_affectation, op, null, commentaire || null, lieu || null, detailsFiche || null);
    } else if (detailsFiche || commentaire !== (original.commentaire || '')) {
      await _enregistrerHistorique(id, 'MODIFICATION', longAvant, longueur,
        chAff || original.chantier_affectation || null, op, null,
        commentaire || null, lieu || null, detailsFiche || null);
    }

    _peuplerFiltres();
    _filtrer();
    _majBanniereRecents();
    _notif(estArch ? 'Barre archivée' : 'Modification enregistrée', 'succes');
    ouvrirDetailProfil(id); // Repasse en mode affichage
  }


  /* ──────────────────────────────────────────────────────────────
     UTILISER BARRE DEPUIS LA FICHE PROFILÉ (inline)
     ────────────────────────────────────────────────────────────── */

  function _entrerModeUtiliserFicheProfil(id, m) {
    const b = _parId(id);
    if (!b) return;

    m.classList.add('fiche-saisie');
    // Masquer le contenu fiche, afficher la zone utiliser
    ['.fiche-infos', '#dprofil-dispo', '#dprofil-toggle-schema', '#dprofil-schema', '#dprofil-historique']
      .forEach(sel => { const el = m.querySelector(sel); if (el) el.style.display = 'none'; });
    const ubZone = m.querySelector('#dprofil-utiliser-zone');
    if (ubZone) ubZone.style.display = '';

    // Boutons
    ['dprofil-btn-fermer', 'dprofil-btn-modifier', 'dprofil-btn-utiliser',
      'dprofil-btn-demander', 'dprofil-btn-enregistrer']
      .forEach(bid => { const el = m.querySelector('#' + bid); if (el) el.style.display = 'none'; });
    const btnAnn = m.querySelector('#dprofil-btn-annuler');
    const btnVal = m.querySelector('#dprofil-btn-valider');
    if (btnAnn) { btnAnn.style.display = ''; btnAnn.onclick = () => ouvrirDetailProfil(id); }
    if (btnVal) { btnVal.style.display = ''; btnVal.onclick = () => _confirmerUtiliserFicheProfil(id, m); }

    // Titre
    const titre = m.querySelector('.modale-titre');
    if (titre) titre.textContent = `Sortir — ${b.section_type} ${b.designation}`;

    // Chips info
    const infoEl = m.querySelector('#dprofil-ub-info');
    if (infoEl) {
      const chips = [
        `<span class="mod-meta-chip"><strong>Longueur :</strong>&nbsp;${b.longueur_m.toFixed(2)} m</span>`,
        b.lieu_stockage ? `<span class="mod-meta-chip"><strong>Lieu :</strong>&nbsp;${_e(b.lieu_stockage)}</span>` : '',
        `<span class="mod-meta-chip"><strong>Statut :</strong>&nbsp;${b.disponibilite === 'disponible' ? 'Disponible' : 'Affectée'}</span>`,
        b.disponibilite === 'affecte' && b.chantier_affectation
          ? `<span class="mod-meta-chip"><strong>Chantier :</strong>&nbsp;${_e(_labelChantier(b.chantier_affectation))}</span>` : '',
      ];
      infoEl.innerHTML = chips.filter(Boolean).join('');
    }

    // Reset radio + input
    const radUtilisee = m.querySelector('input[name="dprofil-ub-mode"][value="utilisee"]');
    if (radUtilisee) radUtilisee.checked = true;
    const inpLong = m.querySelector('#dprofil-ub-longueur');
    if (inpLong) {
      inpLong.value = '';
      inpLong.oninput = () => _majPreviewUtiliserFiche(id, m);
    }
    m.querySelectorAll('input[name="dprofil-ub-mode"]').forEach(r => {
      r.onchange = () => _majPreviewUtiliserFiche(id, m);
    });

    // Preview initial
    const previewEl = m.querySelector('#dprofil-ub-preview');
    if (previewEl) {
      previewEl.textContent = `Barre actuelle : ${b.longueur_m.toFixed(2)} m — saisissez une longueur`;
      previewEl.style.color = '#555';
    }

    // Zone chantier ou chute
    const zoneChantier = m.querySelector('#dprofil-ub-zone-chantier');
    const zoneChute    = m.querySelector('#dprofil-ub-zone-chute');
    if (b.disponibilite === 'disponible') {
      if (zoneChantier) zoneChantier.style.display = '';
      if (zoneChute)    zoneChute.style.display    = 'none';
      _monterPickerChantier('dprofil-ub-chantier-picker', 'dprofil-ub-chantier');
    } else {
      if (zoneChantier) zoneChantier.style.display = 'none';
      if (zoneChute)    zoneChute.style.display    = '';
      const nomEl = m.querySelector('#dprofil-ub-chantier-nom');
      if (nomEl) nomEl.textContent = _labelChantier(b.chantier_affectation) || b.chantier_affectation || '';
      const radChantier = m.querySelector('input[name="dprofil-ub-chute"][value="chantier"]');
      if (radChantier) radChantier.checked = true;
    }
  }

  function _majPreviewUtiliserFiche(id, m) {
    const barre = _parId(id);
    const previewEl = m.querySelector('#dprofil-ub-preview');
    if (!barre || !previewEl) return;
    const mode = m.querySelector('input[name="dprofil-ub-mode"]:checked')?.value || 'utilisee';
    const raw  = m.querySelector('#dprofil-ub-longueur')?.value;
    const val  = parseFloat(raw);
    if (!raw || isNaN(val)) {
      previewEl.textContent = `Barre actuelle : ${barre.longueur_m.toFixed(2)} m — saisissez une longueur`;
      previewEl.style.color = '#555';
      return;
    }
    const utilisee = mode === 'utilisee' ? val : barre.longueur_m - val;
    const restante = barre.longueur_m - utilisee;
    if (utilisee <= 0 || restante < 0) {
      previewEl.textContent = `⚠ Valeur invalide (max ${barre.longueur_m.toFixed(2)} m, min > 0 utilisé)`;
      previewEl.style.color = 'var(--rouge)';
    } else if (restante === 0) {
      previewEl.textContent = `Utilisé : ${utilisee.toFixed(2)} m → Reste : 0 m (barre archivée)`;
      previewEl.style.color = '#555';
    } else {
      previewEl.textContent = `Utilisé : ${utilisee.toFixed(2)} m → Reste : ${restante.toFixed(2)} m`;
      previewEl.style.color = '#555';
    }
  }

  async function _confirmerUtiliserFicheProfil(id, m) {
    const barre = _parId(id);
    if (!barre) return;
    const mode = m.querySelector('input[name="dprofil-ub-mode"]:checked')?.value || 'utilisee';
    const val  = parseFloat(m.querySelector('#dprofil-ub-longueur')?.value);
    if (isNaN(val) || val < 0) return _signalerErreur(m, '#dprofil-ub-longueur', 'Longueur invalide');
    const utilisee = mode === 'utilisee' ? val : barre.longueur_m - val;
    const restante = barre.longueur_m - utilisee;
    if (utilisee <= 0) return _signalerErreur(m, '#dprofil-ub-longueur', 'La longueur utilisée doit être > 0');
    if (restante < 0)  return _signalerErreur(m, '#dprofil-ub-longueur', `Longueur max : ${barre.longueur_m} m`);

    let chantier = null, garderAffectation = false;
    if (barre.disponibilite === 'disponible') {
      chantier = m.querySelector('#dprofil-ub-chantier')?.value?.trim();
      if (!chantier) { _notif('Le chantier est requis', 'erreur'); return; }
    } else {
      garderAffectation = (m.querySelector('input[name="dprofil-ub-chute"]:checked')?.value || 'chantier') === 'chantier';
    }

    const estArchivage = Math.abs(restante) < 0.0005;
    await _operationStock('utiliser_barre', {
      p_id: barre.id, p_utilisee: utilisee, p_chantier: chantier, p_garder_affectation: garderAffectation,
    });

    _fermerModale('m-detail-profil');
    _peuplerFiltres();
    _filtrer();
    _majBanniereRecents();
    _notif(estArchivage ? 'Barre utilisée entièrement — archivée'
      : `${utilisee.toFixed(2)} m utilisés — chute de ${restante.toFixed(2)} m`, 'succes');
  }


  /* ──────────────────────────────────────────────────────────────
     ACTIONS PUBLIQUES
     ────────────────────────────────────────────────────────────── */

  /**
   * Ouvre la modale fiche section directement depuis le stock
   * Remplace la redirection vers bibliotheque.html (Conv. 5 patch)
   * @param {string} type  — ex : 'IPE'
   * @param {string} desig — ex : '200'
   */
  function ouvrirFicheSection(type, desig) {
    const m = document.getElementById('m-fiche-section');
    if (!m) return;

    /* Titre */
    const titre = m.querySelector('.modale-titre');
    if (titre) titre.textContent = `Fiche section — ${type} ${desig}`;

    /* Badge norme + description */
    const badgeNorme = m.querySelector('#fiche-badge-norme');
    const descNorme  = m.querySelector('#fiche-desc-norme');
    const NORMES = {
      'IPE':       { norme: 'EN 10034',    desc: 'Profilé en I à ailes parallèles' },
      'IPE A':     { norme: 'EN 10034',    desc: 'Profilé en I à ailes parallèles — série A' },
      'IPE O':     { norme: 'EN 10034',    desc: 'Profilé en I à ailes parallèles — série O' },
      'IPN':       { norme: 'EN 10024',    desc: 'Profilé en I à ailes inclinées' },
      'HEA':       { norme: 'EN 10034',    desc: 'Profilé en H à larges ailes — série A' },
      'HEB':       { norme: 'EN 10034',    desc: 'Profilé en H à larges ailes — série B' },
      'HEM':       { norme: 'EN 10034',    desc: 'Profilé en H à larges ailes — série M' },
      'UPN':       { norme: 'EN 10279',    desc: 'Profilé en U à ailes inclinées' },
      'UPE':       { norme: 'EN 10279',    desc: 'Profilé en U à ailes parallèles' },
      'Cornière':  { norme: 'EN 10056-1',  desc: 'Cornière à ailes égales ou inégales' },
      'L égale':   { norme: 'EN 10056-1',  desc: 'Cornière à ailes égales' },
      'L inégale': { norme: 'EN 10056-1',  desc: 'Cornière à ailes inégales' },
      'Plat':      { norme: 'EN 10058',    desc: 'Plat laminé à chaud' },
      'SHS':       { norme: 'EN 10210 / EN 10219', desc: 'Tube carré à section creuse' },
      'RHS':       { norme: 'EN 10210 / EN 10219', desc: 'Tube rectangulaire à section creuse' },
      'CHS':       { norme: 'EN 10210 / EN 10219', desc: 'Tube circulaire à section creuse' },
    };
    const info = NORMES[type] || { norme: 'Section normalisée', desc: '' };
    if (badgeNorme) badgeNorme.textContent = info.norme;
    if (descNorme)  descNorme.textContent  = info.desc;

    /* Image PNG ou SVG coté + dimensions */
    const sec = _getDims(type, desig);
    const svgZone = m.querySelector('.detail-svg-zone');
    if (svgZone) {
      const PHOTOS = {
        'IPE':       '../assets/profils/IPE.png',
        'IPE A':     '../assets/profils/IPEA.png',
        'IPE AA':    '../assets/profils/IPEAA.png',
        'IPE O':     '../assets/profils/IPEO.png',
        'IPN':       '../assets/profils/IPN.png',
        'HEA':       '../assets/profils/HEA.png',
        'HEA A':     '../assets/profils/HEAA.png',
        'HEB':       '../assets/profils/HEB.png',
        'HEM':       '../assets/profils/HEM.png',
        'UPN':       '../assets/profils/UPN.png',
        'UPE':       '../assets/profils/UPE.png',
        'L égale':   '../assets/profils/Le.png',
        'L inégale': '../assets/profils/Li.png',
        'Plat':      '../assets/profils/Plat.png',
        'SHS':       '../assets/profils/SHS chaud.png',
        'SHS chaud': '../assets/profils/SHS chaud.png',
        'SHS froid': '../assets/profils/SHS froid.png',
        'RHS':       '../assets/profils/RHS chaud.png',
        'RHS chaud': '../assets/profils/RHS chaud.png',
        'RHS froid': '../assets/profils/RHS froid.png',
        'CHS':       '../assets/profils/CHS chaud.png',
        'CHS chaud': '../assets/profils/CHS chaud.png',
        'CHS froid': '../assets/profils/CHS froid.png',
      };
      const fab    = sec?.fabrication;
      const imgKey = fab ? `${type} ${fab}` : type;
      const imgSrc = PHOTOS[imgKey] || PHOTOS[type] || null;

      const showSvg = () => {
        svgZone.innerHTML = profilSvgCote(sec || { serie: type }, 190, 190);
      };

      if (imgSrc) {
        // Pattern identique à mfImageHtml() dans la bibliothèque
        svgZone.innerHTML = `<img alt="${type}" data-zoom="0"
          style="max-width:100%;max-height:220px;object-fit:contain;display:block;margin:0 auto;cursor:zoom-in;transition:max-height .2s;"
          onclick="profilZoomImage(this)">`;
        const imgEl = svgZone.querySelector('img');
        if (imgEl) {
          imgEl.onerror = showSvg;
          imgEl.src     = imgSrc;
        }
      } else {
        showSvg();
      }
    }

    const dimsZone = m.querySelector('.detail-dims-zone');
    if (dimsZone) {
      dimsZone.innerHTML = sec
        ? profilDimsTableau(sec)
        : '<div style="color:#aaa;font-size:12px">Dimensions non disponibles</div>';
    }

    /* Inventaire rapide depuis le stock courant */
    const stockInfo = m.querySelector('#fiche-stock-info');
    if (stockInfo && _data) {
      const barres = _data.barres.filter(b =>
        b.categorie === 'profil' &&
        b.section_type === type &&
        b.designation === desig &&
        b.statut === 'valide'
      );
      const nbDispo = barres.filter(b => b.disponibilite === 'disponible').length;
      const nbAff   = barres.length - nbDispo;
      stockInfo.innerHTML = barres.length > 0
        ? `<strong>En stock :</strong> ${nbDispo} barre${nbDispo > 1 ? 's' : ''} disponible${nbDispo > 1 ? 's' : ''} · ${nbAff} affectée${nbAff > 1 ? 's' : ''}`
        : `<strong>En stock :</strong> aucune barre de ce type actuellement`;
    }

    m.classList.add('open');
  }

  /* ──────────────────────────────────────────────────────────────
     VALIDATION ADMIN — Conv. 6
     ────────────────────────────────────────────────────────────── */

  /**
   * Ouvre la modale de validation appropriée selon le type d'élément
   * Distingue : ajout/modif stock (BAR/TOL) vs demande d'attribution (DEM)
   * @param {string} id — identifiant BAR-XXXX, TOL-XXXX ou DEM-XXXX
   */
  async function validerElement(id) {
    if (id.startsWith('DEM-')) {
      // Validation d'une demande d'attribution
      _selection = _demandes.find(d => d.id === id) || null;
      if (!_selection) {
        // fallback localStorage
        _selection = _demandesToutes.find(d => d.id === id) || null;
      }
      if (!_selection) return _notif('Demande introuvable', 'erreur');
      _remplirValidationDemande(_selection);
      _ouvrirModale('m-valider-demande');
    } else {
      // Validation d'un ajout ou d'une modification de stock
      _selection = _parId(id);
      if (!_selection) return _notif('Élément introuvable', 'erreur');
      _remplirValidationStock(_selection);
      _ouvrirModale('m-valider-stock');
    }
  }

  /**
   * Ouvre la modale de confirmation de refus
   * @param {string} id — identifiant BAR-XXXX, TOL-XXXX ou DEM-XXXX
   */
  async function refuserElement(id) {
    if (id.startsWith('DEM-')) {
      _selection = _demandes.find(d => d.id === id) || null;
      if (!_selection) _selection = _demandesToutes.find(d => d.id === id) || null;
    } else {
      _selection = _parId(id);
    }
    if (!_selection) return _notif('Élément introuvable', 'erreur');
    _remplirConfirmationRefus(_selection);
    _ouvrirModale('m-confirmation');
  }

  /**
   * Remplit la modale m-valider-stock avec les données de l'élément sélectionné
   * @param {Object} el — barre ou tôle en statut en_attente
   */
  function _remplirValidationStock(el) {
    const m = document.getElementById('m-valider-stock');
    if (!m) return;

    // Titre dynamique selon catégorie
    const titre = m.querySelector('.modale-titre');
    if (titre) titre.textContent = el.categorie === 'profil'
      ? `Valider l'ajout — ${el.section_type} ${el.designation}`
      : `Valider l'ajout — Tôle ${el.epaisseur_mm} mm`;

    // Stocker l'id pour la confirmation
    m.dataset.idEnCours = el.id;

    // Remplir le récapitulatif
    const recap = m.querySelector('#vstock-recap');
    if (!recap) return;

    const session = el.ajoute_par || '—';
    const date    = el.date_ajout || el.date_modif || '—';
    const typeOp  = el.date_modif ? 'Modification' : 'Ajout';

    if (el.categorie === 'profil') {
      const poidsP = _poidsEffectifProfil(el);
      const poids = poidsP > 0 ? `${poidsP.toFixed(1)} kg` : '—';
      recap.innerHTML = `
        <div class="dim-row"><span class="dim-label">Opération</span><span class="dim-val">${typeOp}</span></div>
        <div class="dim-row"><span class="dim-label">Référence</span><span class="dim-val">${_e(el.id)}</span></div>
        <div class="dim-row"><span class="dim-label">Section</span><span class="dim-val">${_e(el.section_type)} ${_e(el.designation)}</span></div>
        <div class="dim-row"><span class="dim-label">Longueur</span><span class="dim-val">${el.longueur_m.toFixed(2)} m</span></div>
        <div class="dim-row"><span class="dim-label">Poids barre</span><span class="dim-val">${poids}</span></div>
        <div class="dim-row"><span class="dim-label">Chantier origine</span><span class="dim-val">${_e(el.chantier_origine)}</span></div>
        <div class="dim-row"><span class="dim-label">Lieu stockage</span><span class="dim-val">${_e(el.lieu_stockage)}</span></div>
        <div class="dim-row"><span class="dim-label">Disponibilité</span><span class="dim-val">${el.disponibilite === 'disponible' ? 'Disponible' : 'Affecté'}</span></div>
        <div class="dim-row"><span class="dim-label">Soumis par</span><span class="dim-val">${_e(session)}</span></div>
        <div class="dim-row"><span class="dim-label">Date</span><span class="dim-val">${_e(date)}</span></div>
        ${el.commentaire ? `<div class="dim-row"><span class="dim-label">Commentaire</span><span class="dim-val">${_e(el.commentaire)}</span></div>` : ''}`;
    } else {
      recap.innerHTML = `
        <div class="dim-row"><span class="dim-label">Opération</span><span class="dim-val">${typeOp}</span></div>
        <div class="dim-row"><span class="dim-label">Référence</span><span class="dim-val">${_e(el.id)}</span></div>
        <div class="dim-row"><span class="dim-label">Épaisseur</span><span class="dim-val">${el.epaisseur_mm} mm</span></div>
        <div class="dim-row"><span class="dim-label">Dimensions</span><span class="dim-val">${el.largeur_mm} × ${el.longueur_mm} mm</span></div>
        <div class="dim-row"><span class="dim-label">Quantité</span><span class="dim-val">${el.quantite} pièce${el.quantite > 1 ? 's' : ''}</span></div>
        <div class="dim-row"><span class="dim-label">Poids unitaire</span><span class="dim-val">${el.poids_unitaire_kg.toFixed(1)} kg</span></div>
        <div class="dim-row"><span class="dim-label">Chantier origine</span><span class="dim-val">${_e(el.chantier_origine)}</span></div>
        <div class="dim-row"><span class="dim-label">Lieu stockage</span><span class="dim-val">${_e(el.lieu_stockage)}</span></div>
        <div class="dim-row"><span class="dim-label">Soumis par</span><span class="dim-val">${_e(session)}</span></div>
        <div class="dim-row"><span class="dim-label">Date</span><span class="dim-val">${_e(date)}</span></div>`;
    }
  }

  /**
   * Remplit la modale m-valider-demande avec les données de la demande
   * @param {Object} dem — demande d'attribution en statut en_attente
   */
  function _remplirValidationDemande(dem) {
    const m = document.getElementById('m-valider-demande');
    if (!m) return;

    m.dataset.idEnCours = dem.id;

    // Récupérer la barre concernée
    const barre = _parId(dem.id_barre);

    const recap = m.querySelector('#vdem-recap');
    if (!recap) return;

    const descBarre = barre
      ? (barre.categorie === 'profil'
          ? `${barre.section_type} ${barre.designation} — ${barre.longueur_m.toFixed(2)} m — ${barre.lieu_stockage}`
          : `Tôle ${barre.epaisseur_mm} mm — ${barre.largeur_mm}×${barre.longueur_mm} mm — ${barre.lieu_stockage}`)
      : `Référence : ${dem.id_barre} (introuvable dans le stock actuel)`;

    recap.innerHTML = `
      <div class="dim-row"><span class="dim-label">Demande</span><span class="dim-val">${_e(dem.id)}</span></div>
      <div class="dim-row"><span class="dim-label">Demandeur</span><span class="dim-val">${_e(dem.demandeur)}</span></div>
      <div class="dim-row"><span class="dim-label">Chantier demandé</span><span class="dim-val">${_e(dem.chantier_demande)}</span></div>
      <div class="dim-row"><span class="dim-label">Élément concerné</span><span class="dim-val">${_e(descBarre)}</span></div>
      <div class="dim-row"><span class="dim-label">Date de demande</span><span class="dim-val">${_e(_fmtDateHeure(dem.date_demande))}</span></div>
      ${dem.commentaire ? `<div class="dim-row"><span class="dim-label">Commentaire</span><span class="dim-val">${_e(dem.commentaire)}</span></div>` : ''}`;
  }

  /**
   * Remplit la modale m-confirmation pour un refus
   * @param {Object} el — barre, tôle ou demande
   */
  function _remplirConfirmationRefus(el) {
    const m = document.getElementById('m-confirmation');
    if (!m) return;

    m.dataset.idEnCours = el.id;

    // Réinitialiser le textarea motif
    const textarea = m.querySelector('#conf-motif');
    if (textarea) textarea.value = '';

    // Message de confirmation
    const msg = m.querySelector('#conf-message');
    if (!msg) return;

    if (el.id.startsWith('DEM-')) {
      msg.textContent = `Confirmer le refus de la demande ${el.id} (${_e(el.demandeur)} — ${_e(el.chantier_demande)}) ?`;
    } else if (el.categorie === 'profil') {
      msg.textContent = `Confirmer le refus de l'élément ${el.id} (${el.section_type} ${el.designation} — ${el.longueur_m.toFixed(2)} m) ?`;
    } else {
      msg.textContent = `Confirmer le refus de l'élément ${el.id} (Tôle ${el.epaisseur_mm} mm) ?`;
    }
  }

  /**
   * Exécute la validation d'un élément stock (BAR/TOL)
   * Appelée par le bouton Valider de m-valider-stock
   */
  async function _confirmerValidationStock() {
    const m = document.getElementById('m-valider-stock');
    if (!m) return;
    const id = m.dataset.idEnCours;
    if (!id) return;

    const el = _parId(id);
    if (!el) return _notif('Élément introuvable', 'erreur');

    const session = Auth.getSession();

    // Mise à jour du statut
    const valide = {
      ...el,
      statut: 'valide',
      valide_par: session?.identifiant || 'admin',
      date_validation: _dateAujourdhui()
    };

    await _persisterElement(valide);

    // Enregistrer la validation dans l'historique
    if (el.categorie === 'profil') {
      await _enregistrerHistorique(
        el.id, 'VALIDATION',
        null, el.longueur_m,
        el.chantier_origine || null,
        null,
        session?.identifiant || null,
        null,
        el.lieu_stockage || null
      );
    } else if (el.categorie === 'tole') {
      await _enregistrerHistoriqueTole(el.id, 'VALIDATION', null, el.quantite, el.chantier_origine || null, null, session?.identifiant || null, el.lieu_stockage || null);
    }

    _fermerModale('m-valider-stock');
    _filtrer();
    _majAlerteAttente();

    _notif(`${id} validé avec succès`, 'succes');
  }

  /**
   * Exécute la validation d'une demande d'attribution (DEM)
   * Appelée par le bouton Valider de m-valider-demande
   */
  async function _confirmerValidationDemande() {
    const m = document.getElementById('m-valider-demande');
    if (!m) return;
    const idDem = m.dataset.idEnCours;
    if (!idDem) return;

    const dem = _demandes.find(d => d.id === idDem);
    if (!dem) return _notif('Demande introuvable', 'erreur');

    const session = Auth.getSession();
    const demMAJ = {
      ...dem,
      statut: 'valide',
      date_traitement: _dateAujourdhui(),
      traite_par: session?.identifiant || 'admin'
    };

    // Mettre à jour la barre → affectée au chantier demandé
    const barre = _parId(dem.id_barre);
    if (barre) {
      const barreMAJ = {
        ...barre,
        disponibilite: 'affecte',
        chantier_affectation: dem.chantier_demande,
        statut: 'valide',
        date_modif: _dateAujourdhui(),
        modifie_par: session?.identifiant || 'admin'
      };
      await _persisterElement(barreMAJ);

      // Enregistrer l'affectation dans l'historique (profilés uniquement)
      if (barre.categorie === 'profil') {
        await _enregistrerHistorique(
          barre.id, 'AFFECTATION',
          barre.longueur_m, barre.longueur_m,
          dem.chantier_demande,
          dem.demandeur,
          session?.identifiant || null,
          dem.commentaire || null,
          barre.lieu_stockage || null
        );
      }
    }

    await window.SB.mettreAJour('demandes', idDem, demMAJ).catch(_echecEnregistrement);

    // Rafraîchir la liste des demandes en mémoire
    try {
      const demandes = await window.SB.lire('demandes');
      _demandesToutes = demandes;
      _demandes = demandes.filter(d => d.statut === 'en_attente');
    } catch(e) {
      console.warn('[Stock] Relecture des demandes impossible :', e);
    }
    _majBannieresDemandes();

    _fermerModale('m-valider-demande');
    _filtrer();
    _majAlerteAttente();
    _notif(`Demande ${idDem} validée — barre affectée à "${dem.chantier_demande}"`, 'succes');
  }

  /**
   * Exécute le refus d'un élément (stock ou demande)
   * Appelée par le bouton Confirmer le refus de m-confirmation
   */
  async function _confirmerRefus() {
    const m = document.getElementById('m-confirmation');
    if (!m) return;
    const id    = m.dataset.idEnCours;
    const motif = m.querySelector('#conf-motif')?.value?.trim() || '';
    if (!id) return;

    const session = Auth.getSession();

    if (id.startsWith('DEM-')) {
      const dem = _demandes.find(d => d.id === id);
      if (dem) {
        const demRefus = {
          ...dem,
          statut: 'refuse',
          motif_refus: motif,
          date_traitement: _dateAujourdhui(),
          traite_par: session?.identifiant || 'admin'
        };
        await window.SB.mettreAJour('demandes', id, demRefus).catch(_echecEnregistrement);
      }
      try {
        const demandes = await window.SB.lire('demandes');
        _demandesToutes = demandes;
        _demandes = demandes.filter(d => d.statut === 'en_attente');
      } catch(e) {
        console.warn('[Stock] Relecture des demandes impossible :', e);
      }
      _majBannieresDemandes();
      _fermerModale('m-confirmation');
      _filtrer();
      _notif(`Demande ${id} refusée`, 'info');
    } else {
      const el = _parId(id);
      if (!el) return _notif('Élément introuvable', 'erreur');
      const refuse = {
        ...el,
        statut: 'refuse',
        motif_refus: motif,
        date_validation: _dateAujourdhui(),
        valide_par: session?.identifiant || 'admin'
      };
      await _persisterElement(refuse);
      _fermerModale('m-confirmation');
      _filtrer();
      _majAlerteAttente();
      _notif(`${id} refusé`, 'info');
    }
  }

  /** Retourne l'élément sélectionné */
  function getSelection() { return _selection; }


  /* ──────────────────────────────────────────────────────────────
     HISTORIQUE DES BARRES
     ────────────────────────────────────────────────────────────── */

  /**
   * Construit un résumé "Champ : avant → après" pour les champs qui ont changé.
   * @param {Array<[string, *, *]>} champs — [label, valeurAvant, valeurApres]
   * @returns {string}
   */
  function _diffChamps(champs) {
    return champs
      .filter(([, avant, apres]) => (avant ?? null) !== (apres ?? null) && !(avant == null && apres == null))
      .map(([label, avant, apres]) => `${label} : ${avant ?? '—'} → ${apres ?? '—'}`)
      .join(' · ');
  }

  /** Affiche le détail d'une opération (un champ modifié par ligne), sous le badge d'opération. */
  function _htmlDetailsLignes(details) {
    if (!details) return '';
    return details.split(' · ')
      .map(d => `<div style="font-size:11px;color:#888;margin-top:2px;white-space:nowrap">${_e(d)}</div>`)
      .join('');
  }

  /**
   * Enregistre une entrée dans lbf_barres_historique (non-bloquant).
   * En cas d'erreur Supabase, l'opération est ignorée silencieusement.
   * @param {string} barreId
   * @param {string} typeOperation — ENTREE | AFFECTATION | RETOUR | ARCHIVAGE | VALIDATION
   * @param {number|null} longueurAvant
   * @param {number|null} longueurApres
   * @param {string|null} chantier
   * @param {string|null} operateur
   * @param {string|null} validePar
   * @param {string|null} commentaire
   * @param {string|null} lieu
   * @param {string|null} details — résumé des champs modifiés ("Champ : avant → après"), colonne séparée
   */
  async function _enregistrerHistorique(barreId, typeOperation, longueurAvant, longueurApres, chantier, operateur, validePar, commentaire, lieu = null, details = null) {
    if (!barreId || !typeOperation) return;
    try {
      await window.SB.insererHistorique({
        barre_id:         barreId,
        type_operation:   typeOperation,
        longueur_avant_m: longueurAvant  ?? null,
        longueur_apres_m: longueurApres  ?? null,
        chantier:         chantier       || null,
        operateur:        operateur      || null,
        valide_par:       validePar      || null,
        commentaire:      commentaire    || null,
        lieu:             lieu           || null,
        details:          details        || null,
      });
    } catch(e) {
      console.warn('[Stock] Impossible d\'enregistrer l\'historique :', e);
      _notif('Modification enregistrée, mais absente de l\'historique', 'alerte');
    }
  }

  /**
   * Enregistre une entrée historique pour une tôle.
   * Réutilise lbf_barres_historique : longueur_avant/après stocke la quantité.
   * @param {string|null} details — résumé des champs modifiés ("Champ : avant → après"), colonne séparée
   */
  async function _enregistrerHistoriqueTole(toleId, typeOperation, qtyAvant, qtyApres, chantier, operateur, commentaire, lieu = null, details = null) {
    if (!toleId || !typeOperation) return;
    try {
      await window.SB.insererHistorique({
        barre_id:         toleId,
        type_operation:   typeOperation,
        longueur_avant_m: qtyAvant  ?? null,
        longueur_apres_m: qtyApres  ?? null,
        chantier:         chantier  || null,
        operateur:        operateur || null,
        valide_par:       commentaire || null,
        commentaire:      commentaire || null,
        lieu:             lieu       || null,
        details:          details    || null,
      });
    } catch(e) {
      console.warn('[Stock] Impossible d\'enregistrer l\'historique tôle :', e);
      _notif('Modification enregistrée, mais absente de l\'historique', 'alerte');
    }
  }

  /**
   * Trouve la tôle racine d'une famille à partir d'un ID quelconque.
   * Remonte la hiérarchie des IDs jusqu'à trouver une tôle sans parent en base.
   */
  function _trouverRacineTole(id) {
    const allItems = _data?.barres || [];
    let current = id;
    while (true) {
      const match = current.match(/^(.+)-(\d+)$/);
      if (!match) break;
      const parentId = match[1];
      if (allItems.some(b => b.id === parentId)) {
        current = parentId;
      } else {
        break;
      }
    }
    return current;
  }

  /**
   * Construit récursivement l'arbre des descendants d'une tôle.
   * @returns {Array} [{item, children:[…]}]
   */
  function _construireArbreTole(rootId) {
    const allItems = _data?.barres || [];
    const prefix   = rootId + '-';
    const children = allItems
      .filter(b => b.id && b.id.startsWith(prefix) && /^\d+$/.test(b.id.slice(prefix.length)))
      .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
    return children.map(child => ({ item: child, children: _construireArbreTole(child.id) }));
  }

  /**
   * Ouvre la modale d'historique pour une tôle.
   * Affiche l'arbre complet de la famille depuis la racine + journal de l'élément cliqué.
   */
  async function ouvrirHistoriqueTole(id) {
    const tole    = _parId(id);
    const titreEl = document.getElementById('hist-titre');
    if (titreEl) {
      titreEl.textContent = tole
        ? `Historique — ${id} · ${tole.epaisseur_mm} mm ${_LABEL_TYPE_TOLE[tole.type_tole] || tole.type_tole || ''} ${tole.largeur_mm}×${tole.longueur_mm} mm`
        : `Historique — ${id}`;
    }
    const contenu = document.getElementById('hist-contenu');
    if (contenu) contenu.innerHTML = '<div style="padding:24px;text-align:center;color:#aaa;font-style:italic">Chargement…</div>';
    _ouvrirModale('m-historique-barre');

    try {
      const racineId = _trouverRacineTole(id);
      const racine   = _parId(racineId);
      const arbre    = _construireArbreTole(racineId);
      const lignes   = await window.SB.lireHistoriqueParBarre(id);

      if (contenu) {
        contenu.innerHTML =
          _htmlFamilleTole(racine || { id: racineId }, arbre, id) +
          _htmlSectionJournalTole(id, lignes);
      }
    } catch(e) {
      console.error('[Stock] Erreur chargement historique tôle :', e);
      if (contenu) contenu.innerHTML = '<div style="padding:24px;text-align:center;color:var(--rouge)">Impossible de charger l\'historique.</div>';
    }
  }

  /** Bloc arbre famille tôle. */
  function _htmlFamilleTole(racine, arbre, currentId) {
    const enStock   = racine.quantite ?? 0;
    const nbSorties = arbre.length;
    const typeLabel = _LABEL_TYPE_TOLE[racine.type_tole] || racine.type_tole || '';
    const dim       = racine.largeur_mm ? `${racine.largeur_mm}×${racine.longueur_mm} mm` : '';

    let statsHtml = '';
    if (nbSorties > 0 || enStock > 0) {
      statsHtml = `<span class="tole-famille-stats">${nbSorties} sortie${nbSorties !== 1 ? 's' : ''} · ${enStock} en stock</span>`;
    }

    let h = `<div class="tole-famille">
      <div class="tole-famille-header">
        <strong>${_e(racine.id)}</strong>
        <span>${_e(racine.epaisseur_mm)} mm ${_e(typeLabel)} ${_e(dim)}</span>
        ${statsHtml}
      </div>`;

    if (!arbre.length) {
      h += `<div style="padding:10px 14px;color:#aaa;font-size:12px;font-style:italic">Aucune sortie enregistrée.</div>`;
    } else {
      h += `<table class="hist-table" style="margin-top:0">
        <thead><tr>
          <th>ID</th><th>Chantier</th><th>Dimensions</th><th>Statut</th><th>Date sortie</th>
        </tr></thead>
        <tbody>${_htmlNoeudsTole(arbre, currentId, 0)}</tbody>
      </table>`;
    }
    return h + `</div>`;
  }

  /** Rendu récursif des lignes de l'arbre tôle. */
  function _htmlNoeudsTole(noeuds, currentId, niveau) {
    return noeuds.map(({ item, children }) => {
      const isCurrent = item.id === currentId;
      const indent    = niveau > 0
        ? `<span class="tole-arbre-indent">${'&nbsp;&nbsp;&nbsp;&nbsp;'.repeat(niveau - 1)}└─&nbsp;</span>`
        : '';

      const chantier = _e(_labelChantier(item.chantier_affectation) || item.chantier_affectation || '—');
      const dim      = item.largeur_mm ? `${item.largeur_mm}×${item.longueur_mm}` : '—';

      // Surface consommée = aire de cette tôle − somme des aires des chutes directes
      let surfHtml = '';
      if (children.length && item.largeur_mm && item.longueur_mm) {
        const surfItem   = item.largeur_mm * item.longueur_mm * (item.quantite || 1);
        const surfChutes = children.reduce((s, c) =>
          s + (c.item.largeur_mm || 0) * (c.item.longueur_mm || 0) * (c.item.quantite || 1), 0);
        const surfCons   = (surfItem - surfChutes) / 1_000_000; // mm² → m²
        if (surfCons > 0.0001) {
          surfHtml = `<div class="tole-surf-cons">▸ ${surfCons.toFixed(3)} m² consommé</div>`;
        }
      }

      const hasChutes = children.some(c => c.item.is_chute);
      let statutHtml;
      if (item.statut === 'archivee' && item.is_chute) {
        statutHtml = `<span class="tole-statut-consomme">● Consommé</span>`;
      } else if (item.statut === 'archivee' && hasChutes) {
        statutHtml = `<span class="tole-statut-reste">● Consommé partiellement</span>`;
      } else if (item.statut === 'archivee' && children.length) {
        statutHtml = `<span class="tole-statut-reste">● Reste utilisé</span>`;
      } else if (item.statut === 'archivee') {
        statutHtml = `<span class="tole-statut-consomme">● Consommé</span>`;
      } else if (item.statut === 'en_attente') {
        statutHtml = `<span class="tole-statut-attente">● En attente</span>`;
      } else {
        statutHtml = `<span class="tole-statut-stock">● En stock</span>`;
      }

      const dateAff = _fmtDateHeure(item.date_validation || item.date_modif);

      const rowCls = isCurrent ? ' class="tole-arbre-current"' : '';
      let h = `<tr${rowCls}>
        <td style="font-family:monospace;font-size:11px;white-space:nowrap">${indent}${_e(item.id)}</td>
        <td>${chantier}</td>
        <td style="white-space:nowrap;font-size:11px">${_e(dim)} mm${surfHtml}</td>
        <td>${statutHtml}</td>
        <td style="white-space:nowrap;font-size:11px;color:#888">${_e(dateAff)}</td>
      </tr>`;
      if (children.length) h += _htmlNoeudsTole(children, currentId, niveau + 1);
      return h;
    }).join('');
  }

  /** Section journal des opérations sous l'arbre. */
  function _htmlSectionJournalTole(id, lignes) {
    return `<div class="tole-journal-section">
      <div class="tole-journal-titre">Journal des opérations — ${_e(id)}</div>
      ${_htmlTableauHistoriqueTole(lignes)}
    </div>`;
  }

  /**
   * Tableau journal des opérations d'une tôle.
   * longueur_avant/après stocke la quantité dans ce contexte.
   */
  function _htmlTableauHistoriqueTole(lignes) {
    if (!lignes?.length) {
      return '<div style="padding:14px;color:#aaa;font-size:12px;font-style:italic">Aucune entrée dans le journal.</div>';
    }
    const OP = {
      ENTREE:       { label: 'Entrée stock',  cls: 'badge-op-entree' },
      SORTIE:       { label: 'Sortie',        cls: 'badge-op-sortie' },
      ARCHIVAGE:    { label: 'Archivage',     cls: 'badge-op-archivage' },
      MODIFICATION: { label: 'Modification',  cls: 'badge-op-modification' },
      VALIDATION:   { label: 'Validation',    cls: 'badge-op-validation' },
    };
    let h = `<table class="hist-table">
      <thead><tr>
        <th>Date</th><th>Opération</th><th>Qté avant</th><th>Qté après</th>
        <th>Chantier</th><th>Par</th><th>Commentaire</th>
      </tr></thead><tbody>`;
    lignes.forEach(l => {
      const date  = _fmtDateHeure(l.date_operation);
      const op    = OP[l.type_operation] || { label: l.type_operation, cls: '' };
      const avant = l.longueur_avant_m != null ? `${parseFloat(l.longueur_avant_m)} pcs` : '—';
      const apres = l.longueur_apres_m != null ? `${parseFloat(l.longueur_apres_m)} pcs` : '—';
      h += `<tr>
        <td style="white-space:nowrap">${_e(date)}</td>
        <td style="white-space:nowrap"><span class="badge-operation ${op.cls}">${_e(op.label)}</span>${_htmlDetailsLignes(l.details)}</td>
        <td>${avant}</td>
        <td>${apres}</td>
        <td>${_e(_labelChantier(l.chantier) || l.chantier || '—')}</td>
        <td>${_e(l.operateur || '—')}</td>
        <td style="font-size:11px;color:#555">${_e(l.commentaire || '—')}</td>
      </tr>`;
    });
    return h + '</tbody></table>';
  }

  /**
   * Ouvre la modale d'historique pour une barre donnée et charge les données.
   * Accessible depuis le tableau (bouton 📋) et l'onglet Archivées.
   * @param {string} id — ex. "BAR-0001"
   */
  async function ouvrirHistoriqueBarre(id) {
    const barre = _parId(id);
    const titreEl = document.getElementById('hist-titre');
    if (titreEl) {
      titreEl.textContent = barre
        ? `Historique — ${barre.id} · ${barre.section_type} ${barre.designation}`
        : `Historique — ${id}`;
    }

    const contenu = document.getElementById('hist-contenu');
    if (contenu) contenu.innerHTML = '<div style="padding:24px;text-align:center;color:#aaa;font-style:italic">Chargement…</div>';
    _ouvrirModale('m-historique-barre');

    try {
      const racineId = _trouverRacineTole(id);
      const racine   = _parId(racineId);
      const arbre    = _construireArbreTole(racineId);
      const lignes   = await window.SB.lireHistoriqueParBarre(id);
      if (contenu) {
        contenu.innerHTML =
          _htmlFamilleBarre(racine || { id: racineId }, arbre, id) +
          `<div class="tole-journal-section">
            <div class="tole-journal-titre">Journal des opérations — ${_e(id)}</div>
            ${_htmlTableauHistorique(lignes)}
          </div>`;
      }
    } catch(e) {
      console.error('[Stock] Erreur chargement historique :', e);
      if (contenu) contenu.innerHTML = '<div style="padding:24px;text-align:center;color:var(--rouge)">Impossible de charger l\'historique.</div>';
    }
  }

  function _htmlFamilleBarre(racine, arbre, currentId) {
    const desig  = racine.section_type ? `${racine.section_type} ${racine.designation || ''}`.trim() : '';
    const lng    = racine.longueur_m != null ? `${parseFloat(racine.longueur_m).toFixed(2)} m` : '—';
    const nbPort = arbre.length;
    const statsHtml = `<span class="tole-famille-stats">${nbPort} portion${nbPort !== 1 ? 's' : ''} · ${lng} restants</span>`;

    let h = `<div class="tole-famille">
      <div class="tole-famille-header">
        <strong>${_e(racine.id)}</strong>
        <span>${_e(desig)}</span>
        ${statsHtml}
      </div>`;

    if (!arbre.length) {
      h += `<div style="padding:10px 14px;color:#aaa;font-size:12px;font-style:italic">Aucune portion consommée.</div>`;
    } else {
      h += `<table class="hist-table" style="margin-top:0">
        <thead><tr>
          <th>ID</th><th>Chantier</th><th>Longueur</th><th>Statut</th><th>Date</th>
        </tr></thead>
        <tbody>${_htmlNoeudsBarre(arbre, currentId, 0)}</tbody>
      </table>`;
    }
    return h + `</div>`;
  }

  function _htmlNoeudsBarre(noeuds, currentId, niveau) {
    return noeuds.map(({ item, children }) => {
      const rowCls = item.id === currentId ? ' class="tole-arbre-current"' : '';
      const indent = niveau > 0
        ? `<span class="tole-arbre-indent">${'&nbsp;&nbsp;&nbsp;&nbsp;'.repeat(niveau - 1)}└─&nbsp;</span>`
        : '';

      const chantier = _e(_labelChantier(item.chantier_affectation) || item.chantier_affectation || '—');
      const lng = item.longueur_m != null ? `${parseFloat(item.longueur_m).toFixed(2)} m` : '—';

      // Longueur consommée = longueur de cette portion − somme des longueurs des enfants directs
      let consHtml = '';
      if (children.length && item.longueur_m) {
        const lngEnfants = children.reduce((s, c) => s + (parseFloat(c.item.longueur_m) || 0), 0);
        const lngCons = parseFloat(item.longueur_m) - lngEnfants;
        if (lngCons > 0.001) {
          consHtml = `<div class="tole-surf-cons">▸ ${lngCons.toFixed(2)} m consommé</div>`;
        }
      }

      const hasPortions = children.length > 0;
      let statutHtml;
      if (item.statut === 'archivee' && hasPortions) {
        statutHtml = `<span class="tole-statut-reste">● Consommé partiellement</span>`;
      } else if (item.statut === 'archivee') {
        statutHtml = `<span class="tole-statut-consomme">● Consommé</span>`;
      } else if (item.statut === 'en_attente') {
        statutHtml = `<span class="tole-statut-attente">● En attente</span>`;
      } else {
        statutHtml = `<span class="tole-statut-stock">● En stock</span>`;
      }

      const dateAff = _fmtDate(item.date_validation || item.date_ajout);

      let h = `<tr${rowCls}>
        <td style="font-family:monospace;font-size:12px;white-space:nowrap">${indent}${_e(item.id)}</td>
        <td>${chantier}</td>
        <td style="white-space:nowrap;font-size:11px">${_e(lng)}${consHtml}</td>
        <td>${statutHtml}</td>
        <td style="white-space:nowrap;font-size:11px;color:#888">${_e(dateAff)}</td>
      </tr>`;
      if (children.length) h += _htmlNoeudsBarre(children, currentId, niveau + 1);
      return h;
    }).join('');
  }

  /**
   * Génère le HTML du tableau historique d'une barre.
   * @param {Array} lignes — entrées de lbf_barres_historique
   * @returns {string}
   */
  function _htmlTableauHistorique(lignes) {
    if (!lignes || !lignes.length) {
      return '<div style="padding:24px;text-align:center;color:#aaa;font-style:italic">Aucune entrée dans l\'historique.</div>';
    }

    // Correspondance type d'opération → classe CSS du badge
    const BADGES = {
      ENTREE:       'badge-op-entree',
      AFFECTATION:  'badge-op-affectation',
      RETOUR:       'badge-op-retour',
      SORTIE:       'badge-op-sortie',
      ARCHIVAGE:    'badge-op-archivage',
      VALIDATION:   'badge-op-validation',
      MODIFICATION: 'badge-op-modification',
    };

    let h = `<table class="hist-table">
      <thead><tr>
        <th>Date</th>
        <th>Opération</th>
        <th>Long. avant</th>
        <th>Long. après</th>
        <th>Lieu</th>
        <th>Chantier</th>
        <th>Opérateur</th>
        <th>Commentaire</th>
      </tr></thead><tbody>`;

    lignes.forEach(l => {
      const date  = _fmtDateHeure(l.date_operation);
      const cls   = BADGES[l.type_operation] || '';
      const avant = l.longueur_avant_m != null ? `${parseFloat(l.longueur_avant_m).toFixed(2)} m` : '—';
      const apres = l.longueur_apres_m != null ? `${parseFloat(l.longueur_apres_m).toFixed(2)} m` : '—';

      h += `<tr>
        <td style="white-space:nowrap">${_e(date)}</td>
        <td style="white-space:nowrap"><span class="badge-operation ${cls}">${_e(l.type_operation)}</span>${_htmlDetailsLignes(l.details)}</td>
        <td>${avant}</td>
        <td>${apres}</td>
        <td>${_e(l.lieu || '—')}</td>
        <td>${_e(_labelChantier(l.chantier) || l.chantier || '—')}</td>
        <td>${_e(l.operateur || '—')}</td>
        <td style="font-size:12px;color:#555;max-width:220px">${_e(l.commentaire || '—')}</td>
      </tr>`;
    });

    return h + '</tbody></table>';
  }


  /* ──────────────────────────────────────────────────────────────
     HELPERS MODALES
     ────────────────────────────────────────────────────────────── */

  function _ouvrirModale(id) {
    const m = document.getElementById(id);
    if (m) m.classList.add('open');
  }

  function _fermerModale(id) {
    const m = document.getElementById(id);
    if (m) m.classList.remove('open');
    if (id === 'm-action-groupee' && _selectionDeFiche) { _selectionDeFiche = false; _selectionIds.clear(); _majBarreSelection(); }
    // Nettoyer l'overlay zoom s'il est ouvert
    const overlay = document.getElementById('stock-zoom-overlay');
    if (overlay) {
      overlay.remove();
      // Remettre l'état zoom de l'image à zéro
      const img = document.getElementById('fiche-img');
      if (img) { img.dataset.zoom = '0'; img.style.cursor = 'zoom-in'; }
    }
  }

  /**
   * Affiche la note de statut selon le profil (en_attente ou direct)
   * @param {HTMLElement} m — modale
   * @param {string} selector — sélecteur de la note
   */
  function _majNoteStatut(m, selector) {
    const note = m.querySelector(selector);
    if (!note) return;
    note.textContent = '✔ Cet enregistrement sera validé directement.';
    note.className = `note-statut note-statut-direct ${selector.replace('.', '')}`;
  }

  /**
   * Convertit les lignes Supabase sections en structure {standard, custom}
   */
  function _sectionsFromRows(rows) {
    const ORDRE = ['Profilés I', 'Profilés H', 'Profilés U', 'Cornière', 'Profilés creux', 'Plat', 'Barres rondes', 'Barres carrées'];
    const map = {};
    rows.forEach(r => {
      if (!map[r.famille]) map[r.famille] = { famille: r.famille, sections: [] };
      const dims = typeof r.dims === 'string' ? JSON.parse(r.dims) : (r.dims || {});
      const sec = { famille: r.famille, serie: r.serie, desig: r.desig, pml: r.pml, fabrication: r.fabrication || null, ...dims };
      if (r.serie === 'CHS') {
        const ep = sec.e ?? sec.t;
        if (sec.d !== undefined && ep !== undefined) sec.di = Math.round((sec.d - 2 * ep) * 10) / 10;
      }
      map[r.famille].sections.push(sec);
    });
    return { standard: ORDRE.map(f => map[f]).filter(Boolean), custom: [] };
  }

  /**
   * Remplit un select avec les types de sections disponibles
   * @param {HTMLSelectElement} sel
   */
  function _remplirSelectType(sel) {
    if (!sel) return;
    sel.innerHTML = '<option value="">— Type —</option>';
    let series = [];

    if (_sections?.standard) {
      // Extraire toutes les séries uniques toutes familles confondues
      // ex : "IPE", "IPE A", "IPE O", "IPN", "HEA", "HEA A", "HEB", "HEM"...
      _sections.standard.forEach(f => {
        f.sections.forEach(s => {
          if (!series.includes(s.serie)) series.push(s.serie);
        });
      });
    } else if (_data?.barres) {
      series = [...new Set(_data.barres
        .filter(b => b.categorie === 'profil')
        .map(b => b.section_type))].sort();
    }

    series.forEach(t => {
      const o = document.createElement('option');
      o.value = t; o.textContent = t;
      sel.appendChild(o);
    });
  }

  /**
   * Remplit un select avec les lieux de stockage
   * @param {HTMLSelectElement} sel
   */
  /** Monte un sélecteur lieu en cascade (Rack → Allée → Étage) dans el.
   *  valeur — ex. "Rack 1 - B4" pour pré-sélectionner */
  function _monterSelecteurLieu(el, valeur = '') {
    if (!el) return;
    let nomRack = '', nomAllee = '', nomEtage = '';
    if (valeur) {
      const mt = valeur.match(/^(.+)\s*-\s*([A-Z]+)(\d+)$/);
      if (mt) { nomRack = mt[1].trim(); nomAllee = mt[2]; nomEtage = mt[3]; }
      else { nomRack = valeur.trim(); } // zone plate : valeur = nom du rack seul
    }

    const selRack = document.createElement('select');
    selRack.className = 'lieu-sel lieu-sel-rack';
    const racksTries = [..._racks].sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }));
    selRack.innerHTML = '<option value="">— Rack —</option>'
      + racksTries.map(r => `<option value="${_e(r.nom)}"${r.nom === nomRack ? ' selected' : ''}>${_e(r.nom)}</option>`).join('');

    const selAllee = document.createElement('select');
    selAllee.className = 'lieu-sel lieu-sel-allee';

    const selEtage = document.createElement('select');
    selEtage.className = 'lieu-sel lieu-sel-etage';

    const majAllee = () => {
      const rack = _racks.find(r => r.nom === selRack.value);
      if (!rack) {
        selAllee.innerHTML = '<option value="">— Allée —</option>';
        selAllee.style.display = '';
        selEtage.innerHTML = '<option value="">— Étage —</option>';
        selEtage.style.display = '';
        return;
      }
      // Zone plate : cacher allée et étage
      if (!rack.nb_allees || !rack.nb_etages) {
        selAllee.innerHTML = '<option value="">— Allée —</option>';
        selAllee.style.display = 'none';
        selEtage.innerHTML = '<option value="">— Étage —</option>';
        selEtage.style.display = 'none';
        return;
      }
      selAllee.style.display = '';
      selEtage.style.display = '';
      selAllee.innerHTML = '<option value="">— Allée —</option>'
        + Array.from({length: rack.nb_allees}, (_, i) => {
            const l = _labelAllee(i);
            return `<option value="${l}"${l === nomAllee ? ' selected' : ''}>${l}</option>`;
          }).join('');
      majEtage();
    };

    const majEtage = () => {
      const rack = _racks.find(r => r.nom === selRack.value);
      if (!rack || !selAllee.value) { selEtage.innerHTML = '<option value="">— Étage —</option>'; return; }
      selEtage.innerHTML = '<option value="">— Étage —</option>'
        + Array.from({length: rack.nb_etages}, (_, i) => {
            const n = String(i + 1);
            return `<option value="${n}"${n === nomEtage ? ' selected' : ''}>${n}</option>`;
          }).join('');
    };

    const btnCarte = document.createElement('button');
    btnCarte.type = 'button';
    btnCarte.className = 'lieu-btn-carte';
    btnCarte.title = 'Voir sur le plan';
    btnCarte.textContent = '📍';
    btnCarte.style.display = 'none';
    btnCarte.addEventListener('click', () => {
      const lieu = _lireLieu(el);
      if (lieu) _ouvrirCarte(lieu);
    });

    const majBtnCarte = () => {
      const lieu = _lireLieu(el);
      btnCarte.style.display = lieu ? '' : 'none';
    };

    selRack.addEventListener('change', () => { nomAllee = ''; nomEtage = ''; majAllee(); majBtnCarte(); });
    selAllee.addEventListener('change', () => { majEtage(); majBtnCarte(); });
    selEtage.addEventListener('change', majBtnCarte);

    el.innerHTML = '';
    el.append(selRack, selAllee, selEtage, btnCarte);
    majAllee();
    majBtnCarte();
  }

  /** Lit la valeur depuis un conteneur lieu-cascade.
   *  Zone plate : retourne juste le nom du rack.
   *  Zone avec allées/étages : retourne "Rack 1 - B4". */
  function _lireLieu(el) {
    if (!el) return '';
    const rack = el.querySelector('.lieu-sel-rack')?.value || '';
    if (!rack) return '';
    const selAllee = el.querySelector('.lieu-sel-allee');
    if (selAllee?.style.display === 'none') return rack; // zone plate
    const allee = selAllee?.value || '';
    const etage = el.querySelector('.lieu-sel-etage')?.value || '';
    if (!allee || !etage) return '';
    return `${rack} - ${allee}${etage}`;
  }

  function _majDatalistChantiers() {
    const dl = document.getElementById('dl-chantiers');
    if (!dl) return;
    const tries = [..._chantiers].sort((a, b) =>
      (a.numero_affaire || '').localeCompare(b.numero_affaire || '', 'fr', { numeric: true })
    );
    // La suggestion affiche uniquement "n° affaire — Ville — Nom" (pas de doublon nom seul) ;
    // _resoudreChantierSaisi() retrouve le chantier correspondant à la saisie pour stocker son nom.
    dl.innerHTML = tries.map(c => {
      const label = [c.numero_affaire, c.ville, c.nom].filter(Boolean).join(' — ');
      return `<option value="${_e(label)}">`;
    }).join('');
  }

  /**
   * Résout une valeur saisie dans un champ chantier (texte libre + datalist) : si elle
   * correspond exactement au libellé "n° affaire — Ville — Nom" d'un chantier existant,
   * retourne son nom (valeur stockée partout ailleurs). Si elle ne correspond à aucun
   * chantier connu (nom ni libellé), crée le chantier à la volée pour qu'il apparaisse
   * ensuite dans Administration → Chantiers et les autres listes.
   */
  async function _resoudreChantierSaisi(valeur) {
    if (!valeur) return valeur;
    const match = _chantiers.find(c =>
      c.nom === valeur || [c.numero_affaire, c.ville, c.nom].filter(Boolean).join(' — ') === valeur
    );
    if (match) return match.nom;

    try {
      const nouveau = await window.SB.inserer('chantiers', { nom: valeur, numero_affaire: null, ville: null, actif: true });
      if (nouveau) {
        _chantiers.push(nouveau);
        _majDatalistChantiers();
      }
    } catch(e) {
      console.warn('[Chantier] Création à la volée impossible :', e);
    }
    return valeur;
  }

  function _monterPickerFournisseur(wrapId, selectId, valeurCourante = '') {
    const wrap = typeof wrapId === 'string' ? document.getElementById(wrapId) : wrapId;
    if (!wrap) return;

    const fvTries = [..._fournisseurs].sort((a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr', { sensitivity: 'base' }));
    const opts = `<option value="">— Choisir un fournisseur —</option>` +
      fvTries.map(f => {
        const sel = f.nom === valeurCourante ? ' selected' : '';
        return `<option value="${_e(f.nom)}"${sel}>${_e(f.nom)}</option>`;
      }).join('');

    wrap.innerHTML = `
      <div style="display:flex;gap:6px;align-items:center">
        <select id="${selectId}" style="flex:1;min-width:0">${opts}</select>
        <button type="button" class="btn btn-sec fv-btn-creer" style="white-space:nowrap;padding:4px 8px;font-size:.85em">+ Nouveau</button>
      </div>
      <div class="fv-form-nouv" style="display:none;margin-top:6px;padding:8px;background:#f5f5f5;border-radius:6px;border:1px solid #ddd">
        <div style="display:flex;gap:6px">
          <input type="text" class="fv-new-nom" placeholder="Nom du fournisseur *" style="flex:1;min-width:0">
          <button type="button" class="btn btn-ok fv-btn-confirmer" style="white-space:nowrap;padding:4px 8px;font-size:.85em">✓ Ajouter</button>
          <button type="button" class="btn btn-sec fv-btn-annuler" style="padding:4px 8px;font-size:.85em">✗</button>
        </div>
      </div>`;

    const formNouv = wrap.querySelector('.fv-form-nouv');
    const inpNom   = wrap.querySelector('.fv-new-nom');
    const sel      = wrap.querySelector(`#${selectId}`);

    wrap.querySelector('.fv-btn-creer').addEventListener('click', () => {
      formNouv.style.display = '';
      inpNom.value = '';
      inpNom.focus();
    });
    wrap.querySelector('.fv-btn-annuler').addEventListener('click', () => {
      formNouv.style.display = 'none';
    });
    wrap.querySelector('.fv-btn-confirmer').addEventListener('click', async () => {
      const nom = inpNom.value.trim();
      if (!nom) return;
      const res = await window.SB.inserer('fournisseurs', { nom, actif: true });
      if (res?.error) { alert('Erreur création fournisseur : ' + res.error.message); return; }
      const rows = await window.SB.lire('fournisseurs', { order: 'nom' });
      _fournisseurs = rows.filter(f => f.actif);
      _monterPickerFournisseur(wrap, selectId, nom);
    });
  }

  function _peuplerSelectAffectation(sel, valeurCourante) {
    if (!sel) return;
    const chTries = [..._chantiers].sort((a, b) =>
      (a.numero_affaire || '').localeCompare(b.numero_affaire || '', 'fr', { numeric: true })
    );
    const opts = chTries.map(c => {
      const label = [c.numero_affaire, c.ville, c.nom].filter(Boolean).join(' — ');
      return `<option value="${_e(c.nom)}"${c.nom === valeurCourante ? ' selected' : ''}>${_e(label)}</option>`;
    });
    if (!valeurCourante || _chantiers.some(c => c.nom === valeurCourante)) {
      opts.unshift(`<option value="">— Choisir un chantier —</option>`);
    } else {
      opts.unshift(`<option value="${_e(valeurCourante)}" selected>${_e(valeurCourante)}</option>`);
    }
    sel.innerHTML = opts.join('');
  }

  let _pickerIdSeq = 0;

  /**
   * Variante compacte de _monterPickerChantier utilisable dans une ligne générée
   * dynamiquement (ajout profilé / réception) : retourne le wrap div, et ajoute les
   * classes fournies au <select> interne pour rester lisible par le code de lecture
   * de la ligne (ex. .inv-origine, .cmd-chantier).
   */
  function _creerPickerChantierCompact(classesSelect) {
    const wrap = document.createElement('div');
    wrap.className = 'inv-picker-chantier';
    const selectId = `picker-chantier-${_pickerIdSeq++}`;
    _monterPickerChantier(wrap, selectId, '');
    const sel = wrap.querySelector('select');
    if (sel) sel.classList.add(...classesSelect.split(' '));
    return wrap;
  }

  function _monterPickerChantier(wrapId, selectId, valeurCourante = '') {
    const wrap = typeof wrapId === 'string' ? document.getElementById(wrapId) : wrapId;
    if (!wrap) return;

    const chTries = [..._chantiers].sort((a, b) =>
      (a.numero_affaire || '').localeCompare(b.numero_affaire || '', 'fr', { numeric: true })
    );
    const opts = `<option value="">— Choisir un chantier —</option>` +
      chTries.map(c => {
        const lbl = [c.numero_affaire, c.ville, c.nom].filter(Boolean).join(' — ');
        const sel = c.nom === valeurCourante ? ' selected' : '';
        return `<option value="${_e(c.nom)}"${sel}>${_e(lbl)}</option>`;
      }).join('');

    wrap.innerHTML = `
      <div style="display:flex;gap:6px;align-items:center">
        <select id="${selectId}" style="flex:1;min-width:0">${opts}</select>
        <button type="button" class="btn btn-sec ch-btn-creer" style="white-space:nowrap;padding:4px 8px;font-size:.85em">+ Nouveau</button>
      </div>
      <div class="ch-form-nouv" style="display:none;margin-top:6px;padding:8px;background:#f5f5f5;border-radius:6px;border:1px solid #ddd">
        <div style="display:flex;gap:6px;margin-bottom:5px">
          <input type="text" class="ch-new-affaire" placeholder="N° affaire" style="width:110px">
          <input type="text" class="ch-new-ville" placeholder="Ville" style="flex:1;min-width:0">
        </div>
        <div style="display:flex;gap:6px">
          <input type="text" class="ch-new-nom" placeholder="Nom du chantier *" style="flex:1;min-width:0">
          <button type="button" class="btn btn-ok ch-btn-confirmer" style="white-space:nowrap;padding:4px 8px;font-size:.85em">✓ Créer</button>
          <button type="button" class="btn btn-sec ch-btn-annuler" style="padding:4px 8px;font-size:.85em">✗</button>
        </div>
      </div>`;

    const formNouv = wrap.querySelector('.ch-form-nouv');
    const inpNom   = wrap.querySelector('.ch-new-nom');
    const inpAff   = wrap.querySelector('.ch-new-affaire');
    const inpVille = wrap.querySelector('.ch-new-ville');

    wrap.querySelector('.ch-btn-creer').addEventListener('click', () => {
      formNouv.style.display = '';
      inpAff.value = ''; inpVille.value = ''; inpNom.value = '';
      inpNom.focus();
    });
    wrap.querySelector('.ch-btn-annuler').addEventListener('click', () => {
      formNouv.style.display = 'none';
    });
    wrap.querySelector('.ch-btn-confirmer').addEventListener('click', async () => {
      const nom     = inpNom.value.trim();
      const affaire = inpAff.value.trim() || null;
      const ville   = inpVille.value.trim() || null;
      if (!nom) return;
      try {
        await window.SB.inserer('chantiers', { nom, numero_affaire: affaire, ville, actif: true });
        const rows = await window.SB.lire('chantiers', { order: 'nom' });
        _chantiers = rows.filter(c => c.actif);
        _majDatalistChantiers();
        _monterPickerChantier(wrap, selectId, nom);
      } catch (err) {
        alert('Erreur création chantier : ' + (err.message || err));
      }
    });
  }

  /**
   * Affiche l'identité du demandeur d'après le compte connecté. Les demandes
   * d'attribution ne sont plus ouvertes au visiteur anonyme : la liste des
   * demandeurs référentiels a été supprimée, il faut un compte réel.
   */
  function _monterPickerDemandeur(wrap) {
    if (!wrap) return;

    const session = Auth.getSession();
    if (session && !session.anonyme) {
      const [prenom, ...resteNom] = (session.nomComplet || '').split(' ');
      const nom = resteNom.join(' ') || session.nomComplet || '';
      wrap.dataset.compte = '1';
      wrap.dataset.compteEmail  = session.identifiant || '';
      wrap.dataset.comptePrenom = prenom || '';
      wrap.dataset.compteNom    = nom || '';
      wrap.innerHTML = `
        <div style="padding:8px 10px;background:#f5f5f5;border-radius:6px;border:1px solid #ddd;font-size:13px">
          👤 <strong>${_e(session.nomComplet || session.identifiant)}</strong>
          ${session.identifiant ? `<span style="color:#666"> — ${_e(session.identifiant)}</span>` : ''}
        </div>`;
      return;
    }

    delete wrap.dataset.compte;
    wrap.innerHTML = `
      <div style="padding:8px 10px;background:#fde8e8;border-radius:6px;border:1px solid var(--rouge);font-size:13px;color:var(--rouge)">
        ⚠ Un compte est nécessaire pour soumettre une demande d'attribution. Connectez-vous pour continuer.
      </div>`;
  }

  function _lireDemandeurPicker(m) {
    const wrap = m?.querySelector('#dem-demandeur-picker');
    if (wrap?.dataset.compte === '1') {
      return {
        id: null,
        nom:    wrap.dataset.compteNom    || '',
        prenom: wrap.dataset.comptePrenom || '',
        email:  wrap.dataset.compteEmail  || '',
        isNew:  false,
      };
    }
    return null;
  }


  function _labelChantier(nom) {
    if (!nom) return '';
    const c = _chantiers.find(x => x.nom === nom);
    if (!c) return nom;
    return [c.numero_affaire, c.ville, c.nom].filter(Boolean).join(' — ');
  }

  /**
   * Récupère les dimensions d'une section depuis sections.json
   * @param {string} type
   * @param {string} desig
   * @returns {Object|null}
   */
  function _getDims(type, desig) {
    if (!_sections?.standard) return null;
    // Normaliser × (U+00D7 Supabase) et x (ASCII sections.json) pour comparaison fiable
    const norm = s => (s ?? '').replace(/×/g, 'x');
    const desigN         = norm(desig);
    const desigCompleteN = norm(`${type ?? ''} ${desig ?? ''}`);
    for (const groupe of _sections.standard) {
      const sec = groupe.sections.find(s =>
        s.serie === type && (norm(s.desig) === desigCompleteN || norm(s.desig) === desigN)
      );
      if (sec) return sec.famille ? sec : { famille: groupe.famille, ...sec };
    }
    return null;
  }

  /**
   * Affiche la liste des dimensions dans un conteneur
   * @param {HTMLElement} el
   * @param {Object|null} dims
   */
  function _rendreDimsList(el, dims) {
    if (!dims) {
      el.innerHTML = '<div style="color:#aaa;font-size:12px">Dimensions standard — voir bibliothèque</div>';
      return;
    }
    const rows = [];
    const ser = dims.serie || '';
    const fam = dims.famille ||
      (['SHS','RHS','CHS'].includes(ser)              ? 'Profilés creux' :
       ['L égale','L inégale'].includes(ser)           ? 'Cornière'       : '');

    if (fam === 'Profilés creux') {
      if (dims.fabrication) rows.push(['Façonnage', dims.fabrication === 'chaud' ? 'À chaud (EN 10210)' : 'À froid (EN 10219)']);
      if (ser === 'CHS') {
        if (dims.d  !== undefined) rows.push(['de — Diamètre ext.', `${dims.d} mm`]);
        if (dims.di !== undefined) rows.push(['di — Diamètre int.', `${dims.di} mm`]);
        const ep = dims.e ?? dims.t;
        if (ep !== undefined) rows.push(['t — Épaisseur', `${ep} mm`]);
      } else if (ser === 'RHS') {
        if (dims.a  !== undefined) rows.push(['h — Hauteur',     `${dims.a} mm`]);
        if (dims.b  !== undefined) rows.push(['b — Largeur',     `${dims.b} mm`]);
        const ep = dims.e ?? dims.t;
        if (ep !== undefined) rows.push(['t — Épaisseur', `${ep} mm`]);
        if (dims.ri !== undefined) rows.push(['ri — Rayon int.', `${dims.ri} mm`]);
        if (dims.re !== undefined) rows.push(['re — Rayon ext.', `${dims.re} mm`]);
      } else { // SHS
        if (dims.a  !== undefined) rows.push(['h — Hauteur',     `${dims.a} mm`]);
        const ep = dims.e ?? dims.t;
        if (ep !== undefined) rows.push(['t — Épaisseur', `${ep} mm`]);
        if (dims.ri !== undefined) rows.push(['ri — Rayon int.', `${dims.ri} mm`]);
        if (dims.re !== undefined) rows.push(['re — Rayon ext.', `${dims.re} mm`]);
      }
    } else if (fam === 'Cornière') {
      if (ser === 'L inégale') {
        if (dims.a  !== undefined) rows.push(['h — Hauteur',       `${dims.a} mm`]);
        if (dims.b  !== undefined) rows.push(['b — Largeur',       `${dims.b} mm`]);
        if (dims.t  !== undefined) rows.push(['t — Épaisseur',     `${dims.t} mm`]);
        if (dims.r1 !== undefined) rows.push(['r1 — Rayon int.',   `${dims.r1} mm`]);
      } else {
        if (dims.a  !== undefined) rows.push(['h — Largeur d\'aile', `${dims.a} mm`]);
        if (dims.t  !== undefined) rows.push(['t — Épaisseur',       `${dims.t} mm`]);
        if (dims.r1 !== undefined) rows.push(['r1 — Rayon int.',     `${dims.r1} mm`]);
      }
    } else {
      if (dims.h   !== undefined) rows.push(['h — Hauteur',    `${dims.h} mm`]);
      if (dims.b   !== undefined) rows.push(['b — Largeur',    `${dims.b} mm`]);
      if (dims.tw  !== undefined) rows.push(['tw — Ép. âme',   `${dims.tw} mm`]);
      if (dims.tf  !== undefined) rows.push(['tf — Ép. aile',  `${dims.tf} mm`]);
      if (dims.r   !== undefined) rows.push(['r — Congé',      `${dims.r} mm`]);
    }
    if (dims.pml !== undefined) rows.push(['Poids/ml', `${dims.pml} kg/m`]);
    if (dims.A   !== undefined) rows.push(['Section',  `${dims.A} cm²`]);

    el.innerHTML = rows.map(r =>
      `<div class="dim-row"><span class="dim-label">${r[0]}</span><span class="dim-val">${r[1]}</span></div>`
    ).join('');
  }

  /**
   * Dessine le schéma SVG complet selon le type de section
   * @param {SVGElement} svg
   * @param {string} type
   */
  function _dessinerSVGComplet(svg, type) {
    const S = '#333', F = '#c8d4de';
    const e = (tag, attrs) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      return el;
    };

    svg.setAttribute('viewBox', '0 0 160 160');

    if (['IPE','HEA','HEB'].includes(type)) {
      const w  = type === 'IPE' ? 90 : 110;
      const ox = (160 - w) / 2;
      const th = type === 'HEB' ? 16 : 11;
      svg.appendChild(e('rect', { x:ox, y:18, width:w, height:th, fill:F, stroke:S, 'stroke-width':1.5 }));
      svg.appendChild(e('rect', { x:ox, y:142-th, width:w, height:th, fill:F, stroke:S, 'stroke-width':1.5 }));
      svg.appendChild(e('rect', { x:ox+(w/2)-5, y:18+th, width:10, height:142-18-2*th, fill:F, stroke:S, 'stroke-width':1.5 }));
    } else if (type === 'UPN') {
      svg.appendChild(e('rect', { x:40, y:18, width:80, height:10, fill:F, stroke:S, 'stroke-width':1.5 }));
      svg.appendChild(e('rect', { x:40, y:132, width:80, height:10, fill:F, stroke:S, 'stroke-width':1.5 }));
      svg.appendChild(e('rect', { x:40, y:28, width:10, height:104, fill:F, stroke:S, 'stroke-width':1.5 }));
    } else if (type === 'Cornière') {
      svg.appendChild(e('rect', { x:35, y:125, width:90, height:10, fill:F, stroke:S, 'stroke-width':1.5 }));
      svg.appendChild(e('rect', { x:35, y:25,  width:10, height:100, fill:F, stroke:S, 'stroke-width':1.5 }));
    } else if (type === 'Plat') {
      svg.appendChild(e('rect', { x:20, y:65, width:120, height:30, fill:F, stroke:S, 'stroke-width':1.5 }));
    } else if (type === 'SHS' || type === 'Tube □') {
      svg.appendChild(e('rect', { x:25, y:25,  width:110, height:110, fill:F, stroke:S, 'stroke-width':1.5 }));
      svg.appendChild(e('rect', { x:38, y:38,  width:84,  height:84,  fill:'white', stroke:S, 'stroke-width':1.5 }));
    } else if (type === 'RHS') {
      svg.appendChild(e('rect', { x:20, y:35,  width:120, height:90,  fill:F, stroke:S, 'stroke-width':1.5 }));
      svg.appendChild(e('rect', { x:33, y:48,  width:94,  height:64,  fill:'white', stroke:S, 'stroke-width':1.5 }));
    } else if (type === 'CHS' || type === 'Tube ○') {
      svg.appendChild(e('circle', { cx:80, cy:80, r:58, fill:F, stroke:S, 'stroke-width':1.5 }));
      svg.appendChild(e('circle', { cx:80, cy:80, r:45, fill:'white', stroke:S, 'stroke-width':1.5 }));
    }

    // Cote h minimale
    svg.appendChild(e('line', { x1:12, y1:18, x2:12, y2:142, stroke:'#d22323', 'stroke-width':1 }));
    svg.appendChild(e('line', { x1:9,  y1:18, x2:28, y2:18,  stroke:'#d22323', 'stroke-width':1 }));
    svg.appendChild(e('line', { x1:9,  y1:142, x2:28, y2:142, stroke:'#d22323', 'stroke-width':1 }));
    const t = e('text', { x:5, y:80, 'font-size':8, fill:'#d22323', 'font-family':'Tahoma', 'text-anchor':'middle' });
    t.setAttribute('transform', 'rotate(-90,5,80)');
    t.textContent = 'h';
    svg.appendChild(t);
  }

  /** Signale visuellement un champ invalide et affiche un message */
  function _signalerErreur(m, selector, message) {
    const el = m.querySelector(selector);
    if (el) {
      el.style.borderColor = 'var(--rouge)';
      el.focus();
      setTimeout(() => el.style.borderColor = '', 3000);
    }
    _notif(message, 'erreur');
  }

  /** Définit la valeur d'un champ dans la modale */
  function _setVal(m, selector, valeur) {
    const el = m.querySelector(selector);
    if (el) el.value = valeur ?? '';
  }

  /** Injecte du texte dans un conteneur info */
  function _afficherInfo(m, selector, valeur) {
    const el = m.querySelector(selector);
    if (el) el.textContent = valeur ?? '—';
  }

  /** Retourne la date du jour au format ISO (YYYY-MM-DD) */
  function _dateAujourdhui() {
    return new Date().toISOString();
  }

  /** Formate une date ISO en date courte française (ex. "07/07/2026"). */
  function _fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return isNaN(d) ? '—' : d.toLocaleDateString('fr-FR');
  }

  /** Formate une date ISO en date + heure française (ex. "07/07/2026 09:11"). */
  function _fmtDateHeure(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return isNaN(d) ? '—' : d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
  }

  /**
   * Statut et infos de validation initiaux pour un NOUVEL ajout au stock.
   * Un compte "gestion" soumet pour validation (en_attente) ; un compte
   * "administration" est auto-validé. Ne concerne que les ajouts — les
   * modifications, sorties/utilisations et chutes restent immédiates.
   */
  function _statutNouvelAjout(session) {
    if (session?.profil === 'gestion') {
      return { statut: 'en_attente', valide_par: null, date_validation: null };
    }
    return { statut: 'valide', valide_par: session?.identifiant || null, date_validation: _dateAujourdhui() };
  }


  /* ──────────────────────────────────────────────────────────────
     UTILITAIRES INTERNES
     ────────────────────────────────────────────────────────────── */

  function _val(id) { return document.getElementById(id)?.value || ''; }

  function _parId(id) { return _data?.barres.find(b => b.id === id) || null; }

  function _e(val) {
    if (val == null) return '';
    return String(val)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _notif(msg, type = 'info', bouton = null) {
    const z = document.getElementById('stock-notif');
    if (!z) return;
    z.className   = `notif notif-${type} notif-visible`;
    z.textContent = msg;
    if (bouton) {
      const b = Object.assign(document.createElement('button'), { className: 'notif-bouton', textContent: bouton.label });
      b.addEventListener('click', () => { z.className = 'notif'; bouton.action(); });
      z.append(b);
    }
    clearTimeout(z._t);
    z._t = setTimeout(() => { z.className = 'notif'; }, bouton ? 8000 : 3500);
  }

  function _erreurChargement(msg) {
    const z = document.getElementById('tableau-stock');
    if (!z) return;
    z.style.display = '';
    z.innerHTML = `
      <div class="erreur-chargement">
        <div style="font-size:32px;margin-bottom:12px">⚠️</div>
        <strong>Impossible de charger le stock</strong>
        <p style="margin:10px 0 6px;color:#555">La base de données est inaccessible ou la connexion a échoué.</p>
        <p style="font-size:12px;color:#aaa;margin-bottom:16px">${_e(msg)}</p>
        <button onclick="window.location.reload()"
          style="padding:8px 18px;background:rgb(210,35,42);color:white;border:none;border-radius:3px;cursor:pointer;font-family:Tahoma;font-weight:bold">
          🔄 Réessayer
        </button>
      </div>`;
  }


  /* ──────────────────────────────────────────────────────────────
     PLAN DE STOCKAGE
     ────────────────────────────────────────────────────────────── */

  function _chargerPlanImg() { return _planImg; }

  function _chargerPlanPos() { return { ..._planPos }; }

  function _sauvegarderPlanPos(positions) {
    _planPos = { ...positions };
    // Persister pos_x/pos_y dans Supabase sur chaque rack (fire-and-forget — légères)
    if (window.SB) {
      _racks.forEach(r => {
        const pos  = positions[r.id];
        const data = pos ? { pos_x: pos.x, pos_y: pos.y } : { pos_x: null, pos_y: null };
        window.SB.mettreAJour('racks', r.id, data).catch(e =>
          console.warn('[Plan] Erreur sauvegarde position rack :', e)
        );
      });
    }
  }

  /**
   * Charge au démarrage les positions et l'image du plan depuis Supabase.
   * Doit être appelée APRÈS le chargement de _racks.
   */
  async function _chargerDonnesPlan() {
    // Positions : lire pos_x/pos_y depuis les racks déjà chargés de Supabase
    _racks.forEach(r => {
      if (r.pos_x != null && r.pos_y != null) _planPos[r.id] = { x: r.pos_x, y: r.pos_y };
    });

    // Image : lire depuis la table config
    try {
      if (window.SB) {
        const img = await window.SB.lireConfig('plan_image');
        if (img) { _planImg = img; return; }
      }
    } catch(e) {
      console.warn('[Plan] Impossible de charger l\'image :', e);
    }
    _planImg = null;
  }

  /** Génère les marqueurs SVG à superposer sur l'image du plan.
   *  showNames=true : tous les marqueurs avec nom + bouton ✕ (vue admin).
   *  showNames=false : uniquement le rack actif en rouge, sans texte (vue localisation). */
  function _svgMarqueursPlan(positions, rackActif, showNames = false, suppression = true) {
    return _racks.map(r => {
      const pos = positions[r.id];
      if (!pos) return '';
      const actif = r.nom === rackActif;
      // Vue localisation : afficher uniquement le rack actif
      if (!showNames && !actif) return '';
      const cx = `${pos.x}%`;
      const cy = `${pos.y}%`;
      if (showNames) {
        // Bouton ✕ décalé en haut à droite du marqueur
        const bx = `${Math.min(pos.x + 1.2, 98)}%`;
        const by = `${Math.max(pos.y - 2.8, 1)}%`;
        // Vue admin : pastille verte + nom + bouton ✕ de suppression individuelle
        // pointer-events:none sur les décorations → les clics passent au canvas en dessous
        // pointer-events:all uniquement sur le bouton ✕
        return `
          <g pointer-events="none">
            <circle cx="${cx}" cy="${cy}" r="10" fill="rgb(45,95,50)" fill-opacity=".85"/>
            <text x="${cx}" y="${cy}" dy="22" text-anchor="middle" fill="rgb(45,95,50)"
              font-size="11" font-family="Tahoma" font-weight="bold"
              style="text-shadow:0 0 3px white,0 0 3px white">${_e(r.nom)}</text>
          </g>${suppression ? `
          <g pointer-events="all" style="cursor:pointer"
             onclick="window._supprimerMarqueurRack('${_e(r.id)}')"
             title="Retirer ${_e(r.nom)} du plan">
            <rect x="${bx}" y="${by}" width="14" height="14" rx="3"
              fill="rgb(210,35,42)" fill-opacity=".9" transform="translate(-7,-7)"/>
            <text x="${bx}" y="${by}" text-anchor="middle" dominant-baseline="middle"
              fill="white" font-size="11" font-family="Tahoma" font-weight="bold"
              pointer-events="none">✕</text>
          </g>` : ''}`;
      }
      // Vue localisation : cercle rouge avec pulsation
      return `
        <circle cx="${cx}" cy="${cy}" r="26" fill="rgb(210,35,42)" fill-opacity=".18">
          <animate attributeName="r" values="22;30;22" dur="1.6s" repeatCount="indefinite"/>
        </circle>
        <circle cx="${cx}" cy="${cy}" r="18" fill="rgb(210,35,42)"/>`;
    }).join('');
  }

  /** Supprime la position d'un seul rack sur le plan (sans effacer les autres). */
  window._supprimerMarqueurRack = function(rackId) {
    const positions = _chargerPlanPos();
    if (!positions[rackId]) return;
    delete positions[rackId];
    _sauvegarderPlanPos(positions);
    const planSvg = document.getElementById('admin-plan-svg');
    if (planSvg) planSvg.innerHTML = _svgMarqueursPlan(positions, null, true);
    const rack = _racks.find(r => r.id === rackId);
    _notif(`Marqueur "${rack?.nom || '…'}" retiré du plan`, 'info');
  };

  /**
   * Ouvre la modale de plan et met en évidence le rack correspondant.
   * @param {string} lieu — ex. "Rack 1 - B4" ou "Zone Ext."
   */
  function _ouvrirCarte(lieu) {
    const m = document.getElementById('m-carte');
    if (!m) return;

    const titre = m.querySelector('#carte-titre');
    if (titre) titre.textContent = `Emplacement : ${lieu}`;

    const img      = _chargerPlanImg();
    const noPlan   = m.querySelector('#carte-no-plan');
    const planWrap = m.querySelector('#carte-plan-wrap');
    const planImg  = m.querySelector('#carte-plan-img');
    const svgOver  = m.querySelector('#carte-plan-svg');

    // Plan personnalisé ou plan provisoire par défaut
    const src = img || PLAN_PROVISOIRE_SRC;
    if (noPlan)   noPlan.style.display   = 'none';
    if (planWrap) planWrap.style.display  = '';
    if (planImg)  planImg.src = src;

    // Marqueurs sur tous les plans (provisoire ou personnalisé)
    if (svgOver) {
      const rackNom = lieu.includes(' - ') ? lieu.split(' - ')[0].trim() : lieu;
      svgOver.innerHTML = _svgMarqueursPlan(_chargerPlanPos(), rackNom);
    }

    m.classList.add('open');
  }

  window._ouvrirCarte = _ouvrirCarte;

  /* ── Onglet "Plan stock" (visible à tous) ────────────────────── */

  /** Descriptif "allées / étages" d'un rack, affiché au survol de sa pastille sur le plan. */
  function _descriptifRack(r) {
    if (!r.nb_allees || !r.nb_etages) return `${r.nom} — zone sans allées/étages`;
    return `${r.nom} — Allées A–${_labelAllee(r.nb_allees - 1)} (${r.nb_allees}) · Étages 1–${r.nb_etages}`;
  }

  /** Pastilles du plan stock (vue publique) — juste un repère + descriptif au survol (title SVG natif). */
  function _svgMarqueursPlanStock(positions) {
    return _racks.filter(r => positions[r.id]).map(r => {
      const pos = positions[r.id];
      const cx = `${pos.x}%`, cy = `${pos.y}%`;
      return `<circle cx="${cx}" cy="${cy}" r="9" fill="rgb(210,35,42)" fill-opacity=".85" stroke="#fff" stroke-width="1.5" pointer-events="all" style="cursor:pointer" data-rack-id="${_e(r.id)}"><title>${_e(_descriptifRack(r))}</title></circle>`;
    }).join('');
  }

  function _rendrePlanStock() {
    const img      = _chargerPlanImg();
    const noPlan   = document.getElementById('plan-stock-no-plan');
    const planImg  = document.getElementById('plan-stock-img');
    const planSvg  = document.getElementById('plan-stock-svg');

    if (noPlan) noPlan.style.display = 'none';
    if (planImg) planImg.src = img || PLAN_PROVISOIRE_SRC;
    if (planSvg) planSvg.innerHTML = _svgMarqueursPlanStock(_chargerPlanPos());
  }

  /* ──────────────────────────────────────────────────────────────
     CONSOMMABLES (Plasma / Finitions / Soudure)
     ────────────────────────────────────────────────────────────── */

  let _consoMouvements = [];  // { id, consommable_id, type, quantite, prix_unitaire, date_mouvement, commentaire }
  let _consoTriCol = 'description';
  let _consoTriDir = 'asc';

  function _consoCatClasse(cat) {
    return 'cat-' + (cat || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-');
  }

  function _consoMouvementsDe(id) {
    return _consoMouvements
      .filter(m => m.consommable_id === id)
      .sort((a, b) => new Date(a.date_mouvement) - new Date(b.date_mouvement));
  }

  /** Dernier prix unitaire payé pour un consommable (dernier achat connu). */
  function _consoDernierPrix(id) {
    const achats = _consoMouvementsDe(id).filter(m => m.type === 'achat' && m.prix_unitaire != null);
    return achats.length ? achats[achats.length - 1].prix_unitaire : null;
  }

  const _CONSO_COLONNES = [
    { col: 'categorie',    label: 'Catégorie',    num: false, cls: 'conso-col-cat'   },
    { col: 'description',  label: 'Description',  num: false, cls: 'conso-col-desc'  },
    { col: 'reference',    label: 'Référence',    num: false, cls: 'conso-col-ref'   },
    { col: 'qte',          label: 'Qté',          num: true,  cls: 'conso-col-qte'   },
    { col: 'seuil_alerte', label: 'Seuil alerte', num: true,  cls: 'conso-col-seuil' },
    { col: 'dernier_prix', label: 'Dernier prix', num: true,  cls: 'conso-col-prix'  },
  ];

  function _consoValeurTri(c, col) {
    if (col === 'dernier_prix') return _consoDernierPrix(c.id) ?? -1;
    if (col === 'qte' || col === 'seuil_alerte') return c[col] ?? 0;
    return (c[col] || '').toString().toLowerCase();
  }

  /** Liste des consommables filtrés (catégorie + recherche) et triés selon l'état courant. */
  function _consommablesFiltresTries() {
    const recherche = _consoRecherche.trim().toLowerCase();
    return _consommables.filter(c => {
      if (_consoFiltreCat && c.categorie !== _consoFiltreCat) return false;
      if (recherche && !`${c.description} ${c.reference || ''}`.toLowerCase().includes(recherche)) return false;
      return true;
    }).sort((a, b) => {
      const va = _consoValeurTri(a, _consoTriCol);
      const vb = _consoValeurTri(b, _consoTriCol);
      if (va < vb) return _consoTriDir === 'asc' ? -1 : 1;
      if (va > vb) return _consoTriDir === 'asc' ?  1 : -1;
      return 0;
    });
  }

  function _exporterConsommablesCSV() {
    const SEP = ';';
    const esc = v => {
      if (v === null || v === undefined) return '';
      const s = String(v);
      return (s.includes(SEP) || s.includes('"') || s.includes('\n'))
        ? '"' + s.replace(/"/g, '""') + '"'
        : s;
    };

    const champs = ['categorie', 'description', 'reference', 'qte', 'seuil_alerte', 'dernier_prix'];
    const entetes = ['Catégorie', 'Description', 'Référence', 'Qté', 'Seuil alerte', 'Dernier prix (€)'];

    const lignesData = _consommablesFiltresTries().map(c => {
      const dp = _consoDernierPrix(c.id);
      const row = { ...c, dernier_prix: dp != null ? dp.toFixed(2) : '' };
      return champs.map(f => esc(row[f])).join(SEP);
    });

    const lignes = [entetes.join(SEP), ...lignesData];
    const dateStr = CalculsStock.dateLocale();
    const blob = new Blob(['﻿' + lignes.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const lien = Object.assign(document.createElement('a'), { href: url, download: `consommables-${dateStr}.csv` });
    document.body.appendChild(lien);
    lien.click();
    lien.remove();
    URL.revokeObjectURL(url);

    _notif(`Export réussi — ${lignesData.length} élément(s) téléchargé(s)`, 'succes');
  }

  function _imprimerConsommables() {
    const logoUrl = new URL('../assets/Logo_LBF.png', window.location.href).href;
    const resultats = _consommablesFiltresTries();

    const filtresActifs = [];
    if (_consoFiltreCat)      filtresActifs.push(`Catégorie : ${_consoFiltreCat}`);
    if (_consoRecherche.trim()) filtresActifs.push(`Recherche : "${_consoRecherche.trim()}"`);

    const dateStr = new Date().toLocaleDateString('fr-FR', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });

    const enTetes = `<tr><th>Catégorie</th><th>Description</th><th>Référence</th><th>Qté</th><th>Seuil alerte</th><th>Dernier prix</th></tr>`;
    const lignes = resultats.map(c => {
      const dp = _consoDernierPrix(c.id);
      return `<tr>
        <td>${_e(c.categorie)}</td>
        <td>${_e(c.description)}</td>
        <td>${_e(c.reference || '—')}</td>
        <td>${c.qte ?? 0}</td>
        <td>${c.seuil_alerte ?? 0}</td>
        <td>${dp != null ? dp.toFixed(2) + ' €' : '—'}</td>
      </tr>`;
    }).join('');

    const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <title>Consommables — Le Bras Frères</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; font-size: 11px; color: #222; padding: 16px; }
    .entete { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; border-bottom: 3px solid #d22323; padding-bottom: 10px; }
    .entete > div { flex: 1; }
    .entete > div:nth-child(2) { text-align: center; }
    .entete .hdr-titre { font-size: 15px; font-weight: bold; color: #222; }
    .entete .hdr-sous  { font-size: 11px; color: #666; margin-top: 2px; }
    .entete .meta { font-size: 10px; color: #888; margin-top: 2px; }
    .entete .edate { font-size: 10px; color: #888; text-align: right; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #222; color: white; padding: 5px 6px; text-align: left; font-size: 10px; white-space: nowrap; }
    td { padding: 4px 6px; border-bottom: 1px solid #e0e0e0; vertical-align: top; }
    tr:nth-child(even) td { background: #f7f7f7; }
    @page { margin: 1.2cm; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="entete">
    <div><img src="${logoUrl}" alt="LBF" style="height:36px;object-fit:contain;display:block"></div>
    <div>
      <div class="hdr-titre">Stock Métallerie</div>
      <div class="hdr-sous">Consommables</div>
      <div class="meta">${resultats.length} élément(s)${filtresActifs.length ? ` · Filtres : ${filtresActifs.join(' · ')}` : ''}</div>
    </div>
    <div class="edate">Imprimé le<br>${dateStr}</div>
  </div>
  <table>
    <thead>${enTetes}</thead>
    <tbody>${lignes || '<tr><td colspan="6" style="text-align:center;padding:12px;color:#aaa">Aucun élément</td></tr>'}</tbody>
  </table>
  <script>window.onload = () => { window.print(); };<\/script>
</body>
</html>`;

    const w = window.open('', '_blank');
    if (!w) { _notif('Popup bloquée — autoriser les popups pour ce site', 'erreur'); return; }
    w.document.write(html);
    w.document.close();
  }

  function _rendreConsommables() {
    const wrap = document.getElementById('conso-tableau-wrap');
    if (!wrap) return;

    if (_consoFiltreCat && !_consommables.some(c => c.categorie === _consoFiltreCat)) _consoFiltreCat = '';
    document.querySelector('.conso-filtre-cat').innerHTML = ['', ..._categoriesConso()].map(c =>
      `<button class="conso-cat-btn${c === _consoFiltreCat ? ' actif' : ''}" data-conso-cat="${_e(c)}">${_e(c || 'Tous')}</button>`).join('');
    const lignes = _consommablesFiltresTries();
    _majBarreTel();
    if (_telephone.matches) {
      wrap.innerHTML = `<div class="fiches"><p class="fiches-total"><span>${lignes.length} référence${lignes.length > 1 ? 's' : ''}${_derniereMaj()}</span></p>${lignes.map(c => {
        const qte = c.qte ?? 0, bas = c.seuil_alerte > 0 && qte <= c.seuil_alerte;
        return `<div class="conso-fiche${bas ? ' bas' : ''}" data-conso-id="${_e(c.id)}">
          <button type="button" data-conso-action="options" aria-expanded="false"><strong>${_e(c.description)}</strong><small>${_e([c.categorie, c.reference].filter(Boolean).join(' · '))}</small></button>
          <p><b>${qte}</b>${qte ? bas ? 'à racheter' : 'en stock' : 'rupture'}</p>
          <button type="button" class="conso-btn-moins" data-conso-action="moins-un" aria-label="Prendre 1 ${_e(c.description)}"${qte > 0 ? '' : ' disabled'}>−1</button>
          <div class="conso-options" hidden><label>Quantité en stock<input type="number" inputmode="numeric" min="0" step="1" value="${qte}" data-conso-field="qte"></label>
            <button type="button" data-conso-action="consommation">Sortir plusieurs</button><button type="button" data-conso-action="tendances">Tendances</button>
            <button type="button" data-conso-action="editer">Modifier</button><button type="button" data-conso-action="supprimer">Supprimer</button></div></div>`;
      }).join('') || '<p class="fiches-vide">Aucun consommable ne correspond.</p>'}</div>`;
      return;
    }

    const ind = col => {
      if (_consoTriCol !== col) return '<span class="tri-ind">⇅</span>';
      return `<span class="tri-ind">${_consoTriDir === 'asc' ? '▲' : '▼'}</span>`;
    };

    const thead = `<thead><tr>
      ${_CONSO_COLONNES.map(c => {
        const actif = _consoTriCol === c.col;
        return `<th data-conso-tri="${c.col}" class="${c.cls}${c.num ? ' conso-num' : ''}${actif ? ' conso-tri-actif' : ''}"><span class="th-label">${c.label} ${ind(c.col)}</span></th>`;
      }).join('')}
      <th class="conso-col-actions"></th>
    </tr></thead>`;

    let tbodyHtml;
    if (!lignes.length) {
      tbodyHtml = `<tbody><tr><td colspan="7" class="vide">Aucun consommable</td></tr></tbody>`;
    } else {
      tbodyHtml = '<tbody>' + lignes.map(c => {
        const bas = (c.seuil_alerte > 0 && c.qte <= c.seuil_alerte);
        const dernierPrix = _consoDernierPrix(c.id);
        return `<tr data-conso-id="${_e(c.id)}" class="${bas ? 'conso-ligne-alerte' : ''}">
          <td><span class="conso-badge-cat ${_consoCatClasse(c.categorie)}">${_e(c.categorie)}</span></td>
          <td class="conso-col-desc">
            ${_e(c.description)}
            <div class="conso-sub-mobile">${_e(c.reference || '')}</div>
          </td>
          <td class="conso-col-ref">${_e(c.reference || '—')}</td>
          <td class="conso-num conso-col-qte">
            <span class="conso-qte-groupe">
              <button class="conso-btn-moins" data-conso-action="moins-un" title="J'en prends un" aria-label="Prendre 1 ${_e(c.description)}"${c.qte > 0 ? '' : ' disabled'}>−1</button>
              <input type="number" class="conso-inline" min="0" step="1" value="${c.qte ?? 0}" data-conso-field="qte">
            </span>
            <div class="conso-sub-mobile">seuil ${c.seuil_alerte ?? 0}</div>
          </td>
          <td class="conso-num conso-col-seuil">${c.seuil_alerte ?? 0}</td>
          <td class="conso-num">${dernierPrix != null ? dernierPrix.toFixed(2) + ' €' : '—'}</td>
          <td class="conso-col-actions" style="text-align:center; white-space:nowrap">
            <button class="conso-btn-icone" title="Enregistrer une consommation" data-conso-action="consommation">↓</button>
            <button class="conso-btn-icone" title="Tendances" data-conso-action="tendances">📈</button>
            <button class="conso-btn-icone" title="Modifier" data-conso-action="editer">✎</button>
            <button class="conso-btn-icone" title="Supprimer" data-conso-action="supprimer">🗑</button>
          </td>
        </tr>`;
      }).join('') + '</tbody>';
    }

    wrap.innerHTML = `<table class="tableau" id="conso-tableau">${thead}${tbodyHtml}</table>`;

    wrap.querySelectorAll('th[data-conso-tri]').forEach(th => {
      th.addEventListener('click', () => {
        const col = th.dataset.consoTri;
        if (_consoTriCol === col) {
          _consoTriDir = _consoTriDir === 'asc' ? 'desc' : 'asc';
        } else {
          _consoTriCol = col;
          _consoTriDir = 'asc';
        }
        _rendreConsommables();
      });
    });

    const nbBas = _consommables.filter(c => c.seuil_alerte > 0 && c.qte <= c.seuil_alerte).length;
    const badge = document.getElementById('badge-conso-bas');
    if (badge) {
      badge.style.display = nbBas ? 'inline-flex' : 'none';
      const nb = badge.querySelector('.conso-bas-nb');
      if (nb) nb.textContent = nbBas;
    }
  }

  /** Suggestions Description/Référence — dropdown maison (le <datalist> natif est trop
   *  inconsistant sur mobile, notamment iOS Safari qui ne l'affiche quasiment jamais). */
  function _consoValeursExistantes(champ) {
    return [...new Set(_consommables.map(c => c[champ]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  }

  function _brancherAutocompleteConso(inputId, suggestId, champ, onSelect) {
    const input = document.getElementById(inputId);
    const box   = document.getElementById(suggestId);
    if (!input || !box) return;

    const fermer = () => { box.classList.remove('open'); box.innerHTML = ''; };

    const afficher = () => {
      const val = input.value.trim().toLowerCase();
      const valeurs = _consoValeursExistantes(champ)
        .filter(v => !val || v.toLowerCase().includes(val))
        .slice(0, 8);
      if (!valeurs.length) { fermer(); return; }
      box.innerHTML = valeurs.map(v => `<div class="conso-suggest-item">${_e(v)}</div>`).join('');
      box.classList.add('open');
    };

    input.addEventListener('input', afficher);
    input.addEventListener('focus', afficher);
    input.addEventListener('blur', () => setTimeout(fermer, 150));

    box.addEventListener('mousedown', e => {
      const item = e.target.closest('.conso-suggest-item');
      if (!item) return;
      e.preventDefault();
      input.value = item.textContent;
      fermer();
      onSelect?.(item.textContent);
    });
  }

  function _ouvrirModaleConsommable(id = null) {
    const m = document.getElementById('m-consommable');
    if (!m) return;
    const c = id ? _consommables.find(x => x.id === id) : null;

    document.getElementById('conso-modale-titre').textContent = c ? 'Modifier le consommable' : 'Ajouter un consommable';
    document.getElementById('conso-id').value          = c ? c.id : '';
    const selCategorie = document.getElementById('conso-categorie');
    selCategorie.innerHTML = _htmlOptionsCategories(c ? c.categorie : 'Plasma');
    _majChampCategorie(selCategorie);
    document.getElementById('conso-reference').value    = c ? (c.reference || '') : '';
    document.getElementById('conso-description').value  = c ? c.description  : '';
    document.getElementById('conso-qte').value          = c ? c.qte          : 0;
    document.getElementById('conso-seuil').value        = c ? c.seuil_alerte : 0;

    // La zone "1er achat" ne sert qu'à la création (le stock initial n'a pas
    // encore d'historique de mouvement) — masquée en modification.
    const zone1erAchat = document.getElementById('conso-zone-1er-achat');
    if (zone1erAchat) zone1erAchat.style.display = c ? 'none' : '';
    document.getElementById('conso-date-achat').value = c ? '' : CalculsStock.dateLocale();
    document.getElementById('conso-prix-achat').value = '';

    m.classList.add('open');
  }

  async function _enregistrerConsommable() {
    const id          = document.getElementById('conso-id').value.trim();
    const categorie   = _lireCategorie(document.getElementById('conso-categorie'));
    const reference   = document.getElementById('conso-reference').value.trim() || null;
    const description = document.getElementById('conso-description').value.trim();
    const qte         = parseInt(document.getElementById('conso-qte').value, 10) || 0;
    const seuil       = parseInt(document.getElementById('conso-seuil').value, 10) || 0;

    if (!categorie) { _notif('Donnez un nom à la nouvelle catégorie', 'erreur'); return; }
    if (!description) { _notif('La description est obligatoire', 'erreur'); return; }

    const data = { categorie, reference, description, qte, seuil_alerte: seuil };

    try {
      let consoId = id;
      if (id) {
        const maj = await window.SB.mettreAJour('consommables', id, data);
        const i = _consommables.findIndex(c => c.id === id);
        if (i !== -1) _consommables[i] = maj;
      } else {
        const cree = await window.SB.inserer('consommables', data);
        _consommables.push(cree);
        consoId = cree.id;

        // Trace le stock initial comme premier achat si un prix a été renseigné
        const dateAchat = document.getElementById('conso-date-achat').value;
        const prixAchat = parseFloat(document.getElementById('conso-prix-achat').value);
        if (qte > 0 && !isNaN(prixAchat)) {
          const mvt = await window.SB.inserer('consommables_mouvements', {
            consommable_id: consoId, type: 'achat', quantite: qte,
            prix_unitaire: prixAchat, date_mouvement: dateAchat || CalculsStock.dateLocale(),
          });
          _consoMouvements.push(mvt);
        }
      }
      document.getElementById('m-consommable').classList.remove('open');
      _rendreConsommables();
      _notif('Consommable enregistré', 'ok');
    } catch (e) {
      _notif('Erreur : ' + e.message, 'erreur');
    }
  }

  async function _supprimerConsommable(id) {
    if (!confirm('Supprimer définitivement ce consommable ? (son historique d\'achats/consommations sera aussi supprimé)')) return;
    try {
      await window.SB.supprimer('consommables', id);
      _consommables = _consommables.filter(c => c.id !== id);
      _consoMouvements = _consoMouvements.filter(m => m.consommable_id !== id);
      _rendreConsommables();
    } catch (e) {
      _notif('Erreur : ' + e.message, 'erreur');
    }
  }

  /** Enregistre des achats/consommations et met à jour les quantités, en une seule opération. */
  async function _mouvementerConsommables(mouvements) {
    const res = await window.SB.rpc('mouvementer_consommables', { p_mouvements: mouvements });
    res.forEach(({ mouvement, consommable }) => {
      _consoMouvements.push(mouvement);
      const i = _consommables.findIndex(x => x.id === consommable.id);
      if (i !== -1) _consommables[i] = consommable;
    });
  }

  /** Bouton « −1 » : enregistre une consommation immédiate, annulable depuis la notification. */
  async function _prendreUn(id) {
    try {
      await _mouvementerConsommables([{
        consommable_id: id, type: 'consommation', quantite: 1, date_mouvement: CalculsStock.dateLocale(),
      }]);
    } catch (e) { return _notif('Non enregistré — ' + e.message, 'erreur'); }
    const mvt = _consoMouvements.at(-1);
    const c   = _consommables.find(x => x.id === id);
    _rendreConsommables();
    _notif(`−1 ${c.description} · reste ${c.qte}`, 'succes', { label: 'Annuler', action: () => _annulerConsommation(mvt) });
  }

  async function _annulerConsommation(mvt) {
    try {
      const maj = await window.SB.rpc('annuler_consommation', { p_mouvement: mvt.id });
      _consoMouvements = _consoMouvements.filter(m => m.id !== mvt.id);
      const i = _consommables.findIndex(x => x.id === maj.id);
      if (i !== -1) _consommables[i] = maj;
      _rendreConsommables();
      _notif(`Annulé · ${maj.description} : ${maj.qte} en stock`, 'info');
    } catch (e) { _notif('Annulation impossible — ' + e.message, 'erreur'); }
  }

  async function _majQteConsommable(id, qte) {
    try {
      const maj = await window.SB.mettreAJour('consommables', id, { qte });
      const i = _consommables.findIndex(c => c.id === id);
      if (i !== -1) _consommables[i] = maj;
      _rendreConsommables();
    } catch (e) {
      _notif('Erreur : ' + e.message, 'erreur');
    }
  }

  /* ── Commande (achat multi-références) ─────────────────────────── */

  /** Catégories de départ, puis celles créées à l'ajout d'une référence. */
  function _categoriesConso() {
    const base = ['Plasma', 'Finitions', 'Soudure'];
    const autres = new Set([..._consommables, ..._ccoPending].map(c => c.categorie).filter(c => c && !base.includes(c)));
    return [...base, ...[...autres].sort((a, b) => a.localeCompare(b, 'fr'))];
  }

  const _NOUVELLE_CATEGORIE = '__nouvelle__';

  const _htmlOptionsCategories = (choisie = '') => _categoriesConso().map(c => `<option value="${_e(c)}"${c === choisie ? ' selected' : ''}>${_e(c)}</option>`).join('')
    + `<option value="${_NOUVELLE_CATEGORIE}">+ Nouvelle catégorie…</option>`;

  /** Affiche ou retire le champ de saisie d'une nouvelle catégorie, sous la liste. */
  function _majChampCategorie(select) {
    let champ = select.parentElement.querySelector('.conso-cat-nouvelle');
    if (select.value !== _NOUVELLE_CATEGORIE) return champ?.remove();
    if (champ) return;
    champ = Object.assign(document.createElement('input'), { type: 'text', className: 'conso-cat-nouvelle', maxLength: 40, placeholder: 'Nom de la catégorie *' });
    champ.setAttribute('aria-label', 'Nom de la nouvelle catégorie');
    select.after(champ);
    champ.focus();
  }

  /** Catégorie choisie ou saisie ; une catégorie déjà existante n'est pas créée en double. */
  function _lireCategorie(select) {
    if (!select) return '';
    if (select.value !== _NOUVELLE_CATEGORIE) return select.value;
    const nom = (select.parentElement.querySelector('.conso-cat-nouvelle')?.value || '').trim().replace(/\s+/g, ' ');
    const cle = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return _categoriesConso().find(c => cle(c) === cle(nom)) || nom.charAt(0).toUpperCase() + nom.slice(1);
  }


  // Nouvelles références saisies dans la commande en cours (pas encore en base) —
  // proposées dans la liste de choix des autres lignes le temps de la saisie.
  let _ccoPending = [];
  let _ccoPendingSeq = 0;

  /** Libellé "Référence — Description" (ou juste la description si pas de référence). */
  function _consoLabelRefDesc(c) {
    return c.reference ? `${c.reference} — ${c.description}` : c.description;
  }

  function _optionsConsommablesTriees() {
    return [..._consommables].sort((a, b) => (a.description || '').localeCompare(b.description || '', 'fr'));
  }

  function _htmlOptionsConsommables(selectionId = '', categorie = '') {
    const existants = _optionsConsommablesTriees()
      .filter(c => !categorie || c.categorie === categorie)
      .map(c => `<option value="${_e(c.id)}"${c.id === selectionId ? ' selected' : ''}>${_e(_consoLabelRefDesc(c))}</option>`)
      .join('');
    const pendantes = _ccoPending
      .filter(p => !categorie || p.categorie === categorie)
      .map(p => `<option value="${_e(p.id)}"${p.id === selectionId ? ' selected' : ''}>🆕 ${_e(_consoLabelRefDesc(p))}</option>`)
      .join('');
    return '<option value="">— Choisir —</option>' + existants
      + (pendantes ? `<optgroup label="Nouvelles (cette commande)">${pendantes}</optgroup>` : '');
  }

  /** Rafraîchit tous les select "référence existante" de la commande (nouvelles refs en attente incluses). */
  function _ccoRafraichirSelects() {
    document.querySelectorAll('#cco-lignes-tbody select.cco-select').forEach(sel => {
      const categorie = sel.closest('.cco-cell-ref')?.querySelector('.cco-categorie')?.value || '';
      sel.innerHTML = _htmlOptionsConsommables(sel.value, categorie);
    });
  }

  /** Crée/actualise l'entrée "en attente" associée à une ligne en mode nouvelle référence. */
  function _ccoMajPending(tr) {
    const categorie   = _lireCategorie(tr.querySelector('.cco-nouv-categorie'));
    const reference   = tr.querySelector('.cco-nouv-reference')?.value.trim() || '';
    const description = tr.querySelector('.cco-nouv-description')?.value.trim() || '';

    if (!description) {
      if (tr.dataset.pendingId) {
        _ccoPending = _ccoPending.filter(p => p.id !== tr.dataset.pendingId);
        delete tr.dataset.pendingId;
        _ccoRafraichirSelects();
      }
      return;
    }

    let entry = tr.dataset.pendingId ? _ccoPending.find(p => p.id === tr.dataset.pendingId) : null;
    if (!entry) {
      entry = { id: `pending:${_ccoPendingSeq++}`, categorie, reference, description };
      _ccoPending.push(entry);
      tr.dataset.pendingId = entry.id;
    } else {
      entry.categorie = categorie;
      entry.reference = reference;
      entry.description = description;
    }
    _ccoRafraichirSelects();
  }

  /** Cellule "Référence" d'une ligne de commande — mode existant (catégorie puis référence) ou nouvelle réf. (mini-form). */
  function _htmlCelluleRefCommande(mode = 'existant') {
    if (mode === 'nouveau') {
      return `<div class="cco-cell cco-cell-ref" data-mode="nouveau">
        <label class="cco-mobile-label">Référence</label>
        <div style="display:flex;flex-direction:column;gap:4px">
          <div class="cco-nouv-ligne1">
            <select class="cco-nouv-categorie">
              ${_htmlOptionsCategories()}
            </select>
            <input type="text" class="cco-nouv-reference" placeholder="Référence">
          </div>
          <input type="text" class="cco-nouv-description" placeholder="Description *">
          <button type="button" class="cco-btn-toggle-mode" data-mode-cible="existant">↩ Référence existante</button>
        </div>
      </div>`;
    }
    return `<div class="cco-cell cco-cell-ref" data-mode="existant">
      <label class="cco-mobile-label">Référence</label>
      <select class="cco-categorie">
        <option value="">— Type de produit —</option>
        ${_categoriesConso().map(c => `<option value="${_e(c)}">${_e(c)}</option>`).join('')}
      </select>
      <select class="cco-select">${_htmlOptionsConsommables()}</select>
      <button type="button" class="cco-btn-toggle-mode" data-mode-cible="nouveau">+ Nouvelle référence</button>
    </div>`;
  }

  function _ajouterLigneCommandeConso() {
    const conteneur = document.getElementById('cco-lignes-tbody');
    if (!conteneur) return;
    const ligne = document.createElement('div');
    ligne.className = 'cco-ligne';
    ligne.innerHTML = `
      ${_htmlCelluleRefCommande('existant')}
      <div class="cco-cell cco-cell-qte">
        <label class="cco-mobile-label">Qté</label>
        <input type="number" class="cco-qte" min="1" step="1" value="1">
      </div>
      <div class="cco-cell cco-cell-prix">
        <label class="cco-mobile-label">Prix unit. (€)</label>
        <input type="number" class="cco-prix" min="0" step="0.01" placeholder="ex: 12.50">
      </div>
      <div class="cco-cell cco-cell-suppr">
        <button type="button" class="cco-btn-suppr" title="Retirer cette ligne">🗑</button>
      </div>`;
    conteneur.appendChild(ligne);
  }

  /** Bascule une ligne entre "référence existante" et "nouvelle référence". */
  function _basculerModeLigneCommande(ligne, mode) {
    const cell = ligne.querySelector('.cco-cell-ref[data-mode]');
    if (!cell) return;
    if (cell.dataset.mode === 'nouveau' && mode === 'existant' && ligne.dataset.pendingId) {
      _ccoPending = _ccoPending.filter(p => p.id !== ligne.dataset.pendingId);
      delete ligne.dataset.pendingId;
    }
    cell.outerHTML = _htmlCelluleRefCommande(mode);
    _ccoRafraichirSelects();
  }

  function _ouvrirModaleCommande() {
    const tbody = document.getElementById('cco-lignes-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    _ccoPending = [];
    _ccoPendingSeq = 0;
    _ajouterLigneCommandeConso();
    document.getElementById('cco-date').value = CalculsStock.dateLocale();
    document.getElementById('cco-fournisseur').value = '';
    document.getElementById('cco-ref-commande').value = '';
    document.getElementById('cco-erreur').classList.remove('visible');
    document.getElementById('m-conso-commande').classList.add('open');
  }

  async function _enregistrerCommande() {
    const erEl = document.getElementById('cco-erreur');
    erEl.classList.remove('visible');

    const date = document.getElementById('cco-date').value || CalculsStock.dateLocale();
    const fournisseur  = document.getElementById('cco-fournisseur').value.trim();
    const refCommande  = document.getElementById('cco-ref-commande').value.trim();
    const commentaire  = [fournisseur, refCommande].filter(Boolean).join(' — ') || null;

    const lignes = [...document.querySelectorAll('#cco-lignes-tbody .cco-ligne')].map(tr => {
      const cell = tr.querySelector('.cco-cell-ref[data-mode]');
      const base = {
        qte:  parseInt(tr.querySelector('.cco-qte').value, 10),
        prix: parseFloat(tr.querySelector('.cco-prix').value),
      };
      if (cell?.dataset.mode === 'nouveau') {
        return {
          ...base, nouveau: true, pendingId: tr.dataset.pendingId || null,
          categorie:   _lireCategorie(tr.querySelector('.cco-nouv-categorie')),
          reference:   tr.querySelector('.cco-nouv-reference')?.value.trim() || null,
          description: tr.querySelector('.cco-nouv-description')?.value.trim() || '',
        };
      }
      const selVal = tr.querySelector('.cco-select')?.value || '';
      // Une "nouvelle référence" saisie sur une autre ligne peut être choisie ici
      // depuis la liste — elle sera créée une seule fois puis réutilisée.
      const pendante = selVal.startsWith('pending:') ? _ccoPending.find(p => p.id === selVal) : null;
      if (pendante) {
        return {
          ...base, nouveau: true, pendingId: pendante.id,
          categorie: pendante.categorie, reference: pendante.reference, description: pendante.description,
        };
      }
      return { ...base, nouveau: false, id: selVal };
    });

    if (!lignes.length) { erEl.textContent = 'Ajoutez au moins une ligne.'; erEl.classList.add('visible'); return; }
    if (lignes.some(l => l.nouveau ? !l.description : !l.id)) {
      erEl.textContent = 'Sélectionnez une référence (ou renseignez la description de la nouvelle) pour chaque ligne.';
      erEl.classList.add('visible'); return;
    }
    if (lignes.some(l => l.nouveau && !l.categorie)) { erEl.textContent = 'Donnez un nom à la nouvelle catégorie.'; erEl.classList.add('visible'); return; }
    if (lignes.some(l => !l.qte || l.qte <= 0)) { erEl.textContent = 'Quantité invalide sur une des lignes.'; erEl.classList.add('visible'); return; }
    if (lignes.some(l => isNaN(l.prix) || l.prix < 0)) { erEl.textContent = 'Prix unitaire invalide sur une des lignes.'; erEl.classList.add('visible'); return; }

    try {
      const mouvements = [];
      const pendingCreated = {}; // pendingId -> id réel déjà créé (une même nouvelle réf. peut apparaître sur plusieurs lignes)
      for (const l of lignes) {
        let id = l.id;
        let c;
        if (l.nouveau) {
          if (l.pendingId && pendingCreated[l.pendingId]) {
            id = pendingCreated[l.pendingId];
            c = _consommables.find(x => x.id === id);
          } else {
            // Déjà créée par une tentative précédente interrompue ?
            c = _consommables.find(x => !x.qte && x.categorie === l.categorie
              && (x.reference || null) === l.reference && x.description === l.description);
            if (!c) {
              c = await window.SB.inserer('consommables', {
                categorie: l.categorie, reference: l.reference, description: l.description,
                qte: 0, seuil_alerte: 0,
              });
              _consommables.push(c);
            }
            id = c.id;
            if (l.pendingId) pendingCreated[l.pendingId] = id;
          }
        } else {
          c = _consommables.find(x => x.id === id);
          if (!c) continue;
        }
        mouvements.push({
          consommable_id: id, type: 'achat', quantite: l.qte, prix_unitaire: l.prix,
          date_mouvement: date, commentaire,
        });
      }
      await _mouvementerConsommables(mouvements);
      document.getElementById('m-conso-commande').classList.remove('open');
      _rendreConsommables();
      _notif(`Commande enregistrée — ${lignes.length} référence(s)`, 'ok');
    } catch (e) {
      erEl.textContent = 'Erreur : ' + e.message;
      erEl.classList.add('visible');
    }
  }

  function _ouvrirModaleConsommation(id) {
    const c = _consommables.find(x => x.id === id);
    if (!c) return;
    document.getElementById('cc-conso-id').value = id;
    document.getElementById('cc-info').textContent = `${_consoLabelRefDesc(c)} (stock actuel : ${c.qte ?? 0})`;
    document.getElementById('cc-qte').value = 1;
    document.getElementById('cc-date').value = CalculsStock.dateLocale();
    document.getElementById('cc-commentaire').value = '';
    document.getElementById('m-conso-consommation').classList.add('open');
  }

  async function _enregistrerConsommation() {
    const id  = document.getElementById('cc-conso-id').value;
    const qte = parseInt(document.getElementById('cc-qte').value, 10);
    const date = document.getElementById('cc-date').value || CalculsStock.dateLocale();
    const commentaire = document.getElementById('cc-commentaire').value.trim() || null;

    if (!qte || qte <= 0) { _notif('Quantité invalide', 'erreur'); return; }

    const c = _consommables.find(x => x.id === id);
    if (!c) return;

    try {
      await _mouvementerConsommables([{
        consommable_id: id, type: 'consommation', quantite: qte,
        date_mouvement: date, commentaire,
      }]);

      document.getElementById('m-conso-consommation').classList.remove('open');
      _rendreConsommables();
      _notif('Consommation enregistrée', 'ok');
    } catch (e) {
      _notif('Erreur : ' + e.message, 'erreur');
    }
  }

  /** Petit graphique en ligne (SVG inline, sans dépendance) — évolution du prix d'achat. */
  function _svgGraphiquePrix(achats) {
    const pts = achats.filter(m => m.prix_unitaire != null);
    if (pts.length < 2) return '<p style="color:#aaa;font-style:italic;text-align:center;padding:20px 0;margin:0">Pas assez d\'achats avec prix pour un graphique</p>';

    const W = 280, H = 130, padL = 34, padR = 8, padT = 10, padB = 18;
    const xs = pts.map(m => new Date(m.date_mouvement).getTime());
    const ys = pts.map(m => Number(m.prix_unitaire));
    const xMin = Math.min(...xs), xMax = Math.max(...xs);
    const yMin = Math.min(...ys), yMax = Math.max(...ys);
    const xR = xMax - xMin || 1, yR = yMax - yMin || 1;
    const xPix = t => padL + ((t - xMin) / xR) * (W - padL - padR);
    const yPix = v => H - padB - ((v - yMin) / yR) * (H - padT - padB);

    const poly = pts.map(m => `${xPix(new Date(m.date_mouvement).getTime()).toFixed(1)},${yPix(Number(m.prix_unitaire)).toFixed(1)}`).join(' ');
    const points = pts.map(m => {
      const x = xPix(new Date(m.date_mouvement).getTime()).toFixed(1);
      const y = yPix(Number(m.prix_unitaire)).toFixed(1);
      const titre = `${new Date(m.date_mouvement).toLocaleDateString('fr-FR')} — ${Number(m.prix_unitaire).toFixed(2)} €`;
      return `<circle cx="${x}" cy="${y}" r="3" fill="#d22323"><title>${_e(titre)}</title></circle>`;
    }).join('');

    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:130px">
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#ddd"/>
      <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#ddd"/>
      <text x="${padL - 4}" y="${padT + 6}" font-size="9" fill="#888" text-anchor="end">${yMax.toFixed(2)}€</text>
      <text x="${padL - 4}" y="${H - padB}" font-size="9" fill="#888" text-anchor="end">${yMin.toFixed(2)}€</text>
      <polyline points="${poly}" fill="none" stroke="#d22323" stroke-width="2"/>
      ${points}
      <text x="${padL}" y="${H - 4}" font-size="9" fill="#888">${new Date(xMin).toLocaleDateString('fr-FR')}</text>
      <text x="${W - padR}" y="${H - 4}" font-size="9" fill="#888" text-anchor="end">${new Date(xMax).toLocaleDateString('fr-FR')}</text>
    </svg>`;
  }

  /** Petit graphique en barres (SVG inline) — quantités consommées dans le temps. */
  function _svgGraphiqueConso(consos) {
    if (!consos.length) return '<p style="color:#aaa;font-style:italic;text-align:center;padding:20px 0;margin:0">Aucune consommation enregistrée</p>';

    // Agrégation par mois (clé "YYYY-MM")
    const parMois = {};
    consos.forEach(m => {
      const d = new Date(m.date_mouvement);
      const cle = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      parMois[cle] = (parMois[cle] || 0) + Number(m.quantite);
    });
    const mois = Object.keys(parMois).sort();
    const valeurs = mois.map(cle => parMois[cle]);
    const max = Math.max(...valeurs);
    const libelleMois = cle => {
      const [an, m] = cle.split('-');
      return new Date(Number(an), Number(m) - 1, 1).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' });
    };

    const W = 280, H = 130, padL = 28, padR = 8, padT = 10, padB = 18;
    const n = mois.length;
    const slot = (W - padL - padR) / n;
    const barW = Math.max(6, Math.min(30, slot - 6));

    const barres = mois.map((cle, i) => {
      const v = parMois[cle];
      const h = (v / (max || 1)) * (H - padT - padB);
      const x = padL + i * slot + (slot - barW) / 2;
      const y = H - padB - h;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" fill="#e67e22"><title>${_e(libelleMois(cle))} — ${v}</title></rect>
        <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 3).toFixed(1)}" font-size="8" fill="#666" text-anchor="middle">${v}</text>`;
    }).join('');

    const xLabels = (n <= 6 ? mois : [mois[0], mois[Math.floor(n / 2)], mois[n - 1]]).map(cle => {
      const i = mois.indexOf(cle);
      const x = padL + i * slot + slot / 2;
      return `<text x="${x.toFixed(1)}" y="${H - 4}" font-size="8" fill="#888" text-anchor="middle">${_e(libelleMois(cle))}</text>`;
    }).join('');

    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:130px">
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#ddd"/>
      <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#ddd"/>
      <text x="${padL - 4}" y="${padT + 6}" font-size="9" fill="#888" text-anchor="end">${max}</text>
      <text x="${padL - 4}" y="${H - padB}" font-size="9" fill="#888" text-anchor="end">0</text>
      ${barres}
      ${xLabels}
    </svg>`;
  }

  function _ouvrirModaleTendances(id) {
    const c = _consommables.find(x => x.id === id);
    if (!c) return;
    const mouvements = _consoMouvementsDe(id);
    const achats = mouvements.filter(m => m.type === 'achat');
    const consos = mouvements.filter(m => m.type === 'consommation');

    document.getElementById('ct-titre').textContent = `Tendances — ${c.description}`;

    // Prix : dernier, moyen, fréquence d'achat moyenne
    const prixConnus = achats.filter(m => m.prix_unitaire != null);
    const dernierPrix = prixConnus.length ? prixConnus[prixConnus.length - 1].prix_unitaire : null;
    const prixMoyen = prixConnus.length ? prixConnus.reduce((s, m) => s + Number(m.prix_unitaire), 0) / prixConnus.length : null;
    let freqAchatJours = null;
    if (achats.length > 1) {
      const premiere = new Date(achats[0].date_mouvement);
      const derniere = new Date(achats[achats.length - 1].date_mouvement);
      freqAchatJours = Math.round((derniere - premiere) / 86400000 / (achats.length - 1));
    }

    // Consommation : total, moyenne mensuelle (sur la période couverte)
    const totalConso = consos.reduce((s, m) => s + Number(m.quantite), 0);
    let consoMoisMoyenne = null;
    if (consos.length) {
      const premiere = new Date(consos[0].date_mouvement);
      const derniere = new Date(consos[consos.length - 1].date_mouvement);
      const moisEcoules = Math.max(1, (derniere - premiere) / 86400000 / 30);
      consoMoisMoyenne = (totalConso / moisEcoules).toFixed(1);
    }

    const carte = (label, val) => `<div class="ct-carte"><div class="ct-label">${label}</div><div class="ct-val">${val}</div></div>`;
    document.getElementById('ct-stats').innerHTML = [
      carte('Stock actuel', c.qte ?? 0),
      carte('Dernier prix payé', dernierPrix != null ? dernierPrix.toFixed(2) + ' €' : '—'),
      carte('Prix moyen', prixMoyen != null ? prixMoyen.toFixed(2) + ' €' : '—'),
      carte('Fréquence d\'achat', freqAchatJours != null ? freqAchatJours + ' j' : '—'),
      carte('Conso. totale', totalConso),
      carte('Conso. moyenne / mois', consoMoisMoyenne != null ? consoMoisMoyenne : '—'),
    ].join('');

    document.getElementById('ct-graphiques').innerHTML = `
      <div class="ct-graph-bloc">
        <div class="ct-graph-titre">Évolution du prix d'achat</div>
        ${_svgGraphiquePrix(achats)}
      </div>
      <div class="ct-graph-bloc">
        <div class="ct-graph-titre">Consommation</div>
        ${_svgGraphiqueConso(consos)}
      </div>`;

    if (!mouvements.length) {
      document.getElementById('ct-historique').innerHTML = '<p style="color:#aaa;font-style:italic;text-align:center;padding:20px">Aucun mouvement enregistré</p>';
    } else {
      const lignes = [...mouvements].reverse().map(m => `<tr>
        <td>${new Date(m.date_mouvement).toLocaleDateString('fr-FR')}</td>
        <td class="ct-type-${m.type}">${m.type === 'achat' ? 'Achat' : 'Consommation'}</td>
        <td>${m.quantite}</td>
        <td>${m.prix_unitaire != null ? Number(m.prix_unitaire).toFixed(2) + ' €' : '—'}</td>
        <td>${_e(m.commentaire || '')}</td>
      </tr>`).join('');
      document.getElementById('ct-historique').innerHTML = `<table>
        <thead><tr><th>Date</th><th>Type</th><th>Qté</th><th>Prix unit.</th><th>Commentaire</th></tr></thead>
        <tbody>${lignes}</tbody>
      </table>`;
    }

    document.getElementById('m-conso-tendances').classList.add('open');
  }

  function _attacherEvenementsConsommables() {
    document.getElementById('btn-commande-consommables')?.addEventListener('click', _ouvrirModaleCommande);
    document.getElementById('btn-imprimer-consommables')?.addEventListener('click', _imprimerConsommables);
    document.getElementById('btn-exporter-consommables')?.addEventListener('click', _exporterConsommablesCSV);

    document.getElementById('cco-btn-ajouter-ligne')?.addEventListener('click', _ajouterLigneCommandeConso);
    document.getElementById('cco-lignes-tbody')?.addEventListener('click', e => {
      const btnSuppr = e.target.closest('.cco-btn-suppr');
      if (btnSuppr) { btnSuppr.closest('.cco-ligne')?.remove(); return; }
      const btnMode = e.target.closest('.cco-btn-toggle-mode');
      if (btnMode) _basculerModeLigneCommande(btnMode.closest('.cco-ligne'), btnMode.dataset.modeCible);
    });
    document.getElementById('cco-lignes-tbody')?.addEventListener('input', e => {
      if (!e.target.matches('.cco-nouv-reference, .cco-nouv-description, .cco-nouv-categorie, .conso-cat-nouvelle')) return;
      _ccoMajPending(e.target.closest('.cco-ligne'));
    });
    document.getElementById('cco-lignes-tbody')?.addEventListener('change', e => {
      if (e.target.matches('.cco-nouv-categorie')) { _majChampCategorie(e.target); _ccoMajPending(e.target.closest('.cco-ligne')); return; }
      if (e.target.matches('.cco-categorie')) {
        const sel = e.target.closest('.cco-cell-ref')?.querySelector('.cco-select');
        if (sel) sel.innerHTML = _htmlOptionsConsommables('', e.target.value);
      }
    });

    _brancherAutocompleteConso('conso-description', 'conso-suggest-description', 'description');
    _brancherAutocompleteConso('conso-reference', 'conso-suggest-reference', 'reference', valeur => {
      // Une référence est normalement unique — en sélectionner une déjà
      // connue rappatrie automatiquement sa description.
      const match = _consommables.find(c => c.reference === valeur);
      if (match) document.getElementById('conso-description').value = match.description || '';
    });

    document.querySelector('#m-consommable .btn-soumettre-conso')?.addEventListener('click', _enregistrerConsommable);
    document.querySelector('#m-conso-commande .btn-soumettre-commande')?.addEventListener('click', _enregistrerCommande);
    document.querySelector('#m-conso-consommation .btn-soumettre-consommation')?.addEventListener('click', _enregistrerConsommation);

    document.querySelector('.conso-filtre-cat')?.addEventListener('click', e => {
      const btn = e.target.closest('.conso-cat-btn');
      if (!btn) return;
      _consoFiltreCat = btn.dataset.consoCat;
      _rendreConsommables();
    });
    document.getElementById('conso-categorie')?.addEventListener('change', e => _majChampCategorie(e.target));

    document.getElementById('conso-recherche')?.addEventListener('input', e => {
      _consoRecherche = e.target.value;
      _rendreConsommables();
    });

    const wrap = document.getElementById('conso-tableau-wrap');
    if (wrap) {
      wrap.addEventListener('change', e => {
        const tr = e.target.closest('[data-conso-id]');
        if (!tr || e.target.dataset.consoField !== 'qte') return;
        _majQteConsommable(tr.dataset.consoId, parseInt(e.target.value, 10) || 0);
      });
      wrap.addEventListener('click', e => {
        const btn = e.target.closest('button[data-conso-action]');
        if (!btn) return;
        const tr = e.target.closest('[data-conso-id]');
        if (!tr) return;
        const id = tr.dataset.consoId;
        if (btn.dataset.consoAction === 'options') {
          const z = tr.querySelector('.conso-options');
          z.hidden = !z.hidden;
          return btn.setAttribute('aria-expanded', !z.hidden);
        }
        if (btn.dataset.consoAction === 'editer')       _ouvrirModaleConsommable(id);
        if (btn.dataset.consoAction === 'supprimer')    _supprimerConsommable(id);
        if (btn.dataset.consoAction === 'moins-un')     _prendreUn(id);
        if (btn.dataset.consoAction === 'consommation') _ouvrirModaleConsommation(id);
        if (btn.dataset.consoAction === 'tendances')    _ouvrirModaleTendances(id);
      });
    }
  }

  let _libQr = null;
  function _chargerLibQr() {
    return _libQr ??= new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = '../js/vendor/qrcode-generator-1.4.4.js';
      s.onload = ok;
      s.onerror = () => { _libQr = null; ko(new Error('bibliothèque QR introuvable')); };
      document.head.append(s);
    });
  }

  /** Étiquettes QR des zones, au format planche A4 de 8 (99,1 × 67,7 mm). */
  async function _imprimerEtiquettes(zones) {
    if (!zones.length) return _notif('Aucune zone à étiqueter', 'alerte');
    const w = window.open('', '_blank'); // avant tout await, sinon le navigateur bloque la fenêtre
    if (!w) return _notif('Popup bloquée — autoriser les popups pour ce site', 'erreur');
    try { await _chargerLibQr(); } catch(e) { w.close(); return _notif('Étiquettes impossibles — ' + e.message, 'erreur'); }

    const logoUrl = new URL('../assets/Icone_LBF.png', window.location.href).href;
    const etiquettes = zones.map(({ rack, allee }) => {
      const url = new URL('stock.html', window.location.href);
      url.search = new URLSearchParams({ zone: rack.id, ...(allee && { allee }) });
      url.hash = '';
      const qr = window.qrcode(0, 'H'); // correction maximale : le logo masque le centre
      qr.addData(url.href);
      qr.make();
      return `<div class="et"><b>${_e(rack.nom)}${allee ? ` · Allée ${allee}` : ''}</b>
        <div class="qr">${qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}<img src="${logoUrl}" alt=""></div>
        <span>Scannez-moi</span></div>`;
    });
    const pages = [];
    for (let i = 0; i < etiquettes.length; i += 8) pages.push(`<section>${etiquettes.slice(i, i + 8).join('')}</section>`);

    w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>Étiquettes QR — Stock Métallerie</title><style>
      @page { size: A4; margin: 0; }
      * { box-sizing: border-box; margin: 0; }
      body { font-family: Arial, sans-serif; color: #000; }
      .info { padding: 12px 16px; background: #fff3cd; font-size: 14px; line-height: 1.5; }
      section { width: 210mm; height: 296mm; padding: 13mm 4.65mm; display: grid; grid-template: repeat(4, 67.7mm) / repeat(2, 99.1mm); column-gap: 2.5mm; break-after: page; }
      section:last-of-type { break-after: auto; }
      .et { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2.5mm; padding: 2mm 4mm; overflow: hidden; text-align: center; }
      .et b { font-size: 24pt; line-height: 1; white-space: nowrap; }
      .et span { font-size: 13pt; line-height: 1; font-weight: bold; }
      .qr { position: relative; width: 44mm; height: 44mm; }
      .qr svg { display: block; width: 100%; height: 100%; }
      .qr img { position: absolute; inset: 0; margin: auto; width: 9mm; height: 9mm; padding: .7mm; background: #fff; object-fit: contain; }
      @media screen { .et { outline: 1px dashed #bbb; } }
      @media print { .info { display: none; } }
    </style></head><body>
      <div class="info">Planche de 8 étiquettes (99,1 × 67,7 mm) ou papier ordinaire. Imprimer à <strong style="display:inline;font-size:inherit">100 %</strong>, sans ajustement à la page.
      ${window.location.pathname.includes('/dev/') ? '<br><strong style="display:inline;font-size:inherit">Version de test : ces étiquettes ouvrent le site de test. Ne pas les coller à l\'atelier.</strong>' : ''}</div>
      ${pages.join('')}
      <script>window.onload = () => window.print();<\/script></body></html>`);
    w.document.close();
  }

  async function _imprimerPlanStock() {
    const logoUrl = new URL('../assets/Logo_LBF.png', window.location.href).href;
    const img = _chargerPlanImg() || PLAN_PROVISOIRE_SRC;
    const date = new Date().toLocaleString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

    // Dimensions réelles de l'image pour caler le cadre exactement sur son
    // ratio — indispensable pour que tout tienne sur une seule page A4 et
    // que les marqueurs SVG (positionnés en %) restent alignés.
    const { w: imgW, h: imgH } = await new Promise(resolve => {
      const probe = new Image();
      probe.onload  = () => resolve({ w: probe.naturalWidth || 820, h: probe.naturalHeight || 520 });
      probe.onerror = () => resolve({ w: 820, h: 520 });
      probe.src = img;
    });
    // Zone imprimable A4 paysage (297×210 mm, marges 10 mm) moins la place de l'en-tête
    const MAX_W_MM = 277, MAX_H_MM = 155;
    const ratio  = imgW / imgH;
    let finalW = MAX_W_MM, finalH = MAX_W_MM / ratio;
    if (finalH > MAX_H_MM) { finalH = MAX_H_MM; finalW = MAX_H_MM * ratio; }

    const html = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8"><title>Plan de stockage — LBF</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:Arial,sans-serif;font-size:12px;color:#222;padding:20px 28px}
  .hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;border-bottom:3px solid #d22323;padding-bottom:10px}
  .hdr>div{flex:1}
  .hdr>div:nth-child(2){text-align:center}
  .hdr>div:nth-child(2) .hdr-titre{font-size:15px;font-weight:bold;color:#222}
  .hdr>div:nth-child(2) .hdr-sous{font-size:11px;color:#666;margin-top:2px}
  .hdr>div:last-child{text-align:right;font-size:10px;color:#888}
  .wrap { width: ${finalW}mm; height: ${finalH}mm; margin: 0 auto; }
  .wrap img { display: block; width: 100%; height: 100%; border: 1px solid #ccc; }
  @media print{body{padding:10px 16px}@page{size:A4 landscape;margin:1cm}}
</style></head>
<body>
<div class="hdr">
  <div><img src="${logoUrl}" alt="LBF" style="height:38px;object-fit:contain;display:block"></div>
  <div><div class="hdr-titre">Stock Métallerie</div><div class="hdr-sous">Plan de stockage</div></div>
  <div>Imprimé le<br>${date}</div>
</div>
<div class="wrap">
  <img src="${img}" alt="Plan de stockage">
</div>
<script>window.onload = function() { window.print(); }<\/script>
</body></html>`;

    const win = window.open('', '_blank', 'width=1100,height=800');
    if (win) { win.document.write(html); win.document.close(); }
    else _notif('Fenêtre bloquée — autorisez les pop-ups pour ce site', 'alerte');
  }

  document.getElementById('btn-imprimer-plan')?.addEventListener('click', _imprimerPlanStock);

  // Sur mobile, le survol (title SVG) ne se déclenche pas au tap — on affiche
  // le descriptif dans une notification au clic/tap sur une pastille.
  document.getElementById('plan-stock-svg')?.addEventListener('click', e => {
    const cercle = e.target.closest('circle[data-rack-id]');
    if (!cercle) return;
    const rack = _racks.find(r => r.id === cercle.dataset.rackId);
    if (rack) _notif(_descriptifRack(rack), 'info');
  });

  /* ── Gestion admin du plan ───────────────────────────────────── */

  function _rendreAdminPlan() {
    const img       = _chargerPlanImg();
    const positions = _chargerPlanPos();
    const editor    = document.getElementById('admin-plan-editor');
    const btnClear  = document.getElementById('admin-plan-clear');
    const planImg   = document.getElementById('admin-plan-img');
    const planSvg   = document.getElementById('admin-plan-svg');
    const sel       = document.getElementById('admin-plan-rack-sel');

    if (sel) {
      sel.innerHTML = '<option value="">— Choisir —</option>'
        + [..._racks]
            .sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }))
            .map(r => `<option value="${_e(r.id)}">${_e(r.nom)}</option>`)
            .join('');
    }

    if (editor) editor.style.display = '';
    if (btnClear) btnClear.style.display = img ? '' : 'none';

    const src = img || PLAN_PROVISOIRE_SRC;
    if (planImg) planImg.src = src;
    if (planSvg) planSvg.innerHTML = _svgMarqueursPlan(positions, null, true);
  }

  function _attacherAdminPlan() {
    const input  = document.getElementById('admin-plan-input');
    const wrap   = document.getElementById('admin-plan-canvas-wrap');
    const status = document.getElementById('admin-plan-status');

    const _setStatus = (msg) => { if (status) status.textContent = msg; };

    input?.addEventListener('change', e => {
      const file = e.target.files[0];
      if (!file) return;
      input.value = '';
      _setStatus('⏳ Compression…');

      const reader = new FileReader();
      reader.onload = ev => {
        const raw = new Image();
        raw.onload = async () => {
          // Redimensionner à max 1 500 px en conservant le ratio
          const MAX   = 1500;
          const ratio = Math.min(MAX / raw.width, MAX / raw.height, 1);
          const w = Math.round(raw.width  * ratio);
          const h = Math.round(raw.height * ratio);
          const canvas = document.createElement('canvas');
          canvas.width  = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(raw, 0, 0, w, h);
          const imgData  = canvas.toDataURL('image/jpeg', 0.82);
          const kbAvant  = Math.round(ev.target.result.length * 0.75 / 1024);
          const kbApres  = Math.round(imgData.length         * 0.75 / 1024);

          _planImg = imgData;
          _setStatus('⏳ Enregistrement…');

          try {
            await window.SB.sauvegarderConfig('plan_image', imgData);
            _rendreAdminPlan();
            const gain = kbAvant > kbApres ? ` (${kbAvant} → ${kbApres} Ko)` : ` (${kbApres} Ko)`;
            _setStatus('');
            _notif(`Plan enregistré${gain}`, 'succes');
          } catch(err) {
            console.error('[Plan] Erreur sauvegarde image :', err);
            _rendreAdminPlan(); // afficher quand même en mémoire
            _setStatus('⚠ Non sauvegardé en base');
            _notif('Erreur — plan visible mais non persisté', 'alerte');
          }
        };
        raw.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('admin-plan-clear')?.addEventListener('click', async () => {
      _planImg = null;
      _planPos = {};
      _setStatus('⏳ Suppression…');
      try {
        await window.SB.sauvegarderConfig('plan_image', null);
        await Promise.all(_racks.map(r =>
          window.SB.mettreAJour('racks', r.id, { pos_x: null, pos_y: null })
        ));
        _rendreAdminPlan();
        _setStatus('');
        _notif('Plan supprimé', 'info');
      } catch(err) {
        console.error('[Plan] Erreur suppression :', err);
        _setStatus('⚠ Erreur lors de la suppression');
        _notif('Erreur lors de la suppression du plan', 'alerte');
      }
    });

    wrap?.addEventListener('click', e => {
      const rackId = document.getElementById('admin-plan-rack-sel')?.value;
      if (!rackId) { _notif('Sélectionnez une zone d\'abord', 'alerte'); return; }
      const rect = wrap.getBoundingClientRect();
      const x = +((e.clientX - rect.left)  / rect.width  * 100).toFixed(2);
      const y = +((e.clientY - rect.top)   / rect.height * 100).toFixed(2);
      const positions = _chargerPlanPos();
      positions[rackId] = { x, y };
      _sauvegarderPlanPos(positions);
      const planSvg = document.getElementById('admin-plan-svg');
      if (planSvg) planSvg.innerHTML = _svgMarqueursPlan(positions, null, true);
      const rack = _racks.find(r => r.id === rackId);
      _notif(`${rack?.nom || 'Zone'} placée sur le plan`, 'succes');
    });
  }

  /* ──────────────────────────────────────────────────────────────
     SUPPRESSION D'UNE BARRE
     ────────────────────────────────────────────────────────────── */

  /**
   * Ouvre la modale de confirmation de suppression
   * @param {string} id — BAR-XXXX ou TOL-XXXX
   */
  function _ouvrirConfirmationSuppression(id) {
    const el = _parId(id);
    if (!el) return;

    const mSup = document.getElementById('m-supprimer');
    if (!mSup) return;

    mSup.dataset.idEnCours = id;
    mSup.dataset.mode = 'archiver';

    // Titre et couleurs mode archivage
    const titre = document.getElementById('sup-titre');
    const info  = document.getElementById('sup-info-barre');
    const desc  = document.getElementById('sup-description');
    const btn   = document.getElementById('sup-btn-confirmer');

    if (titre) { titre.textContent = '📦 Archiver cet élément'; titre.style.color = 'var(--bleu-info)'; }
    if (info) {
      info.style.background = '#e8f0fe';
      info.style.border = '1px solid var(--bleu-info)';
      info.style.color = 'var(--bleu-info)';
      if (el.categorie === 'profil') {
        info.innerHTML = `<strong>${_e(el.id)}</strong> — ${_e(el.section_type)} ${_e(el.designation)} · ${el.longueur_m.toFixed(2)} m · ${_e(el.lieu_stockage)}`;
      } else {
        info.innerHTML = `<strong>${_e(el.id)}</strong> — Tôle ${el.epaisseur_mm} mm · ${el.largeur_mm}×${el.longueur_mm} mm · ${el.quantite} pièce(s) · ${_e(el.lieu_stockage)}`;
      }
    }
    if (desc) desc.innerHTML = `L'élément sera <strong>archivé</strong> et consultable dans l'onglet <em>Archivées</em>. Il ne sera plus visible dans le stock actif.`;
    if (btn) { btn.textContent = '📦 Archiver'; btn.className = 'btn-modale btn-modale-bleu btn-confirmer-sup'; }

    _fermerModale('m-modification');
    _ouvrirModale('m-supprimer');
  }

  function _ouvrirConfirmationSuppressionDefinitive(id) {
    const el = _parId(id);
    if (!el) return;

    const mSup = document.getElementById('m-supprimer');
    if (!mSup) return;

    mSup.dataset.idEnCours = id;
    mSup.dataset.mode = 'supprimer';

    const titre = document.getElementById('sup-titre');
    const info  = document.getElementById('sup-info-barre');
    const desc  = document.getElementById('sup-description');
    const btn   = document.getElementById('sup-btn-confirmer');

    if (titre) { titre.textContent = '🗑 Suppression définitive'; titre.style.color = 'var(--rouge)'; }
    if (info) {
      info.style.background = '#fde8e8';
      info.style.border = '1px solid var(--rouge)';
      info.style.color = 'var(--rouge)';
      if (el.categorie === 'profil') {
        info.innerHTML = `<strong>${_e(el.id)}</strong> — ${_e(el.section_type)} ${_e(el.designation)} · ${_e(el.lieu_stockage)}`;
      } else {
        info.innerHTML = `<strong>${_e(el.id)}</strong> — Tôle ${el.epaisseur_mm} mm · ${el.largeur_mm}×${el.longueur_mm} mm`;
      }
    }
    if (desc) desc.innerHTML = `Cette action est <strong>irréversible</strong>. L'élément sera définitivement supprimé de la base de données.`;
    if (btn) { btn.textContent = '🗑 Supprimer définitivement'; btn.className = 'btn-modale btn-modale-rouge btn-confirmer-sup'; }

    _ouvrirModale('m-supprimer');
  }

  /**
   * Exécute l'archivage ou la suppression définitive après confirmation
   */
  async function _confirmerSuppression() {
    const mSup = document.getElementById('m-supprimer');
    if (!mSup) return;

    const id   = mSup.dataset.idEnCours;
    const mode = mSup.dataset.mode || 'archiver';
    if (!id) return;

    if (mode === 'archiver') {
      // ── Archivage : PATCH statut → archivee ──────────────────
      const el = _parId(id);
      const longAvant = el?.longueur_m ?? 0;
      try {
        await window.SB.mettreAJour(_tableStock(id), id, { statut: 'archivee' });
        await _enregistrerHistorique(id, 'ARCHIVAGE', longAvant, 0,
          null, Auth.getSession()?.identifiant || null, null, 'Archivage manuel');
      } catch(e) { _echecEnregistrement(e); }
      // Mise à jour en mémoire
      const barre = _data.barres.find(b => b.id === id);
      if (barre) barre.statut = 'archivee';
      _fermerModale('m-supprimer');
      _peuplerFiltres();
      _filtrer();
      _majAlerteAttente();
      _notif(`${id} archivé`, 'succes');

    } else {
      // ── Suppression définitive : DELETE ──────────────────────
      try {
        await window.SB.supprimer(_tableStock(id), id);
      } catch(e) { _echecEnregistrement(e); }
      _data.barres = _data.barres.filter(b => b.id !== id);
      _fermerModale('m-supprimer');
      _peuplerFiltres();
      _filtrer();
      _majAlerteAttente();
      _notif(`${id} supprimé définitivement`, 'succes');
    }
  }


  /* ──────────────────────────────────────────────────────────────
     ZOOM IMAGE FICHE SECTION
     ────────────────────────────────────────────────────────────── */

  /**
   * Toggle zoom plein écran sur l'image de la fiche section
   * Identique au comportement de la bibliothèque (mfZoomImage)
   * @param {HTMLImageElement} img
   */
  function _zoomImage(img) {
    const estZoom = img.dataset.zoom === '1';

    if (estZoom) {
      // Retour à la normale
      img.dataset.zoom   = '0';
      img.style.cursor   = 'zoom-in';
      const overlay = document.getElementById('stock-zoom-overlay');
      if (overlay) overlay.remove();
    } else {
      // Créer l'overlay plein écran
      img.dataset.zoom = '1';
      img.style.cursor = 'zoom-out';

      const overlay = document.createElement('div');
      overlay.id = 'stock-zoom-overlay';
      overlay.style.cssText = `
        position:fixed; inset:0; background:rgba(0,0,0,0.75);
        display:flex; align-items:center; justify-content:center;
        z-index:9999; cursor:zoom-out;`;
      overlay.onclick = () => _zoomImage(img);

      // Image agrandie
      const imgGrande = document.createElement('img');
      imgGrande.src   = img.src;
      imgGrande.alt   = img.alt;
      imgGrande.style.cssText = `
        max-width:90vw; max-height:85vh;
        object-fit:contain; display:block;
        border-radius:4px; box-shadow:0 8px 40px rgba(0,0,0,0.6);`;
      overlay.appendChild(imgGrande);

      // Bouton fermer
      const btnFermer = document.createElement('button');
      btnFermer.textContent = '✕';
      btnFermer.style.cssText = `
        position:absolute; top:16px; right:20px;
        background:rgba(255,255,255,0.15); border:none; color:white;
        font-size:22px; cursor:pointer; border-radius:50%;
        width:36px; height:36px; display:flex; align-items:center; justify-content:center;`;
      btnFermer.onclick = (e) => { e.stopPropagation(); _zoomImage(img); };
      overlay.appendChild(btnFermer);

      document.body.appendChild(overlay);
    }
  }


  /* ──────────────────────────────────────────────────────────────
     EXPORT / IMPORT CSV (admin)
     ────────────────────────────────────────────────────────────── */

  /** Colonnes du CSV (ordre fixe, couvre profilés et tôles) */
  const CSV_CHAMPS = [
    'id', 'categorie',
    'section_type', 'designation', 'longueur_m', 'poids_ml', 'poids_barre_kg',
    'classe_acier', 'ref_commande', 'fournisseur',
    'epaisseur_mm', 'largeur_mm', 'longueur_mm', 'quantite',
    'poids_unitaire_kg', 'poids_total_kg',
    'chantier_origine', 'lieu_stockage', 'disponibilite', 'chantier_affectation',
    'statut', 'date_ajout', 'ajoute_par', 'valide_par', 'date_validation', 'commentaire',
  ];

  /**
   * Exporte tout le stock (hors archivées) en fichier CSV téléchargeable.
   * Séparateur ";" et BOM UTF-8 pour compatibilité Excel.
   */
  function _exporterCSV(categorie) {
    if (!_data) return;

    const SEP = ';';
    const esc = v => {
      if (v === null || v === undefined) return '';
      const s = String(v);
      return (s.includes(SEP) || s.includes('"') || s.includes('\n'))
        ? '"' + s.replace(/"/g, '""') + '"'
        : s;
    };

    const elements = _data.barres.filter(b =>
      b.statut !== 'archivee' && b.categorie === categorie
    );

    const champs = categorie === 'profil'
      ? ['id','section_type','designation','longueur_m','poids_ml','poids_barre_kg',
         'classe_acier','ref_commande','fournisseur',
         'chantier_origine','lieu_stockage','disponibilite','chantier_affectation',
         'statut','date_ajout','ajoute_par','valide_par','date_validation','commentaire']
      : ['id','classe_acier','epaisseur_mm','largeur_mm','longueur_mm','quantite',
         'poids_unitaire_kg','poids_total_kg',
         'chantier_origine','lieu_stockage','disponibilite','chantier_affectation',
         'is_chute','statut','date_ajout','ajoute_par','valide_par','date_validation','commentaire'];

    const lignes = [champs.join(SEP)];
    for (const b of elements) {
      lignes.push(champs.map(c => esc(b[c])).join(SEP));
    }

    const dateStr = CalculsStock.dateLocale();
    const nomFich = categorie === 'profil'
      ? `stock-profils-${dateStr}.csv`
      : `stock-toles-${dateStr}.csv`;

    const blob = new Blob(['\uFEFF' + lignes.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const lien = Object.assign(document.createElement('a'), { href: url, download: nomFich });
    document.body.appendChild(lien);
    lien.click();
    lien.remove();
    URL.revokeObjectURL(url);

    _notif(`Export réussi — ${elements.length} élément(s) téléchargé(s)`, 'succes');
  }

  /* ──────────────────────────────────────────────────────────────
     IMPRESSION / PDF
     ────────────────────────────────────────────────────────────── */

  function _imprimerSortiesToles() {
    if (!_data) return;
    const logoUrl = new URL('../assets/Logo_LBF.png', window.location.href).href;
    const { rowsHtml, recapHtml, resume } = _htmlSortiesToles();

    const dateStr = new Date().toLocaleString('fr-FR', {
      day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
    const periodeLabel = `${_fmtDate(_synSortiesDebut)} au ${_fmtDate(_synSortiesFin)}`;

    const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <title>Sorties Tôles — Le Bras Frères</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: Arial, sans-serif; font-size: 11px; color: #222; padding: 16px; }
    .entete { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; border-bottom: 3px solid #d22323; padding-bottom: 10px; }
    .entete > div { flex: 1; }
    .entete > div:nth-child(2) { text-align: center; }
    .entete .hdr-titre { font-size: 15px; font-weight: bold; color: #222; }
    .entete .hdr-sous  { font-size: 11px; color: #666; margin-top: 2px; }
    .entete .meta { font-size: 10px; color: #888; margin-top: 2px; }
    .entete .edate { font-size: 10px; color: #888; text-align: right; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    th { background: #222; color: white; padding: 5px 6px; text-align: left; font-size: 10px; white-space: nowrap; }
    td { padding: 4px 6px; border-bottom: 1px solid #e0e0e0; vertical-align: top; }
    tr:nth-child(even) td { background: #f7f7f7; }
    tr.syn-sous-total td { background: #f0f0f0 !important; font-weight: bold; }
    tr.syn-chantier-head td { background: #222 !important; color: #fff !important; font-weight: bold; }
    tr.syn-espace td { border: none !important; }
    @page { margin: 1.2cm; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="entete">
    <div><img src="${logoUrl}" alt="LBF" style="height:36px;object-fit:contain;display:block"></div>
    <div>
      <div class="hdr-titre">Stock Métallerie</div>
      <div class="hdr-sous">Sorties Tôles</div>
      <div class="meta">Période : ${periodeLabel} · ${resume}</div>
    </div>
    <div class="edate">Imprimé le<br>${dateStr}</div>
  </div>
  <table>
    <thead><tr><th>Date</th><th>Référence</th><th>Type</th><th>Épaisseur</th><th>Dimensions</th><th>Qté</th><th>Poids</th><th>Opérateur</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  ${recapHtml ? `
  <div class="sous-titre" style="font-size:12px;font-weight:bold;color:#222;margin:4px 0 6px">Récapitulatif par épaisseur — tous chantiers</div>
  <table style="max-width:360px">
    <thead><tr><th>Épaisseur</th><th>Qté</th><th>Poids</th></tr></thead>
    <tbody>
      ${recapHtml}
    </tbody>
  </table>` : ''}
  <script>window.onload = () => { window.print(); };<\/script>
</body>
</html>`;

    const w = window.open('', '_blank');
    if (!w) { _notif('Popup bloquée — autoriser les popups pour ce site', 'erreur'); return; }
    w.document.write(html);
    w.document.close();
  }

  function _imprimerListe() {
    if (!_data) return;
    const logoUrl = new URL('../assets/Logo_LBF.png', window.location.href).href;

    // Recalculer les données filtrées courantes
    const session   = window.Auth ? window.Auth.getSession() : null;
    const voirRefus = session?.profil === 'administration';

    let source;
    if (_onglet === 'archivees') {
      source = _data.barres.filter(b => b.statut === 'archivee');
    } else {
      source = _data.barres.filter(b => {
        if (b.statut === 'archivee') return false;
        if (!voirRefus && b.statut === 'refuse') return false;
        return _onglet === 'profils' ? b.categorie === 'profil' : b.categorie === 'tole';
      });
    }
    let resultats = _onglet === 'profils' ? _filtrerProfils(source)
                  : _onglet === 'toles'   ? _filtrerToles(source)
                  : _filtrerArchivees(source);
    if (_tri.col) resultats = _trier(resultats);

    // Collecter les filtres actifs pour l'en-tête
    const filtresActifs = [];
    if (_onglet === 'profils') {
      if (_filtresP.type.size)     filtresActifs.push(`Type : ${[..._filtresP.type].join(', ')}`);
      if (_filtresP.desig.size)    filtresActifs.push(`Désignation : ${[..._filtresP.desig].join(', ')}`);
      if (_filtresP.chantier.size) filtresActifs.push(`Chantier : ${[..._filtresP.chantier].map(_labelChantier).join(', ')}`);
      if (_filtresP.lieu.size)     filtresActifs.push(`Lieu : ${[..._filtresP.lieu].join(', ')}`);
      if (_filtresP.dispo.size)        filtresActifs.push(`Dispo : ${[..._filtresP.dispo].join(', ')}`);
      if (_filtresP.classe.size)       filtresActifs.push(`Classe : ${[..._filtresP.classe].join(', ')}`);
      if (_filtresP.origine.size)      filtresActifs.push(`Origine : ${[..._filtresP.origine].map(_labelChantier).join(', ')}`);
      if (_filtresP.fournisseur.size)  filtresActifs.push(`Fournisseur : ${[..._filtresP.fournisseur].join(', ')}`);
      if (_val('p-recherche'))         filtresActifs.push(`Recherche : "${_val('p-recherche')}"`);
    } else if (_onglet === 'toles') {
      if (_filtresT.type.size)      filtresActifs.push(`Type : ${[..._filtresT.type].map(v => _LABEL_TYPE_TOLE[v] || v).join(', ')}`);
      if (_filtresT.classe.size)    filtresActifs.push(`Classe : ${[..._filtresT.classe].join(', ')}`);
      if (_filtresT.epaisseur.size) filtresActifs.push(`Épaisseur : ${[..._filtresT.epaisseur].join(', ')} mm`);
      if (_filtresT.chantier.size)  filtresActifs.push(`Chantier : ${[..._filtresT.chantier].map(_labelChantier).join(', ')}`);
      if (_filtresT.lieu.size)      filtresActifs.push(`Lieu : ${[..._filtresT.lieu].join(', ')}`);
      if (_filtresT.dispo.size)     filtresActifs.push(`Dispo : ${[..._filtresT.dispo].join(', ')}`);
      if (_val('t-recherche'))      filtresActifs.push(`Recherche : "${_val('t-recherche')}"`);
    } else {
      if (_val('a-type'))      filtresActifs.push(`Type : ${_val('a-type')}`);
      if (_val('a-desig'))     filtresActifs.push(`Désignation : ${_val('a-desig')}`);
      if (_val('a-recherche')) filtresActifs.push(`Recherche : "${_val('a-recherche')}"`);
    }

    const titreOnglet = _onglet === 'profils' ? 'Profilés'
                      : _onglet === 'toles'   ? 'Tôles'
                      : 'Archivées';
    const dateStr = new Date().toLocaleDateString('fr-FR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });

    // Générer les lignes du tableau selon l'onglet
    let enTetes = '';
    let lignes  = '';

    if (_onglet === 'profils') {
      enTetes = `<tr>
        <th>ID</th><th>Type</th><th>Désignation</th><th>Long. (m)</th>
        <th>Poids (kg)</th><th>Classe</th><th>Statut</th>
        <th>Lieu stockage</th><th>Chantier</th><th>Commentaire</th>
      </tr>`;
      lignes = resultats.map(b => {
        const poids = _poidsEffectifProfil(b);
        const statut = b.statut === 'en_attente' ? 'En attente'
                     : b.disponibilite === 'disponible' ? 'Disponible' : 'Affecté';
        return `<tr>
          <td>${_e(b.id)}</td>
          <td>${_e(b.section_type)}</td>
          <td>${_e(b.designation)}</td>
          <td>${typeof b.longueur_m === 'number' ? b.longueur_m.toFixed(2) : '—'}</td>
          <td>${poids > 0 ? poids.toFixed(1) : '—'}</td>
          <td>${_e(b.classe_acier || '—')}</td>
          <td>${statut}</td>
          <td>${_e(b.lieu_stockage || '—')}</td>
          <td>${_e(_labelChantier(b.chantier_affectation) || b.chantier_affectation || '—')}</td>
          <td>${_e(b.commentaire || '—')}</td>
        </tr>`;
      }).join('');
    } else if (_onglet === 'toles') {
      enTetes = `<tr>
        <th>ID</th><th>Type</th><th>Classe</th><th>Ép. (mm)</th><th>Dimensions (mm)</th>
        <th>Surface unit.</th><th>Qté</th><th>Surface tot.</th>
        <th>Poids unit. (kg)</th><th>Réf. cmd</th>
        <th>Statut</th><th>Lieu stockage</th><th>Chantier</th>
      </tr>`;
      lignes = resultats.map(b => {
        const surf    = _surfaceTole(b);
        const surfU   = surf > 0 ? surf.toFixed(2) + ' m²' : '—';
        const surfT   = surf > 0 ? (surf * (b.quantite || 1)).toFixed(2) + ' m²' : '—';
        const poidsU  = b.poids_unitaire_kg != null ? Math.ceil(b.poids_unitaire_kg) : '—';
        const statut  = b.statut === 'en_attente' ? 'En attente'
                      : b.disponibilite === 'disponible' ? 'Disponible' : 'Affecté';
        return `<tr>
          <td>${_e(b.id)}${b.is_chute ? ' (chute)' : ''}</td>
          <td>${_LABEL_TYPE_TOLE[b.type_tole] || (b.type_tole ? _e(b.type_tole) : '—')}</td>
          <td>${_e(b.classe_acier || '—')}</td>
          <td>${b.epaisseur_mm}</td>
          <td>${b.largeur_mm} × ${b.longueur_mm}</td>
          <td>${surfU}</td>
          <td>${b.quantite}</td>
          <td>${surfT}</td>
          <td>${poidsU}</td>
          <td>${_e(b.ref_commande || '—')}</td>
          <td>${statut}</td>
          <td>${_e(b.lieu_stockage || '—')}</td>
          <td>${_e(_labelChantier(b.chantier_origine) || b.chantier_origine || '—')}</td>
        </tr>`;
      }).join('');
    } else {
      enTetes = `<tr>
        <th>ID</th><th>Type</th><th>Désignation</th><th>Long. (m)</th>
        <th>Poids (kg)</th><th>Lieu stockage</th><th>Chantier origine</th><th>Date ajout</th>
      </tr>`;
      lignes = resultats.map(b => {
        const poids = _poidsEffectifProfil(b);
        const dateAjout = _fmtDate(b.date_ajout);
        return `<tr>
          <td>${_e(b.id)}</td>
          <td>${_e(b.section_type)}</td>
          <td>${_e(b.designation)}</td>
          <td>${typeof b.longueur_m === 'number' ? b.longueur_m.toFixed(2) : '—'}</td>
          <td>${poids > 0 ? poids.toFixed(1) : '—'}</td>
          <td>${_e(b.lieu_stockage || '—')}</td>
          <td>${_e(_labelChantier(b.chantier_origine) || b.chantier_origine || '—')}</td>
          <td>${dateAjout}</td>
        </tr>`;
      }).join('');
    }

    const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <title>Stock ${titreOnglet} — Le Bras Frères</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; font-size: 11px; color: #222; padding: 16px; }
    .entete { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; border-bottom: 3px solid #d22323; padding-bottom: 10px; }
    .entete > div { flex: 1; }
    .entete > div:nth-child(2) { text-align: center; }
    .entete .hdr-titre { font-size: 15px; font-weight: bold; color: #222; }
    .entete .hdr-sous  { font-size: 11px; color: #666; margin-top: 2px; }
    .entete .meta { font-size: 10px; color: #888; margin-top: 2px; }
    .entete .edate { font-size: 10px; color: #888; text-align: right; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #222; color: white; padding: 5px 6px; text-align: left; font-size: 10px; white-space: nowrap; }
    td { padding: 4px 6px; border-bottom: 1px solid #e0e0e0; vertical-align: top; }
    tr:nth-child(even) td { background: #f7f7f7; }
    @page { margin: 1.2cm; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="entete">
    <div><img src="${logoUrl}" alt="LBF" style="height:36px;object-fit:contain;display:block"></div>
    <div>
      <div class="hdr-titre">Stock Métallerie</div>
      <div class="hdr-sous">${titreOnglet}</div>
      <div class="meta">${resultats.length} élément(s)${filtresActifs.length ? ` · Filtres : ${filtresActifs.join(' · ')}` : ''}</div>
    </div>
    <div class="edate">Imprimé le<br>${dateStr}</div>
  </div>
  <table>
    <thead>${enTetes}</thead>
    <tbody>${lignes || '<tr><td colspan="10" style="text-align:center;padding:12px;color:#aaa">Aucun élément</td></tr>'}</tbody>
  </table>
  <script>window.onload = () => { window.print(); };<\/script>
</body>
</html>`;

    const w = window.open('', '_blank');
    if (!w) { _notif('Popup bloquée — autoriser les popups pour ce site', 'erreur'); return; }
    w.document.write(html);
    w.document.close();
  }

  /** Données parsées en attente de confirmation d'import */
  let _importData = null;

  /** Ouvre la modale d'import et réinitialise son état */
  function _ouvrirImport() {
    if (!Auth.hasRight('can_validate')) return;
    _importData = null;

    const m = document.getElementById('m-import');
    if (!m) return;

    const fi = m.querySelector('#import-fichier');
    if (fi) fi.value = '';
    m.querySelector('#import-nom-fichier').textContent    = '';
    m.querySelector('#import-resume').style.display       = 'none';
    m.querySelector('#import-avertissement').style.display = 'none';
    m.querySelector('#import-erreur').style.display       = 'none';
    m.querySelector('#import-btn-analyser').disabled      = true;
    m.querySelector('#import-btn-analyser').style.display = '';
    m.querySelector('#import-btn-confirmer').style.display = 'none';

    _ouvrirModale('m-import');
  }

  /**
   * Analyse le fichier CSV sélectionné.
   * Parse, valide les lignes, affiche le résumé et active le bouton Importer.
   */
  function _analyserImport() {
    const m = document.getElementById('m-import');
    if (!m) return;

    const fi = m.querySelector('#import-fichier');
    if (!fi?.files[0]) return;

    const afficherErreur = msg => {
      const el = m.querySelector('#import-erreur');
      el.innerHTML = msg;
      el.style.display = 'block';
    };

    const reader = new FileReader();
    reader.onload = e => {
      try {
        let texte = e.target.result;
        // Retirer BOM éventuel
        if (texte.charCodeAt(0) === 0xFEFF) texte = texte.slice(1);

        // ── Parser CSV (séparateur ; avec support guillemets)
        const parseRow = line => {
          const cells = [];
          let inQ = false, cell = '';
          for (let i = 0; i < line.length; i++) {
            const c = line[i];
            if (inQ) {
              if (c === '"' && line[i + 1] === '"') { cell += '"'; i++; }
              else if (c === '"') inQ = false;
              else cell += c;
            } else if (c === '"') {
              inQ = true;
            } else if (c === ';') {
              cells.push(cell); cell = '';
            } else {
              cell += c;
            }
          }
          cells.push(cell);
          return cells;
        };

        const lignesBrutes = texte.split(/\r?\n/).filter(l => l.trim());
        if (lignesBrutes.length < 2) {
          afficherErreur('Le fichier est vide ou ne contient pas de données.');
          return;
        }

        const headers = parseRow(lignesBrutes[0]);
        if (!headers.includes('id') || !headers.includes('categorie')) {
          afficherErreur('Format invalide — colonnes "id" et "categorie" introuvables.<br>Utilisez un fichier exporté depuis cette application.');
          return;
        }

        // ── Convertir chaque ligne en objet
        const nb   = (v, def = null) => { const n = parseFloat(v);  return isNaN(n) ? def : n; };
        const ni   = (v, def = null) => { const n = parseInt(v, 10); return isNaN(n) ? def : n; };
        const str  = (v, def = null) => (v && String(v).trim()) ? String(v).trim() : def;

        const valides = [];
        const erreurs = [];

        for (let i = 1; i < lignesBrutes.length; i++) {
          const cells = parseRow(lignesBrutes[i]);
          const row   = {};
          headers.forEach((h, j) => { row[h] = cells[j] ?? ''; });

          const id  = str(row.id);
          const cat = str(row.categorie);

          if (!id)                         { erreurs.push(`Ligne ${i + 1} : ID manquant`); continue; }
          if (!['profil','tole'].includes(cat)) { erreurs.push(`Ligne ${i + 1} (${id}) : catégorie invalide`); continue; }

          const base = {
            id, categorie: cat,
            chantier_origine:    str(row.chantier_origine),
            lieu_stockage:       str(row.lieu_stockage),
            disponibilite:       str(row.disponibilite, 'disponible'),
            chantier_affectation: str(row.chantier_affectation),
            statut:              str(row.statut, 'valide'),
            date_ajout:          str(row.date_ajout),
            ajoute_par:          str(row.ajoute_par),
            valide_par:          str(row.valide_par),
            date_validation:     str(row.date_validation),
            commentaire:         str(row.commentaire),
          };

          if (cat === 'profil') {
            valides.push({
              ...base,
              section_type:    str(row.section_type),
              designation:     str(row.designation),
              longueur_m:      nb(row.longueur_m),
              poids_ml:        nb(row.poids_ml),
              poids_barre_kg:  nb(row.poids_barre_kg),
              classe_acier:    str(row.classe_acier),
              ref_commande:    str(row.ref_commande),
              fournisseur:     str(row.fournisseur),
            });
          } else {
            valides.push({
              ...base,
              epaisseur_mm:      nb(row.epaisseur_mm),
              largeur_mm:        nb(row.largeur_mm),
              longueur_mm:       nb(row.longueur_mm),
              quantite:          ni(row.quantite, 1),
              poids_unitaire_kg: nb(row.poids_unitaire_kg),
              poids_total_kg:    nb(row.poids_total_kg),
            });
          }
        }

        if (!valides.length) {
          afficherErreur('Aucune ligne valide trouvée dans le fichier.' +
            (erreurs.length ? `<br>${erreurs.slice(0, 3).join('<br>')}` : ''));
          return;
        }

        _importData = valides;

        // Résumé
        const nbProfils = valides.filter(b => b.categorie === 'profil').length;
        const nbToles   = valides.filter(b => b.categorie === 'tole').length;
        const resumeEl  = m.querySelector('#import-resume');
        resumeEl.innerHTML =
          `<strong>Fichier analysé :</strong><br>` +
          `&nbsp;• ${nbProfils} profilé(s)<br>` +
          `&nbsp;• ${nbToles} tôle(s)<br>` +
          `&nbsp;• <strong>Total : ${valides.length} élément(s)</strong>` +
          (erreurs.length
            ? `<br><span style="color:var(--rouge)">⚠ ${erreurs.length} ligne(s) ignorée(s)</span>`
            : '');
        resumeEl.style.display = 'block';

        m.querySelector('#import-erreur').style.display        = 'none';
        m.querySelector('#import-avertissement').style.display = 'block';
        m.querySelector('#import-btn-analyser').style.display  = 'none';
        m.querySelector('#import-btn-confirmer').style.display = '';

      } catch (ex) {
        afficherErreur('Erreur lors de la lecture : ' + _e(ex.message));
      }
    };
    reader.readAsText(fi.files[0], 'UTF-8');
  }

  /**
   * Importe (upsert) tous les éléments parsés dans Supabase / localStorage.
   */
  async function _confirmerImport() {
    if (!_importData?.length || !Auth.hasRight('can_validate')) return;

    const m = document.getElementById('m-import');
    const btnOk = m?.querySelector('#import-btn-confirmer');
    if (btnOk) { btnOk.disabled = true; btnOk.textContent = 'Import en cours…'; }

    const total = _importData.length;
    let ok = 0;
    try {
      for (const element of _importData) { await _persisterElement(element); ok++; }
    } catch { /* déjà signalé par _persisterElement */ }

    _importData = null;
    _fermerModale('m-import');
    _peuplerFiltres();
    _filtrer();
    _majAlerteAttente();

    if (ok === total) _notif(`Import réussi — ${ok} élément(s) chargé(s)`, 'succes');
    else _notif(`Import interrompu — ${ok} élément(s) sur ${total} enregistrés`, 'erreur');
  }


  /* ──────────────────────────────────────────────────────────────
     SAUVEGARDE & RESTAURATION JSON
     ────────────────────────────────────────────────────────────── */

  // Métadonnées de toutes les tables (ordre d'upsert intentionnel)
  // `table` = table Supabase réelle ; `id` = clé de stockage dans le JSON de sauvegarde.
  // `historiqueId` sur une entrée stock = l'historique correspondant (lbf_barres_historique
  // filtré par préfixe d'ID) est TOUJOURS sauvegardé/restauré/supprimé avec elle — pas de
  // sélection indépendante possible, pour éviter toute désynchronisation stock/historique.
  // Les entrées historique_* n'ont pas de chkBkp/chkRaz : elles ne sont jamais cochables seules.
  const _TABLES_META = [
    { id: 'stock_profils',    table: 'stock',
      label: 'Stock — Profilés (+ historique)', pk: 'id', chkBkp: 'chk-bkp-stock-profils', chkRaz: 'chk-raz-stock-profils',
      historiqueId: 'historique_profils' },
    { id: 'historique_profils', table: 'lbf_barres_historique', label: 'Historique — Profilés', pk: 'id', prefixeBarre: 'P' },
    { id: 'stock_toles',      table: 'stock_toles',
      label: 'Stock — Tôles (+ historique)',    pk: 'id', chkBkp: 'chk-bkp-stock-toles',   chkRaz: 'chk-raz-stock-toles',
      historiqueId: 'historique_toles' },
    { id: 'historique_toles',   table: 'lbf_barres_historique', label: 'Historique — Tôles',   pk: 'id', prefixeBarre: 'T' },
    { id: 'consommables',
      label: 'Consommables (+ mouvements)',     pk: 'id', chkBkp: 'chk-bkp-consommables',  chkRaz: 'chk-raz-consommables',
      historiqueId: 'consommables_mouvements' },
    { id: 'consommables_mouvements', table: 'consommables_mouvements', label: 'Mouvements — Consommables', pk: 'id' },
    { id: 'demandes',              label: 'Demandes',                 pk: 'id',  chkBkp: 'chk-bkp-demandes',     chkRaz: 'chk-raz-demandes' },
    { id: 'racks',                 label: 'Zones de stockage',        pk: 'id',  chkBkp: 'chk-bkp-racks',        chkRaz: 'chk-raz-racks' },
    { id: 'chantiers',             label: 'Chantiers',                pk: 'id',  chkBkp: 'chk-bkp-chantiers',    chkRaz: 'chk-raz-chantiers' },
    { id: 'fournisseurs',          label: 'Fournisseurs',             pk: 'id',  chkBkp: 'chk-bkp-fournisseurs', chkRaz: 'chk-raz-fournisseurs' },
    { id: 'debits',                label: 'Débits de barres',         pk: 'id',  chkBkp: 'chk-bkp-debits',       chkRaz: 'chk-raz-debits' },
    { id: 'repartitions_toles',    label: 'Calculs de tôles',         pk: 'id',  chkBkp: 'chk-bkp-repartitions', chkRaz: 'chk-raz-repartitions' },
    { id: 'commandes',             label: 'Commandes',                pk: 'id',  chkBkp: 'chk-bkp-commandes',    chkRaz: 'chk-raz-commandes' },
    { id: 'config',                label: 'Configuration',            pk: 'key', chkBkp: 'chk-bkp-config',       chkRaz: 'chk-raz-config' },
  ];

  function _tablesSelectionnees(chkProp) {
    return _TABLES_META.filter(m => {
      const el = document.getElementById(m[chkProp]);
      return el ? el.checked : false;
    });
  }

  async function _exporterSauvegarde() {
    const selection = _tablesSelectionnees('chkBkp');
    if (!selection.length) { _notif('Sélectionnez au moins une table', 'alerte'); return; }
    const btn = document.getElementById('btn-backup-export');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Chargement…'; }
    try {
      const tables = {};
      for (const m of selection) {
        // Une table illisible interrompt tout : une sauvegarde incomplète passerait pour complète
        tables[m.id] = await window.SB.lire(m.table || m.id, { limit: 100000 });

        // Historique lié — toujours inclus avec son stock, jamais sélectionnable seul
        if (m.historiqueId) {
          const hMeta = _TABLES_META.find(x => x.id === m.historiqueId);
          const hist  = await window.SB.lire(hMeta.table, { limit: 100000 });
          tables[hMeta.id] = hMeta.prefixeBarre
            ? hist.filter(r => r.barre_id?.startsWith(hMeta.prefixeBarre))
            : hist;
        }
      }
      const backup = { version: '2', date: new Date().toISOString(), app: 'LBF Stock Métallerie', tables };
      const blob   = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url    = URL.createObjectURL(blob);
      const a      = document.createElement('a');
      a.href = url; a.download = `lbf-backup-${CalculsStock.dateLocale()}.json`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(url);
      const total = Object.values(tables).reduce((s, t) => s + t.length, 0);
      _notif(`Sauvegarde téléchargée — ${total} enregistrement(s)`, 'succes');
    } catch(e) {
      _notif('Sauvegarde annulée — données illisibles, réessayez', 'erreur');
      console.error('[Backup] Erreur :', e);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '⬇ Télécharger la sauvegarde'; }
    }
  }

  async function _lireFichierBackup(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const backup = JSON.parse(await file.text());
      if (!backup.tables || !backup.version) { _notif('Fichier invalide — pas une sauvegarde LBF', 'alerte'); return; }

      const date   = _fmtDateHeure(backup.date);
      // Les historiques liés (historiqueId) ne sont jamais affichés/cochés séparément —
      // ils sont toujours restaurés avec leur table stock parente.
      const idsHistoriqueLies = new Set(_TABLES_META.filter(m => m.historiqueId).map(m => m.historiqueId));
      const tablesDispo = Object.entries(backup.tables).filter(([t]) => !idsHistoriqueLies.has(t));
      const lignesChk = tablesDispo.map(([t, arr]) => {
        const meta  = _TABLES_META.find(m => m.id === t);
        const label = meta ? meta.label : t;
        let total = arr.length;
        if (meta?.historiqueId && backup.tables[meta.historiqueId]) total += backup.tables[meta.historiqueId].length;
        return `<tr>
          <td><label class="backup-chk-item" style="margin:0">
            <input type="checkbox" class="chk-rst-table" data-table="${_e(t)}" checked>
            <strong>${_e(label)}</strong>
          </label></td>
          <td class="r">${total}</td>
        </tr>`;
      }).join('');

      const zone = document.getElementById('backup-restore-recap');
      if (!zone) return;
      zone.innerHTML = `
        <div style="font-size:13px;color:#555;margin-bottom:10px">Sauvegarde du <strong>${_e(date)}</strong></div>
        <table class="hist-table" style="margin-bottom:14px">
          <thead><tr><th>Table</th><th class="r">Enregistrements</th></tr></thead>
          <tbody>${lignesChk}</tbody>
        </table>
        <p style="color:#c0392b;font-size:13px;margin-bottom:12px">
          ⚠ Les enregistrements des tables cochées seront écrasés. Action irréversible.
        </p>
        <button id="btn-backup-confirmer" class="btn-action btn-rouge">Restaurer la sélection</button>`;
      document.getElementById('btn-backup-confirmer').onclick = () => {
        const choix = [...zone.querySelectorAll('.chk-rst-table:checked')].map(c => c.dataset.table);
        if (!choix.length) { _notif('Sélectionnez au moins une table', 'alerte'); return; }
        // Ajouter automatiquement l'historique lié à chaque stock sélectionné
        const tablesChoisies = choix.flatMap(t => {
          const meta = _TABLES_META.find(m => m.id === t);
          return (meta?.historiqueId && backup.tables[meta.historiqueId]) ? [t, meta.historiqueId] : [t];
        });
        if (!confirm(`Restaurer ${choix.length} table(s) ?\n\nLes données actuelles seront remplacées.`)) return;
        _restaurerSauvegarde(backup, tablesChoisies);
      };
    } catch(e) {
      _notif('Impossible de lire le fichier', 'alerte');
      console.error('[Restore] Erreur lecture :', e);
    }
  }

  async function _restaurerSauvegarde(backup, tablesChoisies) {
    const btn = document.getElementById('btn-backup-confirmer');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Restauration en cours…'; }
    let total = 0, erreurs = 0;
    for (const tableId of tablesChoisies) {
      const rows = backup.tables[tableId];
      if (!rows?.length) continue;
      const meta       = _TABLES_META.find(m => m.id === tableId);
      const physTable  = meta?.table || tableId;
      for (const row of rows) {
        try { await window.SB.upsert(physTable, row); total++; }
        catch(e) { erreurs++; console.warn(`[Restore] ${physTable} :`, e); }
      }
    }
    if (erreurs === 0) {
      _notif(`Restauration terminée — ${total} enregistrement(s) restauré(s)`, 'succes');
      setTimeout(() => window.location.reload(), 2000);
    } else {
      _notif(`Restauration partielle — ${total} ok, ${erreurs} erreur(s)`, 'alerte');
      if (btn) { btn.disabled = false; btn.textContent = 'Réessayer'; }
    }
  }

  async function _remiseAZero() {
    const selection = _tablesSelectionnees('chkRaz');
    if (!selection.length) { _notif('Sélectionnez au moins un élément à supprimer', 'alerte'); return; }
    const btn = document.getElementById('btn-reset-stock');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Suppression en cours…'; }
    let erreurs = 0;
    const rapport = [];
    for (const m of selection) {
      const { label, pk, filtre } = m;
      const table = m.table || m.id;
      try {
        if (filtre) await window.SB.viderTableFiltre(table, filtre.champ, filtre.valeur, pk);
        else        await window.SB.viderTable(table, pk);
        rapport.push(`✓ ${label} vidée`);
      } catch(e) {
        erreurs++;
        rapport.push(`✗ ${label} — ${e.message}`);
        console.error(`[Reset] ${table} :`, e);
      }

      // Historique lié — toujours supprimé avec son stock
      if (m.historiqueId) {
        const hMeta = _TABLES_META.find(x => x.id === m.historiqueId);
        try {
          if (hMeta.prefixeBarre) await window.SB.viderTableParPrefixe(hMeta.table, 'barre_id', hMeta.prefixeBarre);
          else                    await window.SB.viderTable(hMeta.table, hMeta.pk);
          rapport.push(`✓ ${hMeta.label} vidé`);
        } catch(e) {
          erreurs++;
          rapport.push(`✗ ${hMeta.label} — ${e.message}`);
          console.error(`[Reset] ${hMeta.table} :`, e);
        }
      }
    }
    const zone = document.getElementById('reset-resultat');
    if (zone) {
      zone.innerHTML = rapport.map(r => `<div style="font-size:13px;margin:3px 0">${_e(r)}</div>`).join('');
      zone.style.display = 'block';
    }
    if (erreurs === 0) {
      _notif('Remise à zéro effectuée — rechargement…', 'succes');
      setTimeout(() => window.location.reload(), 2000);
    } else {
      _notif(`Remise à zéro partielle — ${erreurs} erreur(s)`, 'alerte');
      if (btn) { btn.disabled = false; btn.textContent = '⚠ Supprimer la sélection'; }
    }
  }

  /* ──────────────────────────────────────────────────────────────
     NAVIGATION STOCK ↔ ADMINISTRATION
     ────────────────────────────────────────────────────────────── */

  function _activerSectionAdmin(onglet = _ongletAdmin) {
    _ongletAdmin = onglet;
    _sectionActive = 'admin';

    document.getElementById('section-stock')?.style.setProperty('display', 'none');
    document.getElementById('section-admin')?.style.setProperty('display', 'block');

    Navigation.activer('admin');

    // Activer sous-onglet admin
    _activerOngletAdmin(onglet);
  }

  function _activerSectionStock() {
    _sectionActive = 'stock';
    document.getElementById('section-stock')?.style.setProperty('display', 'block');
    document.getElementById('section-admin')?.style.setProperty('display', 'none');

    Navigation.activer(_entree(_onglet));
  }

  function _activerOngletAdmin(onglet) {
    _ongletAdmin = onglet;
    document.querySelectorAll('#section-admin .sous-onglet').forEach(btn => {
      btn.classList.toggle('actif', btn.dataset.adminOnglet === onglet);
    });
    document.querySelectorAll('.admin-panel').forEach(p => p.style.display = 'none');
    const panel = document.getElementById(`admin-panel-${onglet}`);
    if (panel) panel.style.display = 'block';

    if (onglet === 'stockage')     { _rendreRacks(); _rendreAdminPlan(); }
    if (onglet === 'chantiers')    _rendreChantiers();
    if (onglet === 'fournisseurs') { _rendreFournisseurs(); _rendreMailAchats(); }
    if (onglet === 'comptes' && typeof chargerUsers === 'function') chargerUsers();
    if (onglet === 'sauvegarde') {
      const btnExp = document.getElementById('btn-backup-export');
      if (btnExp) btnExp.onclick = _exporterSauvegarde;
      const inputFile = document.getElementById('input-backup-file');
      if (inputFile) inputFile.onchange = _lireFichierBackup;
      const btnReset = document.getElementById('btn-reset-stock');
      if (btnReset) btnReset.onclick = () => {
        const sel = _tablesSelectionnees('chkRaz');
        if (!sel.length) { _notif('Cochez au moins un élément à supprimer', 'alerte'); return; }
        const noms = sel.map(m => m.label).join(', ');
        if (!confirm(`Supprimer définitivement : ${noms} ?\n\nCette action est IRRÉVERSIBLE.`)) return;
        if (!confirm('Dernière confirmation — procéder à la suppression ?')) return;
        _remiseAZero();
      };
      const zone = document.getElementById('reset-resultat');
      if (zone) zone.style.display = 'none';
    }
    if (onglet === 'recents')      _rendreRecents();
  }

  let _recentsPeriode     = '24h';
  let _recentsTriCol      = 'date';
  let _recentsTriDir      = 'desc';
  let _recentsFiltreType  = '';
  let _recentsFiltreTexte = '';
  let _recentsFiltreOp    = '';
  let _recentsItemsAll    = [];
  let _recentsDernOps     = {};

  const _RECENTS_OP = {
    ENTREE:       { label: 'Ajout',        color: '#27ae60' },
    MODIFICATION: { label: 'Modification', color: '#e67e22' },
    SORTIE:       { label: 'Utilisation',  color: '#2980b9' },
    ARCHIVAGE:    { label: 'Archivage',    color: '#8e44ad' },
    AFFECTATION:  { label: 'Affectation',  color: '#16a085' },
    RETOUR:       { label: 'Retour stock', color: '#27ae60' },
    VALIDATION:   { label: 'Validation',   color: '#27ae60' },
  };

  async function _rendreRecents() {
    const contenu = document.getElementById('recents-contenu');
    if (!contenu) return;

    _recentsVuLe = Date.now();
    try { localStorage.setItem('lbf_recents_vu_le', String(_recentsVuLe)); } catch {}
    _majBanniereRecents();

    document.querySelectorAll('[data-recents-periode]').forEach(btn => {
      btn.classList.toggle('actif', btn.dataset.recentsPeriode === _recentsPeriode);
      btn.onclick = () => { _recentsPeriode = btn.dataset.recentsPeriode; _rendreRecents(); };
    });

    const durees = { '24h': 1, '7j': 7, '30j': 30 };
    const jours  = durees[_recentsPeriode];
    const limite = jours ? Date.now() - jours * 24 * 60 * 60 * 1000 : 0;
    const _tsRef = b => new Date(b.date_modif || b.date_ajout || 0).getTime();

    _recentsItemsAll = (_data?.barres || []).filter(b => _tsRef(b) >= limite);

    contenu.innerHTML = '<div style="padding:16px;color:#aaa;font-style:italic">Chargement…</div>';

    try {
      _recentsDernOps = await window.SB.derniereOpParBarres(_recentsItemsAll.map(b => b.id));
    } catch(e) { _recentsDernOps = {}; }

    // Construit la toolbar avec les valeurs uniques issues des données chargées
    const typesPresents = [...new Set(
      _recentsItemsAll.map(b => {
        const d = _recentsDernOps[b.id];
        return d?.type_operation || (b.date_modif ? 'MODIFICATION' : 'ENTREE');
      })
    )].sort();
    const opsPresents = [...new Set(
      _recentsItemsAll.map(b => {
        const d = _recentsDernOps[b.id];
        return d?.operateur || b.modifie_par || b.ajoute_par || '';
      }).filter(Boolean)
    )].sort();

    contenu.innerHTML = `
      <div class="recents-toolbar">
        <input id="recents-rech" type="text" class="recents-input" placeholder="🔍 ID ou désignation…"
               value="${_e(_recentsFiltreTexte)}" autocomplete="off">
        <select id="recents-type" class="recents-sel">
          <option value="">Toutes opérations</option>
          ${typesPresents.map(t => `<option value="${_e(t)}"${_recentsFiltreType === t ? ' selected' : ''}>${_e(_RECENTS_OP[t]?.label || t)}</option>`).join('')}
        </select>
        <select id="recents-op" class="recents-sel">
          <option value="">Tous utilisateurs</option>
          ${opsPresents.map(o => `<option value="${_e(o)}"${_recentsFiltreOp === o ? ' selected' : ''}>${_e(o)}</option>`).join('')}
        </select>
      </div>
      <div id="recents-table-zone"></div>`;

    document.getElementById('recents-rech')?.addEventListener('input', e => {
      _recentsFiltreTexte = e.target.value;
      _actualiserTableauRecents();
    });
    document.getElementById('recents-type')?.addEventListener('change', e => {
      _recentsFiltreType = e.target.value;
      _actualiserTableauRecents();
    });
    document.getElementById('recents-op')?.addEventListener('change', e => {
      _recentsFiltreOp = e.target.value;
      _actualiserTableauRecents();
    });

    _actualiserTableauRecents();
  }

  function _actualiserTableauRecents() {
    const zone = document.getElementById('recents-table-zone');
    if (!zone) return;

    const _tsRef = b => {
      const d = _recentsDernOps[b.id];
      return new Date(d?.date_operation || b.date_modif || b.date_ajout || 0).getTime();
    };
    const _opType = b => {
      const d = _recentsDernOps[b.id];
      return d?.type_operation || (b.date_modif ? 'MODIFICATION' : 'ENTREE');
    };
    const _par = b => {
      const d = _recentsDernOps[b.id];
      return (d?.operateur || b.modifie_par || b.ajoute_par || '—').toLowerCase();
    };
    const _desigBrut = b => b.categorie === 'profil'
      ? `${b.section_type || ''} ${b.designation || ''}`.trim()
      : `${b.epaisseur_mm}mm ${b.type_tole || ''} ${b.largeur_mm}×${b.longueur_mm}`;

    let items = _recentsItemsAll.slice();

    if (_recentsFiltreType)  items = items.filter(b => _opType(b) === _recentsFiltreType);
    if (_recentsFiltreOp)    items = items.filter(b => _par(b) === _recentsFiltreOp.toLowerCase());
    if (_recentsFiltreTexte) {
      const q = _recentsFiltreTexte.toLowerCase();
      items = items.filter(b => b.id.toLowerCase().includes(q) || _desigBrut(b).toLowerCase().includes(q));
    }

    items.sort((a, b) => {
      let va, vb;
      switch (_recentsTriCol) {
        case 'id':    va = a.id;          vb = b.id;          break;
        case 'desig': va = _desigBrut(a); vb = _desigBrut(b); break;
        case 'par':   va = _par(a);       vb = _par(b);       break;
        default:      va = _tsRef(a);     vb = _tsRef(b);     break;
      }
      if (va < vb) return _recentsTriDir === 'asc' ? -1 : 1;
      if (va > vb) return _recentsTriDir === 'asc' ?  1 : -1;
      return 0;
    });

    zone.innerHTML = _htmlRecents(items, _recentsDernOps);

    zone.querySelectorAll('th[data-recents-tri]').forEach(th => {
      th.addEventListener('click', () => {
        const col = th.dataset.recentsTri;
        if (_recentsTriCol === col) {
          _recentsTriDir = _recentsTriDir === 'asc' ? 'desc' : 'asc';
        } else {
          _recentsTriCol = col;
          _recentsTriDir = col === 'date' ? 'desc' : 'asc';
        }
        _actualiserTableauRecents();
      });
    });
  }

  function _htmlRecents(items, dernOps = {}) {
    const _ind = col => {
      if (_recentsTriCol !== col) return '<span class="tri-ind">↕</span>';
      return `<span class="tri-ind">${_recentsTriDir === 'asc' ? '↑' : '↓'}</span>`;
    };

    if (!items.length) {
      return `<div style="padding:24px;color:#aaa;font-style:italic">Aucun résultat pour ces filtres.</div>`;
    }

    let h = `<table class="hist-table">
      <thead><tr>
        <th data-recents-tri="id">ID ${_ind('id')}</th>
        <th data-recents-tri="desig">Désignation ${_ind('desig')}</th>
        <th>Modification</th>
        <th data-recents-tri="date">Date ${_ind('date')}</th>
        <th data-recents-tri="par">Par ${_ind('par')}</th>
        <th></th>
      </tr></thead><tbody>`;

    items.forEach(b => {
      const dernH   = dernOps[b.id];
      const dateAff = _fmtDateHeure(dernH?.date_operation || b.date_modif || b.date_ajout);
      const opType  = dernH?.type_operation || (b.date_modif ? 'MODIFICATION' : 'ENTREE');
      const opInfo  = _RECENTS_OP[opType] || { label: opType, color: '#666' };
      const par     = _e(dernH?.operateur || b.modifie_par || b.ajoute_par || '—');

      const desig = b.categorie === 'profil'
        ? `${_e(b.section_type || '')} ${_e(b.designation || '')}`
        : `${_e(String(b.epaisseur_mm))} mm ${_e(_LABEL_TYPE_TOLE[b.type_tole] || b.type_tole || '')} ${_e(String(b.largeur_mm))}×${_e(String(b.longueur_mm))}`;

      const opBadge = `<span style="color:${opInfo.color};font-weight:bold;font-size:11px">${_e(opInfo.label)}</span>`;
      const commentLigne = dernH?.commentaire
        ? `<div style="font-size:11px;color:#555;margin-top:2px">${_e(dernH.commentaire)}</div>`
        : '';
      let avApresLigne = '';
      const av = dernH?.longueur_avant_m != null ? parseFloat(dernH.longueur_avant_m) : null;
      const ap = dernH?.longueur_apres_m != null ? parseFloat(dernH.longueur_apres_m) : null;
      if (av !== null && ap !== null && av !== ap) {
        const u = b.categorie === 'profil' ? ' m' : ' pcs';
        avApresLigne = `<div style="font-size:11px;color:#888;margin-top:2px">${av.toFixed(2)}${u} → ${ap.toFixed(2)}${u}</div>`;
      }
      const detailsLigne = _htmlDetailsLignes(dernH?.details);

      const btnHist = b.categorie === 'tole'
        ? `<button class="btn-ligne" onclick="Stock.ouvrirHistoriqueTole('${_e(b.id)}')" title="Historique">📋</button>`
        : `<button class="btn-ligne" onclick="Stock.ouvrirHistoriqueBarre('${_e(b.id)}')" title="Historique">📋</button>`;

      h += `<tr>
        <td><span style="font-family:monospace;font-size:12px">${_e(b.id)}</span></td>
        <td>${desig}</td>
        <td>${opBadge}${commentLigne}${avApresLigne}${detailsLigne}</td>
        <td style="white-space:nowrap">${_e(dateAff)}</td>
        <td>${par}</td>
        <td>${btnHist}</td>
      </tr>`;
    });

    return h + `</tbody></table>
      <div style="margin-top:8px;font-size:12px;color:#aaa;text-align:right">${items.length} résultat(s)</div>`;
  }

  function _attacherNavAdmin() {
    document.querySelectorAll('#section-admin .sous-onglet').forEach(btn => {
      btn.addEventListener('click', () => _activerOngletAdmin(btn.dataset.adminOnglet));
    });
  }

  /* ──────────────────────────────────────────────────────────────
     ADMIN STOCKAGE
     ────────────────────────────────────────────────────────────── */

  function ouvrirAdminStockage() {
    _activerSectionAdmin('stockage');
  }

  /** Adresse du service achat, utilisée par la commande du calcul tôles. */
  async function _rendreMailAchats() {
    const champ = document.getElementById('admin-mail-achats'), btn = document.getElementById('admin-btn-mail-achats');
    btn.onclick = async () => {
      const adresse = champ.value.trim();
      if (!champ.checkValidity()) return _notif('Adresse mail invalide', 'erreur');
      btn.disabled = true;
      try { await window.SB.sauvegarderConfig('mail_achats', adresse || null); _notif('Adresse du service achat enregistrée', 'succes'); }
      catch (err) { console.error('[Admin]', err); _notif('Adresse non enregistrée : réessayez', 'erreur'); }
      finally { btn.disabled = false; }
    };
    try { champ.value = await window.SB.lireConfig('mail_achats') || ''; }
    catch (err) { console.error('[Admin]', err); _notif('Adresse du service achat illisible', 'alerte'); }
  }

  function _rendreRacks() {
    const zone = document.getElementById('admin-racks-liste');
    if (!zone) return;
    if (!_racks.length) {
      zone.innerHTML = '<div class="admin-ref-vide">Aucune zone configurée</div>';
      return;
    }
    const sorted = [..._racks].sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }));
    zone.innerHTML = `
      <table class="admin-rack-table">
        <thead><tr>
          <th>Zone</th><th>Allées</th><th>Étages</th><th>Emplacements</th><th></th>
        </tr></thead>
        <tbody>
          ${sorted.map(r => {
            const plat = !r.nb_allees || !r.nb_etages;
            const nb = plat ? 0 : r.nb_allees * r.nb_etages;
            const alleeLabel = plat ? '—' : `A – ${_e(_labelAllee(r.nb_allees - 1))} (${r.nb_allees})`;
            const etageLabel = plat ? '—' : `1 – ${r.nb_etages}`;
            return `<tr data-rack-row="${_e(r.id)}">
              <td><strong>${_e(r.nom)}</strong></td>
              <td>${alleeLabel}</td>
              <td>${etageLabel}</td>
              <td style="color:#888;font-size:12px">${plat ? 'Zone plate' : `${nb} emplacement${nb > 1 ? 's' : ''}`}</td>
              <td class="admin-ch-actions">
                <button class="admin-rack-qr" data-rack-qr="${_e(r.id)}" title="Étiquettes QR : la zone${r.nb_allees > 1 ? ' et chaque allée' : ''}">QR</button>
                <button class="admin-ref-edit" data-rack-id="${_e(r.id)}" title="Modifier">✎</button>
                <button class="admin-ref-del" data-rack-id="${_e(r.id)}" data-nom="${_e(r.nom)}" title="Supprimer">✕</button>
              </td>
            </tr>
            <tr class="admin-ch-edit-row" data-rack-edit="${_e(r.id)}" style="display:none">
              <td colspan="5">
                <div class="admin-ch-edit-form">
                  <input class="admin-input-sm" data-rack-field="nom" placeholder="Nom de la zone" value="${_e(r.nom)}" style="flex:2">
                  <input class="admin-input-sm" data-rack-field="nb_allees" type="number" min="0" placeholder="Allées" value="${r.nb_allees ?? ''}" style="width:70px;flex:none">
                  <input class="admin-input-sm" data-rack-field="nb_etages" type="number" min="0" placeholder="Étages" value="${r.nb_etages ?? ''}" style="width:70px;flex:none">
                  <button class="btn-sm btn-valider" data-rack-save="${_e(r.id)}">Enregistrer</button>
                  <button class="btn-sm btn-annuler" data-rack-cancel="${_e(r.id)}">Annuler</button>
                </div>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>`;
  }

  async function _adminModifierRack(id) {
    const editRow = document.querySelector(`[data-rack-edit="${id}"]`);
    if (!editRow) return;
    const nom = editRow.querySelector('[data-rack-field="nom"]')?.value?.trim();
    const na  = parseInt(editRow.querySelector('[data-rack-field="nb_allees"]')?.value) || 0;
    const ne  = parseInt(editRow.querySelector('[data-rack-field="nb_etages"]')?.value) || 0;
    if (!nom) { _notif('Le nom est requis', 'alerte'); return; }
    if (na > 0 && ne < 1) { _notif('Étages : minimum 1', 'alerte'); return; }
    const ancienRack = _racks.find(r => r.id === id);
    try {
      await window.SB.mettreAJour('racks', id, { nom, nb_allees: na, nb_etages: na === 0 ? 0 : ne });
      // Cascade : renommer les lieux dans le stock
      if (ancienRack && ancienRack.nom !== nom) {
        const ancienLieux = _lieuxDuRack(ancienRack);
        const nouveauRack = { ...ancienRack, nom, nb_allees: na, nb_etages: na === 0 ? 0 : ne };
        const nouveauxLieux = _lieuxDuRack(nouveauRack);
        await Promise.all(ancienLieux.flatMap((ancienLieu, i) => {
          const nouveauLieu = nouveauxLieux[i] ?? nouveauxLieux[0];
          return [
            window.SB.mettreAJourFiltre('stock', 'lieu_stockage', ancienLieu, { lieu_stockage: nouveauLieu }),
            window.SB.mettreAJourFiltre('stock_toles', 'lieu_stockage', ancienLieu, { lieu_stockage: nouveauLieu }),
          ];
        }));
        const mapLieux = Object.fromEntries(ancienLieux.map((l, i) => [l, nouveauxLieux[i] ?? nouveauxLieux[0]]));
        _data.barres.forEach(b => { if (mapLieux[b.lieu_stockage]) b.lieu_stockage = mapLieux[b.lieu_stockage]; });
        _filtrer();
      }
      const rows = await window.SB.lire('racks', { order: 'created_at' });
      _racks = rows.filter(r => r.actif);
      _lieux = _majLieux();
      _rendreRacks();
      _notif('Zone modifiée' + (ancienRack && ancienRack.nom !== nom ? ' et propagée dans le stock' : ''), 'succes');
    } catch(e) { _notif('Erreur : ' + e.message, 'alerte'); }
  }

  function _aperçuRack(nom, nbAllees, nbEtages) {
    if (!nom) return '';
    if (!nbAllees || !nbEtages) return `${nom} (zone plate, sans allée ni étage)`;
    const ex = [];
    outer: for (let a = 0; a < nbAllees; a++) {
      for (let e = 1; e <= nbEtages; e++) {
        ex.push(`${nom} - ${_labelAllee(a)}${e}`);
        if (ex.length >= 4) break outer;
      }
    }
    const total = nbAllees * nbEtages;
    return ex.join(', ') + (total > 4 ? ` … (${total} au total)` : '');
  }

  function _majAperçuRack() {
    const m   = document.getElementById('admin-panel-stockage');
    const nom = m?.querySelector('#admin-rack-nom')?.value?.trim() || '';
    const na  = parseInt(m?.querySelector('#admin-rack-allees')?.value) || 0;
    const ne  = parseInt(m?.querySelector('#admin-rack-etages')?.value) || 0;
    const el  = m?.querySelector('#admin-rack-apercu');
    if (el) el.textContent = _aperçuRack(nom, na, ne);
  }

  async function _adminAjouterRack() {
    const m   = document.getElementById('admin-panel-stockage');
    const nom = m?.querySelector('#admin-rack-nom')?.value?.trim();
    const na  = parseInt(m?.querySelector('#admin-rack-allees')?.value);
    const ne  = parseInt(m?.querySelector('#admin-rack-etages')?.value);
    if (!nom) return;
    if (isNaN(na) || na < 0) return _notif('Allées : 0 (zone plate) ou nombre ≥ 1', 'alerte');
    if (na > 0 && (!ne || ne < 1)) return _notif('Étages : minimum 1', 'alerte');
    const neEffectif = na === 0 ? 0 : ne;
    try {
      await window.SB.inserer('racks', { nom, nb_allees: na, nb_etages: neEffectif, actif: true });
      const rows = await window.SB.lire('racks', { order: 'created_at' });
      _racks = rows.filter(r => r.actif);
      _lieux = _majLieux();
      _rendreRacks();
      if (m) { m.querySelector('#admin-rack-nom').value = ''; m.querySelector('#admin-rack-allees').value = ''; m.querySelector('#admin-rack-etages').value = ''; m.querySelector('#admin-rack-apercu').textContent = ''; }
      _notif(na > 0 ? `${nom} ajouté (${na * ne} emplacements)` : `${nom} ajouté (zone plate)`, 'succes');
    } catch(e) { _notif('Erreur : ' + e.message, 'alerte'); }
  }

  async function _adminSupprimerRack(id, nom) {
    try {
      await window.SB.supprimer('racks', id);
      const rows = await window.SB.lire('racks', { order: 'created_at' });
      _racks = rows.filter(r => r.actif);
      _lieux = _majLieux();
      _rendreRacks();
      _notif(`"${nom}" supprimé`, 'succes');
    } catch(e) { _notif('Erreur : ' + e.message, 'alerte'); }
  }

  function _attacherAdminStockage() {
    const m = document.getElementById('admin-panel-stockage');
    if (!m) return;
    m.addEventListener('click', e => {
      const del = e.target.closest('.admin-ref-del[data-rack-id]');
      if (del) { _adminSupprimerRack(del.dataset.rackId, del.dataset.nom); return; }

      const edit = e.target.closest('.admin-ref-edit[data-rack-id]');
      if (edit) {
        const id = edit.dataset.rackId;
        const editRow = m.querySelector(`[data-rack-edit="${id}"]`);
        const mainRow = m.querySelector(`[data-rack-row="${id}"]`);
        if (editRow && mainRow) {
          const open = editRow.style.display !== 'none';
          editRow.style.display = open ? 'none' : '';
          mainRow.style.opacity = open ? '' : '0.4';
        }
        return;
      }

      const save = e.target.closest('[data-rack-save]');
      if (save) { _adminModifierRack(save.dataset.rackSave); return; }

      const cancel = e.target.closest('[data-rack-cancel]');
      if (cancel) {
        const id = cancel.dataset.rackCancel;
        const editRow = m.querySelector(`[data-rack-edit="${id}"]`);
        const mainRow = m.querySelector(`[data-rack-row="${id}"]`);
        if (editRow) editRow.style.display = 'none';
        if (mainRow) mainRow.style.opacity = '';
        return;
      }
    });
    m.querySelector('#admin-rack-nom')?.addEventListener('input', _majAperçuRack);
    m.querySelector('#admin-rack-allees')?.addEventListener('input', _majAperçuRack);
    m.querySelector('#admin-rack-etages')?.addEventListener('input', _majAperçuRack);
    m.querySelector('#admin-btn-rack')?.addEventListener('click', _adminAjouterRack);
  }

  /* ──────────────────────────────────────────────────────────────
     ADMIN CHANTIERS
     ────────────────────────────────────────────────────────────── */

  function ouvrirAdminChantiers() {
    _activerSectionAdmin('chantiers');
  }

  function _rendreChantiers() {
    const zone = document.getElementById('admin-chantiers-liste');
    if (!zone) return;
    if (!_chantiers.length) { zone.innerHTML = '<div class="admin-ref-vide">Aucun chantier</div>'; return; }
    const tries = [..._chantiers].sort((a, b) =>
      (a.numero_affaire || '').localeCompare(b.numero_affaire || '', 'fr', { numeric: true })
    );
    zone.innerHTML = `
      <table class="admin-rack-table">
        <thead><tr>
          <th>N° Affaire</th><th>Ville</th><th>Nom du chantier</th><th></th>
        </tr></thead>
        <tbody>
          ${tries.map(c => `<tr data-ch-row="${_e(c.id)}">
            <td>${_e(c.numero_affaire || '—')}</td>
            <td>${_e(c.ville || '—')}</td>
            <td><strong>${_e(c.nom)}</strong></td>
            <td class="admin-ch-actions">
              <button class="admin-ref-edit" data-ch-id="${_e(c.id)}" title="Modifier">✎</button>
              <button class="admin-ref-del" data-ch-id="${_e(c.id)}" data-nom="${_e(c.nom)}" title="Supprimer">✕</button>
            </td>
          </tr>
          <tr class="admin-ch-edit-row" data-ch-edit="${_e(c.id)}" style="display:none">
            <td colspan="4">
              <div class="admin-ch-edit-form">
                <input class="admin-input-sm" data-ch-field="numero_affaire" placeholder="N° affaire" value="${_e(c.numero_affaire || '')}">
                <input class="admin-input-sm" data-ch-field="ville" placeholder="Ville" value="${_e(c.ville || '')}">
                <input class="admin-input-sm" data-ch-field="nom" placeholder="Nom du chantier" value="${_e(c.nom || '')}">
                <button class="btn-sm btn-valider" data-ch-save="${_e(c.id)}">Enregistrer</button>
                <button class="btn-sm btn-annuler" data-ch-cancel="${_e(c.id)}">Annuler</button>
              </div>
            </td>
          </tr>`).join('')}
        </tbody>
      </table>`;
  }

  async function _adminModifierChantier(id) {
    const editRow = document.querySelector(`[data-ch-edit="${id}"]`);
    if (!editRow) return;
    const nom     = editRow.querySelector('[data-ch-field="nom"]')?.value?.trim();
    const affaire = editRow.querySelector('[data-ch-field="numero_affaire"]')?.value?.trim();
    const ville   = editRow.querySelector('[data-ch-field="ville"]')?.value?.trim();
    if (!nom) { _notif('Le nom est requis', 'alerte'); return; }
    const ancienNom = _chantiers.find(c => c.id === id)?.nom;
    try {
      await window.SB.mettreAJour('chantiers', id, { nom, numero_affaire: affaire || null, ville: ville || null });
      // Cascade : propager le renommage dans tout le stock et les demandes en cours
      if (ancienNom && ancienNom !== nom) {
        await Promise.all([
          window.SB.mettreAJourFiltre('stock',       'chantier_origine',     ancienNom, { chantier_origine:     nom }),
          window.SB.mettreAJourFiltre('stock',       'chantier_affectation', ancienNom, { chantier_affectation: nom }),
          window.SB.mettreAJourFiltre('stock_toles', 'chantier_origine',     ancienNom, { chantier_origine:     nom }),
          window.SB.mettreAJourFiltre('stock_toles', 'chantier_affectation', ancienNom, { chantier_affectation: nom }),
          window.SB.mettreAJourFiltre('demandes',    'chantier_demande',     ancienNom, { chantier_demande:     nom }),
        ]);
        _data.barres.forEach(b => {
          if (b.chantier_origine     === ancienNom) b.chantier_origine     = nom;
          if (b.chantier_affectation === ancienNom) b.chantier_affectation = nom;
        });
        [..._demandes, ..._demandesToutes].forEach(d => {
          if (d.chantier_demande === ancienNom) d.chantier_demande = nom;
        });
        _filtrer();
      }
      const rows = await window.SB.lire('chantiers', { order: 'nom' });
      _chantiers = rows.filter(c => c.actif);
      _rendreChantiers();
      _majDatalistChantiers();
      _notif('Chantier modifié' + (ancienNom && ancienNom !== nom ? ' et propagé dans le stock' : ''), 'succes');
    } catch(e) { _notif('Erreur : ' + e.message, 'alerte'); }
  }

  async function _adminAjouterChantier() {
    const m       = document.getElementById('admin-panel-chantiers');
    const nom     = m?.querySelector('#admin-ch-nom')?.value?.trim();
    const affaire = m?.querySelector('#admin-ch-affaire')?.value?.trim();
    const ville   = m?.querySelector('#admin-ch-ville')?.value?.trim();
    if (!nom) return;
    try {
      await window.SB.inserer('chantiers', { nom, numero_affaire: affaire || null, ville: ville || null, actif: true });
      const rows = await window.SB.lire('chantiers', { order: 'nom' });
      _chantiers = rows.filter(c => c.actif);
      _rendreChantiers();
      _majDatalistChantiers();
      if (m) {
        m.querySelector('#admin-ch-nom').value     = '';
        m.querySelector('#admin-ch-affaire').value = '';
        m.querySelector('#admin-ch-ville').value   = '';
      }
      _notif('Chantier ajouté', 'succes');
    } catch(e) { _notif('Erreur : ' + e.message, 'alerte'); }
  }

  async function _adminSupprimerChantier(id, nom) {
    try {
      await window.SB.supprimer('chantiers', id);
      const rows = await window.SB.lire('chantiers', { order: 'nom' });
      _chantiers = rows.filter(c => c.actif);
      _rendreChantiers();
      _majDatalistChantiers();
      _notif(`"${nom}" supprimé`, 'succes');
    } catch(e) { _notif('Erreur : ' + e.message, 'alerte'); }
  }

  function _attacherAdminChantiers() {
    const m = document.getElementById('admin-panel-chantiers');
    if (!m) return;
    m.addEventListener('click', e => {
      const del = e.target.closest('.admin-ref-del[data-ch-id]');
      if (del) { _adminSupprimerChantier(del.dataset.chId, del.dataset.nom); return; }

      const edit = e.target.closest('.admin-ref-edit[data-ch-id]');
      if (edit) {
        const id = edit.dataset.chId;
        const editRow = m.querySelector(`[data-ch-edit="${id}"]`);
        const mainRow = m.querySelector(`[data-ch-row="${id}"]`);
        if (editRow && mainRow) {
          const open = editRow.style.display !== 'none';
          editRow.style.display = open ? 'none' : '';
          mainRow.style.opacity = open ? '' : '0.4';
        }
        return;
      }

      const save = e.target.closest('[data-ch-save]');
      if (save) { _adminModifierChantier(save.dataset.chSave); return; }

      const cancel = e.target.closest('[data-ch-cancel]');
      if (cancel) {
        const id = cancel.dataset.chCancel;
        const editRow = m.querySelector(`[data-ch-edit="${id}"]`);
        const mainRow = m.querySelector(`[data-ch-row="${id}"]`);
        if (editRow) editRow.style.display = 'none';
        if (mainRow) mainRow.style.opacity = '';
        return;
      }
    });
    m.querySelector('#admin-btn-chantier')?.addEventListener('click', _adminAjouterChantier);
    ['#admin-ch-affaire','#admin-ch-ville','#admin-ch-nom'].forEach(sel => {
      m.querySelector(sel)?.addEventListener('keydown', e => { if (e.key === 'Enter') _adminAjouterChantier(); });
    });
  }

  function _rendreFournisseurs() {
    const zone = document.getElementById('admin-fournisseurs-liste');
    if (!zone) return;
    if (!_fournisseurs.length) { zone.innerHTML = '<div class="admin-ref-vide">Aucun fournisseur</div>'; return; }
    const tries = [..._fournisseurs].sort((a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr', { sensitivity: 'base' }));
    zone.innerHTML = `
      <table class="admin-rack-table">
        <thead><tr><th>Nom du fournisseur</th><th></th></tr></thead>
        <tbody>
          ${tries.map(f => `<tr data-fv-row="${_e(f.id)}">
            <td><strong>${_e(f.nom)}</strong></td>
            <td class="admin-ch-actions">
              <button class="admin-ref-edit" data-fv-id="${_e(f.id)}" title="Modifier">✎</button>
              <button class="admin-ref-del" data-fv-id="${_e(f.id)}" data-nom="${_e(f.nom)}" title="Supprimer">✕</button>
            </td>
          </tr>
          <tr class="admin-ch-edit-row" data-fv-edit="${_e(f.id)}" style="display:none">
            <td colspan="2">
              <div class="admin-ch-edit-form">
                <input class="admin-input-sm" data-fv-field="nom" placeholder="Nom du fournisseur" value="${_e(f.nom)}">
                <button class="btn-sm btn-valider" data-fv-save="${_e(f.id)}">Enregistrer</button>
                <button class="btn-sm btn-annuler" data-fv-cancel="${_e(f.id)}">Annuler</button>
              </div>
            </td>
          </tr>`).join('')}
        </tbody>
      </table>`;
  }

  async function _adminModifierFournisseur(id) {
    const editRow = document.querySelector(`[data-fv-edit="${id}"]`);
    if (!editRow) return;
    const nom = editRow.querySelector('[data-fv-field="nom"]')?.value?.trim();
    if (!nom) { _notif('Le nom est requis', 'alerte'); return; }
    const ancienNom = _fournisseurs.find(f => f.id === id)?.nom;
    try {
      await window.SB.mettreAJour('fournisseurs', id, { nom });
      if (ancienNom && ancienNom !== nom) {
        await Promise.all([
          window.SB.mettreAJourFiltre('stock',       'fournisseur', ancienNom, { fournisseur: nom }),
          window.SB.mettreAJourFiltre('stock_toles', 'fournisseur', ancienNom, { fournisseur: nom }),
        ]);
        _data.barres.forEach(b => { if (b.fournisseur === ancienNom) b.fournisseur = nom; });
        _filtrer();
      }
      const rows = await window.SB.lire('fournisseurs', { order: 'nom' });
      _fournisseurs = rows.filter(f => f.actif);
      _rendreFournisseurs();
      _notif('Fournisseur modifié' + (ancienNom && ancienNom !== nom ? ' et propagé dans le stock' : ''), 'succes');
    } catch(e) { _notif('Erreur : ' + e.message, 'alerte'); }
  }

  async function _adminAjouterFournisseur() {
    const m   = document.getElementById('admin-panel-fournisseurs');
    const nom = m?.querySelector('#admin-fv-nom')?.value?.trim();
    if (!nom) return;
    try {
      await window.SB.inserer('fournisseurs', { nom, actif: true });
      const rows = await window.SB.lire('fournisseurs', { order: 'nom' });
      _fournisseurs = rows.filter(f => f.actif);
      _rendreFournisseurs();
      if (m) m.querySelector('#admin-fv-nom').value = '';
      _notif('Fournisseur ajouté', 'succes');
    } catch(e) { _notif('Erreur : ' + e.message, 'alerte'); }
  }

  async function _adminSupprimerFournisseur(id, nom) {
    try {
      await window.SB.supprimer('fournisseurs', id);
      const rows = await window.SB.lire('fournisseurs', { order: 'nom' });
      _fournisseurs = rows.filter(f => f.actif);
      _rendreFournisseurs();
      _notif(`"${nom}" supprimé`, 'succes');
    } catch(e) { _notif('Erreur : ' + e.message, 'alerte'); }
  }

  function _attacherAdminFournisseurs() {
    const m = document.getElementById('admin-panel-fournisseurs');
    if (!m) return;
    m.addEventListener('click', e => {
      const del = e.target.closest('.admin-ref-del[data-fv-id]');
      if (del) { _adminSupprimerFournisseur(del.dataset.fvId, del.dataset.nom); return; }

      const edit = e.target.closest('.admin-ref-edit[data-fv-id]');
      if (edit) {
        const id = edit.dataset.fvId;
        const editRow = m.querySelector(`[data-fv-edit="${id}"]`);
        const mainRow = m.querySelector(`[data-fv-row="${id}"]`);
        if (editRow && mainRow) {
          const open = editRow.style.display !== 'none';
          editRow.style.display = open ? 'none' : '';
          mainRow.style.opacity = open ? '' : '0.4';
        }
        return;
      }

      const save = e.target.closest('[data-fv-save]');
      if (save) { _adminModifierFournisseur(save.dataset.fvSave); return; }

      const cancel = e.target.closest('[data-fv-cancel]');
      if (cancel) {
        const id = cancel.dataset.fvCancel;
        const editRow = m.querySelector(`[data-fv-edit="${id}"]`);
        const mainRow = m.querySelector(`[data-fv-row="${id}"]`);
        if (editRow) editRow.style.display = 'none';
        if (mainRow) mainRow.style.opacity = '';
        return;
      }
    });
    m.querySelector('#admin-btn-fournisseur')?.addEventListener('click', _adminAjouterFournisseur);
    m.querySelector('#admin-fv-nom')?.addEventListener('keydown', e => {
      if (e.key === 'Enter') _adminAjouterFournisseur();
    });
  }

  /* ──────────────────────────────────────────────────────────────
     API PUBLIQUE
     ────────────────────────────────────────────────────────────── */
  return {
    init,
    ouvrirFicheSection,
    ouvrirModification,
    ouvrirDemande,
    ouvrirDetailTole,
    ouvrirDetailProfil,
    ouvrirSortieTole:      _ouvrirSortieTole,
    ouvrirUtiliserBarre:   _ouvrirUtiliserBarre,
    validerElement,
    refuserElement,
    fermerMesDemandes,
    marquerDemandeLue,
    marquerToutesDemandesLues,
    getSelection,
    ouvrirHistoriqueBarre,
    ouvrirHistoriqueTole,
    ouvrirSuppressionDefinitive: _ouvrirConfirmationSuppressionDefinitive,
    ouvrirAdminStockage,
    ouvrirAdminChantiers,
    exporterCSV: _exporterCSV,
    ouvrirImport: _ouvrirImport,
  };

})();

// Démarrage automatique
document.addEventListener('DOMContentLoaded', () => Stock.init());
