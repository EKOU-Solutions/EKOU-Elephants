"""Contract lists by municipality and by department (TASK-11): ``contract_detail`` as paged lists.

API contract: ``docs/design/pages/municipality-contracts/contract.md``.

The list of a place in a signing year is sorted by current value, highest first, and goes in files
of ``CHUNK`` contracts, so the API opens exactly one file per page::

    <out_dir>/<municipality>/<year>-<chunk>.ndjson.gz
    <out_dir>/departamento/<department>/<year>-<chunk>.ndjson.gz

Every file starts with a header line, ``{"total":<contracts of the list>}``, followed by one
contract per line in the shape of a list item. A place without contracts in a year has no file.
``src/modules/contracts/adapters/data-worker`` mirrors these rules.

- **Department:** the contracts of its municipalities plus those known only at the department (no
  reliable municipality). The header adds ``totalSinMunicipio`` and every item its ``municipality``
  (``null`` for the latter).
- **Bogotá (11001):** the only municipality of its department, so its list also has the contracts
  registered only as Bogotá, D.C. (department 11), with the same header and items as a department.
- Contracts without any place are in no list.

Contracts whose value is unknown or not reliable go last: a typing error in the source (a value
a thousand times too high) must not head the list. They keep their order by id. An unreliable
value is still published, with ``reliable: false``; ``currentCents`` is null only when unknown.

The lists use the same universe as the map and the detail (the six years of the map window), so a
department list always has as many contracts as the map counts for the department and year; the
export checks it against ``mapa_niveles_corte`` when the warehouse has it.
"""

import gzip
import json
import tarfile
from collections.abc import Callable, Iterator
from dataclasses import asdict, dataclass, field
from itertools import groupby
from pathlib import Path
from typing import Any

import duckdb
import structlog

from ekou_pipeline.mapa import nombre_visible
from ekou_pipeline.publish import check_corte

log = structlog.get_logger(__name__)

CHUNK = 2_000
"""Contracts per file. With the six years of the map, about 8,900 municipality files and 3,500
department files: with the 4,096 contract groups and the map files they stay under the 20,000 files
of a Worker version on the free plan."""

DESCRIPTION_CHARS = 200
"""The list shows about three lines of the description; the detail page has the whole text."""

PACKAGE = "listas-contratos.tar"
"""The Release file with every list file. Its name must not match ``contratos-*.tar``."""

DEPARTMENTS = "departamento"
"""Folder of the department lists, beside the municipality folders (5-digit codes)."""

BOGOTA = "11001"
BOGOTA_DEPARTMENT = "11"

_BATCH = 20_000

_COLUMNS = (
    "list_code",
    "municipality_code",
    "municipality_name",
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
    "list_code, signed_year, case when amount_reliable then current_cents end desc nulls last, id"
)

# The list each contract goes in. Fixed SQL, never user input.
_MUNICIPALITY_LIST = (
    f"coalesce(municipality_code, case when department_code = '{BOGOTA_DEPARTMENT}'"
    f" then '{BOGOTA}' end)"
)
_DEPARTMENT_LIST = "department_code"


class ListsMismatchError(ValueError):
    """The department lists do not count what the map counts."""


@dataclass(frozen=True, slots=True)
class ListsReport:
    lists: int
    contracts: int
    files: int
    bytes: int
    department_lists: int
    department_contracts: int
    department_files: int
    department_bytes: int


@dataclass(slots=True)
class _Written:
    lists: int = 0
    contracts: int = 0
    files: int = 0
    bytes: int = 0
    # (code, year) -> (total, without municipality)
    totals: dict[tuple[str, int], tuple[int, int]] = field(default_factory=dict)


def _short(text: str | None) -> str | None:
    if text is None or len(text) <= DESCRIPTION_CHARS:
        return text
    return text[: DESCRIPTION_CHARS - 1].rstrip() + "…"


def list_item(row: dict[str, Any], *, with_place: bool = False) -> dict[str, Any]:
    """One contract as the list returns it. ``id`` stays the first key, as in the detail.

    ``with_place``: the list mixes places (a department, Bogotá), so the item says its
    municipality, or null when the contract has none.
    """
    item: dict[str, Any] = {
        "id": row["id"],
        "source": row["source"],
        "description": _short(row["description"]),
        "buyer": row["buyer_name"],
        "signed": row["signed_on"].isoformat(),
        "currentCents": row["current_cents"],
        "reliable": bool(row["amount_reliable"]) and row["current_cents"] is not None,
    }
    if with_place:
        code = row["municipality_code"]
        item["municipality"] = (
            {"code": code, "name": nombre_visible(row["municipality_name"])} if code else None
        )
    return item


