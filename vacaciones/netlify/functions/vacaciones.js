const PORTAL_API_URL = 'https://script.google.com/macros/s/AKfycbzlT8ckYshK964UggZ9G95dOr7TVfTLGhDZNp20aNJ8FwCgbCT8rJE0bMT84htHAK6WEQ/exec';

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff'
    },
    body: JSON.stringify(body)
  };
}

async function getCalendar(token, fetchImpl = fetch) {
  const response = await fetchImpl(PORTAL_API_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    cache: 'no-store',
    body: JSON.stringify({ action: 'getCalendarioVacaciones', token })
  });
  if (!response.ok) throw new Error('No se pudo consultar el calendario del portal.');
  const result = await response.json();
  if (!result.success) {
    if (result.message === 'Sesión no válida.') {
      return { statusCode: 401, body: { success: false, message: 'Sesión inválida o vencida.' } };
    }
    throw new Error(result.message || 'El portal no pudo preparar el calendario.');
  }
  if (!result.user?.name || !result.user?.unit || !Array.isArray(result.periods)) {
    throw new Error('Respuesta inválida del calendario del portal.');
  }

  const periods = result.periods.map(period => {
    if (!period.employeeName || !period.start || !period.end || period.end < period.start) {
      throw new Error('El portal devolvió un período de vacaciones inválido.');
    }
    return {
      employeeName: String(period.employeeName),
      start: String(period.start),
      end: String(period.end),
      isCurrentUser: Boolean(period.isCurrentUser)
    };
  });

  return {
    statusCode: 200,
    body: {
      success: true,
      user: { name: String(result.user.name), unit: String(result.user.unit) },
      periods,
      fetchedAt: result.fetchedAt || new Date().toISOString()
    }
  };
}

exports.handler = async event => {
  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { success: false, message: 'Método no permitido.' });
  }

  let token = '';
  try {
    const payload = JSON.parse(event.body || '{}');
    token = typeof payload.token === 'string' ? payload.token.trim() : '';
  } catch (error) {
    return jsonResponse(400, { success: false, message: 'Solicitud inválida.' });
  }
  if (!token || token.length > 512) {
    return jsonResponse(401, { success: false, message: 'Sesión inválida o vencida.' });
  }

  try {
    const result = await getCalendar(token);
    return jsonResponse(result.statusCode, result.body);
  } catch (error) {
    console.error('Error al preparar el calendario de vacaciones.', error);
    return jsonResponse(502, { success: false, message: 'No se pudo consultar el calendario. Intenta nuevamente.' });
  }
};

exports._test = { getCalendar };
