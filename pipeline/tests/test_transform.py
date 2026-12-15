"""Prueba de integración: dbt construye silver y gold sobre un bronze mínimo de ejemplo."""

import csv
from datetime import date
from pathlib import Path

import duckdb
import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from ekou_pipeline.catalog import CATALOG
from ekou_pipeline.config import Settings
from ekou_pipeline.transform import TRANSFORM_DIR, run_transform

CORTE = "2026-11"

FILAS: dict[str, list[dict[str, str]]] = {
    "divipola": [
        {"cod_dpto": "05", "dpto": "ANTIOQUIA", "cod_mpio": "05001", "nom_mpio": "MEDELLÍN"},
        {"cod_dpto": "05", "dpto": "ANTIOQUIA", "cod_mpio": "05576", "nom_mpio": "PUEBLORRICO"},
        {
            "cod_dpto": "76",
            "dpto": "VALLE DEL CAUCA",
            "cod_mpio": "76001",
            "nom_mpio": "SANTIAGO DE CALI",
        },
        {"cod_dpto": "73", "dpto": "TOLIMA", "cod_mpio": "73268", "nom_mpio": "ESPINAL"},
        # Arauca queda con un solo municipio en esta fixture, como Bogotá D.C. en DIVIPOLA.
        {"cod_dpto": "81", "dpto": "ARAUCA", "cod_mpio": "81001", "nom_mpio": "ARAUCA"},
        # Bogotá: único municipio de su departamento, con el mismo nombre.
        {"cod_dpto": "11", "dpto": "BOGOTÁ, D.C.", "cod_mpio": "11001", "nom_mpio": "BOGOTÁ, D.C."},
    ],
    "cuipo_gastos": [
        {
            "codigo_entidad": "210005001",
            "ambito_codigo": "A439",
            "periodo": "20251231",
            "cuenta": "2.1",
            "cod_vigencia_del_gasto": "1",
            "compromisos": "100.0",
            "obligaciones": "80.0",
            "pagos": "70.0",
        },
        {
            "codigo_entidad": "210005001",
            "ambito_codigo": "A439",
            "periodo": "20251231",
            "cuenta": "2.3",
            "cod_vigencia_del_gasto": "1",
            "compromisos": "300.0",
            "obligaciones": "250.0",
            "pagos": "200.0",
        },
        {
            "codigo_entidad": "210005001",
            "ambito_codigo": "A439",
            "periodo": "20250930",
            "cuenta": "2.1",
            "cod_vigencia_del_gasto": "1",
            "compromisos": "50.0",
            "obligaciones": "40.0",
            "pagos": "35.0",
        },
        {
            "codigo_entidad": "210005001",
            "ambito_codigo": "A439",
            "periodo": "20250930",
            "cuenta": "2.3",
            "cod_vigencia_del_gasto": "1",
            "compromisos": "150.0",
            "obligaciones": "125.0",
            "pagos": "100.0",
        },
        {
            "codigo_entidad": "210005000",
            "ambito_codigo": "A438",
            "periodo": "20251231",
            "cuenta": "2.1",
            "cod_vigencia_del_gasto": "1",
            "compromisos": "100.0",
            "obligaciones": "80.0",
            "pagos": "70.0",
        },
        {
            "codigo_entidad": "210005000",
            "ambito_codigo": "A438",
            "periodo": "20251231",
            "cuenta": "2.3",
            "cod_vigencia_del_gasto": "1",
            "compromisos": "300.0",
            "obligaciones": "250.0",
            "pagos": "200.0",
        },
        {
            "codigo_entidad": "210005000",
            "ambito_codigo": "A438",
            "periodo": "20250930",
            "cuenta": "2.1",
            "cod_vigencia_del_gasto": "1",
            "compromisos": "50.0",
            "obligaciones": "40.0",
            "pagos": "35.0",
        },
        {
            "codigo_entidad": "210005000",
            "ambito_codigo": "A438",
            "periodo": "20250930",
            "cuenta": "2.3",
            "cod_vigencia_del_gasto": "1",
            "compromisos": "150.0",
            "obligaciones": "125.0",
            "pagos": "100.0",
        },
        {
            "codigo_entidad": "210005001",
            "ambito_codigo": "A439",
            "periodo": "20251231",
            "cuenta": "2.3",
            "cod_vigencia_del_gasto": "2",
            "compromisos": "40",
            "obligaciones": "30",
            "pagos": "30",
        },
    ],
    "cuipo_ingresos": [
        {
            "codigo_entidad": "210005001",
            "ambito_codigo": "A439",
            "periodo": "20251231",
            "cuenta": "1",
            "total_recaudo": "900",
        },
        {
            "codigo_entidad": "210005001",
            "ambito_codigo": "A439",
            "periodo": "20250930",
            "cuenta": "1",
            "total_recaudo": "450",
        },
    ],
    "secop_contratos": [
        {  # obra de la gobernación que se ejecuta en otro municipio
            "id_contrato": "CO1.PCCNTR.1",
            "proceso_de_compra": "CO1.BDOS.1",
            "nombre_entidad": "DEPARTAMENTO DE ANTIOQUIA",
            "nit_entidad": "890900286",
            "departamento": "Antioquia",
            "ciudad": "Medellín",
            "tipo_de_contrato": "Obra",
            "modalidad_de_contratacion": "Licitación pública Obra Publica",
            "estado_contrato": "En ejecución",
            "fecha_de_firma": "2025-03-01T00:00:00.000",
            "fecha_de_inicio_del_contrato": "2025-03-10T00:00:00.000",
            "fecha_de_fin_del_contrato": "2025-12-31T00:00:00.000",
            "tipodocproveedor": "NIT",
            "documento_proveedor": "900123456",
            "proveedor_adjudicado": "CONSTRUCTORA S.A.S.",
            "valor_del_contrato": "150000000",
            "urlproceso": '{"url": "https://community.secop.gov.co/x"}',
            "ultima_actualizacion": "2025-06-01T00:00:00.000",
        },
        {  # persona natural, contratada por la alcaldía de Cali (alias del nombre)
            "id_contrato": "CO1.PCCNTR.2",
            "proceso_de_compra": "CO1.BDOS.2",
            "nombre_entidad": "ALCALDIA DE SANTIAGO DE CALI",
            "nit_entidad": "890399011",
            "departamento": "Valle del Cauca",
            "ciudad": "Cali",
            "tipo_de_contrato": "Prestación de servicios",
            "modalidad_de_contratacion": "Contratación directa",
            "estado_contrato": "terminado",
            "fecha_de_firma": "2025-02-01T00:00:00.000",
            "tipodocproveedor": "Cédula de Ciudadanía",
            "documento_proveedor": "1023456789",
            "proveedor_adjudicado": "JUAN PEREZ",
            "valor_del_contrato": "6453840000000000",
        },
        {  # su proceso declara una duración imposible, tomada del corte real
            "id_contrato": "CO1.PCCNTR.3",
            "proceso_de_compra": "CO1.BDOS.3",
            "nombre_entidad": "MUNICIPIO DE MEDELLIN",
            "nit_entidad": "890905211",
            "departamento": "Antioquia",
            "ciudad": "Medellín",
            "tipo_de_contrato": "Suministro",
            "modalidad_de_contratacion": "Selección abreviada de menor cuantía",
            "estado_contrato": "En ejecución",
            "fecha_de_firma": "2025-04-01T00:00:00.000",
            "fecha_de_inicio_del_contrato": "2025-04-02T00:00:00.000",
            "tipodocproveedor": "NIT",
            "documento_proveedor": "900654321",
            "proveedor_adjudicado": "SUMINISTROS S.A.S.",
            "valor_del_contrato": "20000000",
        },
        {  # $39.251 billones, respaldados por un proceso con el mismo error de origen
            "id_contrato": "CO1.PCCNTR.4",
            "proceso_de_compra": "CO1.BDOS.4",
            "nombre_entidad": "MUNICIPIO DE MEDELLIN",
            "nit_entidad": "890905211",
            "departamento": "Antioquia",
            "ciudad": "Medellín",
            "tipo_de_contrato": "Otro",
            "modalidad_de_contratacion": "Contratación directa",
            "estado_contrato": "En ejecución",
            "fecha_de_firma": "2021-06-01T00:00:00.000",
            "tipodocproveedor": "NIT",
            "documento_proveedor": "900777888",
            "proveedor_adjudicado": "OPERADOR S.A.S.",
            "valor_del_contrato": "39251534400000000",
        },
        {  # sede sin ciudad: la misma gobernación declara Medellín en CO1.PCCNTR.1
            "id_contrato": "CO1.PCCNTR.5",
            "proceso_de_compra": "CO1.BDOS.5",
            "nombre_entidad": "DEPARTAMENTO DE ANTIOQUIA",
            "nit_entidad": "890900286",
            "departamento": "Antioquia",
            "ciudad": "No Definido",
            "tipo_de_contrato": "Suministro",
            "modalidad_de_contratacion": "Contratación directa",
            "estado_contrato": "En ejecución",
            "fecha_de_firma": "2025-07-01T00:00:00.000",
            "tipodocproveedor": "NIT",
            "documento_proveedor": "900654321",
            "proveedor_adjudicado": "SUMINISTROS S.A.S.",
            "valor_del_contrato": "1000000",
        },
        {  # sede sin ciudad en un departamento con un solo municipio
            "id_contrato": "CO1.PCCNTR.6",
            "proceso_de_compra": "CO1.BDOS.6",
            "nombre_entidad": "INSTITUTO DE ARAUCA",
            "nit_entidad": "800100200",
            "departamento": "Arauca",
            "ciudad": "No Definido",
            "tipo_de_contrato": "Suministro",
            "modalidad_de_contratacion": "Contratación directa",
            "estado_contrato": "En ejecución",
            "fecha_de_firma": "2025-07-01T00:00:00.000",
            "tipodocproveedor": "NIT",
            "documento_proveedor": "900654321",
            "proveedor_adjudicado": "SUMINISTROS S.A.S.",
            "valor_del_contrato": "1000000",
        },
        {  # la misma entidad declara dos ciudades: no se sabe cuál es la sede
            "id_contrato": "CO1.PCCNTR.7",
            "proceso_de_compra": "CO1.BDOS.7",
            "nombre_entidad": "INSTITUTO REGIONAL",
            "nit_entidad": "800300400",
            "departamento": "Antioquia",
            "ciudad": "Medellín",
            "tipo_de_contrato": "Suministro",
            "modalidad_de_contratacion": "Contratación directa",
            "estado_contrato": "En ejecución",
            "fecha_de_firma": "2025-07-01T00:00:00.000",
            "tipodocproveedor": "NIT",
            "documento_proveedor": "900654321",
            "proveedor_adjudicado": "SUMINISTROS S.A.S.",
            "valor_del_contrato": "1000000",
        },
        {  # segunda ciudad de la misma entidad
            "id_contrato": "CO1.PCCNTR.8",
            "proceso_de_compra": "CO1.BDOS.8",
            "nombre_entidad": "INSTITUTO REGIONAL",
            "nit_entidad": "800300400",
            "departamento": "Antioquia",
            "ciudad": "Pueblorrico",
            "tipo_de_contrato": "Suministro",
            "modalidad_de_contratacion": "Contratación directa",
            "estado_contrato": "En ejecución",
            "fecha_de_firma": "2025-07-01T00:00:00.000",
            "tipodocproveedor": "NIT",
            "documento_proveedor": "900654321",
            "proveedor_adjudicado": "SUMINISTROS S.A.S.",
            "valor_del_contrato": "1000000",
        },
        {  # sede sin ciudad y entidad con dos ciudades: queda sin vincular
            "id_contrato": "CO1.PCCNTR.9",
            "proceso_de_compra": "CO1.BDOS.9",
            "nombre_entidad": "INSTITUTO REGIONAL",
            "nit_entidad": "800300400",
            "departamento": "Antioquia",
            "ciudad": "No Definido",
            "tipo_de_contrato": "Suministro",
            "modalidad_de_contratacion": "Contratación directa",
            "estado_contrato": "En ejecución",
            "fecha_de_firma": "2025-07-01T00:00:00.000",
            "tipodocproveedor": "NIT",
            "documento_proveedor": "900654321",
            "proveedor_adjudicado": "SUMINISTROS S.A.S.",
            "valor_del_contrato": "1000000",
        },
        {  # sede sin ciudad: la entidad solo declara su ciudad en SECOP I
            "id_contrato": "CO1.PCCNTR.10",
            "proceso_de_compra": "CO1.BDOS.10",
            "nombre_entidad": "HOSPITAL DEL NORTE",
            "nit_entidad": "800500600",
            "departamento": "Antioquia",
            "ciudad": "No Definido",
            "tipo_de_contrato": "Suministro",
            "modalidad_de_contratacion": "Contratación directa",
            "estado_contrato": "En ejecución",
            "fecha_de_firma": "2025-07-01T00:00:00.000",
            "tipodocproveedor": "NIT",
            "documento_proveedor": "900654321",
            "proveedor_adjudicado": "SUMINISTROS S.A.S.",
            "valor_del_contrato": "1000000",
        },
    ],
    "secop_procesos": [
        {
            "id_del_portafolio": "CO1.BDOS.1",
            "valor_total_adjudicacion": "100000000",
            "precio_base": "110000000",
            "duracion": "6",
            "unidad_de_duracion": "Mes(es)",
        },
        {
            "id_del_portafolio": "CO1.BDOS.2",
            "valor_total_adjudicacion": "0",
            "precio_base": "64538400",
        },
        {
            "id_del_portafolio": "CO1.BDOS.3",
            "valor_total_adjudicacion": "20000000",
            "duracion": "915430000",
            "unidad_de_duracion": "Dia(s)",
        },
        {
            "id_del_portafolio": "CO1.BDOS.4",
            "precio_base": "39251534400000000",
        },
    ],
    "secop_ubicaciones": [
        {"id_contrato": "CO1.PCCNTR.1", "ubicacion": "COLOMBIA»Antioquia»Pueblorrico"},
        {"id_contrato": "CO1.PCCNTR.5", "ubicacion": "COLOMBIA»Antioquia»Medellín"},
    ],
    "secop_i": [
        {
            "uid": "25-12-1",
            "nombre_entidad": "MUNICIPIO DE MEDELLIN",
            "departamento_entidad": "Antioquia",
            "municipio_entidad": "Medellín",
            "municipios_ejecucion": "Medellín",
            "tipo_de_contrato": "Obra",
            "fecha_de_firma_del_contrato": "2025-05-01T00:00:00.000",
            "tipo_identifi_del_contratista": "Cédula de Ciudadanía",
            "identificacion_del_contratista": "1023456789",
            "cuantia_contrato": "10000000",
            "valor_contrato_con_adiciones": "10000000",
            "ultima_actualizacion": "2025-06-01T00:00:00.000",
        },
        {  # fecha de firma digitada mal en origen
            "uid": "99-12-1",
            "nombre_entidad": "MUNICIPIO DE MEDELLIN",
            "departamento_entidad": "Antioquia",
            "municipio_entidad": "Medellín",
            "municipios_ejecucion": "Medellín",
            "tipo_de_contrato": "Obra",
            "fecha_de_firma_del_contrato": "2099-05-01T00:00:00.000",
            "tipo_identifi_del_contratista": "NIT",
            "identificacion_del_contratista": "900111222",
            "cuantia_contrato": "5000000",
            "valor_contrato_con_adiciones": "5000000",
        },
        {  # municipio que se llama igual que su departamento, declarado por su alcaldía
            "uid": "25-81-1",
            "nombre_entidad": "ARAUCA - ALCALDÍA MUNICIPIO DE ARAUCA",  # prefijo de SECOP I
            "departamento_entidad": "Arauca",
            "municipio_entidad": "Arauca",
            "municipios_ejecucion": "Arauca",
            "tipo_de_contrato": "Obra",
            "fecha_de_firma_del_contrato": "2025-03-01T00:00:00.000",
            "tipo_identifi_del_contratista": "NIT",
            "identificacion_del_contratista": "900333444",
            "cuantia_contrato": "30000000",
            "valor_contrato_con_adiciones": "30000000",
        },
        {  # la gobernación con "Arauca»Arauca" puede significar todo el departamento
            "uid": "25-81-2",
            "nombre_entidad": "DEPARTAMENTO DE ARAUCA",
            "departamento_entidad": "Arauca",
            "municipio_entidad": "Arauca",
            "municipios_ejecucion": "Arauca",
            "tipo_de_contrato": "Obra",
            "fecha_de_firma_del_contrato": "2025-03-01T00:00:00.000",
            "tipo_identifi_del_contratista": "NIT",
            "identificacion_del_contratista": "900333555",
            "cuantia_contrato": "40000000",
            "valor_contrato_con_adiciones": "40000000",
        },
        {  # Bogotá, declarado por su alcaldía: queda en el municipio 11001
            "uid": "25-11-1",
            "nombre_entidad": "ALCALDÍA MAYOR DE BOGOTÁ",
            "departamento_entidad": "Bogotá D.C.",
            "municipio_entidad": "Bogotá D.C.",
            "municipios_ejecucion": "Bogotá D.C.",
            "tipo_de_contrato": "Obra",
            "fecha_de_firma_del_contrato": "2025-04-01T00:00:00.000",
            "tipo_identifi_del_contratista": "NIT",
            "identificacion_del_contratista": "900333666",
            "cuantia_contrato": "10000000",
            "valor_contrato_con_adiciones": "10000000",
        },
        {  # otra entidad con "Bogotá»Bogotá": registrada solo como Bogotá, D.C. (departamento 11)
            "uid": "25-11-2",
            "nombre_entidad": "INSTITUTO DE DESARROLLO URBANO",
            "departamento_entidad": "Bogotá D.C.",
            "municipio_entidad": "Bogotá D.C.",
            "municipios_ejecucion": "Bogotá D.C.",
            "tipo_de_contrato": "Obra",
            "fecha_de_firma_del_contrato": "2025-04-01T00:00:00.000",
            "tipo_identifi_del_contratista": "NIT",
            "identificacion_del_contratista": "900333777",
            "cuantia_contrato": "20000000",
            "valor_contrato_con_adiciones": "20000000",
        },
        {
            "uid": "25-12-1",
            "nombre_entidad": "MUNICIPIO DE MEDELLIN",  # repetido en origen
            "fecha_de_firma_del_contrato": "2025-05-01T00:00:00.000",
        },
        {  # año de firma mal digitado: el uid y el cargue dicen 2021
            "uid": "21-12-9",
            "nombre_entidad": "MUNICIPIO DE MEDELLIN",
            "departamento_entidad": "Antioquia",
            "municipio_entidad": "Medellín",
            "municipios_ejecucion": "Pueblorrico",
            "tipo_de_contrato": "Obra",
            "fecha_de_cargue_en_el_secop": "2021-02-25T00:00:00.000",
            "fecha_de_firma_del_contrato": "2096-01-25T00:00:00.000",
            "tipo_identifi_del_contratista": "NIT",
            "identificacion_del_contratista": "900111333",
            "cuantia_contrato": "7000000",
            "valor_contrato_con_adiciones": "7000000",
        },
        {  # firma futura que el uid no explica: con su año queda a años del cargue
            "uid": "20-12-9",
            "nombre_entidad": "MUNICIPIO DE MEDELLIN",
            "departamento_entidad": "Antioquia",
            "municipio_entidad": "Medellín",
            "municipios_ejecucion": "Pueblorrico",
            "tipo_de_contrato": "Obra",
            "fecha_de_cargue_en_el_secop": "2018-01-10T00:00:00.000",
            "fecha_de_firma_del_contrato": "2099-09-24T00:00:00.000",
            "tipo_identifi_del_contratista": "NIT",
            "identificacion_del_contratista": "900111444",
            "cuantia_contrato": "8000000",
            "valor_contrato_con_adiciones": "8000000",
        },
        {  # única sede declarada del hospital, que en SECOP II viene sin ciudad
            "uid": "25-12-7",
            "nombre_entidad": "HOSPITAL DEL NORTE",
            "nit_de_la_entidad": "800500600",
            "departamento_entidad": "Antioquia",
            "municipio_entidad": "Medellín",
            "tipo_de_contrato": "Suministro",
            "fecha_de_firma_del_contrato": "2025-03-01T00:00:00.000",
            "tipo_identifi_del_contratista": "NIT",
            "identificacion_del_contratista": "900111555",
            "cuantia_contrato": "2000000",
            "valor_contrato_con_adiciones": "2000000",
        },
        {  # SECOP I escribe "El Espinal"; DIVIPOLA, "Espinal"
            "uid": "25-73-1",
            "nombre_entidad": "TOLIMA - ALCALDÍA MUNICIPIO DE EL ESPINAL",
            "departamento_entidad": "Tolima",
            "municipio_entidad": "El Espinal",
            "municipios_ejecucion": "El Espinal",
            "tipo_de_contrato": "Obra",
            "fecha_de_firma_del_contrato": "2025-03-01T00:00:00.000",
            "tipo_identifi_del_contratista": "NIT",
            "identificacion_del_contratista": "900111666",
            "cuantia_contrato": "9000000",
            "valor_contrato_con_adiciones": "9000000",
        },
    ],
}


