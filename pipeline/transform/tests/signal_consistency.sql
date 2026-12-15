-- Stop publication on duplicates, a broken denominator or a mismatch across map levels.
with totals as (
    select * from {{ ref('territory_signals') }}
), national as (
    select anio_firma, works, reviewed, observed from totals where code = ''
), municipalities as (
    select anio_firma, sum(works) as works, sum(reviewed) as reviewed, sum(observed) as observed
    from totals where length(code) = 5 group by anio_firma
), departments as (
    select anio_firma, sum(works) as works, sum(reviewed) as reviewed, sum(observed) as observed
    from totals where length(code) = 2 group by anio_firma
)
select 'duplicate' as issue from {{ ref('contract_signals') }} group by source, id having count(*) > 1
union all
select 'denominator' from totals
where observed > reviewed or reviewed > works or single_bidder > bids
    or near_limit + above_limit > prices or extended > terms
    or greatest(bids, prices, terms) > reviewed or observed > single_bidder + near_limit + above_limit + extended
union all
select 'municipality' from (select * from national except select * from municipalities) where works > 0
union all
select 'department' from (select * from national except select * from departments) where works > 0
