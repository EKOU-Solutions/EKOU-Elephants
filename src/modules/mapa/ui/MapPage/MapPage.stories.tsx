import { ContractListView } from '../../../contracts/ui/ContractList/ContractList';
import { firstPage } from '../../../contracts/ui/ContractList/ContractList.fixtures';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { type MapRoute, parseRoute } from '../mapModel';
import {
  anioCerradoParcial,
  anioEnCurso,
  anioSinCuipo,
  sanBenito,
  sinNingunDato,
} from '../ResumenMunicipal/muestra';
import type { ResumenMunicipalDatos } from '../ResumenMunicipal/resumenModel';
import { withYearCounts, partialYear } from '../mapModel';
import { sampleMap, sampleMapOf } from '../sample';
import type { ResumenState } from '../useResumen';
import { MapPage, type MapPageProps, type MapYear } from './MapPage';

/** The page with the real sample; choosing a place changes it in place, as in the app. */
function Page({
  initial,
  screen,
  ...props
}: {
  initial: MapRoute;
  /** A phone screen of this size (px) instead of the whole window: the short-screen cases. */
  screen?: { width: number; height: number };
} & Partial<MapPageProps>) {
  const [route, setRoute] = useState(initial);
  const page = (
    <MapPage
      state={{ status: 'ready', map: sampleMap }}
      onRetry={() => {}}
      {...props}
      route={route}
      onNavigate={setRoute}
    />
  );
  if (!screen) return page;
  // A sized container named «screen»: the page fills it instead of the window (MapPage.module.css).
  return (
    <div style={{ ...screen, containerType: 'size', containerName: 'screen', overflow: 'hidden' }}>
      {page}
    </div>
  );
}

/** Sample figures of the summary (ResumenMunicipal/muestra.ts), with the name of the place on screen. */
function muestraDe(anio: number, route: MapRoute): ResumenMunicipalDatos {
  const porAnio: Record<number, ResumenMunicipalDatos> = {
    2022: anioSinCuipo,
    2024: anioCerradoParcial,
    2025: sanBenito,
    2026: anioEnCurso,
  };
  const base = porAnio[anio] ?? { ...sinNingunDato, anio };
  const code = 'code' in route ? route.code : '';
  const nombre =
    (route.view === 'municipality' ? sampleMap.municipalities : sampleMap.departments).get(code)
      ?.nombre ?? base.nombre;
  return { ...base, codigo: code, nombre };
}

/** The page with the summary of sample figures; the year selector changes the year, as in the app. */
function ConResumen({
  initial,
  anio: first = '2025',
  estado,
  anioInvalido,
  ...props
}: {
  initial: MapRoute;
  anio?: string;
  /** A state other than «ready with the sample». */
  estado?: ResumenState;
  anioInvalido?: string;
} & Partial<MapPageProps>) {
  const [anio, setAnio] = useState(first);
  const resumen: ResumenState = estado ?? {
    status: 'ready',
    datos: muestraDe(Number(anio), initial),
    anioInvalido,
  };
  return (
    <Page
      initial={initial}
      resumen={resumen}
      anio={anio}
      onAnioChange={(n) => setAnio(String(n))}
      onRetryResumen={() => {}}
      {...props}
    />
  );
}

/**
 * Colombia por año (spec §10): the whole map with the counts of one year, as the app shows it. The
 * selector changes the year in place; `status` other than `ready` keeps the map of `shownYear`.
 */
function PorAnio({
  initial = { view: 'country' },
  inicial: first = 2025,
  status = 'ready',
  shownYear,
  invalid,
  conResumen = false,
  ...props
}: {
  initial?: MapRoute;
  /** The year on screen when the story opens. */
  inicial?: number;
  status?: MapYear['status'];
  /** While the year loads or after it failed: the year whose hatch the map keeps. */
  shownYear?: number;
  invalid?: string;
  /** Departments and municipalities with the summary of sample figures. */
  conResumen?: boolean;
} & Partial<MapPageProps>) {
  const [anio, setAnio] = useState(first);
  const map = sampleMapOf(status === 'ready' ? anio : (shownYear ?? 2025));
  const year: MapYear = {
    anio,
    anios: map.data.departments.anios ?? [],
    status,
    parcial: partialYear(map.data.cut),
    invalid,
  };
  const resumen: ResumenState | undefined = conResumen
    ? { status: 'ready', datos: muestraDe(anio, initial) }
    : undefined;
  return (
    <Page
      initial={initial}
      state={{ status: 'ready', map }}
      year={year}
      onRetryYear={() => {}}
      resumen={resumen}
      anio={String(anio)}
      onAnioChange={setAnio}
      onRetryResumen={() => {}}
      {...props}
    />
  );
}

const SHORT_PHONE = { width: 320, height: 640 };

