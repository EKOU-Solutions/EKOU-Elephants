"""Contract lists by municipality (TASK-11): exports ``contract_detail`` as paged lists.

API contract: ``docs/design/pages/municipality-contracts/contract.md``.

The list of a municipality in a signing year is sorted by current value, highest first, and goes in
files of ``CHUNK`` contracts, so the API opens exactly one file per page::

    <out_dir>/<municipality>/<year>-<chunk>.ndjson.gz

Every file starts with a header line, ``{"total":<contracts of the list>}``, followed by one
contract per line in the shape of a list item. A municipality without contracts in a year has no
file. ``src/modules/contracts/adapters/data-worker`` mirrors these rules.

Contracts whose value is unknown or not reliable go last: a typing error in the source (a value
a thousand times too high) must not head the list. They keep their order by id.

The lists use the same universe as the map and the detail (the six years of the map window), so a
list always has as many contracts as the map counts for its municipality and year.
"""

import gzip
import json
import tarfile
from collections.abc import Iterator
from dataclasses import dataclass
from itertools import groupby
from pathlib import Path
from typing import Any

import duckdb
import structlog

from ekou_pipeline.publish import check_corte

log = structlog.get_logger(__name__)

CHUNK = 2_000
"""Contracts per file. With the six years of the map, about 8,900 files: with the 4,096 contract
groups and the map files they stay under the 20,000 files of a Worker version on the free plan."""

DESCRIPTION_CHARS = 200
"""The list shows about three lines of the description; the detail page has the whole text."""

PACKAGE = "listas-contratos.tar"
"""The Release file with every list file. Its name must not match ``contratos-*.tar``."""

_BATCH = 20_000

_COLUMNS = (
    "municipality_code",
    "signed_year",
    "id",
    "source",
    "description",
    "buyer_name",
    "signed_on",
    "current_cents",
    "amount_reliable",
)

# A known, reliable value first, highest first; the rest after, by id (DuckDB puts nulls last).
_ORDER = (
    "municipality_code, signed_year, "
    "case when amount_reliable then current_cents end desc nulls last, id"
)


@dataclass(frozen=True, slots=True)
class ListsReport:
    lists: int
    contracts: int
    files: int
    bytes: int


def _short(text: str | None) -> str | None:
    if text is None or len(text) <= DESCRIPTION_CHARS:
        return text
    return text[: DESCRIPTION_CHARS - 1].rstrip() + "…"


def list_item(row: dict[str, Any]) -> dict[str, Any]:
    """One contract as the list returns it. ``id`` stays the first key, as in the detail."""
    reliable = bool(row["amount_reliable"]) and row["current_cents"] is not None
    return {
        "id": row["id"],
        "source": row["source"],
        "description": _short(row["description"]),
        "buyer": row["buyer_name"],
        "signed": row["signed_on"].isoformat(),
        "currentCents": row["current_cents"] if reliable else None,
    }


def _rows(conn: duckdb.DuckDBPyConnection) -> Iterator[dict[str, Any]]:
    # Column names and order come from constants, never from user input.
    cursor = conn.execute(
        f"select {', '.join(_COLUMNS)} from contract_detail order by {_ORDER}"  # noqa: S608
    )
    while batch := cursor.fetchmany(_BATCH):
        for values in batch:
            yield dict(zip(_COLUMNS, values, strict=True))


def export_lists(conn: duckdb.DuckDBPyConnection, *, corte: str, out_dir: Path) -> ListsReport:
    """Writes the lists in ``out_dir``, replacing the lists of a previous export."""
    check_corte(conn, corte)
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("*/*.ndjson.gz"):
        old.unlink()
    lists = contracts = files = size = 0
    for (code, year), rows in groupby(
        _rows(conn), key=lambda row: (row["municipality_code"], row["signed_year"])
    ):
        items = [json.dumps(list_item(r), ensure_ascii=False, separators=(",", ":")) for r in rows]
        header = json.dumps({"total": len(items)})
        folder = out_dir / code
        folder.mkdir(exist_ok=True)
        for chunk, start in enumerate(range(0, len(items), CHUNK)):
            text = "\n".join([header, *items[start : start + CHUNK]]) + "\n"
            # mtime=0: the same lists always give the same bytes.
            data = gzip.compress(text.encode(), compresslevel=9, mtime=0)
            (folder / f"{year}-{chunk}.ndjson.gz").write_bytes(data)
            files += 1
            size += len(data)
        lists += 1
        contracts += len(items)
    report = ListsReport(lists=lists, contracts=contracts, files=files, bytes=size)
    log.info("contract_lists.export", corte=corte, listas=lists, archivos=files, bytes=size)
    return report


def pack_lists(lists_dir: Path, out_dir: Path) -> Path:
    """Puts every list file in one ``PACKAGE`` for the Release, as ``<municipality>/<file>``."""
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / PACKAGE
    with tarfile.open(path, "w") as tar:
        for file in sorted(lists_dir.glob("*/*.ndjson.gz")):
            tar.add(file, arcname=f"{file.parent.name}/{file.name}")
    log.info("contract_lists.pack", archivo=path.name)
    return path
