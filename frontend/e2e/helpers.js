export function createMockJwtToken({
  role = 'Student',
  name = 'Muhammad Aliff',
  email = 'aliff@siswa.um.edu.my',
  userId = '11111111-1111-1111-1111-111111111111',
} = {}) {
  const payload = {
    'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier': userId,
    'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress': email,
    'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name': name,
    'http://schemas.microsoft.com/ws/2008/06/identity/claims/role': role,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64');
  return `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${encodedPayload}.mockSignature`;
}

export async function loginAs(page, options = {}) {
  const token = createMockJwtToken(options);
  await page.addInitScript((jwt) => {
    window.localStorage.setItem('token', jwt);
  }, token);
}

/**
 * Answers every API call, so a test never reaches a real server.
 * Keys are "METHOD /path"; values are a body, or a function of the request returning { status, body }.
 */
export async function mockApi(page, routes = {}) {
  const calls = [];
  await page.route(/\/api\/(?!.*\.js)/, async (route) => {
    const request = route.request();
    if (!['xhr', 'fetch', 'preflight'].includes(request.resourceType())) return route.continue();
    const path = new URL(request.url()).pathname.replace(/^\/api/, '');
    const key = `${request.method()} ${path}`;
    calls.push(key);
    const handler = routes[key];
    const { status = 200, body = {} } = typeof handler === 'function'
      ? await handler(request)
      : { status: handler === undefined ? 404 : 200, body: handler ?? {} };
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return calls;
}

export const pdfFile = (name) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });

/** A date `days` from now as yyyy-mm-ddT00:00:00. */
export const daysFromNow = (days) => `${new Date(Date.now() + days * 86400000).toISOString().slice(0, 10)}T00:00:00`;
