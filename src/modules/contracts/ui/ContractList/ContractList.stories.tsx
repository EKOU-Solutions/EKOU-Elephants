import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  bogotaCityRow,
  bogotaDepartmentRow,
  narinoNoMunicipalityRow,
  narinoPastoRow,
  narinoRow,
  noValueRow,
  sanCarlosLargest,
  unreliableRow,
  zeroRow,
} from '../ContractRow/ContractRow.fixtures';
import { ContractListView } from './ContractList';
import { firstPage, samplePage } from './ContractList.fixtures';

const meta = {
  title: 'Módulos/Contracts/ContractList',
  component: ContractListView,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 400, padding: 'var(--el-space-16)' }}>
        <Story />
      </div>
    ),
  ],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Contratos en la ficha del mapa. La vista previa se pone debajo del conteo del resumen. La lista completa va debajo del selector de año. Cada fila es un enlace al detalle. El botón conserva el foco durante la carga y el estado anuncia el avance. Muestras derivadas del corte de diciembre de 2026, con filas repetidas para ilustrar la paginación.',
      },
    },
  },
  args: {
    name: 'San Carlos',
    department: 'Córdoba',
    code: '23678',
    full: false,
    year: 2026,
    pages: 1,
    cut: '2026-12',
    cutDate: '2026-12-02',
    state: { status: 'ready', data: firstPage },
    onLoad: () => {},
    onOpen: () => {},
    onContract: () => {},
  },
} satisfies Meta<typeof ContractListView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Preview: Story = { name: 'Vista previa del municipio' };
export const One: Story = {
  name: 'Un solo contrato',
  args: { state: { status: 'ready', data: samplePage([sanCarlosLargest]) } },
};
export const Full: Story = { name: 'Lista del municipio', args: { full: true } };
export const Department: Story = {
  name: 'Departamento con contratos sin municipio',
  args: {
    name: 'Nariño',
    department: 'Nariño',
    code: '52',
    full: true,
    state: {
      status: 'ready',
      data: samplePage([narinoRow, narinoNoMunicipalityRow, narinoPastoRow], 3, 1, {
        department: '52',
        totalSinMunicipio: 1,
      }),
    },
  },
};
export const Capital: Story = {
  name: 'Bogotá con contratos sin localidad',
  args: {
    name: 'Bogotá, D.C.',
    department: 'Bogotá, D.C.',
    code: '11001',
    full: true,
    state: {
      status: 'ready',
      data: samplePage([bogotaDepartmentRow, bogotaCityRow], 2, 1, {
        municipality: '11001',
        totalSinMunicipio: 1,
      }),
    },
  },
};
export const Values: Story = {
  name: 'Cero, valor extremo por revisar y sin datos',
  args: {
    full: true,
    state: {
      status: 'ready',
      data: samplePage([zeroRow, { ...unreliableRow, signed: '2026-05-20' }, noValueRow]),
    },
  },
};
export const Empty: Story = {
  name: 'Sin contratos',
  args: { full: true, state: { status: 'ready', data: samplePage([]) } },
};
export const Loading: Story = {
  name: 'Cargando la vista previa',
  args: { state: { status: 'loading' } },
};
export const LoadingList: Story = {
  name: 'Cargando la lista',
  args: { full: true, state: { status: 'loading' } },
};
export const Failed: Story = { name: 'Error de consulta', args: { state: { status: 'error' } } };
export const LoadingMore: Story = {
  name: 'Cargando más',
  args: { full: true, state: { status: 'loading', data: firstPage } },
};
export const FailedMore: Story = {
  name: 'Error al cargar más',
  args: { full: true, state: { status: 'error', data: firstPage } },
};