def _divipola_de_los_alias() -> list[dict[str, str]]:
    """Los seeds verifican que cada alias apunte a un código de DIVIPOLA existente."""
    seeds = TRANSFORM_DIR / "seeds"
    rows = []
    with (seeds / "alias_municipios.csv").open(encoding="utf-8") as f:
        for alias in csv.DictReader(f):
            rows.append(
                {
                    "cod_dpto": alias["cod_dpto"],
                    "dpto": f"D{alias['cod_dpto']}",
                    "cod_mpio": alias["cod_mpio"],
                    "nom_mpio": alias["nota"],
                }
            )
    with (seeds / "alias_departamentos.csv").open(encoding="utf-8") as f:
        for alias in csv.DictReader(f):
            rows.append(
                {
                    "cod_dpto": alias["cod_dpto"],
                    "dpto": f"D{alias['cod_dpto']}",
                    "cod_mpio": f"{alias['cod_dpto']}999",
                    "nom_mpio": "OTRO",
                }
            )
    return rows


def _write_bronze(data_dir: Path) -> None:
    existentes = {r["cod_mpio"] for r in FILAS["divipola"]}
    extra = {r["cod_mpio"]: r for r in _divipola_de_los_alias() if r["cod_mpio"] not in existentes}
    with (TRANSFORM_DIR / "seeds" / "cuipo_entidades_manual.csv").open(encoding="utf-8") as f:
        for fila in csv.DictReader(f):
            if fila["cod_mpio"] not in existentes:
                extra.setdefault(
                    fila["cod_mpio"],
                    {
                        "cod_dpto": fila["cod_mpio"][:2],
                        "dpto": f"D{fila['cod_mpio'][:2]}",
                        "cod_mpio": fila["cod_mpio"],
                        "nom_mpio": fila["nombre"],
                    },
                )
    divipola = [
        {"tipo_municipio": "Municipio", **r} for r in FILAS["divipola"] + list(extra.values())
    ]
    filas = {**FILAS, "divipola": divipola}
    for key, rows in filas.items():
        spec = CATALOG[key]
        columns: dict[str, list[str | None]] = {
            "_socrata_id": [f"row-{i}" for i in range(len(rows))]
        }
        for column in spec.columns:
            columns[column] = [row.get(column) for row in rows]
        columns["_corte"] = [CORTE] * len(rows)
        columns["_extraido_en"] = ["2026-11-07T00:00:00+00:00"] * len(rows)
        path = data_dir / "bronze" / f"corte={CORTE}" / f"fuente={key}" / "particion=todo"
        path.mkdir(parents=True)
        table = pa.table(columns, schema=pa.schema([(c, pa.string()) for c in columns]))
        pq.write_table(table, path / "part-00000.parquet")


