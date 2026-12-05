"""Extracción a la capa bronze: los datos tal como llegan de la API, en Parquet particionado.

Estructura en disco::

    {data_dir}/bronze/corte=2026-11/fuente=secop_contratos/particion=2025/part-00000.parquet
                                                                      .../_SUCCESS.json

- **Paralelo por partición:** cada año se extrae en su propio hilo, con paginación keyset.
  Todas las fuentes de una ejecución comparten un mismo grupo de hilos: la API rinde lo mismo
  por conexión con 1 o con 24 a la vez, así que lo que acorta el corte es no dejar hilos libres
  mientras una fuente termina sus particiones grandes.
- **Reanudable e idempotente:** una partición con ``_SUCCESS.json`` se salta solo si el origen
  sigue teniendo el mismo número de filas en ella; una partición incompleta (una ejecución que
  falló a mitad), extraída con otras columnas o cuyo conteo cambió en el origen se borra y se
  vuelve a extraer. Las particiones que ya no existen en el origen se borran, porque dbt lee
  todas las carpetas de la fuente.
- **Verificable:** cada partición registra cuántas filas esperaba según el origen y cuántas
  extrajo, para que las compuertas de calidad puedan comparar.
- **Consistente:** si el origen se reemplaza durante el recorrido (SECOP se reconstruye a diario
  y cambia sus ``:id``), la partición se descarta y se vuelve a extraer completa.
"""

import json
import shutil
import time
from collections.abc import Sequence
from concurrent.futures import Future, ThreadPoolExecutor, as_completed
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq
import structlog

from ekou_pipeline.catalog import DatasetSpec
from ekou_pipeline.socrata import DatasetReplacedError, Row, SocrataClient, SocrataError

log = structlog.get_logger(__name__)

SUCCESS_MARKER = "_SUCCESS.json"
NO_DATE_PARTITION = "sin_fecha"
SINGLE_PARTITION = "todo"
OUT_OF_RANGE_PARTITION = "fuera_de_rango"
MAX_REPLACEMENT_RESTARTS = 2


@dataclass(frozen=True, slots=True)
class Partition:
    name: str
    where: str | None
    expected_rows: int | None


@dataclass(frozen=True, slots=True)
class PartitionResult:
    name: str
    rows: int
    expected_rows: int | None
    files: int
    seconds: float
    skipped: bool

    @property
    def rows_per_second(self) -> float:
        return self.rows / self.seconds if self.seconds > 0 else 0.0


@dataclass(frozen=True, slots=True)
class ExtractionReport:
    dataset: str
    corte: str
    partitions: tuple[PartitionResult, ...]
    seconds: float

    @property
    def rows(self) -> int:
        return sum(p.rows for p in self.partitions)

    @property
    def expected_rows(self) -> int | None:
        expected = [p.expected_rows for p in self.partitions]
        return None if any(e is None for e in expected) else sum(e for e in expected if e)


def dataset_dir(data_dir: Path, corte: str, spec: DatasetSpec) -> Path:
    return data_dir / "bronze" / f"corte={corte}" / f"fuente={spec.key}"


def plan_partitions(client: SocrataClient, spec: DatasetSpec, corte: str) -> list[Partition]:
    """Divide el dataset en particiones independientes, con el conteo esperado de cada una."""
    if spec.explicit_partitions:
        return _plan_explicit(client, spec)
    if spec.period_partition_column is not None:
        return _plan_by_period(client, spec, spec.period_partition_column)
    if spec.year_partition_column is None:
        return [Partition(SINGLE_PARTITION, spec.row_filter, None)]
    return _plan_by_year(client, spec, spec.year_partition_column, corte)


def _and(*conditions: str | None) -> str | None:
    """Une condiciones SoQL con AND, ignorando las vacías."""
    present = [c for c in conditions if c]
    if not present:
        return None
    return present[0] if len(present) == 1 else " AND ".join(f"({c})" for c in present)


