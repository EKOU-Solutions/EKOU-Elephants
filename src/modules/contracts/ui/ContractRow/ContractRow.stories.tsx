import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import type { ContractListItem } from '../../domain/contract-list';
import { placeNameIndex } from '../formatDescription';
import { ContractRow, ContractRowLoading } from './ContractRow';
import {
  bogotaCityRow,
  bogotaDepartmentRow,
  granadaRow,
  largestRow,
  longBuyerRow,
  narinoNoMunicipalityRow,
  narinoPastoRow,
  narinoRow,
  noDescriptionRow,
  noValueRow,
  pastoRow,
  sanCarlosLargest,
  sanCarlosRows,
  unreliableRow,
  zeroRow,
} from './ContractRow.fixtures';

// The page passes the DIVIPOLA names of the map; the stories only need the ones their rows name.
const PLACES = placeNameIndex(['Granada', 'Sibaté', 'San Carlos', 'Córdoba', 'Nariño']);
// The sheet: rows live in a 400 px column (390 px on a phone, the fixed panel from 1024 px).
// The sheet's own padding leaves room for the pointer and focus background, 8 px past the text.
const SHEET = { maxWidth: 400, paddingInline: 'var(--el-space-8)' } as const;
const LIST = { listStyle: 'none', margin: 0, padding: 0 } as const;

type RowProps = Omit<ComponentProps<typeof ContractRow>, 'contract'>;

/** An ordered list of rows, as the preview and the list view use them. */
function Rows({ rows, ...props }: { rows: ContractListItem[] } & RowProps) {
  return (
    <ol style={LIST}>
      {rows.map((row) => (
        <li key={row.id}>
          <ContractRow contract={row} places={PLACES} {...props} />
        </li>
      ))}
    </ol>
  );
}

const meta = {
  title: 'Módulos/Contracts/ContractRow',
  component: ContractRow,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div style={SHEET}>
        <Story />
      </div>
    ),
  ],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'Un contrato en la lista de un municipio o un departamento (TASK-11): el **valor primero**, la fecha de firma, el objeto en 2 líneas, el lugar (solo en el departamento y en Bogotá) y «Contrata: {entidad}» en 1 línea. Toda la fila es un enlace a `/contratos/{id}`; el «›», decorativo, va en la línea de la cifra (Jouler, 2026-12-06).',
          '',
          'Valor en millones siempre (excepción de las listas, `design-system.md`). Por revisar: «SECOP registra $ X millones», sin negrita, con la nota de advertencia. Sin valor: trama y «Sin datos del valor», nunca $ 0. $ 0 real: «$ 0» y «SECOP lo registra por $ 0».',
          '',
          'El objeto en MAYÚSCULAS pasa a minúscula con la primera en mayúscula (`formatDescription`: siglas, romanos, «No.», palabras con dígitos y lugares de DIVIPOLA se conservan); el detalle muestra el texto original. La entidad se muestra como llega, sin el prefijo del departamento de la ficha.',
          '',
          'Datos: filas reales del corte 2026-12 (data.md y contract.md de la página); las variantes derivadas lo dicen en su nombre. Especificación: `docs/design/pages/municipality-contracts/spec.md`.',
        ].join('\n'),
      },
    },
  },
  args: { contract: sanCarlosLargest, places: PLACES, department: 'Córdoba' },
} satisfies Meta<typeof ContractRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Normal: Story = {
  name: 'Normal: los 3 de mayor valor (San Carlos, 2026)',
  render: () => <Rows rows={sanCarlosRows} department="Córdoba" />,
};

export const Focused: Story = {
  name: 'Con el foco (o el puntero)',
  parameters: {
    docs: {
      description: {
        story:
          'El foco y el puntero marcan la fila con el fondo `--el-color-surface-subtle`, un poco más ancho que el texto; el foco suma el anillo visible. Nada depende del puntero.',
      },
    },
  },
  render: () => <Rows rows={sanCarlosRows} department="Córdoba" />,
  play: ({ canvasElement }) => {
    canvasElement.querySelectorAll('a')[1]?.focus();
  },
};

export const Unreliable: Story = {
  name: 'Valor por revisar (derivado)',
  args: { contract: unreliableRow },
};

export const NoValue: Story = {
  name: 'Sin datos del valor (derivado)',
  args: { contract: noValueRow },
};

export const Zero: Story = {
  name: 'SECOP lo registra por $ 0 (derivado)',
  args: { contract: zeroRow },
};

export const NoDescription: Story = {
  name: 'Sin objeto, menos de $ 1 millón (derivado)',
  args: { contract: noDescriptionRow },
};

export const Department: Story = {
  name: 'Lista del departamento (Nariño)',
  render: () => (
    <Rows
      rows={[narinoRow, narinoPastoRow, narinoNoMunicipalityRow]}
      list="department"
      department="Nariño"
    />
  ),
};

export const Bogota: Story = {
  name: 'Lista de Bogotá: registrados solo como Bogotá, D.C. (derivado)',
  render: () => <Rows rows={[bogotaCityRow, bogotaDepartmentRow]} />,
};

export const Extremes: Story = {
  name: 'Casos extremos: cifra más grande, entidad más larga, de 1 a 10 millones',
  render: () => (
    <Rows rows={[largestRow, longBuyerRow, granadaRow, pastoRow]} department="Cundinamarca" />
  ),
};

export const Loading: Story = {
  name: 'Carga',
  render: () => (
    <div>
      <ContractRowLoading />
      <ContractRowLoading />
      <ContractRowLoading />
    </div>
  ),
};