@pytest.fixture(scope="module")
def warehouse(tmp_path_factory: pytest.TempPathFactory) -> duckdb.DuckDBPyConnection:
    data_dir = tmp_path_factory.mktemp("datos")
    _write_bronze(data_dir)
    with pytest.MonkeyPatch.context() as mp:
        mp.setenv("EKOU_PSEUDONYM_KEY", "k" * 32)
        # La fixture es diminuta: la cobertura nacional de CUIPO no aplica.
        mp.setenv("EKOU_CUIPO_MIN_MUNICIPIOS", "1")
        mp.setenv("EKOU_CUIPO_MIN_DEPARTAMENTOS", "1")
        assert run_transform(Settings(data_dir=data_dir), corte=CORTE)
    # dbt-duckdb deja su conexión abierta en este proceso: se abre con la misma configuración.
    return duckdb.connect(str(data_dir / "ekou.duckdb"))


def _contrato(conn: duckdb.DuckDBPyConnection, id_contrato: str) -> dict[str, object]:
    cursor = conn.execute("select * from contratos where id_contrato = ?", [id_contrato])
    names = [d[0] for d in cursor.description]
    row = cursor.fetchone()
    assert row is not None
    return dict(zip(names, row, strict=True))


def test_execution_place_is_not_the_entity_seat(warehouse: duckdb.DuckDBPyConnection) -> None:
    obra = _contrato(warehouse, "CO1.PCCNTR.1")
    assert obra["cod_mpio_sede"] == "05001"
    assert obra["cod_mpio_ejecucion"] == "05576"
    assert obra["confianza_ubicacion"] == "media_alta"
    assert obra["valor_inicial"] == 100_000_000
    assert obra["adicion_supera_50pct"] is False
    assert obra["estado_ejecucion"] == "vencido_sin_cierre"
    assert obra["url_proceso"] == "https://community.secop.gov.co/x"
    assert obra["contratista_id"] == "nit:900123456"


