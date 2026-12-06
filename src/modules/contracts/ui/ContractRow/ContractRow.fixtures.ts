// Real rows of the 2026-12 cut (data.md and contract.md of municipality-contracts); the ones marked
// «derivado» change one field of a real row to show a state the sample did not bring.
import type { ContractListItem } from '../../domain/contract-list';

export const sanCarlosRows: ContractListItem[] = [
  {
    id: 'CO1.PCCNTR.8123401',
    source: 'secop_ii',
    description:
      'RECONSTRUCCIoN Y REFORZAMIENTO ESTRUCTURAL A BLOQUE DE AULAS EXISTENTES EN LA INSTITUCIoN…',
    buyer: 'CÓRDOBA - ALCALDÍA MUNICIPIO DE SAN CARLOS',
    signed: '2026-04-07',
    currentCents: 142_400_000_000,
    reliable: true,
  },
  {
    id: 'CO1.PCCNTR.7801122',
    source: 'secop_ii',
    description:
      'PRESTAR LOS SERVICIOS DE EDUCACIÓN INICIAL EN EL MARCO DE LA ATENCIÓN INTEGRAL A LA PRIMER…',
    buyer: 'ICBF REGIONAL CORDOBA',
    signed: '2026-01-09',
    currentCents: 98_400_000_000,
    reliable: true,
  },
  {
    id: 'CO1.PCCNTR.8977310',
    source: 'secop_ii',
    description:
      'CONVENIO INTERADMINISTRATIVO PARA EL FORTALECIMIENTO INSTITUCIONAL DE LOS GASTOS OPERACION…',
    buyer: 'DEPARTAMENTO DE CORDOBA',
    signed: '2026-11-04',
    currentCents: 64_700_000_000,
    reliable: true,
  },
];

export const [sanCarlosLargest] = sanCarlosRows as [ContractListItem];

/** Pasto (contract.md): a text already in lower case, and a value between 10 and 100 millions. */
export const pastoRow: ContractListItem = {
  id: 'CO1.PCCNTR.7954915',
  source: 'secop_ii',
  description: 'Aunar esfuerzos para el mantenimiento rutinario de las vías rurales',
  buyer: 'ALCALDIA DE PASTO',
  signed: '2026-03-01',
  currentCents: 6_781_538_313,
  reliable: true,
};

/** Granada (local sample): broken accents, a code and «17 YD3», and the municipality. */
export const granadaRow: ContractListItem = {
  id: '25-1-244370-13607421',
  source: 'secop_i',
  description:
    'EJECUCIoN DEL CONVENIO INTERADMINISTRATIVO EPC-CI-026-2025 ADQUISICIoN DE UN VEHiCULO COMPACTADOR DE RESIDUOS SoLIDOS DE 17 YD3 PARA EL MUNICIPIO DE GRANADA',
  buyer: 'ALCALDÍA MUNICIPIO DE GRANADA',
  signed: '2025-09-12',
  currentCents: 620_000_000,
  reliable: true,
};

/** The largest value of the window (data.md): Ministerio de Minas y Energía, Barranquilla. Derivado: object and date. */
export const largestRow: ContractListItem = {
  id: 'CO1.PCCNTR.6400001',
  source: 'secop_ii',
  description: 'APORTES PARA EL FONDO DE ESTABILIZACIÓN DE PRECIOS DE LOS COMBUSTIBLES…',
  buyer: 'MINISTERIO DE MINAS Y ENERGÍA',
  signed: '2025-05-20',
  currentCents: 420_502_800_000_000,
  reliable: true,
};

/** Derivado: the largest value with its magnitude alert. */
export const unreliableRow: ContractListItem = {
  ...largestRow,
  id: 'CO1.PCCNTR.6400002',
  reliable: false,
};

