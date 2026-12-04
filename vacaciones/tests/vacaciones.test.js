const test = require('node:test');
const assert = require('node:assert/strict');
const { handler, _test } = require('../netlify/functions/vacaciones.js');

const response = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body
});

function mockFetch(body) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    return response(body);
  };
  return { fetchImpl, calls };
}

test('calendar proxy returns only the fields supplied by the authenticated portal action', async () => {
  const { fetchImpl, calls } = mockFetch({
    success: true,
    user: { name: 'Cristian Figueroa', unit: 'GNC', legajo: '108' },
    periods: [{
      employeeName: 'Walter Alvarez',
      start: '2026-12-10',
      end: '2026-12-20',
      isCurrentUser: false,
      legajo: '109',
      unit: 'GNC',
      motivo: 'private field'
    }],
    fetchedAt: '2026-12-04T14:00:00.000Z'
  });
  const result = await _test.getCalendar('valid-session-token', fetchImpl);

  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body.user, { name: 'Cristian Figueroa', unit: 'GNC' });
  assert.deepEqual(result.body.periods, [{
    employeeName: 'Walter Alvarez',
    start: '2026-12-10',
    end: '2026-12-20',
    isCurrentUser: false
  }]);
  assert.equal(result.body.fetchedAt, '2026-12-04T14:00:00.000Z');
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /^https:\/\/script\.google\.com\//);
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    action: 'getCalendarioVacaciones',
    token: 'valid-session-token'
  });
});

test('invalid portal session is rejected by the authenticated Apps Script action', async () => {
  const { fetchImpl } = mockFetch({ success: false, message: 'Sesión no válida.' });
  const result = await _test.getCalendar('expired-token', fetchImpl);

  assert.equal(result.statusCode, 401);
});

test('Netlify handler requires POST and a session token', async () => {
  const methodResult = await handler({ httpMethod: 'GET' });
  const bodyResult = await handler({ httpMethod: 'POST', body: '{}' });

  assert.equal(methodResult.statusCode, 405);
  assert.equal(JSON.parse(bodyResult.body).success, false);
});

test('Netlify handler returns the sanitized calendar from Apps Script', async () => {
  const originalFetch = global.fetch;
  const { fetchImpl } = mockFetch({
    success: true,
    user: { name: 'Cristian Figueroa', unit: 'GNC' },
    periods: [{
      employeeName: 'Walter Alvarez',
      start: '2026-12-10',
      end: '2026-12-20',
      isCurrentUser: false
    }]
  });
  global.fetch = fetchImpl;
  try {
    const result = await handler({ httpMethod: 'POST', body: JSON.stringify({ token: 'valid-session-token' }) });
    const body = JSON.parse(result.body);
    assert.equal(result.statusCode, 200);
    assert.deepEqual(body.periods.map(period => period.employeeName), ['Walter Alvarez']);
    assert.equal(result.headers['Cache-Control'], 'no-store, private');
  } finally {
    global.fetch = originalFetch;
  }
});
