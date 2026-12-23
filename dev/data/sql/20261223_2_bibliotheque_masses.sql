-- Bibliothèque : dimensions et masses remises en accord avec les normes et le catalogue fabricant.
-- Ajoute la série IPE AA, vide jusque-là. Le stock déjà saisi n'est pas modifié.

-- IPE A, IPE O, HEA A (HE AA) : catalogue ArcelorMittal, contrôlé par la géométrie. UPE : EN 10365. Cornières : EN 10056-1.
update public.sections s set pml = v.pml, dims = v.dims::jsonb
from (values
  ('HEA A 100',12.2,'{"A":15.6,"b":100,"h":91,"r":12,"tf":5.5,"tw":4.2}'),
  ('HEA A 120',14.6,'{"A":18.6,"b":120,"h":109,"r":12,"tf":5.5,"tw":4.2}'),
  ('HEA A 140',18.1,'{"A":23,"b":140,"h":128,"r":12,"tf":6,"tw":4.3}'),
  ('HEA A 160',23.8,'{"A":30.4,"b":160,"h":148,"r":15,"tf":7,"tw":4.5}'),
  ('HEA A 180',28.7,'{"A":36.5,"b":180,"h":167,"r":15,"tf":7.5,"tw":5}'),
  ('HEA A 200',34.6,'{"A":44.1,"b":200,"h":186,"r":18,"tf":8,"tw":5.5}'),
  ('HEA A 220',40.4,'{"A":51.5,"b":220,"h":205,"r":18,"tf":8.5,"tw":6}'),
  ('HEA A 240',47.4,'{"A":60.4,"b":240,"h":224,"r":21,"tf":9,"tw":6.5}'),
  ('HEA A 260',54.1,'{"A":69,"b":260,"h":244,"r":24,"tf":9.5,"tw":6.5}'),
  ('HEA A 280',61.2,'{"A":78,"b":280,"h":264,"r":24,"tf":10,"tw":7}'),
  ('HEA A 300',69.8,'{"A":88.9,"b":300,"h":283,"r":27,"tf":10.5,"tw":7.5}'),
  ('IPE A 100',6.9,'{"A":8.78,"b":55,"h":98,"r":7,"tf":4.7,"tw":3.6}'),
  ('IPE A 120',8.7,'{"A":11,"b":64,"h":117.6,"r":7,"tf":5.1,"tw":3.8}'),
  ('IPE A 140',10.5,'{"A":13.4,"b":73,"h":137.4,"r":7,"tf":5.6,"tw":3.8}'),
  ('IPE A 160',12.7,'{"A":16.2,"b":82,"h":157,"r":9,"tf":5.9,"tw":4}'),
  ('IPE A 180',15.4,'{"A":19.6,"b":91,"h":177,"r":9,"tf":6.5,"tw":4.3}'),
  ('IPE A 300',36.5,'{"A":46.5,"b":150,"h":297,"r":15,"tf":9.2,"tw":6.1}'),
  ('IPE A 360',50.2,'{"A":64,"b":170,"h":357.6,"r":18,"tf":11.5,"tw":6.6}'),
  ('IPE A 400',57.4,'{"A":73.1,"b":180,"h":397,"r":21,"tf":12,"tw":7}'),
  ('IPE A 450',67.2,'{"A":85.6,"b":190,"h":447,"r":21,"tf":13.1,"tw":7.6}'),
  ('IPE A 500',79.4,'{"A":101,"b":200,"h":497,"r":21,"tf":14.5,"tw":8.4}'),
  ('IPE O 180',21.3,'{"A":27.1,"b":92,"h":182,"r":9,"tf":9,"tw":6}'),
  ('IPE O 200',25.1,'{"A":32,"b":102,"h":202,"r":12,"tf":9.5,"tw":6.2}'),
  ('IPE O 220',29.4,'{"A":37.4,"b":112,"h":222,"r":12,"tf":10.2,"tw":6.6}'),
  ('IPE O 240',34.3,'{"A":43.7,"b":122,"h":242,"r":15,"tf":10.8,"tw":7}'),
  ('IPE O 270',42.3,'{"A":53.8,"b":136,"h":274,"r":15,"tf":12.2,"tw":7.5}'),
  ('IPE O 300',49.3,'{"A":62.8,"b":152,"h":304,"r":15,"tf":12.7,"tw":8}'),
  ('IPE O 330',57,'{"A":72.6,"b":162,"h":334,"r":18,"tf":13.5,"tw":8.5}'),
  ('IPE O 360',66,'{"A":84.1,"b":172,"h":364,"r":18,"tf":14.7,"tw":9.2}'),
  ('IPE O 450',92.4,'{"A":118,"b":192,"h":456,"r":21,"tf":17.6,"tw":11}'),
  ('IPE O 500',107,'{"A":137,"b":202,"h":506,"r":21,"tf":19,"tw":12}'),
  ('L 60×40×5',3.76,'{"A":4.8,"a":60,"b":40,"t":5,"r1":6}'),
  ('L 80×60×6',6.37,'{"A":8.1,"a":80,"b":60,"t":6,"r1":8}'),
  ('L 80×60×8',8.34,'{"A":10.6,"a":80,"b":60,"t":8,"r1":8}'),
  ('L 150×90×10',18.2,'{"A":23.2,"a":150,"b":90,"t":10,"r1":12}'),
  ('L 150×100×10',19,'{"A":24.2,"a":150,"b":100,"t":10,"r1":12}'),
  ('L 160×100×12',23.6,'{"A":30,"a":160,"b":100,"t":12,"r1":15}'),
  ('L 200×150×12',32,'{"A":40.8,"a":200,"b":150,"t":12,"r1":15}'),
  ('UPE 80',7.9,'{"A":10.1,"b":50,"h":80,"r":10,"tf":7,"tw":4}'),
  ('UPE 100',9.82,'{"A":12.5,"b":55,"h":100,"r":10,"tf":7.5,"tw":4.5}'),
  ('UPE 120',12.1,'{"A":15.4,"b":60,"h":120,"r":12,"tf":8,"tw":5}'),
  ('UPE 140',14.5,'{"A":18.4,"b":65,"h":140,"r":12,"tf":9,"tw":5}'),
  ('UPE 160',17,'{"A":21.7,"b":70,"h":160,"r":12,"tf":9.5,"tw":5.5}'),
  ('UPE 180',19.7,'{"A":25.1,"b":75,"h":180,"r":12,"tf":10.5,"tw":5.5}'),
  ('UPE 200',22.8,'{"A":29,"b":80,"h":200,"r":13,"tf":11,"tw":6}'),
  ('UPE 220',26.6,'{"A":33.9,"b":85,"h":220,"r":13,"tf":12,"tw":6.5}'),
  ('UPE 240',30.2,'{"A":38.5,"b":90,"h":240,"r":15,"tf":12.5,"tw":7}'),
  ('UPE 270',35.2,'{"A":44.8,"b":95,"h":270,"r":15,"tf":13.5,"tw":7.5}'),
  ('UPE 300',44.4,'{"A":56.6,"b":100,"h":300,"r":15,"tf":15,"tw":9.5}'),
  ('UPE 330',53.2,'{"A":67.8,"b":105,"h":330,"r":18,"tf":16,"tw":11}'),
  ('UPE 360',61.2,'{"A":77.9,"b":110,"h":360,"r":18,"tf":17,"tw":12}'),
  ('UPE 400',72.2,'{"A":91.9,"b":115,"h":400,"r":18,"tf":18,"tw":13.5}')
) v(desig, pml, dims) where s.desig = v.desig;