def _count(client: SocrataClient, spec: DatasetSpec, where: str | None = None) -> int:
    params = {"$select": "count(*) AS filas"}
    if condition := _and(where, spec.row_filter):
        params["$where"] = condition
    return int(client.query(spec.socrata_id, params)[0]["filas"])


def _plan_by_period(client: SocrataClient, spec: DatasetSpec, column: str) -> list[Partition]:
    """Una partición por cada valor de ``column`` (``AAAAMMDD``) desde ``spec.min_period``.

    Los valores de CUIPO son acumulados del año hasta ese periodo: se extraen todos y la
    capa silver elige uno, nunca los suma."""
    since = f"{column} >= '{spec.min_period}'" if spec.min_period else None
    params = {
        "$select": f"{column} AS periodo, count(*) AS filas",
        "$group": column,
        "$order": column,
    }
    if condition := _and(since, spec.row_filter):
        params["$where"] = condition
    partitions = []
    for row in client.query(spec.socrata_id, params):
        periodo = row.get("periodo")
        if periodo is None:
            continue
        partitions.append(
            Partition(
                str(periodo),
                _and(f"{column} = '{periodo}'", spec.row_filter),
                int(row["filas"]),
            )
        )
    return partitions


def _plan_explicit(client: SocrataClient, spec: DatasetSpec) -> list[Partition]:
    with ThreadPoolExecutor(max_workers=len(spec.explicit_partitions)) as pool:
        counts = list(pool.map(lambda p: _count(client, spec, p[1]), spec.explicit_partitions))
    total = _count(client, spec)
    if sum(counts) != total:
        raise SocrataError(
            f"{spec.socrata_id}: las particiones cubren {sum(counts)} filas de {total}; "
            "revisar las condiciones de partición del catálogo"
        )
    return [
        Partition(name, _and(where, spec.row_filter), expected)
        for (name, where), expected in zip(spec.explicit_partitions, counts, strict=True)
    ]


def _plan_by_year(
    client: SocrataClient, spec: DatasetSpec, column: str, corte: str
) -> list[Partition]:
    params = {
        "$select": f"date_extract_y({column}) AS anio, count(*) AS filas",
        "$group": "anio",
        "$order": "anio",
    }
    if spec.row_filter:
        params["$where"] = spec.row_filter
    counts = client.query(spec.socrata_id, params)
    min_year = spec.min_year
    max_year = int(corte[:4]) + 1
    partitions = []
    out_of_range = 0
    for row in counts:
        expected = int(row["filas"])
        if row.get("anio") is None:
            partitions.append(
                Partition(NO_DATE_PARTITION, _and(f"{column} IS NULL", spec.row_filter), expected)
            )
            continue
        year = int(row["anio"])
        if min_year is not None and not min_year <= year <= max_year:
            out_of_range += expected
            continue
        partitions.append(
            Partition(
                str(year), _and(_year_range(column, year, year + 1), spec.row_filter), expected
            )
        )
    if out_of_range:
        where = (
            f"{column} < '{min_year}-01-01T00:00:00' OR {column} >= '{max_year + 1}-01-01T00:00:00'"
        )
        partitions.append(
            Partition(OUT_OF_RANGE_PARTITION, _and(where, spec.row_filter), out_of_range)
        )
    return partitions


def _year_range(column: str, start: int, end: int) -> str:
    return f"{column} >= '{start}-01-01T00:00:00' AND {column} < '{end}-01-01T00:00:00'"


def extract_dataset(
    client: SocrataClient,
    spec: DatasetSpec,
    *,
    data_dir: Path,
    corte: str,
    max_workers: int,
) -> ExtractionReport:
    """Extrae una sola fuente. Ver ``extract_datasets``."""
    return extract_datasets(
        client, [spec], data_dir=data_dir, corte=corte, max_workers=max_workers
    )[0]