def test_natural_persons_are_pseudonymized(warehouse: duckdb.DuckDBPyConnection) -> None:
    persona = _contrato(warehouse, "CO1.PCCNTR.2")
    assert persona["tipo_persona_contratista"] == "natural"
    assert persona["nombre_contratista"] is None
    assert str(persona["contratista_id"]).startswith("k1_")
    # El mismo documento tiene el mismo seudónimo en SECOP I y SECOP II.
    assert _contrato(warehouse, "25-12-1")["contratista_id"] == persona["contratista_id"]


def test_magnitude_error_is_flagged_not_deleted(warehouse: duckdb.DuckDBPyConnection) -> None:
    persona = _contrato(warehouse, "CO1.PCCNTR.2")
    assert persona["alerta_valor"] == "error_magnitud"
    assert persona["valor_confiable"] is False
    assert persona["valor_corregido_propuesto"] == 64_538_400


def test_impossible_value_is_excluded_even_if_the_process_matches(
    warehouse: duckdb.DuckDBPyConnection,
) -> None:
    contrato = _contrato(warehouse, "CO1.PCCNTR.4")
    assert contrato["valor_inicial"] == contrato["valor_actual"]
    assert contrato["alerta_valor"] == "error_magnitud"
    assert contrato["valor_confiable"] is False


