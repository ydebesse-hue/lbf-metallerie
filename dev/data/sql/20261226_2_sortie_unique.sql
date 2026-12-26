-- Sortie unique : barres, tôles et consommables vers un même chantier, tout ou rien.
-- p_lignes : { type:'barre', id, utilisee (m), garder } | { type:'tole', id, qte, chute_largeur, chute_longueur } | { type:'conso', id, qte }
create or replace function public.sortir_panier(p_chantier text, p_lignes jsonb) returns jsonb
language plpgsql set search_path to '' as $$
declare e jsonb; res jsonb := '[]'; consos jsonb := '[]'; x jsonb; b public.stock; t public.stock_toles; c public.consommables; d text; ch text := trim(coalesce(p_chantier, '')); nom text;
begin
  if coalesce(public.jwt_profil(), '') not in ('gestion','administration') then raise exception 'Droits insuffisants'; end if;
  if ch = '' then raise exception 'Choisissez le chantier'; end if;
  if coalesce(jsonb_array_length(p_lignes), 0) = 0 then raise exception 'Rien à sortir'; end if;
  if (select count(*) <> count(distinct y->>'id') from jsonb_array_elements(p_lignes) y) then raise exception 'Un article est présent deux fois'; end if;
  for e in select y from jsonb_array_elements(p_lignes) y order by y->>'type', y->>'id' loop
    nom := e->>'id';
    begin
      if e->>'type' = 'barre' then
        select * into b from public.stock where id = e->>'id' for update;
        select z.nom into d from public.debits z where z.etat = 'reserve' and z.reservations @> jsonb_build_array(jsonb_build_object('id', b.id)) limit 1;
        if d is not null then raise exception 'réservée par le débit « % » : validez la coupe ou libérez les barres', d; end if;
        if b.disponibilite = 'affecte' and b.chantier_affectation is distinct from ch then raise exception 'affectée à %', b.chantier_affectation; end if;
        x := public.utiliser_barre(b.id, (e->>'utilisee')::float8, ch, coalesce((e->>'garder')::boolean, false));
        -- Une barre libre dont le reste est gardé pour le chantier
        if (e->>'garder')::boolean and b.disponibilite is distinct from 'affecte' and x->0->>'statut' = 'valide' then
          update public.stock set disponibilite = 'affecte', chantier_affectation = ch where id = b.id returning * into b;
          x := jsonb_set(x, '{0}', to_jsonb(b));
        end if;
        res := res || x;
      elsif e->>'type' = 'tole' then
        select * into t from public.stock_toles where id = e->>'id' for update;
        if t.disponibilite = 'affecte' and t.chantier_affectation is distinct from ch then raise exception 'affectée à %', t.chantier_affectation; end if;
        res := res || public.sortir_tole(e->>'id', (e->>'qte')::int, ch, (e->>'chute_largeur')::float8, (e->>'chute_longueur')::float8);
      elsif e->>'type' = 'conso' then
        select * into c from public.consommables where id = (e->>'id')::uuid for update;
        if not found then raise exception 'consommable introuvable'; end if;
        nom := c.description;
        if coalesce((e->>'qte')::int, 0) < 1 or (e->>'qte')::int > coalesce(c.qte, 0) then raise exception 'il en reste % en stock', coalesce(c.qte, 0); end if;
        consos := consos || public.mouvementer_consommables(jsonb_build_array(jsonb_build_object('consommable_id', c.id, 'type', 'consommation', 'quantite', (e->>'qte')::int,
          'date_mouvement', (now() at time zone 'Europe/Paris')::date, 'commentaire', format('Chantier %s', ch))));
      else raise exception 'type inconnu'; end if;
    exception when raise_exception then raise exception '% : %', nom, sqlerrm;
    end;
  end loop;
  return jsonb_build_object('lignes', res, 'consommables', consos);
end $$;
revoke execute on function public.sortir_panier from public, anon;
grant execute on function public.sortir_panier to authenticated;
