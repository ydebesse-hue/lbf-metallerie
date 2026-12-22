-- Un visiteur sans compte (rôle anon) ne peut plus lire les adresses des opérateurs.
-- À exécuter après la mise en ligne du code qui demande les colonnes explicitement.
-- Toute colonne ajoutée plus tard à ces tables devra être accordée à anon si le visiteur doit la voir.
do $$
declare t text; cols text;
begin
  foreach t in array array['stock','stock_toles'] loop
    select string_agg(quote_ident(column_name), ', ') into cols
    from information_schema.columns
    where table_schema = 'public' and table_name = t
      and column_name not in ('ajoute_par','valide_par','modifie_par');
    execute format('revoke select on public.%I from anon', t);
    execute format('grant select (%s) on public.%I to anon', cols, t);
  end loop;
end $$;
