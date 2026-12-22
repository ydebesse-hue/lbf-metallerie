-- Avant ce correctif, une sortie partielle était journalisée (reste, reste) et une sortie totale (0, quantité).
-- La quantité réelle est retrouvée par les fiches « 1 pièce consommée » créées juste avant chaque ligne de journal.
with s as (
  select id, barre_id, date_operation, longueur_avant_m a, longueur_apres_m r,
    lag(date_operation, 1, '-infinity') over (partition by barre_id order by date_operation) prec
  from public.lbf_barres_historique where type_operation = 'SORTIE' and barre_id like 'T%'
), q as (
  select s.id, s.a, s.r, (select count(*) from public.stock_toles t
    where t.commentaire like '1 pièce consommée%(issu de ' || s.barre_id || ')'
      and t.date_validation::timestamptz > s.prec and t.date_validation::timestamptz <= s.date_operation) n
  from s
)
update public.lbf_barres_historique h
set longueur_avant_m = case when q.a = 0 then q.r else q.r + q.n end,
    longueur_apres_m = case when q.a = 0 then 0 else q.r end
from q where q.id = h.id and ((q.a = 0 and q.r > 0) or (q.a = q.r and q.n > 0));
