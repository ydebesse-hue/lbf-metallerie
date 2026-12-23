-- Débits de barres enregistrés : simulation → réservé → coupé.
-- `donnees` : la saisie, modifiable en simulation. `plan` : le plan figé à la réservation.
-- `reservations` : état des barres avant réservation, pour les remettre comme avant si on libère.
create table if not exists public.debits (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (trim(nom) <> ''),
  chantier text,
  etat text not null default 'simulation' check (etat in ('simulation','reserve','coupe')),
  donnees jsonb not null default '{}',
  plan jsonb,
  reservations jsonb not null default '[]',
  cree_par text default (auth.jwt()->>'email'),
  created_at timestamptz not null default now(),
  modifie_le timestamptz not null default now(),
  reserve_par text, reserve_le timestamptz, rappel_le timestamptz,
  coupe_par text, coupe_le timestamptz
);
alter table public.debits enable row level security;
revoke all on public.debits from anon;
grant select, insert, update, delete on public.debits to authenticated;

drop policy if exists debits_lecture on public.debits;
create policy debits_lecture on public.debits for select to authenticated using ((select public.jwt_profil()) is not null);
-- Réserver, libérer et valider passent par les fonctions ci-dessous ; l'administration garde la main pour restaurer une sauvegarde.
drop policy if exists debits_ajout on public.debits;
create policy debits_ajout on public.debits for insert to authenticated
  with check ((select public.jwt_profil()) = 'administration' or ((select public.jwt_profil()) = 'gestion' and etat = 'simulation'));
drop policy if exists debits_modif on public.debits;
create policy debits_modif on public.debits for update to authenticated
  using ((select public.jwt_profil()) = 'administration' or ((select public.jwt_profil()) = 'gestion' and etat = 'simulation'))
  with check ((select public.jwt_profil()) = 'administration' or ((select public.jwt_profil()) = 'gestion' and etat = 'simulation'));
drop policy if exists debits_suppr on public.debits;
create policy debits_suppr on public.debits for delete to authenticated
  using ((select public.jwt_profil()) = 'administration' or ((select public.jwt_profil()) = 'gestion' and etat = 'simulation'));

-- Verrouille un débit et contrôle les droits et l'étape.
create or replace function public.debit_verrouille(p_id uuid, p_etat text) returns public.debits
language plpgsql security definer set search_path to '' as $$
declare d public.debits;
begin
  if coalesce(public.jwt_profil(), '') not in ('gestion','administration') then raise exception 'Droits insuffisants'; end if;
  select * into d from public.debits where id = p_id for update;
  if not found then raise exception 'Débit introuvable'; end if;
  if d.etat <> p_etat then raise exception 'Ce débit a changé d''étape entre-temps : rouvrez-le'; end if;
  return d;
end $$;

