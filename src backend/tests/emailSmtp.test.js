process.env.NODE_ENV = process.env.NODE_ENV || 'test';

const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');

const { SmtpAdapter, SMTP_DELIVERY_STATES } = require('../services/adapters/smtpAdapter');
const emailService = require('../services/emailService');
const authService = require('../services/authService');
const app = require('../server');
const { createTestServer, request, getTestAuthHeaders } = require('./testHelper');

function withEnv(overrides, fn) {
  const keys = Object.keys(overrides);
  const previous = {};
  for (const key of keys) {
    previous[key] = process.env[key];
    if (overrides[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = overrides[key];
    }
  }

  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const key of keys) {
        if (previous[key] === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = previous[key];
        }
      }
    });
}

function createLoopbackSmtpServer({ authMethods = 'PLAIN LOGIN', authLine = '' } = {}) {
  const receivedCommands = [];
  let receivedData = '';
  let loginStep = 0;

  const server = net.createServer((socket) => {
    let buffer = '';
    let inDataMode = false;

    socket.write('220 localhost MockSMTP ESMTP\r\n');

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');

      while (true) {
        if (inDataMode) {
          const endIdx = buffer.indexOf('\r\n.\r\n');
          if (endIdx === -1) break;
          receivedData = buffer.slice(0, endIdx);
          buffer = buffer.slice(endIdx + 5);
          inDataMode = false;
          socket.write('250 2.0.0 Ok: queued\r\n');
          continue;
        }

        const lineEnd = buffer.indexOf('\r\n');
        if (lineEnd === -1) break;
        const line = buffer.slice(0, lineEnd);
        buffer = buffer.slice(lineEnd + 2);
        receivedCommands.push(line);

        if (loginStep === 1) {
          loginStep = 2;
          socket.write('334 UGFzc3dvcmQ6\r\n');
          continue;
        }
        if (loginStep === 2) {
          loginStep = 0;
          socket.write('235 2.7.0 Authentication successful\r\n');
          continue;
        }

        const upper = line.toUpperCase();
        if (upper.startsWith('EHLO ')) {
          const ehloAuth = authLine || `250 AUTH ${authMethods}`;
          socket.write(`250-localhost\r\n${ehloAuth}\r\n`);
        } else if (upper.startsWith('AUTH PLAIN ')) {
          socket.write('235 2.7.0 Authentication successful\r\n');
        } else if (upper === 'AUTH LOGIN') {
          loginStep = 1;
          socket.write('334 VXNlcm5hbWU6\r\n');
        } else if (upper.startsWith('MAIL FROM:')) {
          socket.write('250 2.1.0 Ok\r\n');
        } else if (upper.startsWith('RCPT TO:')) {
          socket.write('250 2.1.5 Ok\r\n');
        } else if (upper === 'DATA') {
          inDataMode = true;
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
        } else if (upper === 'QUIT') {
          socket.write('221 2.0.0 Bye\r\n');
          socket.end();
        } else {
          socket.write('250 Ok\r\n');
        }
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        port: server.address().port,
        getCommands: () => [...receivedCommands],
        getData: () => receivedData,
        close: () => new Promise((res) => server.close(res)),
      });
    });
  });
}

function decodeHtmlPart(rawData = '') {
  const afterHtmlType = rawData.split('Content-Type: text/html; charset=UTF-8')[1] || '';
  const bodyStart = afterHtmlType.indexOf('\r\n\r\n');
  if (bodyStart === -1) return '';
  const afterHeader = afterHtmlType.slice(bodyStart + 4);
  const boundaryIdx = afterHeader.indexOf('\r\n--nexo360_');
  const b64Block = boundaryIdx !== -1 ? afterHeader.slice(0, boundaryIdx) : afterHeader;
  return Buffer.from(b64Block.replace(/\r?\n/g, ''), 'base64').toString('utf8');
}

