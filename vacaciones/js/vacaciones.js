const STORAGE_KEY = 'ceez_calendario_vacaciones_v2';
const localDateIso = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const parseDate = iso => {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
};
const shortDate = iso => parseDate(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
const monthName = date => {
  const name = date.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  return name.charAt(0).toLocaleUpperCase('es-AR') + name.slice(1);
};
const $ = id => document.getElementById(id);

const state = {
  token: '',
  user: null,
  periods: [],
  simulation: null,
  currentMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1)
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function normalize(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('es-AR');
}

function showNotice(message, type = 'success') {
  const notice = $('notice');
  notice.className = `mb-5 rounded-xl border px-4 py-3 text-sm ${type === 'error'
    ? 'border-rose-200 bg-rose-50 text-rose-700'
    : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`;
  notice.textContent = message;
  window.clearTimeout(showNotice.timeout);
  showNotice.timeout = window.setTimeout(() => notice.classList.add('hidden'), 5000);
}

function setSourceStatus(message, type = 'loading') {
  const status = $('sourceStatus');
  const refresh = $('refreshSource');
  status.className = `mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
    type === 'error'
      ? 'border-rose-200 bg-rose-50 text-rose-800'
      : type === 'success'
        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
        : 'border-sky-200 bg-sky-50 text-sky-900'
  }`;
  $('sourceStatusText').textContent = message;
  refresh.classList.toggle('hidden', type === 'loading');
}

function readSessionToken() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const token = params.get('token') || '';
  if (token) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  return token;
}

async function loadCalendar() {
  if (!state.token) {
    setSourceStatus('Para consultar el calendario, inicia sesión en el portal y ábrelo desde la opción Vacaciones.', 'error');
    $('refreshSource').classList.add('hidden');
    $('loadingState').classList.add('hidden');
    $('app').classList.remove('hidden');
    return;
  }

  setSourceStatus('Verificando tu sesión y cargando únicamente las vacaciones aprobadas de tu unidad…');
  $('refreshSource').disabled = true;
  try {
    const response = await fetch('/.netlify/functions/vacaciones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({ token: state.token })
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'No se pudo validar la sesión.');
    }

    state.user = result.user;
    state.periods = result.periods;
    $('employeeName').textContent = state.user.name;
    $('employeeUnit').textContent = state.user.unit;
    $('employeeBadge').classList.remove('hidden');
    render();
    const updatedAt = new Date(result.fetchedAt || Date.now()).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
    setSourceStatus(`${state.periods.length} vacaciones aprobadas de tu unidad.`, 'success');
    $('sourceStatusText').textContent += ` · Actualizado ${updatedAt}`;
  } catch (error) {
    console.error('No se pudo cargar el calendario de la unidad.', error);
    state.user = null;
    state.periods = [];
    state.simulation = null;
    $('employeeBadge').classList.add('hidden');
    render();
    setSourceStatus(error.message === 'Sesión inválida o vencida.'
      ? 'Tu sesión venció. Vuelve al portal, inicia sesión y abre nuevamente el calendario.'
      : 'No se pudo conectar con el calendario. Reintenta en unos momentos.', 'error');
  } finally {
    $('refreshSource').disabled = false;
    $('loadingState').classList.add('hidden');
    $('app').classList.remove('hidden');
  }
}

function renderCalendar() {
  $('monthHeading').textContent = monthName(state.currentMonth);
  $('calendarUnitHint').textContent = state.user ? `Solo unidad ${state.user.unit}` : 'Sesión requerida';
  const firstDay = new Date(state.currentMonth.getFullYear(), state.currentMonth.getMonth(), 1);
  const start = new Date(firstDay);
  start.setDate(firstDay.getDate() - ((firstDay.getDay() + 6) % 7));
  const dates = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });

  $('calendarGrid').innerHTML = dates.map(date => {
    const iso = localDateIso(date);
    const outside = date.getMonth() !== state.currentMonth.getMonth();
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    const today = iso === localDateIso(new Date());
    const events = state.periods.filter(period => iso >= period.start && iso <= period.end);
    const hasSimulation = state.simulation && iso >= state.simulation.start && iso <= state.simulation.end;
    const eventMarkup = events.slice(0, 2).map(period =>
      `<div class="event-chip" title="${escapeHtml(period.employeeName)} · Vacaciones aprobadas">${escapeHtml(period.employeeName)}</div>`
    ).join('');
    const simulation = hasSimulation ? '<div class="event-chip event-simulation">Tu simulación</div>' : '';
    const extra = events.length > 2 ? `<div class="text-[9px] font-semibold text-slate-400">+${events.length - 2} más</div>` : '';
    const classes = ['calendar-cell', outside && 'is-outside', weekend && 'is-weekend', today && 'is-today'].filter(Boolean).join(' ');
    const label = `${date.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })}${events.length ? `, ${events.length} persona(s) con vacaciones aprobadas` : ''}${hasSimulation ? ', tu simulación' : ''}`;
    return `<div class="${classes}" role="gridcell" aria-label="${escapeHtml(label)}">
      <span class="day-number">${date.getDate()}</span>
      <div class="day-events">${eventMarkup}${simulation}${extra}</div>
    </div>`;
  }).join('');
  $('monthHeading').setAttribute('aria-label', monthName(state.currentMonth));
}