-- Réserve toutes les barres du plan, ou aucune.
create or replace function public.reserver_debit(p_id uuid, p_plan jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare d public.debits; e jsonb; b public.stock; res jsonb := '[]'; op text := auth.jwt()->>'email'; autre text;
begin
  d := public.debit_verrouille(p_id, 'simulation');
  if coalesce(trim(d.chantier), '') = '' then raise exception 'Le chantier est requis pour réserver'; end if;
  if coalesce(jsonb_array_length(jsonb_path_query_array(p_plan, '$.sections[*].barres[*]')), 0) = 0 then raise exception 'Le plan est vide'; end if;
  for e in select x from jsonb_path_query(p_plan, '$.sections[*].barres[*] ? (@.id != null)') x order by x->>'id' loop
    select * into b from public.stock where id = e->>'id' for update;
    if not found or b.statut is distinct from 'valide' then raise exception '% n''est plus en stock : relancez l''optimisation', e->>'id'; end if;
    if round(b.longueur_m::numeric * 1000) <> (e->>'longueur')::numeric then
      raise exception '% a changé de longueur : relancez l''optimisation', b.id; end if;
    select nom into autre from public.debits where etat = 'reserve' and reservations @> jsonb_build_array(jsonb_build_object('id', b.id)) limit 1;
    if found then raise exception '% est déjà réservée pour le débit « % » : relancez l''optimisation', b.id, autre; end if;
    if b.disponibilite = 'affecte' and b.chantier_affectation is distinct from d.chantier then
      raise exception '% est affectée à un autre chantier : relancez l''optimisation', b.id; end if;
    if res @> jsonb_build_array(jsonb_build_object('id', b.id)) then raise exception '% figure deux fois dans le plan', b.id; end if;
    res := res || jsonb_build_object('id', b.id, 'disponibilite', b.disponibilite, 'chantier', b.chantier_affectation);
    if b.disponibilite is distinct from 'affecte' then
      update public.stock set disponibilite = 'affecte', chantier_affectation = d.chantier, date_modif = public.date_iso(), modifie_par = op where id = b.id;
      insert into public.lbf_barres_historique(barre_id,type_operation,longueur_avant_m,longueur_apres_m,chantier,operateur,commentaire,lieu)
      values (b.id,'AFFECTATION',b.longueur_m,b.longueur_m,d.chantier,op,format('Réservée pour le débit « %s »', d.nom),b.lieu_stockage);
    end if;
  end loop;
  update public.debits set etat = 'reserve', plan = p_plan, reservations = res, reserve_par = op, reserve_le = now(), rappel_le = null, modifie_le = now()
  where id = p_id returning * into d;
  return to_jsonb(d);
end $$;

-- Remet les barres comme avant la réservation. Une barre modifiée entre-temps est laissée telle quelle.
create or replace function public.liberer_debit(p_id uuid) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare d public.debits; e jsonb; b public.stock; op text := auth.jwt()->>'email';
begin
  d := public.debit_verrouille(p_id, 'reserve');
  for e in select x from jsonb_array_elements(d.reservations) x order by x->>'id' loop
    continue when e->>'disponibilite' = 'affecte';
    update public.stock set disponibilite = 'disponible', chantier_affectation = null, date_modif = public.date_iso(), modifie_par = op
    where id = e->>'id' and statut = 'valide' and disponibilite = 'affecte' and chantier_affectation = d.chantier returning * into b;
    if found then
      insert into public.lbf_barres_historique(barre_id,type_operation,longueur_avant_m,longueur_apres_m,chantier,operateur,commentaire,lieu)
      values (b.id,'RETOUR',b.longueur_m,b.longueur_m,d.chantier,op,format('Réservation levée (débit « %s »)', d.nom),b.lieu_stockage);
    end if;
  end loop;
  update public.debits set etat = 'simulation', plan = null, reservations = '[]', reserve_par = null, reserve_le = null, rappel_le = null, modifie_le = now()
  where id = p_id returning * into d;
  return to_jsonb(d);
end $$;

-- Coupe faite : sort les barres, garde les chutes, fait entrer les chutes des barres neuves.
-- p_lieux : emplacement de chaque chute de barre neuve, dans l'ordre du plan.
create or replace function public.valider_debit(p_id uuid, p_lieux jsonb default '[]') returns jsonb
language plpgsql security definer set search_path to '' as $$
declare d public.debits; s jsonb; e jsonb; b public.stock; n int := 0; retour numeric; nid text; ml numeric;
  op text := auth.jwt()->>'email'; dt text := public.date_iso(); creees jsonb := '[]';
begin
  d := public.debit_verrouille(p_id, 'reserve');
  for e in select x from jsonb_path_query(d.plan, '$.sections[*].barres[*] ? (@.id != null)') x order by x->>'id' loop
    select * into b from public.stock where id = e->>'id' for update;
    if not found or b.statut is distinct from 'valide' or b.disponibilite is distinct from 'affecte'
       or b.chantier_affectation is distinct from d.chantier or round(b.longueur_m::numeric * 1000) <> (e->>'longueur')::numeric then
      raise exception '% a été modifiée dans le stock depuis la réservation. Libérez les barres puis relancez l''optimisation', e->>'id'; end if;
    retour := case when (e->>'garde')::boolean then floor((e->>'reste')::numeric) else 0 end;
    perform public.utiliser_barre(b.id, (((e->>'longueur')::numeric - retour) / 1000)::float8, d.chantier, false);
  end loop;

  for s in select x from jsonb_array_elements(d.plan->'sections') x loop
    ml := coalesce((s->>'poids_ml')::numeric, 0);
    for e in select x from jsonb_array_elements(s->'barres') with ordinality as t(x, o) where x->>'id' is null and (x->>'garde')::boolean order by o loop
      retour := floor((e->>'reste')::numeric) / 1000;
      if coalesce(trim(p_lieux->>n), '') = '' then raise exception 'Indiquez où ranger chaque chute de barre neuve'; end if;
      loop
        select 'P' || lpad((coalesce(max(substring(id from '^P([0-9]+)')::int), 0) + 1)::text, 4, '0') into nid from public.stock;
        begin
          insert into public.stock(id,categorie,section_type,designation,classe_acier,longueur_m,poids_ml,poids_barre_kg,chantier_origine,lieu_stockage,
            disponibilite,statut,date_ajout,ajoute_par,valide_par,date_validation,commentaire,is_chute)
          values (nid,'profil',s->>'section_type',s->>'designation',nullif(s->>'nuance',''),retour::float8,ml::float8,
            case when ml > 0 then round(retour * ml, 1) end::float8,d.chantier,p_lieux->>n,'disponible','valide',dt,op,op,dt,
            format('Chute du débit « %s »', d.nom),true);
          exit;
        exception when unique_violation then null; end;
      end loop;
      insert into public.lbf_barres_historique(barre_id,type_operation,longueur_apres_m,chantier,operateur,valide_par,commentaire,lieu)
      values (nid,'ENTREE',retour::float8,d.chantier,op,op,format('Chute du débit « %s »', d.nom),p_lieux->>n);
      creees := creees || jsonb_build_object('id', nid, 'profil', s->>'profil', 'longueur', round(retour * 1000), 'lieu', p_lieux->>n);
      n := n + 1;
    end loop;
  end loop;
  update public.debits set etat = 'coupe', plan = d.plan || jsonb_build_object('chutes_creees', creees), coupe_par = op, coupe_le = now(), modifie_le = now()
  where id = p_id returning * into d;
  return to_jsonb(d);
end $$;

-- « Garder encore » : le rappel de l'accueil revient 7 jours plus tard.
create or replace function public.garder_debit(p_id uuid) returns void
language plpgsql security definer set search_path to '' as $$
begin
  perform public.debit_verrouille(p_id, 'reserve');
  update public.debits set rappel_le = now() where id = p_id;
end $$;

revoke execute on function public.debit_verrouille, public.reserver_debit, public.liberer_debit, public.valider_debit, public.garder_debit from public, anon;
revoke execute on function public.debit_verrouille from authenticated;
grant execute on function public.reserver_debit, public.liberer_debit, public.valider_debit, public.garder_debit to authenticated;