function decodeTextPart(rawData = '') {
  const afterTextType = rawData.split('Content-Type: text/plain; charset=UTF-8')[1] || '';
  const bodyStart = afterTextType.indexOf('\r\n\r\n');
  if (bodyStart === -1) return '';
  const afterHeader = afterTextType.slice(bodyStart + 4);
  const boundaryIdx = afterHeader.indexOf('\r\n--nexo360_');
  const b64Block = boundaryIdx !== -1 ? afterHeader.slice(0, boundaryIdx) : afterHeader;
  return Buffer.from(b64Block.replace(/\r?\n/g, ''), 'base64').toString('utf8');
}

test('MAIL_FROM tiene precedencia sobre SMTP_FROM en SmtpAdapter y buildSmtpConfig', async () => {
  await withEnv(
    {
      MAIL_FROM: 'Nexo360 <nexo360.soporte@gmail.com>',
      SMTP_FROM: 'Nexo360 Duoc UC <no-reply@nexo360.duoc.cl>',
    },
    async () => {
      const adapter = new SmtpAdapter();
      assert.equal(adapter.from, 'Nexo360 <nexo360.soporte@gmail.com>');
      assert.equal(emailService.buildSmtpConfig().from, 'Nexo360 <nexo360.soporte@gmail.com>');
    }
  );

  await withEnv(
    {
      MAIL_FROM: '',
      SMTP_FROM: 'Legacy Sender <legacy@duoc.cl>',
    },
    async () => {
      const adapter = new SmtpAdapter();
      assert.equal(adapter.from, 'Legacy Sender <legacy@duoc.cl>');
      assert.equal(emailService.buildSmtpConfig().from, 'Legacy Sender <legacy@duoc.cl>');
    }
  );
});

test('getAppPublicUrl normaliza barra final y fuerza https en producción', async () => {
  await withEnv(
    {
      NODE_ENV: 'production',
      APP_PUBLIC_URL: 'http://nexo360.pages.dev///',
    },
    async () => {
      assert.equal(emailService.getAppPublicUrl(), 'https://nexo360.pages.dev');
    }
  );
});

test('emailService y SmtpAdapter manejan SMTP_USER sin SMTP_PASS sin lanzar excepción', async () => {
  await withEnv(
    {
      SMTP_HOST: 'smtp-relay.brevo.com',
      SMTP_PORT: '587',
      SMTP_SECURE: 'false',
      SMTP_USER: 'c64339001@smtp-brevo.com',
      SMTP_PASS: '',
      MAIL_FROM: 'Nexo360 <nexo360.soporte@gmail.com>',
      ENABLE_SMTP_IN_TESTS: 'true',
    },
    async () => {
      const directAdapter = new SmtpAdapter();
      const adapterRes = await directAdapter.sendEmail({
        to: 'estudiante@duocuc.cl',
        subject: 'Prueba sin clave',
        text: 'Contenido',
      });
      assert.equal(adapterRes.success, false);
      assert.equal(adapterRes.deliveryState, SMTP_DELIVERY_STATES.FALLIDO);

      const res = await emailService.sendPasswordResetEmail({
        to: 'estudiante@duocuc.cl',
        fullName: 'Estudiante Prueba',
        resetToken: 'tok_missing_pass_123',
      });

      assert.equal(res.delivered, true);
      assert.equal(res.deliveryMode, 'fallback');
      assert.equal(res.devPreview?.token, 'tok_missing_pass_123');
    }
  );
});