def test_original_end_date_from_declared_duration(warehouse: duckdb.DuckDBPyConnection) -> None:
    assert str(_contrato(warehouse, "CO1.PCCNTR.1")["fecha_fin_original"]) == "2025-09-10"


def test_impossible_duration_leaves_no_end_date(warehouse: duckdb.DuckDBPyConnection) -> None:
    # 915 M de días sacaban la fecha del rango de DuckDB y tumbaban todo el corte.
    assert _contrato(warehouse, "CO1.PCCNTR.3")["fecha_fin_original"] is None


def test_source_duplicates_are_removed(warehouse: duckdb.DuckDBPyConnection) -> None:
    sql = "select count(*) from contratos where id_contrato = '25-12-1'"
    row = warehouse.execute(sql).fetchone()
    assert row == (1,)


def test_future_signing_dates_stay_out_of_the_map(warehouse: duckdb.DuckDBPyConnection) -> None:
    # El contrato se conserva en silver y se cuenta en calidad, pero no llega al mapa.
    assert _contrato(warehouse, "99-12-1")["anio_firma"] == 2099
    anios = warehouse.execute("select distinct anio_firma from mapa_municipios").fetchall()
    assert (2099,) not in anios
    row = warehouse.execute(
        "select contratos_firma_futura from calidad_corte where fuente = 'secop_i'"
    ).fetchone()
    assert row == (3,)


