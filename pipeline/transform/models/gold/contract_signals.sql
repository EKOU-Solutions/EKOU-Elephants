-- A missing measurement must never become a negative result.
{% set cut_year = "year(" ~ fecha_corte() ~ ")" %}
with works as (
    select c.id_contrato as id, c.fuente as source, c.anio_firma, c.modalidad,
        d.cod_mpio, d.cod_dpto,
        c.fuente = 'secop_ii' as second,
        regexp_matches({{ normalizar('c.modalidad') }},
            '^(LICITACION|SELECCION ABREVIADA|SUBASTA|CONCURSO|MINIMA CUANTIA)( |$)') as competitive,
        c.id_del_proceso is not null and not c.proceso_con_varios_contratos as attributable,
        c.proveedores_unicos_con_respuesta as providers, c.respuestas_al_proceso as responses,
        c.has_award, c.valor_confiable and c.alerta_valor is null as reliable,
        {{ cents('c.valor_inicial') }} as base_cents,
        {{ cents('c.valor_actual') }} as now_cents,
        datediff('day', c.fecha_inicio, c.fecha_fin_original) as days,
        c.retraso_dias as extra, c.dias_adicionados as reported
    from {{ ref('contratos') }} c
    inner join {{ ref('stg_divipola') }} d on d.cod_mpio = c.cod_mpio_ejecucion
    {{ detail_scope(cut_year, var('anios_ventana', 5)) }}
        and c.confianza_ubicacion in ('alta', 'media_alta', 'media')
        and c.es_obra and c.tipo_contrato = 'Obra'
        and coalesce(c.justificacion_modalidad, '') not ilike '%profesionales%'
), checked as (
    select *,
        case when not second or not competitive then 'not_applicable'
            when competitive and attributable and providers > 0
                and (responses is null or responses >= providers)
                then if(providers = 1, 'single', 'multiple')
            else 'missing' end as participation,
        case when second and not competitive then 'not_applicable'
            when reliable and base_cents > 0 and now_cents is not null
                and (not second or (competitive and attributable and has_award))
                then case when now_cents * 100 > base_cents * 150 then 'above'
                    when now_cents * 100 >= base_cents * 145 then 'near'
                    else 'below' end
            else 'missing' end as value_signal,
        -- SECOP can report zero even after an extension. Require agreement with both dates.
        case when not second then 'not_applicable'
            when attributable and days > 0 and extra >= 0 and reported = extra
                then if(extra > 2 * days, 'extended', 'below')
            else 'missing' end as term_signal
    from works
)
select id, source, anio_firma, modalidad, cod_mpio, cod_dpto,
    participation, value_signal, term_signal,
    case when participation in ('single','multiple') then providers end as bidders,
    case when term_signal in ('extended','below') then days end as initial_days,
    case when term_signal in ('extended','below') then extra end as extension_days
from checked
