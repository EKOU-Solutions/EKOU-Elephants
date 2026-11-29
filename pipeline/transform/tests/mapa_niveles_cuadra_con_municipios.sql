-- Los contratos del nivel municipio, por departamento y año de firma, son la suma de sus municipios
-- en mapa_municipios (de donde sale contratosPorAnio), y por departamento la de la ventana del mapa.
with niveles as (
    select cod_dpto, anio_firma, contratos
    from {{ ref('mapa_niveles_corte') }}
    where nivel = 'municipio'
),

ventana as (
    select min(ventana_desde) as desde, max(ventana_hasta) as hasta
    from {{ ref('mapa_municipios_corte') }}
),

municipios_por_anio as (
    select left(m.cod_mpio, 2) as cod_dpto, m.anio_firma, sum(m.contratos) as contratos
    from {{ ref('mapa_municipios') }} as m, ventana as v
    where m.anio_firma between v.desde and v.hasta
    group by 1, 2
),

municipios_ventana as (
    select left(cod_mpio, 2) as cod_dpto, sum(contratos_ubicados) as contratos
    from {{ ref('mapa_municipios_corte') }}
    group by 1
),

niveles_ventana as (
    select cod_dpto, sum(contratos) as contratos from niveles group by 1
)

select coalesce(n.cod_dpto, m.cod_dpto) as cod_dpto, n.anio_firma, n.contratos, m.contratos
from niveles as n
full join municipios_por_anio as m on m.cod_dpto = n.cod_dpto and m.anio_firma = n.anio_firma
where n.contratos is distinct from m.contratos

union all

select coalesce(n.cod_dpto, m.cod_dpto), null, n.contratos, m.contratos
from niveles_ventana as n
full join municipios_ventana as m on m.cod_dpto = n.cod_dpto
where n.contratos is distinct from m.contratos
