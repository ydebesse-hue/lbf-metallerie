-- Le profil passe de user_metadata (modifiable par l'utilisateur) à app_metadata (modifiable par le serveur seul).
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data,'{}'::jsonb) || jsonb_build_object(
  'profil', raw_user_meta_data->>'profil',
  'actif', coalesce((raw_user_meta_data->>'actif')::boolean, true))
where raw_user_meta_data->>'profil' in ('consultation','gestion','administration')
  and raw_app_meta_data->>'profil' is null;

-- Lecture directe en base : une désactivation ou un changement de profil prend effet immédiatement.
create or replace function public.jwt_profil() returns text
language sql stable security definer set search_path to ''
as $$
  select raw_app_meta_data->>'profil' from auth.users
  where id = auth.uid() and coalesce((raw_app_meta_data->>'actif')::boolean, true)
$$;
revoke execute on function public.jwt_profil() from public, anon;
grant execute on function public.jwt_profil() to authenticated;

drop policy if exists hist_select on public.lbf_barres_historique;
drop policy if exists hist_insert on public.lbf_barres_historique;
drop policy if exists historique_select on public.lbf_barres_historique;
create policy historique_select on public.lbf_barres_historique for select to authenticated using (public.jwt_profil() is not null);

drop policy if exists demandes_select on public.demandes;
create policy demandes_select on public.demandes for select to authenticated using (public.jwt_profil() is not null);
drop policy if exists demandes_insert on public.demandes;
create policy demandes_insert on public.demandes for insert to authenticated
  with check (public.jwt_profil() = 'administration' or (public.jwt_profil() is not null and statut = 'en_attente'));
drop policy if exists demandes_delete on public.demandes;
create policy demandes_delete on public.demandes for delete to authenticated using (public.jwt_profil() = 'administration');

drop policy if exists chantiers_insert on public.chantiers;
create policy chantiers_insert on public.chantiers for insert to authenticated with check (public.jwt_profil() is not null);

drop policy if exists fournisseurs_select on public.fournisseurs;
create policy fournisseurs_select on public.fournisseurs for select to authenticated using (public.jwt_profil() is not null);

drop policy if exists consommables_select on public.consommables;
create policy consommables_select on public.consommables for select to authenticated using (public.jwt_profil() in ('gestion','administration'));
drop policy if exists consommables_mouvements_select on public.consommables_mouvements;
create policy consommables_mouvements_select on public.consommables_mouvements for select to authenticated using (public.jwt_profil() in ('gestion','administration'));

drop function if exists public.enforce_stock_statut_on_insert();
alter function public.set_updated_at() set search_path to '';
alter function public.get_user_role() set search_path to 'public';
revoke execute on function public.get_user_role() from public, anon;
grant execute on function public.get_user_role() to authenticated;
