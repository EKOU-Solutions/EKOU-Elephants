{% macro detail_scope(cut_year, previous) %}
where c.confianza_ubicacion in ('alta', 'media_alta', 'media')
    and c.estado_ejecucion not in ('antes_de_firma', 'cancelado')
    and c.anio_firma between {{ cut_year }} - {{ previous }} and {{ cut_year }}
    -- Signing dates after the cut are typing errors in the source (up to 2099). Same rule as
    -- the map (S06, TASK-16): the effective date uses the proposed correction when there is one.
    and c.fecha_firma_efectiva <= last_day({{ fecha_corte() }})

{% endmacro %}
