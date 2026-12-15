import gzip
import json
import tarfile
from datetime import date
from pathlib import Path

import duckdb
import pytest

from ekou_pipeline import contract_lists
from ekou_pipeline.contract_lists import ListsMismatchError, export_lists, list_item, pack_lists
from ekou_pipeline.publish import CorteMismatchError

_NAMES = (
    "municipality_code",
    "municipality_name",
    "department_code",
    "signed_year",
    "id",
    "source",
    "description",
    "buyer_name",
    "signed_on",
    "current_cents",
    "amount_reliable",
)
_COLUMNS = (
    "municipality_code varchar, municipality_name varchar, department_code varchar,"
    " signed_year int, id varchar, source varchar, description varchar, buyer_name varchar,"
    " signed_on date, current_cents bigint, amount_reliable boolean"
)
_MUNICIPALITIES = {
    "52001": "PASTO",
    "52356": "IPIALES",
    "05001": "MEDELLÍN",
    "11001": "BOGOTÁ, D.C.",
}


def _warehouse(rows: list[tuple[object, ...]], corte: str = "2026-11") -> duckdb.DuckDBPyConnection:
    conn = duckdb.connect()
    conn.execute("create table calidad_corte as select ? as corte", [corte])
    conn.execute(f"create table contract_detail ({_COLUMNS})")
    if rows:
        conn.executemany(
            f"insert into contract_detail values ({', '.join('?' * len(_NAMES))})",  # noqa: S608
            rows,
        )
    return conn


def _row(
    code: str | None,
    year: int,
    cid: str,
    cents: int | None,
    reliable: bool = True,
    department: str | None = None,
) -> tuple[object, ...]:
    """A contract of `code` or, with `code` None, of `department` without municipality."""
    name = _MUNICIPALITIES[code] if code else None
    dept = department or (code[:2] if code else None)
    return (
        code,
        name,
        dept,
        year,
        cid,
        "secop_ii",
        "Obra",
        "ALCALDIA",
        date(year, 3, 1),
        cents,
        reliable and cents is not None,
    )


def _lines(path: Path) -> list[dict[str, object]]:
    return [json.loads(line) for line in gzip.decompress(path.read_bytes()).decode().splitlines()]


def _as_row(values: tuple[object, ...]) -> dict[str, object]:
    return dict(zip(_NAMES, values, strict=True))


def test_item_has_the_list_shape() -> None:
    row = _as_row(_row("52001", 2025, "CO1.PCCNTR.1", 6781538313))
    assert list_item(row) == {
        "id": "CO1.PCCNTR.1",
        "source": "secop_ii",
        "description": "Obra",
        "buyer": "ALCALDIA",
        "signed": "2025-03-01",
        "currentCents": 6781538313,
        "reliable": True,
    }
    # An unreliable value still goes out, marked: the page says it may have a typing error.
    unreliable = list_item({**row, "amount_reliable": False})
    assert (unreliable["currentCents"], unreliable["reliable"]) == (6781538313, False)
    # Null is only an unknown value.
    unknown = list_item({**row, "current_cents": None, "amount_reliable": False})
    assert (unknown["currentCents"], unknown["reliable"]) == (None, False)
    long = list_item({**row, "description": "x" * 500})["description"]
    assert isinstance(long, str) and len(long) == contract_lists.DESCRIPTION_CHARS
    assert long.endswith("…")


def test_item_of_a_list_with_several_places_says_its_municipality() -> None:
    row = _as_row(_row("52001", 2025, "A", 1))
    assert list_item(row, with_place=True)["municipality"] == {"code": "52001", "name": "Pasto"}
    without = _as_row(_row(None, 2025, "B", 1, department="52"))
    assert list_item(without, with_place=True)["municipality"] is None
    assert "municipality" not in list_item(row)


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
    assert lines[4]["currentCents"] == 10**15 and lines[4]["reliable"] is False
    assert all("municipality" not in item for item in lines[1:])
    assert _lines(tmp_path / "52001/2026-0.ndjson.gz")[0] == {"total": 1}
    assert not (tmp_path / "05001/2026-0.ndjson.gz").exists()


def test_department_lists_add_the_contracts_without_municipality(tmp_path: Path) -> None:
    conn = _warehouse(
        [
            _row("52001", 2025, "A", 900),
            _row("52356", 2025, "B", 500),
            _row(None, 2025, "C", 700, department="52"),
            _row(None, 2025, "D", None, department="52"),
            _row(None, 2026, "E", 1, department="52"),
            _row("05001", 2025, "F", 7),
        ]
    )
    report = export_lists(conn, corte="2026-11", out_dir=tmp_path)
    # A contract without municipality is in no municipality list.
    assert (report.lists, report.contracts) == (3, 3)
    assert (report.department_lists, report.department_contracts) == (3, 6)
    assert report.department_files == 3
    lines = _lines(tmp_path / "departamento/52/2025-0.ndjson.gz")
    assert lines[0] == {"total": 4, "totalSinMunicipio": 2}
    assert [item["id"] for item in lines[1:]] == ["A", "C", "B", "D"]
    assert [item["municipality"] for item in lines[1:]] == [
        {"code": "52001", "name": "Pasto"},
        None,
        {"code": "52356", "name": "Ipiales"},
        None,
    ]
    # A department with only contracts without municipality that year still has its list.
    assert _lines(tmp_path / "departamento/52/2026-0.ndjson.gz")[0] == {
        "total": 1,
        "totalSinMunicipio": 1,
    }
    assert _lines(tmp_path / "departamento/05/2025-0.ndjson.gz")[0] == {
        "total": 1,
        "totalSinMunicipio": 0,
    }


