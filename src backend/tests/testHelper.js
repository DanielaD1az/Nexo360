process.env.NODE_ENV = process.env.NODE_ENV || 'test';
const http = require('node:http');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'nexo360_duoc_paedis_secret_key_wcag_2026';

function generateTestToken(user, secret = JWT_SECRET) {
  return jwt.sign(
    {
      id: user.id || 'test_user_id',
      email: user.email,
      role: user.role,
      permissions: user.permissions || [],
      tokenVersion: 0,
    },
    secret,
    {
      expiresIn: '1h',
      issuer: 'nexo360-api',
      audience: 'nexo360-client',
    }
  );
}

let defaultBaseUrl = '';

function setBaseUrl(url) {
  defaultBaseUrl = url;
}

function getBaseUrl() {
  return defaultBaseUrl;
}

/**
 * Helper ligero para peticiones HTTP de prueba sin dependencias externas
 */
function request(path, { method = 'GET', headers = {}, body = null, baseUrl = null } = {}) {
  return new Promise((resolve, reject) => {
    const activeBase = baseUrl || defaultBaseUrl;
    if (!activeBase) {
      return reject(new Error('testHelper: baseUrl no ha sido configurada. Llame a setBaseUrl(url) o pase baseUrl en options.'));
    }

    const url = new URL(path, activeBase);
    const payload = body !== null ? (typeof body === 'string' ? body : JSON.stringify(body)) : null;

    const reqHeaders = { ...headers };
    if (payload && !reqHeaders['Content-Type']) {
      reqHeaders['Content-Type'] = 'application/json';
    }
    if (payload) {
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request(
      url,
      {
        method,
        headers: reqHeaders,
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          let parsed;
          try {
            parsed = JSON.parse(raw);
          } catch {
            parsed = raw;
          }
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: parsed,
            raw,
          });
        });
      }
    );

    req.on('error', reject);
    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

request.setBaseUrl = setBaseUrl;
Object.defineProperty(request, 'baseUrl', {
  get: () => defaultBaseUrl,
  set: (val) => {
    defaultBaseUrl = val;
  },
});

function createHttpCallMock(expressApp) {
  return {
    async getResponse(method, path, { headers = {}, body = null } = {}) {
      return new Promise((resolve) => {
        const normalizedHeaders = {};
        for (const [k, v] of Object.entries(headers)) {
          normalizedHeaders[k.toLowerCase()] = v;
        }
        const req = {
          method,
          url: path,
          headers: {
            host: 'localhost:5000',
            'content-type': 'application/json',
            ...normalizedHeaders,
          },
          body: body || {},
        };

        const res = {
          statusCode: 200,
          payload: null,
          status(code) {
            this.statusCode = code;
            return this;
          },
          json(data) {
            this.payload = data;
            resolve({ statusCode: this.statusCode, payload: this.payload });
            return this;
          },
          send(data) {
            this.payload = data;
            resolve({ statusCode: this.statusCode, payload: this.payload });
            return this;
          },
          setHeader() {},
          getHeader() {},
        };

        expressApp.handle(req, res, () => {
          resolve({ statusCode: 404, payload: null });
        });
      });
    },
  };
}

function getTestAuthHeaders(authService) {
  const adminToken = authService.generateJwt({
    id: 'seed_admin_c_guzman',
    email: 'c.guzman@duocuc.cl',
    role: 'admin',
    fullName: 'Cristian Guzmán',
    tokenVersion: 0,
  });
  const coordinatorToken = authService.generateJwt({
    id: 'seed_coord_paedis',
    email: 'coord.paedis@duoc.cl',
    role: 'coordinador_paedis',
    fullName: 'Coordinador PAEDIS',
    tokenVersion: 0,
  });
  const studentToken = authService.generateJwt({
    id: 'seed_est_m_contreras',
    email: 'm.contreras@duocuc.cl',
    role: 'estudiante',
    fullName: 'Matías Contreras',
    tokenVersion: 0,
  });

  return {
    adminToken,
    coordinatorToken,
    studentToken,
    adminHeaders: { Authorization: `Bearer ${adminToken}` },
    coordinatorHeaders: { Authorization: `Bearer ${coordinatorToken}` },
    studentHeaders: { Authorization: `Bearer ${studentToken}` },
  };
}

async function createTestServer(expressApp) {
  const server = http.createServer(expressApp);
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const url = `http://127.0.0.1:${server.address().port}`;
  setBaseUrl(url);
  return {
    server,
    baseUrl: url,
    async close() {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
    },
  };
}

module.exports = {
  request,
  setBaseUrl,
  getBaseUrl,
  createHttpCallMock,
  getTestAuthHeaders,
  generateTestToken,
  createTestServer,
  JWT_SECRET,
};
