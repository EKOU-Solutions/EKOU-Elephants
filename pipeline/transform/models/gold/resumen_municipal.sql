-- Gold: contratos firmados por municipio y año de firma, para el resumen municipal.
-- Es lo prometido en contratos de SECOP, no lo gastado: va aparte del gasto de CUIPO.
-- Mismos filtros que mapa_municipios (regla S08; los valores atípicos no suman). Solo hay fila
-- donde hay contratos: sin fila = sin información, nunca cero.
-- Bogotá (11001) es el único municipio de su departamento: su resumen cuenta también los contratos
-- registrados solo como Bogotá, D.C. (departamento 11), igual que su lista (TASK-11, decisión de
-- Jouler del 2026-12-06), y `contratos_solo_departamento` dice cuántos son. En los demás, null.
{% set anio_corte = "year(" ~ fecha_corte() ~ ")" %}

with municipios as (
    select
        cod_mpio,
        anio_firma as anio,
        contratos,
        -- Sin valores confiables que sumen más de cero = sin información: null, nunca 0.
        case when valor_contratado > 0 then valor_contratado end as valor_contratado,
        corte
    from {{ ref('mapa_municipios') }}
    where anio_firma between {{ anio_corte }} - {{ var('anios_ventana', 5) }} and {{ anio_corte }}
),

-- Todo el departamento 11 es Bogotá: su resumen departamental ya cuenta los dos niveles.
bogota as (
    select
        '11001' as cod_mpio,
        d.anio,
        d.contratos,
        d.valor_contratado,
        d.contratos - coalesce(m.contratos, 0) as contratos_solo_departamento,
        d.corte
    from {{ ref('resumen_departamento') }} as d
    left join municipios as m on m.cod_mpio = '11001' and m.anio = d.anio
    where d.cod_dpto = '11'
)

select
    cod_mpio, anio, contratos, valor_contratado,
    cast(null as bigint) as contratos_solo_departamento,
    corte
from municipios
where cod_mpio <> '11001'

union all

select cod_mpio, anio, contratos, valor_contratado, contratos_solo_departamento, corte
from bogota