const meta = {
  title: 'Módulos/Mapa/MapPage',
  component: MapPage,
  // Each story on its own page: in a Docs page the full-screen map would catch the wheel.
  tags: ['!autodocs'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component: [
          'Página del Mapa (TASK-09) en una sola pantalla, según la especificación aprobada el 2026-11-17 (boceto A): el mapa a pantalla completa, el buscador y las migas arriba, y la ficha deslizable con el lugar. Desde 1024 px la ficha es un panel fijo de 400 px a la derecha. Tres estados del mismo mapa: Colombia (`/mapa`), un departamento (`/mapa/departamento/05`) y un municipio (`/mapa/05001`).',
          '',
          '**Datos de muestra:** el corte real 2026-11 (datos al 7 nov 2026) con la forma del contrato de la API, de `docs/design/pages/map/sample/` (`sample.ts`). Especificación: `docs/design/pages/map/spec.md`.',
        ].join('\n'),
      },
    },
  },
  args: { state: { status: 'loading' }, route: { view: 'country' }, onNavigate: () => {} },
} satisfies Meta<typeof MapPage>;

export default meta;
type Story = StoryObj<MapPageProps>;

export const Country: Story = {
  name: 'Colombia',
  render: () => <Page initial={{ view: 'country' }} />,
};
export const Department: Story = {
  name: 'Departamento (Antioquia)',
  render: () => <Page initial={{ view: 'department', code: '05' }} />,
};
export const Municipality: Story = {
  name: 'Municipio (Medellín)',
  render: () => <Page initial={{ view: 'municipality', code: '05001' }} />,
};
export const Bogota: Story = {
  name: 'Bogotá, D.C. (enlace del departamento 11)',
  render: () => <Page initial={parseRoute('/mapa/departamento/11')} />,
};
export const BogotaFullSheet: Story = {
  name: 'Bogotá, D.C. · ficha completa sin tabla',
  render: () => <Page initial={{ view: 'municipality', code: '11001' }} defaultDetent="full" />,
};
export const Archipelago: Story = {
  name: 'San Andrés y Providencia',
  render: () => <Page initial={{ view: 'department', code: '88' }} />,
};
export const NoData: Story = {
  name: '«Sin datos» (Puerto Colombia, Guainía)',
  render: () => <Page initial={{ view: 'municipality', code: '94884' }} />,
};
export const NoDataDepartment: Story = {
  name: 'Departamento con «Sin datos» (Guainía)',
  render: () => <Page initial={{ view: 'department', code: '94' }} />,
};
export const Loading: Story = {
  name: 'Cargando',
  render: () => <Page initial={{ view: 'country' }} state={{ status: 'loading' }} />,
};
export const Unavailable: Story = {
  name: 'Error: datos no disponibles (Reintentar)',
  render: () => <Page initial={{ view: 'country' }} state={{ status: 'unavailable' }} />,
};
export const InvalidLink: Story = {
  name: 'Enlace que no corresponde a un municipio',
  render: () => <Page initial={{ view: 'municipality', code: '99999' }} />,
};
export const SearchResults: Story = {
  name: 'Búsqueda con resultados («granada»)',
  render: () => <Page initial={{ view: 'country' }} defaultQuery="granada" />,
};
export const SearchEmpty: Story = {
  name: 'Búsqueda sin resultados («medelin»)',
  render: () => <Page initial={{ view: 'country' }} defaultQuery="medelin" />,
};
export const SearchTooShort: Story = {
  name: 'Búsqueda con una letra',
  render: () => <Page initial={{ view: 'department', code: '05' }} defaultQuery="m" />,
};
export const Peek: Story = {
  name: 'Ficha recogida (Medellín)',
  render: () => <Page initial={{ view: 'municipality', code: '05001' }} defaultDetent="peek" />,
};
export const FullSheet: Story = {
  name: 'Ficha completa con la tabla (Medellín)',
  render: () => <Page initial={{ view: 'municipality', code: '05001' }} defaultDetent="full" />,
};
export const FullSheetCountry: Story = {
  name: 'Ficha completa con la tabla (Colombia)',
  render: () => <Page initial={{ view: 'country' }} defaultDetent="full" />,
};
export const ShortScreenMunicipality: Story = {
  name: 'Pantalla baja 320 × 640: llega recogida (Medellín)',
  render: () => <Page initial={{ view: 'municipality', code: '05001' }} screen={SHORT_PHONE} />,
};
export const ShortScreenBogota: Story = {
  name: 'Pantalla baja 320 × 640: llega recogida (Bogotá, D.C.)',
  render: () => <Page initial={{ view: 'municipality', code: '11001' }} screen={SHORT_PHONE} />,
};
export const LongestName: Story = {
  name: 'Caso extremo: nombre más largo (Villa de San Diego de Ubaté)',
  render: () => <Page initial={{ view: 'municipality', code: '25843' }} />,
};
export const LongestDepartment: Story = {
  name: 'Caso extremo: departamento de nombre más largo (Providencia)',
  render: () => <Page initial={{ view: 'municipality', code: '88564' }} />,
};