def extract_datasets(
    client: SocrataClient,
    specs: Sequence[DatasetSpec],
    *,
    data_dir: Path,
    corte: str,
    max_workers: int,
) -> list[ExtractionReport]:
    """Extrae varias fuentes a la vez, con un solo grupo de hilos para todas sus particiones.

    Devuelve un reporte por fuente, en el orden de ``specs``. Si una partición falla, no se
    empiezan particiones nuevas, se espera a las que ya estaban en curso y se propaga el error:
    las que terminaron quedan en disco y la siguiente ejecución las reutiliza.
    """
    start = time.perf_counter()
    jobs: list[tuple[int, Partition, Path]] = []
    pending: list[int] = []
    # Los conteos por partición son consultas lentas (hasta minutos): se piden a la vez.
    with ThreadPoolExecutor(max_workers=max(len(specs), 1), thread_name_prefix="plan") as pool:
        plans = list(pool.map(lambda spec: plan_partitions(client, spec, corte), specs))
    for index, (spec, partitions) in enumerate(zip(specs, plans, strict=True)):
        target = dataset_dir(data_dir, corte, spec)
        log.info("bronze.inicio", fuente=spec.key, corte=corte, particiones=len(partitions))
        _remove_stale_partitions(target, {p.name for p in partitions}, spec)
        jobs.extend((index, p, target / f"particion={p.name}") for p in partitions)
        pending.append(len(partitions))

    # Las particiones grandes primero, sin importar la fuente: el tiempo total queda limitado
    # por la más lenta, así que conviene que empiece cuanto antes.
    jobs.sort(key=lambda job: job[1].expected_rows or 0, reverse=True)
    results: list[list[PartitionResult]] = [[] for _ in specs]
    reports: dict[int, ExtractionReport] = {
        index: _report(spec, corte, [], start)
        for index, spec in enumerate(specs)
        if pending[index] == 0
    }
    with ThreadPoolExecutor(max_workers=max_workers, thread_name_prefix="bronze") as pool:
        futures: dict[Future[PartitionResult], int] = {
            pool.submit(_extract_partition, client, specs[index], p, path, corte): index
            for index, p, path in jobs
        }
        try:
            for future in as_completed(futures):
                index = futures[future]
                results[index].append(future.result())
                if len(results[index]) == pending[index]:
                    reports[index] = _report(specs[index], corte, results[index], start)
        except BaseException:
            pool.shutdown(wait=True, cancel_futures=True)
            raise
    return [reports[index] for index in range(len(specs))]


def _report(
    spec: DatasetSpec, corte: str, results: list[PartitionResult], start: float
) -> ExtractionReport:
    """Reporte de una fuente cuando termina su última partición. Los segundos se cuentan desde
    el inicio de la ejecución, porque las fuentes comparten los hilos."""
    report = ExtractionReport(
        dataset=spec.key,
        corte=corte,
        partitions=tuple(sorted(results, key=lambda r: r.name)),
        seconds=time.perf_counter() - start,
    )
    log.info(
        "bronze.fin",
        fuente=spec.key,
        corte=corte,
        filas=report.rows,
        filas_esperadas=report.expected_rows,
        segundos=round(report.seconds, 1),
    )
    return report


