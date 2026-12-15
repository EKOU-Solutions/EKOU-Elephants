"""Contract detail (TASK-12): exports the gold model ``contract_detail`` for the API.

API contract: ``docs/design/pages/contract-detail/contract.md``.

The data Worker holds at most 20,000 files on the free plan, so the contracts (about 2.2 million
for the current and the previous year) go in ``GROUPS`` files instead of one file per contract::

    <out_dir>/<group>.ndjson.gz    one contract per line, as the API returns it (without ``cut``),
                                   compressed with gzip
    <out_dir>/indice.json          what the cut knows about its ids (``contract_index``), so the
                                   API can say why a contract is missing

The group comes from the contract id alone (``group_of``), so the API opens exactly one file per
request. Every line starts with ``{"id":"<id>",``: the API decompresses the file, finds its line
by text search and parses only that line. ``src/modules/contracts/adapters/data-worker`` mirrors
these rules.

Gzip makes the upload of each cut about six times smaller and costs the API about a millisecond
of CPU per request. ``GROUPS`` leaves room for two cuts in the data Worker: while a new cut is
published, a request that read the previous ``latest.json`` still finds its files.

``pack`` puts the groups in a few ``.tar`` files for the Release, which takes loose files only.
They are not compressed again: the groups already are. ``indice.json`` goes in the first package,
not loose: a loose ``*.json`` of the Release would land beside the map files. The monthly cut
unpacks the packages into ``datos/<cut>/contratos/`` of the data Worker.
"""

import gzip
import hashlib
import json
import tarfile
from collections.abc import Iterator
from dataclasses import dataclass
from itertools import groupby
from pathlib import Path
from typing import Any

import duckdb
import structlog

from ekou_pipeline.mapa import nombre_visible
from ekou_pipeline.publish import check_corte

log = structlog.get_logger(__name__)

GROUPS = 4_096
"""Files per cut. Two cuts plus the other files of the data Worker (about 3,500) use about 11,700 of
the 20,000 files of a Worker version, which leaves room for the contract lists (TASK-11)."""

PACKAGES = 4
"""Release files. Each stays far below the 2 GiB limit of a Release asset."""

_BATCH = 20_000

INDEX = "indice.json"

WINDOW_YEARS = 5
"""Years before the cut year in the window. Mirrors ``var('anios_ventana', 5)`` of the gold model
``contract_detail``: the export does not see dbt vars, and the window is a product decision. A
test fails if the two differ."""

WINDOW_START_PERCENTILE = 0.01
"""SECOP II ids below this percentile of the window's first year look older than the window. A few
contracts of that year have old ids (processes opened years before), so not the minimum."""

# The group in SQL: the same rule as `group_of`, so DuckDB can sort by it.
_GROUP_SQL = f"(('0x' || substr(sha256(id), 1, 4))::int * {GROUPS} // 65536)"

_COLUMNS = (
    "id",
    "source",
    "source_url",
    "description",
    "contract_type",
    "is_public_works",
    "procurement_method",
    "method_justification",
    "status",
    "source_status",
    "provisional",
    "buyer_name",
    "buyer_tax_id",
    "supplier_kind",
    "supplier_name",
    "supplier_tax_id",
    "municipality_code",
    "municipality_name",
    "department_code",
    "department_name",
    "signed_on",
    "starts_on",
    "ends_on",
    "added_days",
    "current_cents",
    "initial_cents",
    "change_pct",
    "exceeds_legal_addition_limit",
    "amount_reliable",
    "paid_cents",
    "participation",
    "bidders",
    "value_signal",
    "term_signal",
    "initial_days",
    "extension_days",
)


@dataclass(frozen=True, slots=True)
class ExportReport:
    contracts: int
    files: int
    bytes: int


def group_of(contract_id: str) -> str:
    """File of a contract: the first 16 bits of its SHA-256, scaled to ``GROUPS``, in hex."""
    prefix = int(hashlib.sha256(contract_id.encode()).hexdigest()[:4], 16)
    return f"{prefix * GROUPS // 65536:04x}"


def _iso(value: Any) -> str | None:
    return None if value is None else value.isoformat()


def _https(url: str | None) -> str | None:
    # The page links to it: anything that is not a plain https address is published as "no link".
    return url if url and url.startswith("https://") else None


def _supplier(row: dict[str, Any]) -> dict[str, Any]:
    # TASK-08: only a company is identified. The model already blanks the rest; building the
    # object from `kind` keeps a name out of the file even if the model changes.
    if row["supplier_kind"] == "company" and row["supplier_name"]:
        return {"kind": "company", "name": row["supplier_name"], "taxId": row["supplier_tax_id"]}
    if row["supplier_kind"] == "natural_person":
        return {"kind": "natural_person"}
    return {"kind": "unknown"}


