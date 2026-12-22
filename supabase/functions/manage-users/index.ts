// supabase/functions/manage-users/index.ts
//
// Gestion des comptes utilisateurs — Stock Métallerie LBF
//
// Cette fonction détient la clé service_role (jamais exposée côté client).
// Elle vérifie que l'appelant est authentifié et a le profil "administration"
// avant d'exécuter la moindre action.
//
// Actions supportées :
//   - list    : liste tous les comptes (email, nom, profil, statut)
//   - create  : crée un compte et envoie une invitation par email
//               (l'utilisateur choisit son mot de passe via le lien reçu)
//   - update  : modifie le profil / statut / nom complet d'un compte
//   - delete  : supprime définitivement un compte
//
// Le déclenchement d'un email de réinitialisation de mot de passe ne nécessite
// pas cette fonction : il est géré côté client via supabase.auth.resetPasswordForEmail(),
// qui fonctionne avec la seule clé anon.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const SUPABASE_URL         = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY    = Deno.env.get('SUPABASE_ANON_KEY')!;
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const PROFILS = ['consultation', 'gestion', 'administration'];

const CORS_HEADERS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function reponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

// Extrait un message lisible d'une erreur Supabase/JS, quelle que soit sa forme,
// et le journalise côté serveur pour pouvoir le retrouver dans les logs.
function erreurLisible(e: unknown): string {
  // Deno.inspect() capture absolument tout (propriétés non énumérables,
  // getters, symboles, classes personnalisées...), contrairement à
  // JSON.stringify qui peut renvoyer "{}" sur un objet Error natif.
  // Encapsulé dans son propre try/catch : ne doit jamais faire planter
  // la fonction (un plantage ici saute la réponse HTTP -> pas d'en-têtes
  // CORS -> le navigateur affiche une erreur CORS trompeuse).
  let detail = '';
  try {
    detail = Deno.inspect(e, { depth: 4, colors: false });
    console.error('[manage-users] erreur :', detail);
  } catch (_inspectErr) {
    detail = String(e);
  }

  if (!e) return 'Erreur inconnue.';
  if (typeof e === 'string') return e;

  try {
    const obj = e as Record<string, unknown>;
    const msg = obj.message || obj.msg || obj.error_description || obj.error;
    const code = obj.code || obj.error_code || obj.status;
    if (msg && typeof msg === 'string') return code ? `${msg} (${code})` : msg;
  } catch (_readErr) {
    // ignore, on retombe sur detail
  }

  return detail || 'Erreur inconnue.';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    // ── 1. Vérifier l'appelant : JWT valide + profil administration ──
    const authHeader = req.headers.get('Authorization') ?? '';
    const jwt = authHeader.replace(/^Bearer\s+/i, '');
    if (!jwt) return reponse({ error: 'Non authentifié.' }, 401);

    const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data: { user: appelant }, error: errAuth } = await anonClient.auth.getUser(jwt);
    if (errAuth || !appelant) return reponse({ error: 'Session invalide.' }, 401);

    if (appelant.app_metadata?.profil !== 'administration' || appelant.app_metadata?.actif === false) {
      return reponse({ error: 'Réservé aux administrateurs.' }, 403);
    }

    // ── 2. Client avec privilèges élevés pour les opérations admin ──
    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { action, ...params } = await req.json();

    switch (action) {

      case 'list': {
        const { data, error } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
        if (error) return reponse({ error: erreurLisible(error) }, 400);
        const users = data.users.map(u => ({
          id:         u.id,
          email:      u.email,
          nomComplet: u.user_metadata?.nom_complet || u.email,
          profil:     u.app_metadata?.profil || 'consultation',
          actif:      u.app_metadata?.actif !== false,
          created_at: u.created_at,
        }));
        return reponse({ users });
      }

      case 'create': {
        const { email, nomComplet, profil, redirectTo } = params;
        if (!email || !nomComplet || !PROFILS.includes(profil)) {
          return reponse({ error: 'Email, nom complet et profil valide sont obligatoires.' }, 400);
        }
        const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
          data: { nom_complet: nomComplet },
          redirectTo,
        });
        if (error) return reponse({ error: erreurLisible(error) }, 400);
        const { error: errProfil } = await adminClient.auth.admin.updateUserById(data.user.id, {
          app_metadata: { profil, actif: true },
        });
        if (errProfil) {
          await adminClient.auth.admin.deleteUser(data.user.id);
          return reponse({ error: erreurLisible(errProfil) }, 400);
        }
        return reponse({ id: data.user.id });
      }

      case 'update': {
        const { id, profil, actif, nomComplet } = params;
        if (!id) return reponse({ error: 'Identifiant du compte manquant.' }, 400);

        // On ne modifie que les métadonnées fournies, sans écraser le reste
        const { data: existant, error: errGet } = await adminClient.auth.admin.getUserById(id);
        if (errGet || !existant.user) return reponse({ error: 'Compte introuvable.' }, 404);

        if (profil !== undefined && !PROFILS.includes(profil)) return reponse({ error: 'Profil inconnu.' }, 400);
        const droits = { ...existant.user.app_metadata };
        const infos  = { ...existant.user.user_metadata };
        if (profil !== undefined)     droits.profil = profil;
        if (actif !== undefined)      droits.actif = actif;
        if (nomComplet !== undefined) infos.nom_complet = nomComplet;

        const { error } = await adminClient.auth.admin.updateUserById(id, { app_metadata: droits, user_metadata: infos });
        if (error) return reponse({ error: erreurLisible(error) }, 400);
        return reponse({ ok: true });
      }

      case 'delete': {
        const { id } = params;
        if (!id) return reponse({ error: 'Identifiant du compte manquant.' }, 400);
        if (id === appelant.id) return reponse({ error: 'Impossible de supprimer son propre compte.' }, 400);
        const { error } = await adminClient.auth.admin.deleteUser(id);
        if (error) return reponse({ error: erreurLisible(error) }, 400);
        return reponse({ ok: true });
      }

      default:
        return reponse({ error: `Action inconnue : ${action}` }, 400);
    }
  } catch (err) {
    return reponse({ error: erreurLisible(err) }, 500);
  }
});
