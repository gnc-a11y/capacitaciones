const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const scriptPath = path.resolve(__dirname, '../../Codigo_GS_actual.gs.txt');
const scriptSource = fs.readFileSync(scriptPath, 'utf8');

function loadAppsScript() {
  const context = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({ getId: () => 'test-spreadsheet' })
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: text => ({
        text,
        setMimeType(mimeType) {
          this.mimeType = mimeType;
          return this;
        }
      })
    }
  };
  vm.createContext(context);
  vm.runInContext(scriptSource, context, { filename: scriptPath });
  return context;
}

test('Apps Script returns only approved vacations for the authenticated employee unit', () => {
  const script = loadAppsScript();
  script.buscarEmpleadoPorToken = token => token === 'valid-token'
    ? { nombre: 'Ana', legajo: '100', unidad: 'GNC', unidadNorm: 'gnc' }
    : null;
  script.obtenerMapaEmpleados = () => ({
    lista: [
      { nombre: 'Ana', legajo: '100', unidadNorm: 'gnc' },
      { nombre: 'Luis', legajo: '200', unidadNorm: 'gnc' },
      { nombre: 'Marta', legajo: '300', unidadNorm: 'distribucion' }
    ]
  });
  script.obtenerTodasLasSolicitudes = () => [
    { legajo: '100', unidadNorm: 'gnc', esVacaciones: true, estado: 'Aprobado_RRHH', fechaDesdeISO: '2026-12-01', fechaHastaISO: '2026-12-05' },
    { legajo: '200', unidadNorm: 'gnc', esVacaciones: true, estado: 'Finalizado_RRHH', fechaDesdeISO: '2026-12-10', fechaHastaISO: '2026-12-12' },
    { legajo: '300', unidadNorm: 'distribucion', esVacaciones: true, estado: 'Aprobado_RRHH', fechaDesdeISO: '2026-12-15', fechaHastaISO: '2026-12-20' },
    { legajo: '200', unidadNorm: 'gnc', esVacaciones: true, estado: 'Pendiente_Jefe', fechaDesdeISO: '2026-12-21', fechaHastaISO: '2026-12-25' },
    { legajo: '200', unidadNorm: 'gnc', esVacaciones: false, estado: 'Aprobado_RRHH', fechaDesdeISO: '2026-12-26', fechaHastaISO: '2026-12-27' },
    { legajo: '999', unidadNorm: 'gnc', esVacaciones: true, estado: 'Aprobado_RRHH', fechaDesdeISO: '2026-12-28', fechaHastaISO: '2026-12-29' },
    { legajo: '200', unidadNorm: 'gnc', esVacaciones: true, estado: 'Aprobado_RRHH', fechaDesdeISO: '2026-12-30', fechaHastaISO: '2026-12-29' }
  ];

  const response = script.ejecutarAccion({
    action: 'getCalendarioVacaciones',
    token: 'valid-token'
  }, '');
  const result = JSON.parse(response.text);

  assert.deepEqual(result, {
    success: true,
    user: { name: 'Ana', unit: 'GNC' },
    periods: [
      { employeeName: 'Ana', start: '2026-12-01', end: '2026-12-05', isCurrentUser: true },
      { employeeName: 'Luis', start: '2026-12-10', end: '2026-12-12', isCurrentUser: false }
    ],
    fetchedAt: result.fetchedAt
  });
  assert.ok(Number.isFinite(Date.parse(result.fetchedAt)));
  assert.doesNotMatch(JSON.stringify(result), /legajo|unidadNorm|distribucion|motivo/i);
});

test('Apps Script rejects an invalid session without reading vacation requests', () => {
  const script = loadAppsScript();
  script.buscarEmpleadoPorToken = () => null;
  script.obtenerTodasLasSolicitudes = () => {
    throw new Error('Vacation rows must not be read for an invalid session.');
  };

  const response = script.ejecutarAccion({
    action: 'getCalendarioVacaciones',
    token: 'invalid-token'
  }, '');
  assert.deepEqual(JSON.parse(response.text), { success: false, message: 'Sesión no válida.' });
});