def _rows(conn: duckdb.DuckDBPyConnection, list_code: str) -> Iterator[dict[str, Any]]:
    # Column names, list code and order come from constants, never from user input.
    columns = ", ".join(_COLUMNS[1:])
    cursor = conn.execute(
        f"select * from (select {list_code} as list_code, {columns} from contract_detail)"  # noqa: S608
        f" where list_code is not null order by {_ORDER}"
    )
    while batch := cursor.fetchmany(_BATCH):
        for values in batch:
            yield dict(zip(_COLUMNS, values, strict=True))


def _write(
    rows: Iterator[dict[str, Any]], folder_of: Callable[[str], Path], mixed: Callable[[str], bool]
) -> _Written:
    written = _Written()
    for (code, year), group in groupby(
        rows, key=lambda row: (row["list_code"], row["signed_year"])
    ):
        with_place = mixed(code)
        contracts = list(group)
        items = [
            json.dumps(
                list_item(r, with_place=with_place), ensure_ascii=False, separators=(",", ":")
            )
            for r in contracts
        ]
        without = sum(1 for r in contracts if r["municipality_code"] is None)
        header: dict[str, int] = {"total": len(items)}
        if with_place:
            header["totalSinMunicipio"] = without
        head = json.dumps(header, separators=(",", ":"))
        folder = folder_of(code)
        folder.mkdir(parents=True, exist_ok=True)
        for chunk, start in enumerate(range(0, len(items), CHUNK)):
            text = "\n".join([head, *items[start : start + CHUNK]]) + "\n"
            # mtime=0: the same lists always give the same bytes.
            data = gzip.compress(text.encode(), compresslevel=9, mtime=0)
            (folder / f"{year}-{chunk}.ndjson.gz").write_bytes(data)
            written.files += 1
            written.bytes += len(data)
        written.lists += 1
        written.contracts += len(items)
        written.totals[(code, int(year))] = (len(items), without)
    return written


def _check_against_map(
    conn: duckdb.DuckDBPyConnection, totals: dict[tuple[str, int], tuple[int, int]]
) -> None:
    """Each department list counts ``contratosEnMunicipios`` + ``contratosSoloDepartamento``."""
    found = conn.execute(
        "select count(*) from information_schema.tables where table_name = 'mapa_niveles_corte'"
    ).fetchone()
    if not found or not found[0]:
        log.warning("contract_lists.sin_mapa", detalle="no mapa_niveles_corte to check against")
        return
    expected: dict[tuple[str, int], tuple[int, int]] = {}
    for level, code, year, count in conn.execute(
        "select nivel, cod_dpto, anio_firma, sum(contratos) from mapa_niveles_corte"
        " where nivel in ('municipio', 'departamento') group by all"
    ).fetchall():
        in_municipalities, only_department = expected.get((code, int(year)), (0, 0))
        if level == "municipio":
            in_municipalities += int(count)
        else:
            only_department += int(count)
        expected[(code, int(year))] = (in_municipalities, only_department)
    listed = {key: (total - without, without) for key, (total, without) in totals.items()}
    differences = sorted(
        key for key in expected.keys() | listed.keys() if expected.get(key) != listed.get(key)
    )
    if differences:
        raise ListsMismatchError(
            f"{len(differences)} department lists differ from the map, e.g. {differences[:5]}"
        )


def export_lists(conn: duckdb.DuckDBPyConnection, *, corte: str, out_dir: Path) -> ListsReport:
    """Writes the lists in ``out_dir``, replacing the lists of a previous export."""
    check_corte(conn, corte)
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in [*out_dir.glob("*/*.ndjson.gz"), *out_dir.glob(f"{DEPARTMENTS}/*/*.ndjson.gz")]:
        old.unlink()
    municipalities = _write(
        _rows(conn, _MUNICIPALITY_LIST),
        folder_of=lambda code: out_dir / code,
        mixed=lambda code: code == BOGOTA,
    )
    departments = _write(
        _rows(conn, _DEPARTMENT_LIST),
        folder_of=lambda code: out_dir / DEPARTMENTS / code,
        mixed=lambda _: True,
    )
    _check_against_map(conn, departments.totals)
    report = ListsReport(
        lists=municipalities.lists,
        contracts=municipalities.contracts,
        files=municipalities.files,
        bytes=municipalities.bytes,
        department_lists=departments.lists,
        department_contracts=departments.contracts,
        department_files=departments.files,
        department_bytes=departments.bytes,
    )
    log.info("contract_lists.export", corte=corte, **asdict(report))
    return report


def pack_lists(lists_dir: Path, out_dir: Path) -> Path:
    """Puts every list file in one ``PACKAGE`` for the Release, as ``<municipality>/<file>`` and
    ``departamento/<department>/<file>``."""
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / PACKAGE
    files = [*lists_dir.glob("*/*.ndjson.gz"), *lists_dir.glob(f"{DEPARTMENTS}/*/*.ndjson.gz")]
    with tarfile.open(path, "w") as tar:
        for file in sorted(files):
            tar.add(file, arcname=file.relative_to(lists_dir).as_posix())
    log.info("contract_lists.pack", archivo=path.name)
    return path