def _extract_partition(
    client: SocrataClient, spec: DatasetSpec, partition: Partition, path: Path, corte: str
) -> PartitionResult:
    marker = path / SUCCESS_MARKER
    if marker.exists():
        done = json.loads(marker.read_text(encoding="utf-8"))
        if done.pop("esquema", None) != spec.schema_fingerprint:
            log.info("bronze.particion_con_otro_esquema", fuente=spec.key, particion=partition.name)
        elif done["expected_rows"] != partition.expected_rows:
            # El origen cambió desde que se extrajo (por ejemplo, una recarga que lo dejó a
            # medias y luego se completó): reutilizarla mezclaría dos versiones del dataset.
            log.info(
                "bronze.particion_con_otro_conteo",
                fuente=spec.key,
                particion=partition.name,
                filas_en_cache=done["expected_rows"],
                filas_esperadas=partition.expected_rows,
            )
        else:
            log.info("bronze.particion_en_cache", fuente=spec.key, particion=partition.name)
            return PartitionResult(**{**done, "skipped": True})

    for restart in range(MAX_REPLACEMENT_RESTARTS + 1):
        if path.exists():  # quedó a medias en una ejecución o intento anterior
            shutil.rmtree(path)
        path.mkdir(parents=True)
        start = time.perf_counter()
        try:
            rows, files = _write_pages(client, spec, partition, path, corte)
            break
        except DatasetReplacedError:
            if restart == MAX_REPLACEMENT_RESTARTS:
                raise
            log.warning(
                "bronze.origen_reemplazado",
                fuente=spec.key,
                particion=partition.name,
                reinicio=restart + 1,
            )

    result = PartitionResult(
        name=partition.name,
        rows=rows,
        expected_rows=partition.expected_rows,
        files=files,
        seconds=time.perf_counter() - start,
        skipped=False,
    )
    payload = {**asdict(result), "esquema": spec.schema_fingerprint}
    marker.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    log.info(
        "bronze.particion_lista",
        fuente=spec.key,
        particion=partition.name,
        filas=rows,
        filas_esperadas=partition.expected_rows,
        segundos=round(result.seconds, 1),
        filas_por_segundo=round(result.rows_per_second),
    )
    return result


def _remove_stale_partitions(target: Path, planned: set[str], spec: DatasetSpec) -> None:
    if not target.exists():
        return
    for path in target.glob("particion=*"):
        name = path.name.removeprefix("particion=")
        if name not in planned:
            log.info("bronze.particion_obsoleta", fuente=spec.key, particion=name)
            shutil.rmtree(path)


def extracted_rows(data_dir: Path, corte: str, spec: DatasetSpec) -> int:
    """Filas extraídas de una fuente en el corte, según los ``_SUCCESS.json`` de sus particiones.

    Una fuente sin extraer cuenta 0 filas."""
    markers = dataset_dir(data_dir, corte, spec).glob(f"particion=*/{SUCCESS_MARKER}")
    return sum(int(json.loads(m.read_text(encoding="utf-8"))["rows"]) for m in markers)


def _write_pages(
    client: SocrataClient, spec: DatasetSpec, partition: Partition, path: Path, corte: str
) -> tuple[int, int]:
    extracted_at = datetime.now(tz=UTC).isoformat()
    schema = _bronze_schema(spec)
    rows = files = 0
    for page in client.iter_pages(spec.socrata_id, spec.columns, where=partition.where):
        table = _to_table(page, spec, schema, corte=corte, extracted_at=extracted_at)
        pq.write_table(table, path / f"part-{files:05d}.parquet", compression="zstd")
        rows += len(page)
        files += 1
        log.debug("bronze.pagina", fuente=spec.key, particion=partition.name, filas=rows)
    return rows, files


def _bronze_schema(spec: DatasetSpec) -> pa.Schema:
    """En bronze todo se guarda como texto, tal como llega. Los tipos se asignan en silver."""
    fields = [pa.field("_socrata_id", pa.string(), nullable=False)]
    fields += [pa.field(column, pa.string()) for column in spec.columns]
    fields += [pa.field("_corte", pa.string()), pa.field("_extraido_en", pa.string())]
    return pa.schema(fields)


def _to_table(
    page: list[Row], spec: DatasetSpec, schema: pa.Schema, *, corte: str, extracted_at: str
) -> pa.Table:
    columns: dict[str, list[str | None]] = {
        "_socrata_id": [str(row[":id"]) for row in page],
    }
    for column in spec.columns:
        columns[column] = [_as_text(row.get(column)) for row in page]
    columns["_corte"] = [corte] * len(page)
    columns["_extraido_en"] = [extracted_at] * len(page)
    return pa.table(columns, schema=schema)


def _as_text(value: object) -> str | None:
    if value is None:
        return None
    if isinstance(value, str):
        return value
    return json.dumps(value, ensure_ascii=False)  # campos anidados (por ejemplo, URLs)