/** Derivado: the smallest of San Carlos, without a known value. */
export const noValueRow: ContractListItem = {
  id: 'CO1.PCCNTR.8000777',
  source: 'secop_ii',
  description: 'PRESTACIoN DE SERVICIOS DE APOYO PARA EL FORTALECIMIENTO CUL…',
  buyer: 'CÓRDOBA - ALCALDÍA MUNICIPIO DE SAN CARLOS',
  signed: '2026-02-16',
  currentCents: null,
  reliable: false,
};

/** Derivado: SECOP registers it for $ 0. */
export const zeroRow: ContractListItem = {
  ...noValueRow,
  id: 'CO1.PCCNTR.8000778',
  currentCents: 0,
  reliable: true,
};

/** Derivado: SECOP does not bring the object. */
export const noDescriptionRow: ContractListItem = {
  ...sanCarlosLargest,
  id: 'CO1.PCCNTR.8123402',
  description: null,
  currentCents: 85_000_000,
};

/** The longest entity of the sample (166 characters, data.md). Derivado: object, value and date. */
export const longBuyerRow: ContractListItem = {
  id: 'CO1.PCCNTR.7712345',
  source: 'secop_ii',
  description:
    'PRESTACIÓN DE SERVICIOS PROFESIONALES COMO ENTRENADOR DEPORTIVO PARA LAS ESCUELAS DE FORMACIÓN DEL MUNICIPIO DE SIBATÉ',
  buyer:
    'CUNDINAMARCA - IMDRS SIBATÉ - INSTITUTO MUNICIPAL DEL DEPORTE; LA RECREACIÓN; APROVECHAMIENTO DEL TIEMPO LIBRE; LA EDUCACIÓN EXTRAESCOLAR Y EDUCACIÓN FÍSICA DE SIBATÉ',
  signed: '2026-02-03',
  currentCents: 3_150_000_000,
  reliable: true,
};

/** Nariño 2026 (contract.md): the first row of the department list. */
export const narinoRow: ContractListItem = {
  id: 'CO1.PCCNTR.9496559',
  source: 'secop_ii',
  description:
    'CONSTRUCCIÓN; GESTIÓN SOCIAL; AMBIENTAL; PREDIAL Y DE SOSTENIBILIDAD DE LA VARIANTE ORIENTAL DE CHACHAGÜÍ…',
  buyer: 'INVIAS',
  signed: '2026-06-22',
  currentCents: 65_039_955_849_500,
  reliable: true,
  municipality: { code: '52240', name: 'Chachagüí' },
};

/** Derivado: a Nariño contract with its department prefix, in Pasto. */
export const narinoPastoRow: ContractListItem = {
  ...pastoRow,
  id: 'CO1.PCCNTR.7954916',
  buyer: 'NARIÑO - ALCALDIA DE PASTO',
  municipality: { code: '52001', name: 'Pasto' },
};

/** Derivado: a Nariño contract known only at its department. */
export const narinoNoMunicipalityRow: ContractListItem = {
  id: 'CO1.PCCNTR.9100200',
  source: 'secop_ii',
  description:
    'SUMINISTRO DE MATERIAL MeDICO QUIRuRGICO PARA LA ATENCIoN OPORTUNA DE LOS PACIENTES DE LA ESE…',
  buyer: 'NARIÑO - GOBERNACIÓN DE NARIÑO',
  signed: '2026-05-14',
  currentCents: 121_000_000_000,
  reliable: true,
  municipality: null,
};

/** Derivado: Bogotá's list, a contract registered only as Bogotá, D.C. (department 11). */
export const bogotaDepartmentRow: ContractListItem = {
  ...narinoNoMunicipalityRow,
  id: 'CO1.PCCNTR.9100201',
  buyer: 'SECRETARÍA DISTRITAL DE SALUD',
};

export const bogotaCityRow: ContractListItem = {
  ...pastoRow,
  id: 'CO1.PCCNTR.9100202',
  description:
    'PRESTACION DE SERVICIOS DE APOYO A LA GESTION EN LA SECRETARIA DE\nHACIENDA DISTRITAL.',
  buyer: 'SECRETARÍA DISTRITAL DE HACIENDA',
  municipality: { code: '11001', name: 'Bogotá, D.C.' },
};
