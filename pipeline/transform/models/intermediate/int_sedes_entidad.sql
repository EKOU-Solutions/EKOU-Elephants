-- Sede de una entidad según sus otros contratos (regla S09).
-- Por fuente, NIT y departamento: el municipio de la sede declarada cuando es uno solo.
-- Sirve para completar la sede de los contratos que traen la ciudad vacía; si la entidad
-- declara más de un municipio en ese departamento, no se infiere nada.
with declaradas as (
    select fuente, nit_entidad, cod_dpto_sede, cod_mpio_sede
    from {{ ref('int_contratos_secop_ii') }}
    union all
    select fuente, nit_entidad, cod_dpto_sede, cod_mpio_sede
    from {{ ref('int_contratos_secop_i') }}
)

select
    fuente,
    nit_entidad,
    cod_dpto_sede as cod_dpto,
    any_value(cod_mpio_sede) as cod_mpio
from declaradas
where nit_entidad is not null and cod_mpio_sede is not null
group by fuente, nit_entidad, cod_dpto_sede
having count(distinct cod_mpio_sede) = 1
