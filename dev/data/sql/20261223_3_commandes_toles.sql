-- Calcul tôles : besoins par chantier et commande, partagés entre gestion et administration.
create table if not exists public.repartitions_toles (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (trim(nom) <> ''),
  donnees jsonb not null default '{}',
  demandee_le timestamptz,          -- commande envoyée au service achat ; vide tant qu'elle ne l'est pas
  demandee_par text,
  cree_par text default (auth.jwt()->>'email'),
  created_at timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);
alter table public.repartitions_toles enable row level security;
revoke all on public.repartitions_toles from anon;
grant select, insert, update, delete on public.repartitions_toles to authenticated;
drop policy if exists repartitions_toles_acces on public.repartitions_toles;
create policy repartitions_toles_acces on public.repartitions_toles for all to authenticated
  using ((select public.jwt_profil()) in ('gestion','administration'))
  with check ((select public.jwt_profil()) in ('gestion','administration'));

-- L'adresse du service achat (config « mail_achats ») n'est lisible que par gestion et administration.
drop policy if exists config_select on public.config;
create policy config_select on public.config for select to anon, authenticated using (key <> 'mail_achats');
drop policy if exists config_select_mail on public.config;
create policy config_select_mail on public.config for select to authenticated
  using (key = 'mail_achats' and (select public.jwt_profil()) in ('gestion','administration'));
