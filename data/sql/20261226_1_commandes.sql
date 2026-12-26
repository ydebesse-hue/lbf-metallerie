-- Commandes au service achat : une seule commande en préparation, partagée entre gestion et administration.
create table if not exists public.commandes (
  id uuid primary key default gen_random_uuid(),
  etat text not null default 'brouillon' check (etat in ('brouillon','demandee','recue')),
  lignes jsonb not null default '[]' check (jsonb_typeof(lignes) = 'array'),
  livraison date,
  lieu text not null default 'Atelier',
  remarque text not null default '',
  demandee_le timestamptz, demandee_par text,
  recue_le timestamptz, recue_par text, reception jsonb,
  cree_par text default (auth.jwt()->>'email'),
  created_at timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);
create unique index if not exists commandes_un_brouillon on public.commandes (etat) where etat = 'brouillon';
alter table public.commandes enable row level security;
revoke all on public.commandes from anon;
grant select, insert, update, delete on public.commandes to authenticated;
drop policy if exists commandes_acces on public.commandes;
create policy commandes_acces on public.commandes for all to authenticated
  using ((select public.jwt_profil()) in ('gestion','administration'))
  with check ((select public.jwt_profil()) in ('gestion','administration'));

-- Réception : tout ou rien. p_reception suit l'ordre des lignes : { nb, lieu } ; lieu vide = pas mis en stock.
create or replace function public.recevoir_commande(p_id uuid, p_reception jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare c public.commandes; l jsonb; r jsonb; i int; k int; nb int; nid text; f text[]; pu numeric; ml numeric; lg numeric;
  op text := auth.jwt()->>'email'; dt text := public.date_iso(); st text; creees jsonb := '[]'; note text; conso public.consommables;
begin
  if coalesce(public.jwt_profil(), '') not in ('gestion','administration') then raise exception 'Droits insuffisants'; end if;
  st := case when public.jwt_profil() = 'administration' then 'valide' else 'en_attente' end;
  select * into c from public.commandes where id = p_id for update;
  if not found then raise exception 'Commande introuvable'; end if;
  if c.etat <> 'demandee' then raise exception 'Cette commande a déjà été reçue ou n''est pas encore demandée'; end if;
  if jsonb_array_length(p_reception) <> jsonb_array_length(c.lignes) then raise exception 'La commande a changé : rouvrez-la'; end if;
  note := format('Commande du %s', to_char(c.demandee_le at time zone 'Europe/Paris', 'DD/MM/YYYY'));

  for i in 0 .. jsonb_array_length(c.lignes) - 1 loop
    l := c.lignes->i; r := p_reception->i; nb := coalesce((r->>'nb')::int, 0);
    if nb < 0 or nb > 500 then raise exception 'Nombre reçu incorrect'; end if;
    continue when nb = 0;
    if l->>'famille' = 'conso' then
      select * into conso from public.consommables where id = (l->>'consommable_id')::uuid for update;
      if not found then raise exception '« % » n''existe plus dans les consommables', l->>'designation'; end if;
      insert into public.consommables_mouvements(consommable_id, type, quantite, date_mouvement, commentaire)
      values (conso.id, 'achat', nb, (now() at time zone 'Europe/Paris')::date, note);
      update public.consommables set qte = coalesce(qte, 0) + nb where id = conso.id;
      creees := creees || jsonb_build_object('nom', l->>'designation', 'nb', nb);
    elsif coalesce(trim(r->>'lieu'), '') = '' or l->>'famille' not in ('tole','profil') then
      continue;
    elsif l->>'famille' = 'tole' then
      f := regexp_match(l->>'format', '^(\d+)×(\d+)$');
      if f is null then raise exception 'Format de tôle incorrect : %', l->>'format'; end if;
      pu := round(f[1]::numeric * f[2]::numeric / 1000000 * (l->>'epaisseur')::numeric * 7.85, 1);
      loop
        select 'T' || lpad((coalesce(max(substring(id from '^T([0-9]+)')::int), 0) + 1)::text, 4, '0') into nid from public.stock_toles;
        begin
          insert into public.stock_toles(id,categorie,type_tole,classe_acier,epaisseur_mm,largeur_mm,longueur_mm,quantite,poids_unitaire_kg,poids_total_kg,
            chantier_origine,lieu_stockage,disponibilite,statut,date_ajout,ajoute_par,valide_par,date_validation,commentaire,is_chute)
          values (nid,'tole',l->>'type',nullif(l->>'nuance',''),(l->>'epaisseur')::float8,f[1]::float8,f[2]::float8,nb,pu::float8,(pu*nb)::float8,
            'Non renseigné',trim(r->>'lieu'),'disponible',st,dt,op,case when st='valide' then op end,case when st='valide' then dt end,note,false);
          exit;
        exception when unique_violation then null; end;
      end loop;
      insert into public.lbf_barres_historique(barre_id,type_operation,longueur_apres_m,operateur,valide_par,commentaire,lieu)
      values (nid,'ENTREE',nb,op,case when st='valide' then op end,note,trim(r->>'lieu'));
      creees := creees || jsonb_build_object('id', nid, 'nb', nb);
    else
      lg := (l->>'longueur')::numeric / 1000; ml := coalesce((l->>'poids_ml')::numeric, 0);
      if lg is null or lg <= 0 then raise exception 'Longueur de barre incorrecte'; end if;
      for k in 1 .. nb loop
        loop
          select 'P' || lpad((coalesce(max(substring(id from '^P([0-9]+)')::int), 0) + 1)::text, 4, '0') into nid from public.stock;
          begin
            insert into public.stock(id,categorie,section_type,designation,classe_acier,longueur_m,poids_ml,poids_barre_kg,lieu_stockage,
              disponibilite,statut,date_ajout,ajoute_par,valide_par,date_validation,commentaire,is_chute)
            values (nid,'profil',l->>'section_type',l->>'designation',nullif(l->>'nuance',''),lg::float8,ml::float8,case when ml > 0 then round(lg*ml,1) end::float8,
              trim(r->>'lieu'),'disponible',st,dt,op,case when st='valide' then op end,case when st='valide' then dt end,note,false);
            exit;
          exception when unique_violation then null; end;
        end loop;
        insert into public.lbf_barres_historique(barre_id,type_operation,longueur_apres_m,operateur,valide_par,commentaire,lieu)
        values (nid,'ENTREE',lg,op,case when st='valide' then op end,note,trim(r->>'lieu'));
        creees := creees || jsonb_build_object('id', nid, 'nb', 1);
      end loop;
    end if;
  end loop;
  update public.commandes set etat = 'recue', recue_le = now(), recue_par = op, reception = creees, modifie_le = now() where id = p_id returning * into c;
  return to_jsonb(c);
end $$;
revoke execute on function public.recevoir_commande from public, anon;
grant execute on function public.recevoir_commande to authenticated;
