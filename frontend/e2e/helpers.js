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