def test_wrong_signing_year_is_proposed_from_the_uid_and_reaches_the_map(
    warehouse: duckdb.DuckDBPyConnection,
) -> None:
    contrato = _contrato(warehouse, "21-12-9")
    assert contrato["fecha_firma"] == date(2096, 1, 25)  # el dato de origen no se reemplaza
    assert contrato["fecha_firma_corregida_propuesta"] == date(2021, 1, 25)
    assert contrato["fecha_firma_efectiva"] == date(2021, 1, 25)
    assert contrato["anio_firma"] == 2021
    assert warehouse.execute(
        "select contratos from mapa_municipios where cod_mpio = '05576' and anio_firma = 2021"
    ).fetchone() == (1,)
    assert warehouse.execute(
        "select fechas_firma_con_correccion_propuesta from calidad_corte where fuente = 'secop_i'"
    ).fetchone() == (1,)


def test_future_date_far_from_the_upload_date_gets_no_proposal(
    warehouse: duckdb.DuckDBPyConnection,
) -> None:
    # Con el año del uid (2020) quedaría a más de dos años del cargue (2018): no se propone.
    contrato = _contrato(warehouse, "20-12-9")
    assert contrato["fecha_firma_corregida_propuesta"] is None
    assert contrato["fecha_firma_efectiva"] == date(2099, 9, 24)
    assert contrato["anio_firma"] == 2099


def test_empty_seat_city_is_completed_without_changing_the_location_confidence(
    warehouse: duckdb.DuckDBPyConnection,
) -> None:
    gobernacion = _contrato(warehouse, "CO1.PCCNTR.5")
    assert gobernacion["cod_mpio_sede_declarada"] is None
    assert gobernacion["cod_mpio_sede"] == "05001"
    assert gobernacion["fuente_sede"] == "misma_entidad_secop_ii"
    # Con la sede declarada, una gobernación que repite su sede tendría confianza baja.
    assert gobernacion["cod_mpio_ejecucion"] == "05001"
    assert gobernacion["confianza_ubicacion"] == "media_alta"

    unico = _contrato(warehouse, "CO1.PCCNTR.6")
    assert unico["cod_mpio_sede"] == "81001"
    assert unico["fuente_sede"] == "departamento_un_municipio"

    hospital = _contrato(warehouse, "CO1.PCCNTR.10")
    assert hospital["cod_mpio_sede"] == "05001"
    assert hospital["fuente_sede"] == "misma_entidad_secop_i"


def test_seat_is_not_inferred_when_the_entity_declares_two_cities(
    warehouse: duckdb.DuckDBPyConnection,
) -> None:
    contrato = _contrato(warehouse, "CO1.PCCNTR.9")
    assert contrato["cod_mpio_sede"] is None
    assert contrato["fuente_sede"] == "sin_vincular"
    row = warehouse.execute(
        "select pct_sede_sin_vincular, pct_sede_declarada_sin_vincular, pct_sede_inferida"
        " from calidad_corte where fuente = 'secop_ii'"
    ).fetchone()
    # 10 contratos: 4 sin ciudad declarada, 3 completados y 1 sin vincular.
    assert row == (0.1, 0.4, 0.3)


def test_seat_city_alias_links_the_seat_and_the_execution_place(
    warehouse: duckdb.DuckDBPyConnection,
) -> None:
    espinal = _contrato(warehouse, "25-73-1")
    assert espinal["cod_mpio_sede"] == "73268"
    assert espinal["fuente_sede"] == "declarada"
    assert espinal["cod_mpio_ejecucion"] == "73268"


def test_gold_excludes_outliers_and_low_confidence(warehouse: duckdb.DuckDBPyConnection) -> None:
    rows = warehouse.execute(
        "select cod_mpio, contratos, valor_contratado from mapa_municipios order by cod_mpio"
    ).fetchall()
    assert ("05576", 1, 150_000_000) in rows
    cali = [r for r in rows if r[0] == "76001"]
    assert cali == [("76001", 1, None)]  # el contrato existe, pero su valor no se suma


def test_homonym_municipality_is_located_when_its_own_mayoralty_declares_it(
    warehouse: duckdb.DuckDBPyConnection,
) -> None:
    alcaldia = _contrato(warehouse, "25-81-1")
    assert alcaldia["cod_mpio_ejecucion"] == "81001"
    # SECOP I solo trae el nombre del municipio: su confianza nunca pasa de media.
    assert alcaldia["confianza_ubicacion"] == "media"

    gobernacion = _contrato(warehouse, "25-81-2")
    assert gobernacion["cod_mpio_ejecucion"] is None
    assert gobernacion["fuente_ubicacion"] == "ubicacion_ambigua"