def test_bogota_list_adds_the_contracts_registered_only_in_its_department(tmp_path: Path) -> None:
    conn = _warehouse(
        [
            _row("11001", 2025, "A", 900),
            _row(None, 2025, "B", 950, department="11"),
            _row(None, 2025, "C", None, department="11"),
            _row("11001", 2026, "D", 1),
        ]
    )
    report = export_lists(conn, corte="2026-11", out_dir=tmp_path)
    assert (report.lists, report.contracts) == (2, 4)
    lines = _lines(tmp_path / "11001/2025-0.ndjson.gz")
    assert lines[0] == {"total": 3, "totalSinMunicipio": 2}
    assert [(item["id"], item["municipality"]) for item in lines[1:]] == [
        ("B", None),
        ("A", {"code": "11001", "name": "Bogotá, D.C."}),
        ("C", None),
    ]
    # The header says it also when every contract has its municipality.
    assert _lines(tmp_path / "11001/2026-0.ndjson.gz")[0] == {"total": 1, "totalSinMunicipio": 0}


def test_a_long_list_is_split_in_chunks(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(contract_lists, "CHUNK", 2)
    conn = _warehouse([_row("52001", 2025, f"X{n}", 10 - n) for n in range(5)])
    export_lists(conn, corte="2026-11", out_dir=tmp_path)
    chunks = [_lines(tmp_path / f"52001/2025-{n}.ndjson.gz") for n in range(3)]
    # Every chunk repeats the header, so any page can be read alone.
    assert [c[0] for c in chunks] == [{"total": 5}] * 3
    assert [[i["id"] for i in c[1:]] for c in chunks] == [["X0", "X1"], ["X2", "X3"], ["X4"]]
    departments = [_lines(tmp_path / f"departamento/52/2025-{n}.ndjson.gz")[0] for n in range(3)]
    assert departments == [{"total": 5, "totalSinMunicipio": 0}] * 3


def test_export_replaces_old_lists_and_refuses_another_cut(tmp_path: Path) -> None:
    (tmp_path / "99999").mkdir()
    (tmp_path / "99999/2020-0.ndjson.gz").write_bytes(b"old")
    (tmp_path / "departamento/99").mkdir(parents=True)
    (tmp_path / "departamento/99/2020-0.ndjson.gz").write_bytes(b"old")
    export_lists(_warehouse([_row("52001", 2025, "A", 1)]), corte="2026-11", out_dir=tmp_path)
    assert not (tmp_path / "99999/2020-0.ndjson.gz").exists()
    assert not (tmp_path / "departamento/99/2020-0.ndjson.gz").exists()
    with pytest.raises(CorteMismatchError):
        export_lists(_warehouse([], corte="2026-10"), corte="2026-11", out_dir=tmp_path)


def _with_map(conn: duckdb.DuckDBPyConnection, levels: list[tuple[str, str, int, int]]) -> None:
    conn.execute(
        "create table mapa_niveles_corte (nivel varchar, cod_dpto varchar, anio_firma int,"
        " contratos bigint)"
    )
    conn.executemany("insert into mapa_niveles_corte values (?, ?, ?, ?)", levels)


def test_department_totals_must_match_the_map(tmp_path: Path) -> None:
    rows = [_row("52001", 2025, "A", 1), _row(None, 2025, "B", 1, department="52")]
    conn = _warehouse(rows)
    _with_map(
        conn,
        [
            ("municipio", "52", 2025, 1),
            ("departamento", "52", 2025, 1),
            ("sin_lugar", None, 2025, 9),  # type: ignore[list-item]
        ],
    )
    export_lists(conn, corte="2026-11", out_dir=tmp_path)

    wrong = _warehouse(rows)
    _with_map(wrong, [("municipio", "52", 2025, 1), ("departamento", "52", 2025, 2)])
    with pytest.raises(ListsMismatchError, match="52"):
        export_lists(wrong, corte="2026-11", out_dir=tmp_path)


def test_pack_keeps_the_municipality_and_department_folders(tmp_path: Path) -> None:
    lists = tmp_path / "listas"
    export_lists(_warehouse([_row("52001", 2025, "A", 1)]), corte="2026-11", out_dir=lists)
    package = pack_lists(lists, tmp_path / "pub")
    assert package.name == "listas-contratos.tar"
    with tarfile.open(package) as tar:
        assert tar.getnames() == ["52001/2025-0.ndjson.gz", "departamento/52/2025-0.ndjson.gz"]
