import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatDescription, placeNameIndex } from './formatDescription';

// DIVIPOLA names of the map sample, as the page gets them from the map data.
const sample = JSON.parse(readFileSync('docs/design/pages/map/sample/municipios.json', 'utf8')) as {
  municipios: { nombre: string; departamento: { nombre: string } }[];
};
const places = placeNameIndex(
  sample.municipios.flatMap((place) => [place.nombre, place.departamento.nombre]),
);
const format = (text: string) => formatDescription(text, places);

// Real objects of the 2026-12 cut (local sample and data.md of municipality-contracts).
describe('formatDescription', () => {
  it('writes the three largest of San Carlos 2026 in sentence case, repairing accents', () => {
    expect(
      format(
        'RECONSTRUCCIoN Y REFORZAMIENTO ESTRUCTURAL A BLOQUE DE AULAS EXISTENTES EN LA INSTITUCIoN…',
      ),
    ).toBe(
      'Reconstrucción y reforzamiento estructural a bloque de aulas existentes en la institución…',
    );
    expect(
      format(
        'PRESTAR LOS SERVICIOS DE EDUCACIÓN INICIAL EN EL MARCO DE LA ATENCIÓN INTEGRAL A LA PRIMER…',
      ),
    ).toBe(
      'Prestar los servicios de educación inicial en el marco de la atención integral a la primer…',
    );
    expect(
      format(
        'CONVENIO INTERADMINISTRATIVO PARA EL FORTALECIMIENTO INSTITUCIONAL DE LOS GASTOS OPERACION…',
      ),
    ).toBe(
      'Convenio interadministrativo para el fortalecimiento institucional de los gastos operacion…',
    );
  });

  it('keeps the «…» of the API cut and lowers places that do not follow «municipio de» (Pasto)', () => {
    expect(format('MANTENIMIENTO; REHABILITACIÓN Y SERVICIO DE OPERACIÓN DEL TÚNEL DAZA…')).toBe(
      'Mantenimiento; rehabilitación y servicio de operación del túnel daza…',
    );
  });

  it('keeps words with a digit and writes the municipality as DIVIPOLA does (Granada)', () => {
    expect(
      format(
        'EJECUCIoN DEL CONVENIO INTERADMINISTRATIVO EPC-CI-026-2025 ADQUISICIoN DE UN VEHiCULO COMPACTADOR DE RESIDUOS SoLIDOS DE 17 YD3 PARA EL MUNICIPIO DE GRANADA',
      ),
    ).toBe(
      'Ejecución del convenio interadministrativo EPC-CI-026-2025 adquisición de un vehículo compactador de residuos sólidos de 17 YD3 para el municipio de Granada',
    );
  });

  it('adds the DIVIPOLA accent to places and joins line breaks (Moniquirá, Boyacá)', () => {
    expect(
      format(
        'AUNAR ESFUERZOS ENTRE EL MUNICIPIO DE MONIQUIRA  Y EL\nDEPARTAMENTO DE BOYACÁ PARA EL APOYO A MEJORAMIENTOS DE VIVIENDA EN EL\nAREA RURAL Y URBANA DEL DEPARTAMENTO DE BOYACA',
      ),
    ).toBe(
      'Aunar esfuerzos entre el municipio de Moniquirá y el departamento de Boyacá para el apoyo a mejoramientos de vivienda en el area rural y urbana del departamento de Boyacá',
    );
  });

  it('keeps the punctuation after a place and takes the longest name (San Carlos)', () => {
    expect(
      format(
        'PRESTACIÓN DE SERVICIOS PARA EL FORTALECIMIENTO EN EL MUNICIPIO DE SAN CARLOS - ANTIOQUIA; EN ARTICULACIÓN',
      ),
    ).toBe(
      'Prestación de servicios para el fortalecimiento en el municipio de San Carlos - antioquia; en articulación',
    );
    expect(format('APOYO EN EL MUNICIPIO DE TUTA; DEPARTAMENTO DE BOYACÁ')).toBe(
      'Apoyo en el municipio de Tuta; departamento de Boyacá',
    );
  });

  it('keeps roman numerals of two or more letters, but not CIVIL', () => {
    expect(
      format(
        'CONTRATAR LA LOGiSTICA; EJECUCIoN Y PROMOCIoN DE LAS DIFERENTES ACTIVIDADES ARTiSTICAS DENTRO DEL XXXVII FESTIVAL CULTURAL',
      ),
    ).toBe(
      'Contratar la logística; ejecución y promoción de las diferentes actividades artísticas dentro del XXXVII festival cultural',
    );
    expect(format('METODOLOGÍA SISBÉN IV EN LOS PUNTOS MÓVILES')).toBe(
      'Metodología SISBÉN IV en los puntos móviles',
    );
    expect(format('SERVICIOS COMO INGENIERA CIVIL PARA MI MUNICIPIO')).toBe(
      'Servicios como ingeniera civil para mi municipio',
    );
  });

  it('keeps «No.» before a number, and the acronyms of the list (ICBF, ESE, DNP)', () => {
    expect(
      format(
        'PRESTAR SERVICIOS DE APOYO A LA GESTIÓN COMO BACHILLER EN EL MARCO DEL CONVENIO No. 8374552-2025  SUSCRITO',
      ),
    ).toBe(
      'Prestar servicios de apoyo a la gestión como bachiller en el marco del convenio No. 8374552-2025 suscrito',
    );
    expect(
      format(
        'SUMINISTRO DE MATERIAL MeDICO QUIRuRGICO PARA LOS PACIENTES DE LA ESE HOSPITAL DEPARTAMENTAL SAN ANTONIO DE PITALITO',
      ),
    ).toBe(
      'Suministro de material médico quirúrgico para los pacientes de la ESE hospital departamental san antonio de pitalito',
    );
    expect(format('LINEAMIENTOS ESTABLECIDOS POR EL ICBF; ACATANDO LOS DEL DNP.')).toBe(
      'Lineamientos establecidos por el ICBF; acatando los del DNP.',
    );
  });

  it('repairs only words with two or more capitals («PuBLICO», «ASi», «BOYACa»)', () => {
    expect(format('ALUMBRADO PuBLICO ASi COMO EN BOYACa')).toBe(
      'Alumbrado público así como en boyacá',
    );
  });

  it('starts a sentence with a capital after «. »', () => {
    expect(format('PRESTACION DE SERVICIOS. APOYO A LA GESTION')).toBe(
      'Prestacion de servicios. Apoyo a la gestion',
    );
  });

  it('leaves a text with lower case as it is, only joining spaces', () => {
    const mixed =
      'Aunar esfuerzos para la ejecución del proyecto: Estudios; diseños y construcción de la plaza de mercado de Riohacha';
    expect(format(mixed)).toBe(mixed);
    expect(format('Aunar esfuerzos\n  para el  ICBF')).toBe('Aunar esfuerzos para el ICBF');
  });

  it('keeps «NO.» before a number as «No.», and initials with dots without starting a sentence', () => {
    expect(format('CONVENIO NO. 123 DE 2025')).toBe('Convenio No. 123 de 2025');
    expect(format('APOYO A LA I.E. SAN JOSÉ DEL MUNICIPIO')).toBe(
      'Apoyo a la I.E. san josé del municipio',
    );
  });

  it('does not double the stop of a DIVIPOLA name that ends in «.»', () => {
    expect(format('APOYO EN EL MUNICIPIO DE BOGOTÁ, D.C.')).toBe(
      'Apoyo en el municipio de Bogotá, D.C.',
    );
  });

  it('works without place names: places stay in lower case', () => {
    expect(formatDescription('PARA EL MUNICIPIO DE GRANADA')).toBe('Para el municipio de granada');
  });
});
