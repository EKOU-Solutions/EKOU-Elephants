import type { Meta, StoryObj } from '@storybook/react-vite';
import { componentDocs, FIXTURE } from '../../../../.storybook/catalog/shared';
import { KeyFigure } from './KeyFigure';

const meta = {
  title: 'Componentes/UI/KeyFigure',
  component: KeyFigure,
  tags: ['autodocs'],
  parameters: componentDocs(
    'Key figure',
    'Un número grande que se entiende solo: qué mide, de cuánto y de dónde sale. Muestra numerador y denominador («36 de 120») y la fuente debajo. No se pinta con el color de riesgo ni se presenta como probabilidad de corrupción. Las reglas de formato están en **Fundamentos › Formato de datos**.',
    'src/components/ui/KeyFigure/',
  ),
  args: {
    label: 'Contratos con señales',
    part: FIXTURE['flagged-contracts'],
    total: FIXTURE['analyzed-contracts'],
    context: '{part} de {total} contratos analizados tienen al menos una señal.',
    source: 'SECOP II · 2025 · datos ficticios',
  },
} satisfies Meta<typeof KeyFigure>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FlaggedContracts: Story = { name: 'Contratos con señales' };
export const Coverage: Story = {
  name: 'Cobertura del análisis',
  args: {
    label: 'Cobertura del análisis',
    part: FIXTURE['analyzed-contracts'],
    total: FIXTURE['available-contracts'],
    context: 'Analizamos {part} de {total} contratos disponibles.',
  },
};
export const NoData: Story = {
  name: 'Sin datos (no es cero)',
  args: { part: 0, total: 0, context: 'Aún no hay contratos analizados en este periodo.' },
};
export const Count: Story = {
  name: 'Cantidad (municipio)',
  args: {
    label: undefined,
    part: undefined,
    total: undefined,
    value: 356935,
    context: 'contratos firmados del 1 ene 2021 al 7 nov 2026 y ubicados en Medellín',
    source:
      'Fuentes: SECOP II y SECOP I (Colombia Compra Eficiente), DIVIPOLA y Marco Geoestadístico 2025 (DANE). Datos al 7 nov 2026.',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Un conteo sin etiqueta encima: la frase de abajo nombra lo que se cuenta. Corte 2026-11, datos reales.',
      },
    },
  },
};
export const CountWithUnit: Story = {
  name: 'Cantidad con unidad',
  args: {
    label: undefined,
    part: undefined,
    total: undefined,
    value: 822,
    unit: 'contratos',
    context: 'firmados en 2026 y ubicados en San Martín',
    source:
      'Fuentes: SECOP II y SECOP I, DANE. Datos al 7 nov 2026. Este mapa todavía no mide riesgo.',
  },
  parameters: {
    docs: {
      description: {
        story:
          'v1.11.0: lo que se cuenta va pegado a la cifra («822 contratos») y la frase sigue debajo. Es la cifra clave de la ficha de un municipio o de un departamento en el mapa. Corte 2026-11, datos reales.',
      },
    },
  },
};
export const CountNoData: Story = {
  name: 'Cantidad sin datos',
  args: {
    label: undefined,
    part: undefined,
    total: undefined,
    value: null,
    context:
      'No encontramos contratos ubicados con certeza en este lugar del 1 ene 2021 al 7 nov 2026.',
    source: 'Fuentes: SECOP II y SECOP I, DIVIPOLA y MGN 2025 (DANE). Datos al 7 nov 2026.',
  },
  parameters: {
    docs: {
      description: { story: '`null` es «Sin datos» con la trama gris, nunca 0.' },
    },
  },
};
const amountArgs = {
  label: undefined,
  part: undefined,
  total: undefined,
  source: 'Según SECOP II · datos al 7 nov 2026',
};
export const Amount: Story = {
  name: 'Monto en pesos',
  args: {
    ...amountArgs,
    amountCents: 6781538313,
    context: 'Se firmó por $ 56.095.566: subió $ 11,7 millones (20,9 %). Hoy vale $ 67.815.383.',
  },
  parameters: {
    docs: {
      description: {
        story:
          'v1.14.0: el valor de un contrato, en centavos como lo entrega la API. Desde un millón la cifra va corta, con un decimal («$ 67,8 millones»); la frase lleva el valor exacto. Contrato real de Pasto, corte 2026-11.',
      },
    },
  },
};
export const AmountUnderAMillion: Story = {
  name: 'Monto por debajo de un millón',
  args: {
    ...amountArgs,
    amountCents: 85000000,
    context: '$ 850.000. No ha cambiado desde la firma.',
    source: 'Según SECOP I · datos al 7 nov 2026 · variante de muestra',
  },
  parameters: {
    docs: { description: { story: 'Por debajo de un millón la cifra es el valor exacto.' } },
  },
};
export const AmountBillions: Story = {
  name: 'Caso extremo: monto en billones',
  args: {
    ...amountArgs,
    amountCents: 880000000000000,
    context: '$ 8.800.000.000.000. No ha cambiado desde la firma.',
    source: 'Según SECOP II · datos al 7 nov 2026 · variante de muestra',
  },
  parameters: {
    docs: {
      description: {
        story:
          'La cifra más larga: «$ 8,8 billones». A 320 px parte la línea entre palabras, nunca dentro del número.',
      },
    },
  },
};
export const AmountNoData: Story = {
  name: 'Monto sin datos',
  args: {
    ...amountArgs,
    amountCents: null,
    context: 'SECOP no trae un valor que podamos mostrar.',
    source: 'Según SECOP II · datos al 7 nov 2026 · variante de muestra',
  },
  parameters: {
    docs: { description: { story: '`null` es «Sin datos» con la trama gris, nunca $ 0.' } },
  },
};
export const AmountWithoutRule: Story = {
  name: 'Monto bajo un título de sección (sin línea)',
  args: {
    ...amountArgs,
    amountCents: 6781538313,
    topRule: false,
    context: 'Se firmó por $ 56.095.566: subió $ 11,7 millones (20,9 %). Hoy vale $ 67.815.383.',
  },
  parameters: {
    docs: {
      description: {
        story:
          '`topRule={false}` quita la línea fuerte de arriba cuando la cifra va bajo un título que ya la trae, como «¿Cuánto vale?» en el detalle de contrato.',
      },
    },
  },
};
