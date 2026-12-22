create or replace function public.date_iso() returns text language sql stable set search_path to ''
as $$ select to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;

create or replace function public.prochaine_portion(p_table regclass, p_id text) returns text
language plpgsql stable set search_path to '' as $$
declare n int;
begin
  execute format('select coalesce(max(substr(id, length($1)+2)::int),0)+1 from %s where starts_with(id, $1||''-'') and substr(id, length($1)+2) ~ ''^[0-9]+$''', p_table) into n using p_id;
  return p_id || '-' || n;
end $$;

create or replace function public.sortir_tole(
  p_id text, p_qte int, p_chantier text,
  p_chute_largeur float8 default null, p_chute_longueur float8 default null
) returns jsonb language plpgsql set search_path to '' as $$
declare
  t public.stock_toles; l public.stock_toles; lignes jsonb := '[]';
  reste int; op text := auth.jwt()->>'email'; d text := public.date_iso(); source text; pu float8;
begin
  select * into t from public.stock_toles where id = p_id for update;
  if not found then raise exception 'Tôle introuvable ou droits insuffisants'; end if;
  if t.statut is distinct from 'valide' then raise exception 'Cette tôle n''est plus en stock'; end if;
  if coalesce(trim(p_chantier),'') = '' then raise exception 'Chantier destination requis'; end if;
  if p_qte is null or p_qte <= 0 or p_qte > t.quantite then
    raise exception 'Quantité invalide : il reste % pièce(s) en stock', t.quantite; end if;
  if (p_chute_largeur is null) <> (p_chute_longueur is null)
     or p_chute_largeur <= 0 or p_chute_longueur <= 0
     or p_chute_largeur > t.largeur_mm or p_chute_longueur > t.longueur_mm then
    raise exception 'Dimensions de chute invalides'; end if;

  reste := t.quantite - p_qte;
  for i in 1..p_qte loop
    l := t;
    l.id := public.prochaine_portion('public.stock_toles', p_id);
    l.quantite := 1; l.poids_total_kg := t.poids_unitaire_kg; l.seuil_surface_m2 := null;
    l.chantier_affectation := p_chantier; l.disponibilite := 'disponible'; l.statut := 'archivee';
    l.valide_par := op; l.date_validation := d; l.is_chute := false;
    l.commentaire := format('1 pièce consommée → chantier %s (issu de %s)', p_chantier, p_id);
    insert into public.stock_toles select (l).*;
    source := l.id;
    lignes := lignes || to_jsonb(l);
  end loop;

  update public.stock_toles set quantite = reste,
    poids_total_kg = round((t.poids_unitaire_kg * reste)::numeric, 1),
    statut = case when reste = 0 then 'archivee' else statut end,
    date_modif = d, modifie_par = op
  where id = p_id returning * into t;
  lignes := lignes || to_jsonb(t);

  insert into public.lbf_barres_historique(barre_id,type_operation,longueur_avant_m,longueur_apres_m,chantier,operateur,lieu)
  values (p_id,'SORTIE',reste + p_qte,reste,p_chantier,op,t.lieu_stockage);
  if reste = 0 then
    insert into public.lbf_barres_historique(barre_id,type_operation,longueur_avant_m,longueur_apres_m,chantier,operateur,lieu)
    values (p_id,'ARCHIVAGE',p_qte,0,p_chantier,op,t.lieu_stockage);
  end if;

  if p_chute_largeur is not null then
    pu := round((t.epaisseur_mm/1000 * p_chute_largeur/1000 * p_chute_longueur/1000 * 7850)::numeric, 1);
    l := t;
    l.id := public.prochaine_portion('public.stock_toles', source);
    l.largeur_mm := p_chute_largeur; l.longueur_mm := p_chute_longueur; l.quantite := 1; l.is_chute := true;
    l.seuil_surface_m2 := null; l.poids_unitaire_kg := pu; l.poids_total_kg := pu;
    l.chantier_origine := p_chantier; l.chantier_affectation := null; l.disponibilite := 'disponible'; l.statut := 'valide';
    l.date_ajout := d; l.ajoute_par := op; l.valide_par := op; l.date_validation := d; l.date_modif := null; l.modifie_par := null;
    l.commentaire := format('Chute issue de %s — sortie chantier %s', source, p_chantier);
    insert into public.stock_toles select (l).*;
    lignes := lignes || to_jsonb(l);
    insert into public.lbf_barres_historique(barre_id,type_operation,longueur_apres_m,chantier,operateur,valide_par,commentaire,lieu)
    values (l.id,'ENTREE',1,p_chantier,op,'Chute issue de '||source,'Chute issue de '||source,t.lieu_stockage);
  end if;
  return lignes;