insert into public.sections(id,famille,type,norme,serie,desig,pml,sort_order,dims)
select replace(lower('ipe_aa_'||desig),' ','_'),'Profilés I','profil_I','EN 10034 / EN 10024','IPE AA',desig,pml,rang,dims::jsonb from (values
  (400,'IPE AA 80',4.95,'{"A":6.31,"b":46,"h":78,"r":5,"tf":4.2,"tw":3.2}'),
  (401,'IPE AA 100',6.72,'{"A":8.56,"b":55,"h":97.6,"r":7,"tf":4.5,"tw":3.6}'),
  (402,'IPE AA 120',8.36,'{"A":10.6,"b":64,"h":117,"r":7,"tf":4.8,"tw":3.8}'),
  (403,'IPE AA 140',10.1,'{"A":12.8,"b":73,"h":136.6,"r":7,"tf":5.2,"tw":3.8}'),
  (404,'IPE AA 160',12.1,'{"A":15.4,"b":82,"h":156.4,"r":7,"tf":5.6,"tw":4}'),
  (405,'IPE AA 180',14.9,'{"A":19,"b":91,"h":176.4,"r":9,"tf":6.2,"tw":4.3}'),
  (406,'IPE AA 200',18,'{"A":22.9,"b":100,"h":196.4,"r":12,"tf":6.7,"tw":4.5}'),
  (407,'IPE AA 220',21.2,'{"A":27,"b":110,"h":216.4,"r":12,"tf":7.4,"tw":4.7}'),
  (408,'IPE AA 240',24.9,'{"A":31.7,"b":120,"h":236.4,"r":15,"tf":8,"tw":4.8}')
) v(rang,desig,pml,dims)
on conflict (id) do update set pml = excluded.pml, dims = excluded.dims;

-- Tubes carrés et rectangulaires : masse calculée comme dans EN 10210-2 (à chaud) et EN 10219-2 (à froid), rayons des angles compris.
with t as (
  select id, (dims->>'a')::numeric a, coalesce(dims->>'b', dims->>'a')::numeric b, (dims->>'e')::numeric e, fabrication = 'chaud' chaud
  from public.sections where serie in ('SHS','RHS')
), r as (
  select *, e * case when chaud then 1.5 when e <= 6 then 2 else 2.5 end re, e * case when chaud or e <= 6 then 1 else 1.5 end ri from t
), m as (
  select *, (2*e*(a+b-2*e) - (4-pi()::numeric)*(re*re-ri*ri))/100 aire from r
)
update public.sections s set
  pml = round(aire*0.785, case when aire*0.785 < 10 then 2 else 1 end),
  dims = s.dims || jsonb_build_object('A', round(aire, case when aire < 10 then 2 else 1 end), 're', re, 'ri', ri)
from m where m.id = s.id;

-- Tubes ronds : même principe, la formule est exacte.
with m as (
  select id, pi()::numeric * (dims->>'e')::numeric * ((dims->>'d')::numeric - (dims->>'e')::numeric) / 100 aire from public.sections where serie = 'CHS'
)
update public.sections s set
  pml = round(aire*0.785, case when aire*0.785 < 10 then 2 else 1 end),
  dims = s.dims || jsonb_build_object('A', round(aire, case when aire < 10 then 2 else 1 end))
from m where m.id = s.id;
