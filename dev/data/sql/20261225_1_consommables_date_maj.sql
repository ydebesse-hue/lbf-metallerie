-- Date de dernière modification des consommables (affichée dans l'onglet Stock)
create or replace function public.dater_modification() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists consommables_date_maj on public.consommables;
create trigger consommables_date_maj before update on public.consommables
  for each row execute function public.dater_modification();