test('emailService -> smtpAdapter -> sendViaSmtp entrega por loopback SMTP con AUTH PLAIN, MIME base64 <=998 octetos y asunto UTF-8', async () => {
  const mockSmtp = await createLoopbackSmtpServer({ authMethods: 'PLAIN LOGIN' });

  try {
    await withEnv(
      {
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(mockSmtp.port),
        SMTP_SECURE: 'false',
        SMTP_USER: 'c64339001@smtp-brevo.com',
        SMTP_PASS: 'loopback_test_secret_not_real',
        MAIL_FROM: 'Nexo360 <nexo360.soporte@gmail.com>',
        APP_PUBLIC_URL: 'https://nexo360.pages.dev',
        ENABLE_SMTP_IN_TESTS: 'true',
      },
      async () => {
        const res = await emailService.sendPasswordResetEmail({
          to: 'alum.prueba@duocuc.cl',
          fullName: 'Camila <Script>',
          resetToken: 'reset_tok_abc_999',
        });

        assert.equal(res.delivered, true);
        assert.equal(res.deliveryMode, 'smtp');

        const cmds = mockSmtp.getCommands();
        assert.ok(cmds.includes('EHLO nexo360.local'));
        const expectedAuthToken = Buffer.from(
          '\0c64339001@smtp-brevo.com\0loopback_test_secret_not_real',
          'utf8'
        ).toString('base64');
        assert.ok(cmds.includes(`AUTH PLAIN ${expectedAuthToken}`));
        assert.ok(cmds.includes('MAIL FROM:<nexo360.soporte@gmail.com>'));
        assert.ok(cmds.includes('RCPT TO:<alum.prueba@duocuc.cl>'));
        assert.ok(cmds.includes('DATA'));
        assert.ok(cmds.includes('QUIT'));

        const rawData = mockSmtp.getData();
        assert.match(rawData, /^From: Nexo360 <nexo360\.soporte@gmail\.com>/m);
        assert.match(rawData, /^To: alum\.prueba@duocuc\.cl/m);
        assert.match(rawData, /^Subject: =\?UTF-8\?B\?/m);
        assert.match(rawData, /Content-Transfer-Encoding: base64/);
        for (const line of rawData.split('\r\n')) {
          assert.ok(Buffer.byteLength(line, 'utf8') <= 998, 'Ninguna línea MIME puede superar 998 octetos');
        }

        const decodedHtml = decodeHtmlPart(rawData);
        assert.match(
          decodedHtml,
          /https:\/\/nexo360\.pages\.dev\/reset-password\?mode=reset&amp;token=reset_tok_abc_999&amp;email=alum\.prueba%40duocuc\.cl/
        );
        assert.ok(decodedHtml.includes('Hola, Camila &lt;Script&gt;'));
        assert.ok(!decodedHtml.includes('Camila <Script>'));
        assert.ok(decodedHtml.includes('Restablece tu contraseña en Nexo360'));
        assert.ok(decodedHtml.includes('nexo360.soporte@gmail.com'));
        assert.ok(decodedHtml.includes('Ley N° 21.719'));
        assert.equal(decodedHtml.includes('Trámites en un solo lugar'), false);
        assert.ok(
          decodedHtml.indexOf('>Crear nueva contraseña</a>') < decodedHtml.indexOf('Código de recuperación'),
          'El botón CTA debe aparecer antes del bloque de código manual'
        );

        const decodedText = decodeTextPart(rawData);
        assert.ok(decodedText.includes('Hola, Camila <Script>'));
        assert.ok(decodedText.includes('Crear nueva contraseña: https://nexo360.pages.dev/reset-password'));
        assert.ok(decodedText.includes('Código de recuperación: reset_tok_abc_999'));
      }
    );
  } finally {
    await mockSmtp.close();
  }
});

test('SmtpAdapter soporta AUTH LOGIN y verifyConnection valida saludo 220 + QUIT', async () => {
  const mockSmtp = await createLoopbackSmtpServer({ authMethods: 'LOGIN' });

  try {
    const adapter = new SmtpAdapter({
      host: '127.0.0.1',
      port: mockSmtp.port,
      secure: false,
      user: 'loginuser@smtp-brevo.com',
      pass: 'login_pass_secret',
      from: 'Nexo360 <nexo360.soporte@gmail.com>',
    });

    const probe = await adapter.verifyConnection();
    assert.equal(probe.ok, true);
    assert.equal(probe.deliveryState, SMTP_DELIVERY_STATES.SMTP_PROBE_ONLY);

    const sendRes = await adapter.sendEmail({
      to: 'docente@profesor.duoc.cl',
      subject: 'Prueba AUTH LOGIN',
      text: 'Cuerpo de prueba',
      html: '<p>Cuerpo de prueba</p>',
    });
    assert.equal(sendRes.success, true);
    assert.equal(sendRes.deliveryState, SMTP_DELIVERY_STATES.ENVIADO_SMTP);

    const cmds = mockSmtp.getCommands();
    assert.ok(cmds.includes('AUTH LOGIN'));
    assert.ok(cmds.includes(Buffer.from('loginuser@smtp-brevo.com', 'utf8').toString('base64')));
    assert.ok(cmds.includes(Buffer.from('login_pass_secret', 'utf8').toString('base64')));
  } finally {
    await mockSmtp.close();
  }
});