end $$;

create or replace function public.utiliser_barre(
  p_id text, p_utilisee float8, p_chantier text default null, p_garder_affectation boolean default false
) returns jsonb language plpgsql set search_path to '' as $$
declare
  b public.stock; c public.stock; reste numeric; avant numeric; ch text; affecte boolean;
  op text := auth.jwt()->>'email'; d text := public.date_iso(); utilisee numeric := round(p_utilisee::numeric, 3);
begin
  select * into b from public.stock where id = p_id for update;
  if not found then raise exception 'Barre introuvable ou droits insuffisants'; end if;
  if b.statut is distinct from 'valide' then raise exception 'Cette barre n''est plus en stock'; end if;
  avant := round(b.longueur_m::numeric, 3);
  if utilisee is null or utilisee <= 0 or utilisee > avant then
    raise exception 'Longueur invalide : la barre mesure % m', avant; end if;
  affecte := b.disponibilite = 'affecte';
  ch := case when affecte then b.chantier_affectation else nullif(trim(p_chantier),'') end;
  if ch is null then raise exception 'Le chantier est requis'; end if;
  reste := avant - utilisee;

  if reste = 0 then
    update public.stock set disponibilite='disponible', chantier_affectation=ch, statut='archivee', date_modif=d, modifie_par=op
    where id = p_id returning * into b;
    insert into public.lbf_barres_historique(barre_id,type_operation,longueur_avant_m,longueur_apres_m,chantier,operateur,commentaire,lieu)
    values (p_id,'ARCHIVAGE',avant,0,ch,op,format('Utilisé entièrement %s m', round(utilisee,2)),b.lieu_stockage);
    return jsonb_build_array(to_jsonb(b));
  end if;

  c := b;
  c.id := public.prochaine_portion('public.stock', p_id);
  c.longueur_m := utilisee; c.disponibilite := 'disponible'; c.chantier_affectation := ch; c.statut := 'archivee';
  c.poids_barre_kg := case when b.poids_ml > 0 then round((utilisee * b.poids_ml::numeric), 1) end;
  c.date_modif := d; c.modifie_par := op;
  insert into public.stock select (c).*;

  update public.stock set longueur_m = reste,
    poids_barre_kg = case when b.poids_ml > 0 then round(reste * b.poids_ml::numeric, 1) else b.poids_barre_kg end,
    disponibilite = case when affecte and p_garder_affectation then 'affecte' else 'disponible' end,
    chantier_affectation = case when affecte and p_garder_affectation then b.chantier_affectation end,
    valide_par = op, date_validation = d, date_modif = d, modifie_par = op
  where id = p_id returning * into b;

  insert into public.lbf_barres_historique(barre_id,type_operation,longueur_avant_m,longueur_apres_m,chantier,operateur,commentaire,lieu) values
    (p_id,'SORTIE',avant,reste,ch,op,format('Utilisé %s m → portion archivée sous %s', round(utilisee,2), c.id),b.lieu_stockage),
    (c.id,'ARCHIVAGE',utilisee,0,ch,op,format('Issu de %s — %s m consommés', p_id, round(utilisee,2)),b.lieu_stockage);
  return jsonb_build_array(to_jsonb(b), to_jsonb(c));
end $$;

create or replace function public.mouvementer_consommables(p_mouvements jsonb) returns jsonb
language plpgsql set search_path to '' as $$
declare e jsonb; m public.consommables_mouvements; c public.consommables; res jsonb := '[]';
begin
  for e in select * from jsonb_array_elements(p_mouvements) loop
    select * into c from public.consommables where id = (e->>'consommable_id')::uuid for update;
    if not found then raise exception 'Consommable introuvable ou droits insuffisants'; end if;
    insert into public.consommables_mouvements(consommable_id,type,quantite,prix_unitaire,date_mouvement,commentaire)
    values (c.id, e->>'type', (e->>'quantite')::int, (e->>'prix_unitaire')::numeric, (e->>'date_mouvement')::date, e->>'commentaire')
    returning * into m;
    update public.consommables set qte = greatest(0, coalesce(qte,0) + case when m.type='achat' then m.quantite else -m.quantite end)
    where id = c.id returning * into c;
    res := res || jsonb_build_object('mouvement', to_jsonb(m), 'consommable', to_jsonb(c));
  end loop;
  return res;
end $$;

revoke execute on function public.sortir_tole, public.utiliser_barre, public.mouvementer_consommables, public.prochaine_portion, public.date_iso from public, anon;
grant execute on function public.sortir_tole, public.utiliser_barre, public.mouvementer_consommables, public.prochaine_portion, public.date_iso to authenticated;
