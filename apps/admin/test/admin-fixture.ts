// Loopback-only credentials for the Playwright API fixture.
export const adminOrigin = 'http://127.0.0.1:3001';
export const adminApiPort = 4106;
export const adminApiKey = Buffer.alloc(32, 17).toString('base64');
export const adminCookieKey = Buffer.alloc(32, 18).toString('base64');