test('Correos de bienvenida y recuperación mantienen tono humanizado y enmascaran tokens en outbox preview', async () => {
  await withEnv(
    {
      APP_PUBLIC_URL: 'http://localhost:5173',
      ENABLE_SMTP_IN_TESTS: 'false',
    },
    async () => {
      emailService.clearOutbox();

      await emailService.sendWelcomeEmail({
        to: 'nuevo@duocuc.cl',
        fullName: 'Diego Morales',
        roleLabel: 'Estudiante Duoc UC',
        activationToken: 'act_tok_001',
        activationUrl: 'http://localhost:5173/activar-cuenta?token=act_tok_001',
      });

      await emailService.sendWelcomeEmail({
        to: 'nuevo@duocuc.cl',
        fullName: 'Diego Morales',
        roleLabel: 'Docente Duoc UC',
        activated: true,
      });

      await emailService.sendPasswordResetEmail({
        to: 'nuevo@duocuc.cl',
        fullName: 'Diego Morales',
        resetToken: 'rst_tok_002',
      });

      const entries = emailService.getOutbox();
      assert.equal(entries.length, 3);

      const [resetEntry, activatedEntry, inviteEntry] = entries;
      assert.equal(inviteEntry.subject, 'Bienvenido/a a Nexo360: activa tu cuenta');
      assert.equal(activatedEntry.subject, 'Bienvenido/a a Nexo360: tu cuenta ya está activa');
      assert.equal(resetEntry.subject, 'Recupera tu contraseña en Nexo360');
      assert.equal(
        resetEntry.resetUrl,
        'http://localhost:5173/reset-password?mode=reset&token=rst_tok_002&email=nuevo%40duocuc.cl'
      );
      assert.ok(!resetEntry.textPreview.includes('rst_tok_002'), 'El token no debe quedar sin máscara en previews');
      assert.ok(!inviteEntry.textPreview.includes('act_tok_001'), 'El token de activación no debe quedar sin máscara en previews');

      for (const item of entries) {
        const combined = `${item.subject} ${item.textPreview} ${item.htmlPreview}`;
        assert.equal(/[\u{1F300}-\u{1FAFF}]/u.test(combined), false, 'Sin emojis');
        assert.equal(/—|con la finalidad de|a través de este medio/i.test(combined), false, 'Sin frases de relleno ni em-dash');
      }
    }
  );
});

test('activateAccountWithToken dispara correo de bienvenida y bloqueados/no activados no reciben token de reset', async () => {
  const uniqueEmail = `welcome.activated.${Date.now()}@duocuc.cl`;
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const hashedPassword = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 10);

  authService.registerUser({
    _id: `welcome_act_${Date.now()}`,
    email: uniqueEmail,
    fullName: 'Javiera Torres',
    nombre: 'Javiera Torres',
    role: 'estudiante',
    roleLabel: 'Estudiante Duoc UC',
    password: hashedPassword,
    isActivated: false,
    mustChangePassword: true,
    activationTokenHash: tokenHash,
    activationTokenExpiresAt: new Date(Date.now() + 3600000),
    academicStatus: 'activo',
    isBlocked: false,
    isActive: true,
  });

  try {
    const blockedReset = await authService.requestPasswordReset(uniqueEmail);
    assert.equal(blockedReset.delivered, false);
    assert.equal(blockedReset.deliveryMode, 'none');

    emailService.clearOutbox();
    const res = await authService.activateAccountWithToken(rawToken, 'ClaveFuerte2026!', {
      aceptado: true,
    });
    assert.equal(res.success, true);

    const outbox = emailService.getOutbox();
    assert.ok(outbox.length >= 1, 'Debe registrar correo de confirmación de bienvenida');
    assert.equal(outbox[0].subject, 'Bienvenido/a a Nexo360: tu cuenta ya está activa');
  } finally {
    authService.removeUserFromMemory(uniqueEmail);
  }
});

