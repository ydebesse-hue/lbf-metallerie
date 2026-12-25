-- Catégories de consommables libres : créées à l'ajout d'une référence
alter table public.consommables drop constraint if exists consommables_categorie_check;
alter table public.consommables add constraint consommables_categorie_check
  check (categorie = btrim(categorie) and char_length(categorie) between 1 and 40);