const status = (canvas: HTMLElement) =>
  canvas.querySelector('main > [role="status"]')?.textContent ?? '';

export const CopyRefused: Story = {
  name: '«Copiar enlace» rechazado: el enlace en un campo',
  render: () => <Page initial={{ view: 'municipality', code: '05001' }} />,
  // The browser refuses the clipboard (no permission): the link shows in a field, selected.
  beforeEach: () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error('Permiso denegado')) },
    });
    return () => {
      Reflect.deleteProperty(navigator, 'clipboard');
    };
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole('button', { name: 'Copiar enlace' }));
    const field = await canvas.findByRole('textbox', { name: 'Enlace para compartir' });
    await waitFor(() => expect(field).toHaveFocus());
  },
};

export const FocusAfterSearch: Story = {
  name: 'Foco: elegir en el buscador lleva al título y lo anuncia',
  render: () => <Page initial={{ view: 'country' }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(
      await canvas.findByRole('searchbox', { name: 'Busca tu municipio o departamento' }),
      'medell',
    );
    await userEvent.click(await canvas.findByRole('button', { name: 'Medellín, Antioquia' }));
    await waitFor(() =>
      expect(canvas.getByRole('heading', { level: 1, name: 'Medellín' })).toHaveFocus(),
    );
    await waitFor(() => expect(status(canvasElement)).toBe('Seleccionado: Medellín, Antioquia'));
  },
};

export const FocusAfterCrumb: Story = {
  name: 'Foco: la miga que desaparece deja el foco en «← Colombia»',
  render: () => <Page initial={{ view: 'municipality', code: '05001' }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole('button', { name: 'Antioquia' }));
    await waitFor(() => expect(canvas.getByRole('button', { name: 'Colombia' })).toHaveFocus());
    await waitFor(() => expect(status(canvasElement)).toBe('Seleccionado: Antioquia'));
  },
};

const MEDELLIN: MapRoute = { view: 'municipality', code: '05001' };
const ANTIOQUIA: MapRoute = { view: 'department', code: '05' };

export const ResumenFichaMedia: Story = {
  name: 'Resumen: cifra clave en la ficha media (Medellín, datos de muestra)',
  render: () => <ConResumen initial={MEDELLIN} />,
};
export const ResumenMunicipio: Story = {
  name: 'Resumen: ficha completa de un municipio (datos de muestra)',
  render: () => <ConResumen initial={MEDELLIN} defaultDetent="full" />,
};
export const ResumenDepartamento: Story = {
  name: 'Resumen: ficha completa de un departamento, la gobernación (datos de muestra)',
  render: () => <ConResumen initial={ANTIOQUIA} defaultDetent="full" />,
};
export const ResumenCargando: Story = {
  name: 'Resumen: cargando',
  render: () => (
    <ConResumen initial={MEDELLIN} defaultDetent="full" estado={{ status: 'loading' }} />
  ),
};
export const ResumenError: Story = {
  name: 'Resumen: error con «Intentar de nuevo»',
  render: () => <ConResumen initial={MEDELLIN} defaultDetent="full" estado={{ status: 'error' }} />,
};
export const ResumenAnioInvalido: Story = {
  name: 'Resumen: el enlace pedía un año que no existe',
  render: () => <ConResumen initial={MEDELLIN} anioInvalido="1999" defaultDetent="full" />,
};
export const ResumenAnioParcial: Story = {
  name: 'Resumen: año cerrado con cifras hasta septiembre (2024)',
  render: () => <ConResumen initial={MEDELLIN} anio="2024" defaultDetent="full" />,
};

export const FocusAfterYear: Story = {
  name: 'Foco: cambiar de año deja el foco en el selector y anuncia «Mostrando 2024»',
  render: () => <ConResumen initial={MEDELLIN} defaultDetent="full" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const select = await canvas.findByRole('combobox', { name: 'Año' });
    await userEvent.selectOptions(select, '2024');
    await waitFor(() => expect(select).toHaveFocus());
    await waitFor(() =>
      expect(canvasElement.querySelector('[aria-live="polite"]')?.textContent).toBe(
        'Mostrando 2024',
      ),
    );
  },
};

