-- The national reference stays the same when the visitor opens a department or a year.
with flags as (
    select *,
        bidders is not null as bids_ok,
        value_signal in ('below','near','above') as price_ok,
        initial_days is not null as time_ok,
        participation = 'single' or value_signal in ('near','above') or term_signal = 'extended' as hit
    from {{ ref('contract_signals') }}
), rates as (
    select *, bids_ok or price_ok or time_ok as covered,
        avg(hit::int) over (partition by source, modalidad, anio_firma, bids_ok, price_ok, time_ok) as rate
    from flags
)
select coalesce(cod_mpio, cod_dpto, '') as code, anio_firma,
    count(*) as works, count(*) filter (where covered) as reviewed, count(*) filter (where hit) as observed,
    count(*) filter (where participation = 'single') as single_bidder, count(*) filter (where value_signal = 'near') as near_limit,
    count(*) filter (where value_signal = 'above') as above_limit, count(*) filter (where term_signal = 'extended') as extended,
    count(*) filter (where bids_ok) as bids, count(*) filter (where price_ok) as prices, count(*) filter (where time_ok) as terms,
    sum(if(covered, rate, 0)) as expected
from rates
group by grouping sets ((cod_mpio, anio_firma), (cod_dpto, anio_firma), (anio_firma),
    (cod_mpio), (cod_dpto), ())