def test_map_has_one_row_per_municipality_with_null_when_nothing_is_located(
    warehouse: duckdb.DuckDBPyConnection,
) -> None:
    filas = {
        row[0]: row[1:]
        for row in warehouse.execute(
            "select cod_mpio, iso_3166_2, ventana_desde, ventana_hasta, contratos_ubicados "
            "from mapa_municipios_corte"
        ).fetchall()
    }
    total = warehouse.execute("select count(*) from stg_divipola").fetchone()
    assert total is not None and len(filas) == total[0]
    assert filas["81001"] == ("CO-ARA", 2021, 2026, 1)  # la alcaldía de Arauca, ya ubicada
    assert filas["05001"][3] == 4  # incluye CO1.PCCNTR.5, ubicado por su lugar de ejecución
    assert filas["13001"][3] is None  # sin contratos ubicados: null, nunca 0


def test_every_contract_in_the_window_falls_in_one_level(
    warehouse: duckdb.DuckDBPyConnection,
) -> None:
    niveles = dict(
        warehouse.execute(
            "select nivel, sum(contratos) from mapa_niveles_corte group by 1"
        ).fetchall()
    )
    ventana = warehouse.execute(
        "select count(*) from contratos where anio_firma between 2021 and 2026 "
        "and estado_ejecucion not in ('antes_de_firma', 'cancelado') "
        "and fecha_firma_efectiva <= date '2026-11-30'"
    ).fetchone()
    assert ventana is not None and sum(niveles.values()) == ventana[0]
    # La gobernación de Arauca ("Arauca»Arauca") queda en el departamento, no se pierde.
    assert warehouse.execute(
        "select sum(contratos) from mapa_niveles_corte"
        " where nivel = 'departamento' and cod_dpto = '81'"
    ).fetchone() == (1,)


def test_contract_detail_covers_the_contracts_of_the_municipal_map(
    warehouse: duckdb.DuckDBPyConnection,
) -> None:
    # TASK-12: every contract the map counts in a municipality in its window (the cut year and
    # the five previous ones) has a detail with its municipality.
    detalle = warehouse.execute(
        "select count(*) from contract_detail where municipality_code is not null"
    ).fetchone()
    mapa = warehouse.execute(
        "select sum(contratos) from mapa_municipios where anio_firma between 2021 and 2026"
    ).fetchone()
    assert detalle is not None and mapa is not None and detalle[0] == mapa[0] > 0
    fuera = warehouse.execute(
        "select count(*) from contract_detail where year(signed_on) < 2021"
    ).fetchone()
    assert fuera == (0,)


def test_contract_lists_count_what_the_map_counts_per_municipality_and_year(
    warehouse: duckdb.DuckDBPyConnection,
) -> None:
    # TASK-11: the list of a municipality in a year has exactly the contracts the map shows there.
    diferencias = warehouse.execute(
        "select count(*) from ("
        " select municipality_code as cod_mpio, signed_year as anio_firma, count(*) as contratos"
        " from contract_detail where municipality_code is not null group by all"
        " ) as l full join ("
        " select cod_mpio, anio_firma, contratos from mapa_municipios"
        " where anio_firma between 2021 and 2026 and contratos > 0"
        " ) as m using (cod_mpio, anio_firma)"
        " where l.contratos is distinct from m.contratos"
    ).fetchone()
    assert diferencias == (0,)


def test_contract_detail_covers_the_contracts_with_a_department_and_no_municipality(
    warehouse: duckdb.DuckDBPyConnection,
) -> None:
    # TASK-11: the contracts the map counts only in a department (no reliable municipality) also
    # have a detail, without municipality. Those without any place stay out.
    detalle = warehouse.execute("select count(*) from contract_detail").fetchone()
    mapa = warehouse.execute(
        "select sum(contratos) from mapa_niveles_corte where nivel in ('municipio', 'departamento')"
    ).fetchone()
    assert detalle is not None and mapa is not None and detalle[0] == mapa[0]
    gobernacion = warehouse.execute(
        "select municipality_code, municipality_name, department_code, department_name"
        " from contract_detail where id = '25-81-2'"
    ).fetchone()
    assert gobernacion == (None, None, "81", "ARAUCA")
    # Listing a department-only contract must not expand the signal population.
    assert warehouse.execute(
        "select count(*) from contract_detail where municipality_code is null"
        " and (participation is not null or value_signal is not null or term_signal is not null)"
    ).fetchone() == (0,)
    assert warehouse.execute(
        "select count(*) from contract_detail where department_code is null"
        " or (municipality_code is not null and left(municipality_code, 2) <> department_code)"
    ).fetchone() == (0,)


def test_department_lists_count_what_the_map_counts_per_department_and_year(
    warehouse: duckdb.DuckDBPyConnection,
) -> None:
    # TASK-11: the list of a department in a year has the contracts of its municipalities plus
    # those without municipality, as `contratosEnMunicipios` and `contratosSoloDepartamento`.
    diferencias = warehouse.execute(
        "select count(*) from ("
        " select department_code as cod_dpto, signed_year as anio_firma,"
        "  count(*) filter (where municipality_code is not null) as municipio,"
        "  count(*) filter (where municipality_code is null) as departamento"
        " from contract_detail group by all"
        " ) as l full join ("
        " select cod_dpto, anio_firma,"
        "  coalesce(sum(contratos) filter (where nivel = 'municipio'), 0) as municipio,"
        "  coalesce(sum(contratos) filter (where nivel = 'departamento'), 0) as departamento"
        " from mapa_niveles_corte where nivel <> 'sin_lugar' group by all"
        " ) as m using (cod_dpto, anio_firma)"
        " where l.municipio is distinct from m.municipio"
        " or l.departamento is distinct from m.departamento"
    ).fetchone()
    assert diferencias == (0,)


