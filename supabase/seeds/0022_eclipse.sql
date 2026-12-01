set role postgres;

-- Ejecutar manualmente DESPUÉS del deploy y de 0021_eclipse.sql.
-- No modifica otras Seasons ni sobrescribe flyers, lineup o contenido cargado.
-- Sin aftermovie_url: se carga desde el admin cuando exista.
begin;

insert into public.seasons (
  slug, numero, nombre, forma, colores, fecha_inicio, fecha_fin,
  concepto, about_relato, color_descripcion, forma_descripcion, intro_text, intro_motion
)
values (
  'eclipse', '005', 'ECLIPSE', 'eclipse',
  array['#A65A08', '#7A3A06', '#F5B324', '#FDE3B0', '#FFFFFF'],
  date '2026-12-04', date '2026-12-18',
  $txt$Everything aligns.$txt$,
  $txt$La alineación. Por un momento, todo coincide.

ECLIPSE es el cierre de la primera parte del ciclo. Lo que apareció, subió, aprendió a latir junto y creció hasta desbordarse, ahora se alinea: la música, la terraza y la gente en el mismo punto, al mismo tiempo.

Un eclipse no apaga la luz. La cubre un instante, y en ese instante se ve lo que nunca se ve.$txt$,
  $txt$Ámbar.

Cálido, dorado, encendido en los bordes.

Es el color de la luz cuando algo se le pone delante: el último resplandor alrededor de la sombra.

No ilumina la terraza: la envuelve.$txt$,
  $txt$Eclipse.

Un círculo que tapa a otro.

En el centro, la sombra. En el borde, la luz que no se deja tapar.$txt$,
  $txt$BEFORE THE LIGHT RETURNS.$txt$,
  'eclipse'
)
on conflict (slug) do update set
  numero = excluded.numero,
  nombre = excluded.nombre,
  forma = excluded.forma,
  colores = excluded.colores,
  fecha_inicio = excluded.fecha_inicio,
  fecha_fin = excluded.fecha_fin,
  concepto = excluded.concepto,
  about_relato = excluded.about_relato,
  color_descripcion = excluded.color_descripcion,
  forma_descripcion = excluded.forma_descripcion,
  intro_text = excluded.intro_text,
  intro_motion = excluded.intro_motion;

insert into public.fechas (season_id, fecha, especial)
select s.id, f.fecha, f.especial
from public.seasons s
cross join (values
  (date '2026-12-04', true),
  (date '2026-12-11', false),
  (date '2026-12-18', false)
) as f(fecha, especial)
where s.slug = 'eclipse'
on conflict (season_id, fecha) do update set especial = excluded.especial;

commit;
reset role;