export const ColombiaAnio: Story = {
  name: 'Colombia por año: 2025, el último año completo',
  render: () => <PorAnio />,
};
export const ColombiaAnioCompleta: Story = {
  name: 'Colombia por año: ficha completa con el desglose y la tabla (2025)',
  render: () => <PorAnio defaultDetent="full" />,
};
export const ColombiaAnioParcial: Story = {
  name: 'Colombia por año: 2026, hasta el 7 nov',
  render: () => <PorAnio inicial={2026} defaultDetent="full" />,
};
export const ColombiaAnioCargando: Story = {
  name: 'Colombia por año: cargando 2024 (el mapa conserva la trama de 2025)',
  render: () => <PorAnio inicial={2024} status="loading" shownYear={2025} />,
};
export const ColombiaAnioError: Story = {
  name: 'Colombia por año: error al pedir 2024, con «Reintentar»',
  render: () => <PorAnio inicial={2024} status="error" shownYear={2025} />,
};
export const ColombiaAnioInvalido: Story = {
  name: 'Colombia por año: el enlace pedía un año que no existe',
  render: () => <PorAnio invalid="2019" />,
};
export const DepartamentoAnio: Story = {
  name: 'Colombia por año: Antioquia en 2025, con el mismo selector',
  render: () => <PorAnio initial={ANTIOQUIA} conResumen defaultDetent="full" />,
};
export const DepartamentoAnioCargando: Story = {
  name: 'Colombia por año: Antioquia mientras carga 2024 (el resumen ya está, la cifra espera)',
  render: () => (
    <PorAnio initial={ANTIOQUIA} inicial={2024} status="loading" shownYear={2025} conResumen />
  ),
};
export const DepartamentoAnioError: Story = {
  name: 'Colombia por año: Antioquia, error al pedir 2024, con «Reintentar»',
  render: () => (
    <PorAnio
      initial={ANTIOQUIA}
      inicial={2024}
      status="error"
      shownYear={2025}
      conResumen
      defaultDetent="full"
    />
  ),
};
export const MunicipioAnioInvalido: Story = {
  name: 'Colombia por año: Medellín, el enlace pedía un año que no existe',
  render: () => <PorAnio initial={MEDELLIN} invalid="2019" conResumen defaultDetent="full" />,
};
export const MunicipioAnioParcial: Story = {
  name: 'Colombia por año: Medellín en 2026, hasta el 7 nov',
  render: () => <PorAnio initial={MEDELLIN} inicial={2026} conResumen />,
};

export const FocusAfterYearCountry: Story = {
  name: 'Foco: cambiar de año en Colombia deja el foco en el selector y cambia la cifra',
  render: () => <PorAnio />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const select = await canvas.findByRole('combobox', { name: 'Año' });
    expect(canvas.getByRole('option', { name: '2026 (hasta el 7 nov)' })).toBeInTheDocument();
    await userEvent.selectOptions(select, '2024');
    await waitFor(() => expect(select).toHaveFocus());
    await waitFor(() => expect(canvas.getByText('firmados en 2024 en Colombia')).toBeVisible());
    await waitFor(() =>
      expect(canvasElement.querySelector('main > [role="status"]')?.textContent).toBe(
        'Mostrando 2024',
      ),
    );
  },
};

export const Signals: Story = {
  name: 'Señales · comparación de ejemplo',
  render: () => {
    const { municipalities, departments } = sampleMap.data;
    const senales = {
      obras: 120,
      evaluables: 100,
      conSenal: 25,
      proveedorUnico: 12,
      aumento45a50: 8,
      aumentoMayor50: 6,
      ampliacionPlazo: 3,
      participacionEvaluable: 75,
      valorEvaluable: 90,
      plazoEvaluable: 40,
      esperados: 25,
      indice: 1,
      nivel: 'similar' as const,
    };
    const map = withYearCounts(
      sampleMap,
      {
        ...departments,
        nacional: { ...departments.nacional, senales },
        departamentos: departments.departamentos.map((d) => ({ ...d, senales })),
      },
      { ...municipalities, municipios: municipalities.municipios.map((m) => ({ ...m, senales })) },
    );
    return (
      <Page initial={{ view: 'municipality', code: '05001' }} state={{ status: 'ready', map }} />
    );
  },
};

export const ContractListing: Story = {
  name: 'Lista de contratos en el panel',
  render: () => (
    <PorAnio
      inicial={2026}
      initial={{ view: 'municipality', code: '23678', list: true }}
      listing={{
        name: 'San Carlos',
        path: '/mapa/23678/contratos?anio=2026',
        body: (
          <ContractListView
            name="San Carlos"
            department="Córdoba"
            code="23678"
            full
            year={2026}
            pages={1}
            cut="2026-12"
            cutDate="2026-12-02"
            state={{ status: 'ready', data: firstPage }}
            onLoad={() => {}}
            onOpen={() => {}}
            onContract={() => {}}
          />
        ),
      }}
    />
  ),
};