def test_bogota_summary_counts_its_list_with_the_contracts_only_in_its_department(
    warehouse: duckdb.DuckDBPyConnection,
) -> None:
    # TASK-11 (Jouler, 2026-12-06): the summary of 11001 counts what its list has, including the
    # contracts registered only as Bogotá, D.C. (department 11), and says how many those are.
    resumen = warehouse.execute(
        "select anio, contratos, contratos_solo_departamento from resumen_municipal"
        " where cod_mpio = '11001' order by anio"
    ).fetchall()
    lista = warehouse.execute(
        "select signed_year, count(*), count(*) filter (where municipality_code is null)"
        " from contract_detail where municipality_code = '11001'"
        " or (municipality_code is null and department_code = '11') group by 1 order by 1"
    ).fetchall()
    assert resumen == lista == [(2025, 2, 1)]
    # Other municipalities do not have it.
    assert warehouse.execute(
        "select count(*) from resumen_municipal"
        " where cod_mpio <> '11001' and contratos_solo_departamento is not null"
    ).fetchone() == (0,)


def test_contract_detail_never_identifies_a_natural_person(
    warehouse: duckdb.DuckDBPyConnection,
) -> None:
    kinds = dict(
        warehouse.execute(
            "select supplier_kind, count(*) filter (where supplier_name is not null "
            "or supplier_tax_id is not null) from contract_detail group by 1"
        ).fetchall()
    )
    assert kinds.get("natural_person") == 0  # there is at least one, and none is identified
    assert kinds.get("company", 0) > 0


def test_signal_cut(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from ekou_pipeline.contracts import contract_detail
    from ekou_pipeline.mapa import (
        departamentos_del_corte,
        municipios_del_corte,
        resumenes_del_corte,
    )
    from ekou_pipeline.signals import band

    assert [band(i) for i in (None, 0.79, 0.8, 1.25, 2)] == [
        None,
        "menos",
        "similar",
        "mas",
        "doble",
    ]
    contracts = FILAS["secop_contratos"].copy()
    processes = FILAS["secop_procesos"].copy()
    for i, (amount, days, providers) in enumerate(
        [
            ("144999999.99", 52, 2),
            ("145000000", 53, 1),
            ("150000000", 52, 1),
            ("150000000.01", 53, 0),
            ("160000000", 0, 2),
            ("160000000", 53, 1),
        ],
        start=101,
    ):
        ref = f"CO1.BDOS.{i}"
        contracts.append(
            {
                **contracts[0],
                "id_contrato": f"CO1.PCCNTR.{i}",
                "proceso_de_compra": ref,
                "valor_del_contrato": amount,
                "dias_adicionados": str(days),
                "fecha_de_fin_del_contrato": "2025-05-27" if days == 52 else "2025-05-28",
            }
        )
        processes.append(
            {
                **processes[0],
                "id_del_portafolio": ref,
                "id_del_proceso": str(i),
                "proveedores_unicos_con": str(providers),
                "duracion": "26",
                "unidad_de_duracion": "Días",
                "valor_total_adjudicacion": "0" if i == 105 else "100000000",
            }
        )
    contracts.append({**contracts[-1], "id_contrato": "CO1.PCCNTR.107"})
    locations = FILAS["secop_ubicaciones"]
    monkeypatch.setitem(
        FILAS,
        "secop_ubicaciones",
        [*locations, *[{**locations[0], "id_contrato": r["id_contrato"]} for r in contracts[-7:]]],
    )
    monkeypatch.setitem(FILAS, "secop_contratos", contracts)
    monkeypatch.setitem(FILAS, "secop_procesos", processes)
    _write_bronze(tmp_path)
    monkeypatch.setenv("EKOU_PSEUDONYM_KEY", "k" * 32)
    monkeypatch.setenv("EKOU_CUIPO_MIN_MUNICIPIOS", "1")
    monkeypatch.setenv("EKOU_CUIPO_MIN_DEPARTAMENTOS", "1")
    assert run_transform(Settings(data_dir=tmp_path), corte=CORTE)
    with duckdb.connect(str(tmp_path / "ekou.duckdb")) as db:
        cursor = db.execute(
            "select * from contract_detail where id like 'CO1.PCCNTR.10_' order by id"
        )
        keys = [c[0] for c in cursor.description]
        records = [
            contract_detail(dict(zip(keys, row, strict=True)))["signals"]
            for row in cursor.fetchall()
        ]
        assert [(r["participation"], r["value"], r["term"]) for r in records] == [
            ("multiple", "below", "below"),
            ("single", "near", "extended"),
            ("single", "near", "below"),
            ("missing", "above", "extended"),
            ("multiple", "missing", "missing"),
            ("missing", "missing", "missing"),
            ("missing", "missing", "missing"),
        ]
        assert records[1]["initialDays"] == 26 and records[1]["extensionDays"] == 53
        places = municipios_del_corte(db, CORTE)
        town = next(m for m in places["municipios"] if m["codigo"] == "05576")
        annual = town["senalesPorAnio"]["2025"]
        assert annual["conSenal"] == 3 and annual["ampliacionPlazo"] == 2
        assert annual["proveedorUnico"] == 2 and annual["evaluables"] == 5
        departments = departamentos_del_corte(db, CORTE)
        national = departments["nacional"]["senales"]
        assert national["indice"] == 1
        assert national["conSenal"] == sum(
            m.get("senales", {}).get("conSenal", 0) for m in places["municipios"]
        )
        summaries = resumenes_del_corte(db, CORTE, date(2026, 11, 7))
        assert summaries["resumen/05576.json"]["porAnio"]["2025"]["senales"] == annual
