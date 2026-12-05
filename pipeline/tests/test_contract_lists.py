import gzip
import json
import tarfile
from datetime import date
from pathlib import Path

import duckdb
import pytest

from ekou_pipeline import contract_lists
from ekou_pipeline.contract_lists import export_lists, list_item, pack_lists
from ekou_pipeline.publish import CorteMismatchError

_COLUMNS = (
    "municipality_code varchar, signed_year int, id varchar, source varchar, description varchar,"
    " buyer_name varchar, signed_on date, current_cents bigint, amount_reliable boolean"
)


def _warehouse(rows: list[tuple[object, ...]], corte: str = "2026-11") -> duckdb.DuckDBPyConnection:
    conn = duckdb.connect()
    conn.execute("create table calidad_corte as select ? as corte", [corte])
    conn.execute(f"create table contract_detail ({_COLUMNS})")
    if rows:
        conn.executemany("insert into contract_detail values (?, ?, ?, ?, ?, ?, ?, ?, ?)", rows)
    return conn


def _row(
    code: str, year: int, cid: str, cents: int | None, reliable: bool = True
) -> tuple[object, ...]:
    return (code, year, cid, "secop_ii", "Obra", "ALCALDIA", date(year, 3, 1), cents, reliable)


def _lines(path: Path) -> list[dict[str, object]]:
    return [json.loads(line) for line in gzip.decompress(path.read_bytes()).decode().splitlines()]


def test_item_has_the_list_shape() -> None:
    row = dict(
        zip(
            (
                "municipality_code",
                "signed_year",
                "id",
                "source",
                "description",
                "buyer_name",
                "signed_on",
                "current_cents",
                "amount_reliable",
            ),
            _row("52001", 2025, "CO1.PCCNTR.1", 6781538313),
            strict=True,
        )
    )
    assert list_item(row) == {
        "id": "CO1.PCCNTR.1",
        "source": "secop_ii",
        "description": "Obra",
        "buyer": "ALCALDIA",
        "signed": "2025-03-01",
        "currentCents": 6781538313,
    }
    # An unreliable value is not shown as a value.
    assert list_item({**row, "amount_reliable": False})["currentCents"] is None
    long = list_item({**row, "description": "x" * 500})["description"]
    assert isinstance(long, str) and len(long) == contract_lists.DESCRIPTION_CHARS
    assert long.endswith("…")


def test_lists_are_sorted_by_value_with_unreliable_values_last(tmp_path: Path) -> None:
    conn = _warehouse(
        [
            _row("52001", 2025, "B", 100),
            _row("52001", 2025, "A", 900),
            _row("52001", 2025, "Z", 10**15, reliable=False),
            _row("52001", 2025, "N", None),
            _row("52001", 2026, "C", 5),
            _row("05001", 2025, "D", 7),
        ]
    )
    report = export_lists(conn, corte="2026-11", out_dir=tmp_path)
    assert (report.lists, report.contracts, report.files) == (3, 6, 3)
    lines = _lines(tmp_path / "52001/2025-0.ndjson.gz")
    assert lines[0] == {"total": 4}
    assert [item["id"] for item in lines[1:]] == ["A", "B", "N", "Z"]
    assert _lines(tmp_path / "52001/2026-0.ndjson.gz")[0] == {"total": 1}
    assert not (tmp_path / "05001/2026-0.ndjson.gz").exists()


def test_a_long_list_is_split_in_chunks(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(contract_lists, "CHUNK", 2)
    conn = _warehouse([_row("52001", 2025, f"X{n}", 10 - n) for n in range(5)])
    export_lists(conn, corte="2026-11", out_dir=tmp_path)
    chunks = [_lines(tmp_path / f"52001/2025-{n}.ndjson.gz") for n in range(3)]
    # Every chunk repeats the header, so any page can be read alone.
    assert [c[0] for c in chunks] == [{"total": 5}] * 3
    assert [[i["id"] for i in c[1:]] for c in chunks] == [["X0", "X1"], ["X2", "X3"], ["X4"]]


def test_export_replaces_old_lists_and_refuses_another_cut(tmp_path: Path) -> None:
    (tmp_path / "99999").mkdir()
    (tmp_path / "99999/2020-0.ndjson.gz").write_bytes(b"old")
    export_lists(_warehouse([_row("52001", 2025, "A", 1)]), corte="2026-11", out_dir=tmp_path)
    assert not (tmp_path / "99999/2020-0.ndjson.gz").exists()
    with pytest.raises(CorteMismatchError):
        export_lists(_warehouse([], corte="2026-10"), corte="2026-11", out_dir=tmp_path)


def test_pack_keeps_the_municipality_folder(tmp_path: Path) -> None:
    lists = tmp_path / "listas"
    export_lists(_warehouse([_row("52001", 2025, "A", 1)]), corte="2026-11", out_dir=lists)
    package = pack_lists(lists, tmp_path / "pub")
    assert package.name == "listas-contratos.tar"
    with tarfile.open(package) as tar:
        assert tar.getnames() == ["52001/2025-0.ndjson.gz"]
