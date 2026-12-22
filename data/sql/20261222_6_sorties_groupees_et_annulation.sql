-- Sort plusieurs tôles vers un même chantier : tout est enregistré, ou rien.
create or replace function public.sortir_toles(p_chantier text, p_sorties jsonb) returns jsonb
language plpgsql set search_path to '' as $$
declare e jsonb; res jsonb := '[]';
begin
  if coalesce(jsonb_array_length(p_sorties), 0) = 0 then raise exception 'Aucune tôle à sortir'; end if;
  for e in select x from jsonb_array_elements(p_sorties) x order by x->>'id' loop
    begin
      res := res || public.sortir_tole(e->>'id', (e->>'qte')::int, p_chantier,
        (e->>'chute_largeur')::float8, (e->>'chute_longueur')::float8);
    exception when raise_exception then raise exception '% : %', e->>'id', sqlerrm;
    end;
  end loop;
  return res;
end $$;

-- Annule une consommation saisie par erreur il y a moins de 10 minutes.
create or replace function public.annuler_consommation(p_mouvement uuid) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare m public.consommables_mouvements; c public.consommables;
begin
  if coalesce(public.jwt_profil(), '') not in ('gestion','administration') then raise exception 'Droits insuffisants'; end if;
  delete from public.consommables_mouvements
  where id = p_mouvement and type = 'consommation' and created_at > now() - interval '10 minutes'
  returning * into m;
  if not found then raise exception 'Cette consommation ne peut plus être annulée'; end if;
  update public.consommables set qte = coalesce(qte, 0) + m.quantite where id = m.consommable_id returning * into c;
  return to_jsonb(c);
end $$;

revoke execute on function public.sortir_toles, public.annuler_consommation from public, anon;
grant execute on function public.sortir_toles, public.annuler_consommation to authenticated;