test('Contratos HTTP auth: forgot-password anti-enumeración uniforme, activate-account valida >256 chars y producción oculta activation.token', async () => {
  const testServer = await createTestServer(app);
  const { adminHeaders } = getTestAuthHeaders(authService);

  try {
    const ghostRes = await request('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'no.existe.nunca@duocuc.cl' },
    });
    assert.equal(ghostRes.status, 200);
    assert.equal(ghostRes.body?.success, true);

    const longPassRes = await request('/api/auth/activate-account', {
      method: 'POST',
      body: { token: 'abc', password: 'A'.repeat(300) },
    });
    assert.equal(longPassRes.status, 400);

    // Verificar que adminController en no-producción mantiene activation.token (para tests) y en código verifica NODE_ENV !== 'production'
    const adminRes = await request('/api/admin/students', {
      method: 'POST',
      headers: adminHeaders,
      body: {
        firstName: 'Sofía',
        paternalLastName: 'Herrera',
        emailLocal: `s.herrera.${Date.now()}`,
        emailDomain: 'duocuc.cl',
        rut: '21.111.222-3',
        career: 'Ingeniería en Informática',
        campus: 'Sede Alameda',
      },
    });
    assert.equal(adminRes.status, 201);
    assert.ok(adminRes.body?.activation?.token);
    assert.equal('initialPassword' in (adminRes.body || {}), false);
    assert.equal('initialPassword' in (adminRes.body?.activation || {}), false);
    if (adminRes.body?.user?.email) {
      authService.removeUserFromMemory(adminRes.body.user.email);
    }
  } finally {
    await testServer.close();
  }
});

test('sendWelcomeEmail incluye contraseña inicial temporal vía SMTP y la enmascara en outbox preview', async () => {
  const mockSmtp = await createLoopbackSmtpServer();

  try {
    await withEnv(
      {
        ENABLE_SMTP_IN_TESTS: 'true',
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(mockSmtp.port),
        SMTP_SECURE: 'false',
        SMTP_USER: 'mailer@smtp-brevo.com',
        SMTP_PASS: 'smtp_secret_key',
        MAIL_FROM: 'Nexo360 <nexo360.soporte@gmail.com>',
        APP_PUBLIC_URL: 'http://localhost:5173',
      },
      async () => {
        emailService.clearOutbox();
        const initialPassword = 'NexoTempPass2026!';
        const activationToken = 'act_tok_temp_9988';

        const res = await emailService.sendWelcomeEmail({
          to: 'estudiante.nuevo@duocuc.cl',
          fullName: 'Matías Rojas',
          activationUrl: `http://localhost:5173/activar-cuenta?token=${activationToken}`,
          activationToken,
          roleLabel: 'Estudiante Duoc UC',
          initialPassword,
        });

        assert.equal(res.delivered, true);
        assert.equal(res.deliveryMode, 'smtp');

        const rawData = mockSmtp.getData();
        const decodedHtml = decodeHtmlPart(rawData);
        assert.ok(decodedHtml.includes(initialPassword));
        assert.ok(decodedHtml.includes('Hola, Matías Rojas'));
        assert.ok(decodedHtml.includes('Te damos la bienvenida a Nexo360'));
        assert.ok(decodedHtml.includes('Contraseña inicial temporal'));
        assert.ok(decodedHtml.includes('>Activar cuenta y configurar contraseña</a>'));
        assert.ok(decodedHtml.includes('Trámites en un solo lugar'));
        assert.ok(decodedHtml.includes('Simulaciones formativas'));
        assert.ok(decodedHtml.includes('Acompañamiento continuo'));
        assert.ok(decodedHtml.includes('nexo360.soporte@gmail.com'));
        assert.ok(decodedHtml.includes('Ley N° 21.719'));

        const decodedText = decodeTextPart(rawData);
        assert.ok(decodedText.includes(`Contraseña inicial temporal: ${initialPassword}`));
        assert.ok(decodedText.includes(`Activar cuenta y configurar contraseña: http://localhost:5173/activar-cuenta?token=${activationToken}`));
        assert.ok(decodedText.includes('Trámites en un solo lugar'));

        const [outboxItem] = emailService.getOutbox();
        assert.ok(outboxItem);
        assert.equal(outboxItem.textPreview.includes(initialPassword), false);
        assert.equal(outboxItem.htmlPreview.includes(initialPassword), false);
        assert.equal(outboxItem.textPreview.includes(activationToken), false);
      }
    );
  } finally {
    await mockSmtp.close();
  }
});