def contract_detail(row: dict[str, Any]) -> dict[str, Any]:
    """One row of ``contract_detail`` as the API returns it. ``id`` must stay the first key."""
    return {
        "id": row["id"],
        **(
            {
                "signals": {
                    "participation": row["participation"],
                    "bidders": row["bidders"],
                    "value": row["value_signal"],
                    "term": row["term_signal"],
                    "initialDays": row["initial_days"],
                    "extensionDays": row["extension_days"],
                }
            }
            if row["participation"]
            else {}
        ),
        "source": row["source"],
        "sourceUrl": _https(row["source_url"]),
        "description": row["description"],
        "type": row["contract_type"],
        "isPublicWorks": row["is_public_works"],
        "procurementMethod": row["procurement_method"],
        "methodJustification": row["method_justification"],
        "status": row["status"],
        "sourceStatus": row["source_status"],
        "provisional": row["provisional"],
        "buyer": {"name": row["buyer_name"], "taxId": row["buyer_tax_id"]},
        "supplier": _supplier(row),
        "location": {
            # Null: known only at its department (TASK-11).
            "municipality": {
                "code": row["municipality_code"],
                "name": nombre_visible(row["municipality_name"]),
            }
            if row["municipality_code"]
            else None,
            "department": {
                "code": row["department_code"],
                "name": nombre_visible(row["department_name"]),
            },
        },
        "dates": {
            "signed": _iso(row["signed_on"]),
            "start": _iso(row["starts_on"]),
            "end": _iso(row["ends_on"]),
            "addedDays": row["added_days"],
        },
        "amounts": {
            "currentCents": row["current_cents"],
            "initialCents": row["initial_cents"],
            "changePct": row["change_pct"],
            "exceedsLegalAdditionLimit": row["exceeds_legal_addition_limit"],
            "reliable": row["amount_reliable"],
            "paidCents": row["paid_cents"],
        },
    }


def contract_index(conn: duckdb.DuckDBPyConnection, *, corte: str) -> dict[str, Any]:
    """What the cut knows about its ids, for the API to tell why a contract is missing.

    SECOP II ids (``CO1.PCCNTR.<n>``; other prefixes are left out) are sequential: an ``n``
    above ``maxId`` looks newer than the cut, one below ``windowStartId`` (the 1st percentile of
    the window's first year) looks older than the window. SECOP I ids start with the two-digit
    year of the process, so the API needs only the window. Heuristics: the page says them as likely.
    """
    window_to = int(corte[:4])
    window_from = window_to - WINDOW_YEARS
    row = conn.execute(
        r"""
        with ids as (
            select
                cast(regexp_extract(id, '\.PCCNTR\.(\d+)$', 1) as bigint) as n,
                year(signed_on) as signed_year
            from contract_detail
            where source = 'secop_ii' and regexp_matches(id, '^CO1\.PCCNTR\.\d+$')
        )
        select
            max(n),
            quantile_disc(n, ?) filter (where signed_year = ?)
        from ids
        """,
        [WINDOW_START_PERCENTILE, window_from],
    ).fetchone()
    max_id, window_start_id = row if row else (None, None)
    return {
        "windowFrom": window_from,
        "windowTo": window_to,
        "secopII": {"maxId": max_id, "windowStartId": window_start_id},
    }


def _rows(conn: duckdb.DuckDBPyConnection) -> Iterator[tuple[int, dict[str, Any]]]:
    # Column names come from a constant, never from user input.
    cursor = conn.execute(
        f"select {_GROUP_SQL} as grp, {', '.join(_COLUMNS)} from contract_detail order by grp, id"  # noqa: S608
    )
    while batch := cursor.fetchmany(_BATCH):
        for grp, *values in batch:
            yield grp, dict(zip(_COLUMNS, values, strict=True))


def export_contracts(conn: duckdb.DuckDBPyConnection, *, corte: str, out_dir: Path) -> ExportReport:
    """Writes one file per group in ``out_dir``, replacing the groups of a previous export."""
    check_corte(conn, corte)

    # Only our own files: `out_dir` may be a folder that holds other things.
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in [*out_dir.glob("*.ndjson"), *out_dir.glob("*.ndjson.gz"), out_dir / INDEX]:
        old.unlink(missing_ok=True)
    contracts = files = size = 0
    for grp, rows in groupby(_rows(conn), key=lambda item: item[0]):
        lines = [
            json.dumps(contract_detail(row), ensure_ascii=False, separators=(",", ":"))
            for _, row in rows
        ]
        # mtime=0: the same contracts always give the same bytes.
        data = gzip.compress(("\n".join(lines) + "\n").encode(), compresslevel=9, mtime=0)
        (out_dir / f"{grp:04x}.ndjson.gz").write_bytes(data)
        contracts += len(lines)
        files += 1
        size += len(data)
    index = contract_index(conn, corte=corte)
    (out_dir / INDEX).write_text(json.dumps(index, separators=(",", ":")) + "\n")
    report = ExportReport(contracts=contracts, files=files, bytes=size)
    log.info(
        "contracts.export",
        corte=corte,
        contratos=contracts,
        archivos=files,
        bytes=size,
        indice=index,
    )
    return report


def pack(groups_dir: Path, out_dir: Path) -> list[Path]:
    """Packs the group files in ``PACKAGES`` archives, ``contratos-<n>.tar``, by file name.

    ``indice.json``, if there is one, goes in the first archive.
    """
    out_dir.mkdir(parents=True, exist_ok=True)
    files = sorted(groups_dir.glob("*.ndjson.gz"))
    index = groups_dir / INDEX
    written: list[Path] = []
    for n in range(PACKAGES):
        path = out_dir / f"contratos-{n}.tar"
        with tarfile.open(path, "w") as tar:
            if n == 0 and index.exists():
                tar.add(index, arcname=INDEX)
            for file in files:
                if int(file.name.split(".")[0], 16) * PACKAGES // GROUPS == n:
                    tar.add(file, arcname=file.name)
        written.append(path)
    log.info("contracts.pack", archivos=[p.name for p in written])
    return written