function renderSummary() {
  if (!state.user) {
    $('summaryUnit').textContent = 'Inicia sesión desde el portal para ver tu unidad.';
    $('approvedSummary').innerHTML = '<div class="empty-state">Las vacaciones aprobadas aparecerán después de validar tu sesión.</div>';
    return;
  }
  $('summaryUnit').textContent = `${state.user.unit} · Vacaciones aprobadas próximas`;
  const today = localDateIso(new Date());
  const upcoming = state.periods
    .filter(period => period.end >= today)
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, 8);
  $('approvedSummary').innerHTML = upcoming.length
    ? upcoming.map(period => `<div class="flex items-center justify-between gap-3 py-3">
      <div class="flex min-w-0 items-center gap-3">
        <span class="h-2.5 w-2.5 shrink-0 rounded-full bg-indigo-500"></span>
        <span class="truncate text-sm font-semibold text-slate-700">${escapeHtml(period.employeeName)}</span>
      </div>
      <span class="shrink-0 text-xs text-slate-500">${shortDate(period.start)} – ${shortDate(period.end)}</span>
    </div>`).join('')
    : '<div class="empty-state">No hay vacaciones aprobadas próximas en tu unidad.</div>';
}

function renderSimulationMessage(message, type) {
  const box = $('simulationMessage');
  box.textContent = message;
  box.className = `rounded-lg px-3 py-2 text-xs leading-5 ${type === 'warning'
    ? 'bg-amber-50 text-amber-800'
    : 'bg-sky-50 text-sky-800'}`;
  box.classList.remove('hidden');
}

function render() {
  renderCalendar();
  renderSummary();
  $('clearSimulation').classList.toggle('hidden', !state.simulation);
}

function simulateDates(event) {
  event.preventDefault();
  const start = $('periodStart').value;
  const end = $('periodEnd').value;
  $('periodError').classList.add('hidden');
  $('simulationMessage').classList.add('hidden');
  if (!state.user) {
    $('periodError').textContent = 'Inicia sesión en el portal antes de simular tus fechas.';
    $('periodError').classList.remove('hidden');
    return;
  }
  if (!start || !end || end < start) {
    $('periodError').textContent = 'La fecha de término debe ser igual o posterior a la fecha de inicio.';
    $('periodError').classList.remove('hidden');
    return;
  }
  const overlaps = state.periods.filter(period => period.start <= end && period.end >= start);
  const ownOverlap = overlaps.some(period => period.isCurrentUser);
  state.simulation = { start, end };
  state.currentMonth = new Date(parseDate(start).getFullYear(), parseDate(start).getMonth(), 1);
  render();
  if (ownOverlap) {
    renderSimulationMessage('El rango coincide con otra licencia tuya ya aprobada. Revisa las fechas antes de usarlo.', 'warning');
  } else if (overlaps.length) {
    renderSimulationMessage(`La simulación coincide con ${overlaps.length} licencia(s) aprobada(s) de tu unidad. Revisa la cobertura con tu responsable.`, 'warning');
  } else {
    renderSimulationMessage('No coincide con las vacaciones aprobadas que muestra el calendario. Es solo una referencia; la aprobación se solicita en el portal.', 'info');
  }
}

function bindEvents() {
  $('prevMonth').addEventListener('click', () => {
    state.currentMonth.setMonth(state.currentMonth.getMonth() - 1);
    renderCalendar();
  });
  $('nextMonth').addEventListener('click', () => {
    state.currentMonth.setMonth(state.currentMonth.getMonth() + 1);
    renderCalendar();
  });
  $('todayMonth').addEventListener('click', () => {
    state.currentMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    renderCalendar();
  });
  $('simulationForm').addEventListener('submit', simulateDates);
  $('clearSimulation').addEventListener('click', () => {
    state.simulation = null;
    $('periodStart').value = '';
    $('periodEnd').value = '';
    $('simulationMessage').classList.add('hidden');
    render();
  });
  $('refreshSource').addEventListener('click', loadCalendar);
}

async function start() {
  state.token = readSessionToken();
  bindEvents();
  await loadCalendar();
}

start();