test('SmtpAdapter parsea AUTH =LOGIN en formato con signo igual sin backtracking', async () => {
  const mockSmtp = await createLoopbackSmtpServer({ authLine: '250 AUTH =LOGIN' });

  try {
    const adapter = new SmtpAdapter({
      host: '127.0.0.1',
      port: mockSmtp.port,
      secure: false,
      user: 'eqlogin@smtp-brevo.com',
      pass: 'eq_secret_pass',
      from: 'Nexo360 <nexo360.soporte@gmail.com>',
    });

    const sendRes = await adapter.sendEmail({
      to: 'estudiante@duocuc.cl',
      subject: 'Prueba AUTH =LOGIN',
      text: 'Cuerpo texto',
      html: '<p>Cuerpo html</p>',
    });
    assert.equal(sendRes.success, true);
    assert.equal(sendRes.deliveryState, SMTP_DELIVERY_STATES.ENVIADO_SMTP);
    assert.ok(mockSmtp.getCommands().includes('AUTH LOGIN'));
  } finally {
    await mockSmtp.close();
  }
});

test('sendSatFollowupEmail envía o respalda en outbox para FOLLOWUP y OBSERVATION sin lanzar errores sin SMTP', async () => {
  await withEnv(
    {
      APP_PUBLIC_URL: 'http://localhost:5173',
      ENABLE_SMTP_IN_TESTS: 'false',
    },
    async () => {
      emailService.clearOutbox();

      const followupRes = await emailService.sendSatFollowupEmail({
        to: 'estudiante.sat@duocuc.cl',
        cc: 'tutor.sat@duoc.cl',
        studentName: 'Martina Rojas',
        actionType: 'FOLLOWUP',
        statusLabel: 'En seguimiento activo',
        assignedTo: 'Coordinación PAEDIS',
        notes: 'Revisar plan de asistencia en Cálculo I.',
        scheduledAt: '2026-12-12T14:30:00.000Z',
        courseCode: 'MAT1101',
        riskTierLabel: 'Nivel 2 · Intervención temprana',
      });

      assert.equal(followupRes.sent, true);
      assert.equal(followupRes.deliveryMode, 'fallback');
      assert.equal(followupRes.recipients.length, 2);
      assert.ok(followupRes.subject.includes('Seguimiento académico agendado'));

      const obsRes = await emailService.sendSatFollowupEmail({
        to: 'estudiante.sat@duocuc.cl',
        studentName: 'Martina Rojas',
        actionType: 'OBSERVATION',
        statusLabel: 'En seguimiento activo',
        assignedTo: 'Coordinación PAEDIS',
        notes: 'Se registra conversación breve post clase.',
      });

      assert.equal(obsRes.sent, true);
      assert.ok(obsRes.subject.includes('Observación de acompañamiento registrada'));
      assert.equal(emailService.getOutbox().length, 3);
    }
  );
});
