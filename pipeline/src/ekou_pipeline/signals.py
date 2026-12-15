"""One projection for the map and its annual summaries."""

from typing import Any

import duckdb


def band(index: float | None) -> str | None:
    if index is None:
        return None
    if index < 0.8:
        return "menos"
    if index < 1.25:
        return "similar"
    return "mas" if index < 2 else "doble"


def by_place(conn: duckdb.DuckDBPyConnection) -> dict[tuple[str, int | None], dict[str, Any]]:
    rows = conn.execute("""
        select code, anio_firma, works, reviewed, observed, single_bidder, near_limit,
               above_limit, extended, bids, prices, terms, expected
        from territory_signals
    """).fetchall()
    result = {}
    for (
        code,
        year,
        works,
        reviewed,
        observed,
        single,
        near,
        above,
        extended,
        bids,
        prices,
        terms,
        expected,
    ) in rows:
        index = (observed + 5) / (expected + 5) if reviewed else None
        result[code, year] = {
            "obras": works,
            "evaluables": reviewed,
            "conSenal": observed,
            "proveedorUnico": single,
            "aumento45a50": near,
            "aumentoMayor50": above,
            "ampliacionPlazo": extended,
            "participacionEvaluable": bids,
            "valorEvaluable": prices,
            "plazoEvaluable": terms,
            "esperados": round(expected or 0, 6),
            "indice": round(index, 6) if index is not None else None,
            "nivel": band(index),
        }
    # Include the national and departmental zeroes even for years without any works.
    if result:
        codes = conn.execute("select distinct cod_dpto from mapa_municipios_corte").fetchall()
        bounds = conn.execute(
            "select ventana_desde, ventana_hasta from mapa_municipios_corte limit 1"
        ).fetchone()
        if bounds:
            empty = {key: None if key in ("nivel", "indice") else 0 for key in result["", None]}
            for (place,) in [("",), *codes]:
                for period in [None, *range(bounds[0], bounds[1] + 1)]:
                    result.setdefault((place, period), empty)
    return result
