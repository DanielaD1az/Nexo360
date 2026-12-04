/**
 * ADAPTADOR DE CORREO INSTITUCIONAL SMTP
 * Envío de notificaciones transaccionales, alertas SAT y credenciales institucionales.
 * Diferencia explícitamente estados de entrega: PREPARADO, ENVIADO_SMTP, MODO_PRUEBA_LOCAL, SMTP_PROBE_ONLY y FALLIDO
 * (nunca declara ENTREGADO sin confirmación DSN).
 */

const crypto = require('node:crypto');
const net = require('node:net');
const tls = require('node:tls');

const SMTP_TIMEOUT_MS = 10000;
const SMTP_SESSION_DEADLINE_MS = 20000;
const DEFAULT_FROM_ADDRESS = 'Nexo360 Duoc UC <no-reply@nexo360.duoc.cl>';

const SMTP_DELIVERY_STATES = Object.freeze({
  PREPARADO: 'PREPARADO',
  ENVIADO_SMTP: 'ENVIADO_SMTP',
  MODO_PRUEBA_LOCAL: 'MODO_PRUEBA_LOCAL',
  SMTP_PROBE_ONLY: 'SMTP_PROBE_ONLY',
  FALLIDO: 'FALLIDO',
});

function stripHeaderNewlines(value = '') {
  return String(value || '').replace(/[\r\n]+/g, ' ').trim();
}

function isValidSingleEmail(email = '') {
  const clean = stripHeaderNewlines(email).toLowerCase();
  if (!clean || clean.includes(',') || clean.includes(';') || /\s/.test(clean)) {
    return false;
  }
  const parts = clean.split('@');
  return parts.length === 2 && parts[0].length > 0 && parts[1].includes('.');
}

function extractAddressOnly(mailbox = '') {
  const str = String(mailbox || '');
  const start = str.indexOf('<');
  const end = str.indexOf('>', start);
  const addr = start !== -1 && end > start ? str.slice(start + 1, end) : str;
  return stripHeaderNewlines(addr);
}

/**
 * Codifica cabeceras con caracteres no ASCII en RFC 2047 UTF-8 Base64 sin partir secuencias UTF-8.
 */
function encodeMimeHeader(value = '') {
  const clean = stripHeaderNewlines(value);
  if (!clean || !/[^\x20-\x7E]/.test(clean)) {
    return clean;
  }

  const maxChunkBytes = 42;
  const encodedWords = [];
  let currentChunk = '';
  let currentBytes = 0;

  for (const char of clean) {
    const charBytes = Buffer.byteLength(char, 'utf8');
    if (currentChunk && currentBytes + charBytes > maxChunkBytes) {
      encodedWords.push(`=?UTF-8?B?${Buffer.from(currentChunk, 'utf8').toString('base64')}?=`);
      currentChunk = char;
      currentBytes = charBytes;
    } else {
      currentChunk += char;
      currentBytes += charBytes;
    }
  }

  if (currentChunk) {
    encodedWords.push(`=?UTF-8?B?${Buffer.from(currentChunk, 'utf8').toString('base64')}?=`);
  }

  return encodedWords.join('\r\n ');
}

function formatFromHeader(from = '') {
  const clean = stripHeaderNewlines(from) || DEFAULT_FROM_ADDRESS;
  const ltIndex = clean.indexOf('<');
  const gtIndex = clean.indexOf('>', ltIndex);
  if (ltIndex > 0 && gtIndex > ltIndex) {
    const displayName = clean.slice(0, ltIndex).trim().replace(/^"|"$/g, '');
    const addr = stripHeaderNewlines(clean.slice(ltIndex + 1, gtIndex));
    if (!displayName) return `<${addr}>`;
    if (/[^\x20-\x7E]/.test(displayName)) {
      return `${encodeMimeHeader(displayName)} <${addr}>`;
    }
    if (/[()<>@,;:\\".\[\]]/.test(displayName)) {
      return `"${displayName.replace(/["\\]/g, '\\$&')}" <${addr}>`;
    }
    return `${displayName} <${addr}>`;
  }
  return clean;
}

function chunkBase64(value = '') {
  const b64 = Buffer.from(String(value || ''), 'utf8').toString('base64');
  const lines = [];
  for (let i = 0; i < b64.length; i += 76) {
    lines.push(b64.slice(i, i + 76));
  }
  return lines.join('\r\n');
}

function popSmtpReply(state) {
  const lines = state.buffer.split('\r\n');
  const completeLines = lines.slice(0, -1);
  const firstCompleteIdx = completeLines.findIndex((line) => /^\d{3}(?: |$)/.test(line));
  if (firstCompleteIdx === -1) return null;

  const replyLines = completeLines.slice(0, firstCompleteIdx + 1);
  state.buffer = lines.slice(firstCompleteIdx + 1).join('\r\n');
  const lastLine = replyLines[replyLines.length - 1];
  return { code: Number(lastLine.slice(0, 3)), raw: replyLines.join('\n') };
}

function createSmtpReader(socket) {
  const state = { buffer: '', waiters: [], closed: false, error: null };

  const rejectAll = (err) => {
    while (state.waiters.length > 0) {
      const waiter = state.waiters.shift();
      waiter.reject(err);
    }
  };

  const onData = (chunk) => {
    state.buffer += chunk.toString('utf8');
    while (state.waiters.length > 0) {
      const reply = popSmtpReply(state);
      if (!reply) break;
      const waiter = state.waiters.shift();
      waiter.resolve(reply);
    }
  };

  const onError = (err) => {
    state.error = err || new Error('SMTP connection error');
    rejectAll(state.error);
  };

  const onClose = () => {
    state.closed = true;
    rejectAll(state.error || new Error('SMTP connection closed'));
  };

  socket.on('data', onData);
  socket.on('error', onError);
  socket.on('close', onClose);

  const nextReply = () =>
    new Promise((resolve, reject) => {
      const immediate = popSmtpReply(state);
      if (immediate) {
        resolve(immediate);
        return;
      }
      if (state.error) {
        reject(state.error);
        return;
      }
      if (state.closed) {
        reject(new Error('SMTP connection closed'));
        return;
      }
      state.waiters.push({ resolve, reject });
    });

  const detach = () => {
    socket.off('data', onData);
    socket.off('error', onError);
    socket.off('close', onClose);
  };

  return { nextReply, detach };
}

function writeSmtpCommand(socket, command, nextReply, expectedCodes) {
  return new Promise((resolve, reject) => {
    socket.write(`${command}\r\n`, 'utf8', (writeErr) => {
      if (writeErr) {
        reject(writeErr);
        return;
      }
      nextReply()
        .then((reply) => {
          if (!expectedCodes.includes(reply.code)) {
            reject(new Error(`Unexpected SMTP status ${reply.code}`));
            return;
          }
          resolve(reply);
        })
        .catch(reject);
    });
  });
}

function connectSmtpSocket(config) {
  const timeoutMs = Number(config.timeoutMs) || SMTP_TIMEOUT_MS;
  return new Promise((resolve, reject) => {
    const socket = config.secure
      ? tls.connect({ host: config.host, port: config.port, servername: config.host })
      : net.createConnection({ host: config.host, port: config.port });
    const eventName = config.secure ? 'secureConnect' : 'connect';
    socket.once(eventName, () => resolve(socket));
    socket.setTimeout(timeoutMs, () => {
      socket.destroy(new Error('SMTP timeout'));
    });
    socket.once('error', (err) => {
      if (!socket.destroyed) socket.destroy();
      reject(err);
    });
  });
}

function upgradeToStartTls(socket, host, timeoutMs = SMTP_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    socket.setTimeout(0);
    const tlsSocket = tls.connect({ socket, servername: host });
    tlsSocket.once('secureConnect', () => resolve(tlsSocket));
    tlsSocket.setTimeout(timeoutMs, () => {
      tlsSocket.destroy(new Error('SMTP TLS timeout'));
    });
    tlsSocket.once('error', (err) => {
      if (!tlsSocket.destroyed) tlsSocket.destroy();
      reject(err);
    });
  });
}

function buildMimeMessage({ from, to, subject, text, html }) {
  const boundary = `nexo360_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const formattedFrom = formatFromHeader(from);
  const safeTo = stripHeaderNewlines(to);
  const encodedSubject = encodeMimeHeader(subject);
  const fromAddr = extractAddressOnly(from) || 'no-reply@nexo360.duoc.cl';
  const fromDomain = fromAddr.includes('@') ? fromAddr.split('@')[1] : 'nexo360.local';
  const messageId = `<${crypto.randomUUID()}@${fromDomain}>`;

  return [
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${messageId}`,
    `From: ${formattedFrom}`,
    `To: ${safeTo}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    chunkBase64(text),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    chunkBase64(html),
    '',
    `--${boundary}--`,
  ].join('\r\n');
}

function parseAuthMechanisms(ehloRaw = '') {
  const mechanisms = new Set();
  for (const line of String(ehloRaw || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!/^\d{3}[-\s]AUTH[\s=]/i.test(trimmed)) continue;
    let start = 8;
    while (start < trimmed.length && (trimmed[start] === '=' || /\s/.test(trimmed[start]))) {
      start += 1;
    }
    const payload = trimmed.slice(start);
    if (!payload) continue;
    for (const mech of payload.split(/\s+/)) {
      if (mech) mechanisms.add(mech.toUpperCase());
    }
  }
  return mechanisms;
}

function supportsStartTlsCapability(ehloRaw = '') {
  return /^\d{3}[-\s]STARTTLS\b/im.test(String(ehloRaw || ''));
}

function isLocalhostRelay(host = '') {
  const normalized = String(host || '').trim().toLowerCase();
  return normalized === '127.0.0.1' || normalized === 'localhost' || normalized === '::1';
}

async function negotiateStartTls(socket, config, initialReader, ehloRaw) {
  const isProd = process.env.NODE_ENV === 'production';
  const requireTls = Boolean(
    isProd || config.requireTls || (config.user && config.pass && !isLocalhostRelay(config.host))
  );
  if (config.secure) {
    return {
      activeSocket: socket,
      activeNextReply: initialReader.nextReply,
      activeDetach: initialReader.detach,
      ehloRaw,
    };
  }
  if (!supportsStartTlsCapability(ehloRaw)) {
    if (requireTls) {
      throw new Error('El servidor SMTP no soporta STARTTLS y el cifrado TLS es obligatorio para autenticar.');
    }
    return {
      activeSocket: socket,
      activeNextReply: initialReader.nextReply,
      activeDetach: initialReader.detach,
      ehloRaw,
    };
  }
  await writeSmtpCommand(socket, 'STARTTLS', initialReader.nextReply, [220]);
  initialReader.detach();
  const tlsSocket = await upgradeToStartTls(socket, config.host, Number(config.timeoutMs) || SMTP_TIMEOUT_MS);
  const tlsReader = createSmtpReader(tlsSocket);
  const postTlsEhlo = await writeSmtpCommand(tlsSocket, 'EHLO nexo360.local', tlsReader.nextReply, [250]);
  return {
    activeSocket: tlsSocket,
    activeNextReply: tlsReader.nextReply,
    activeDetach: tlsReader.detach,
    ehloRaw: postTlsEhlo.raw,
  };
}

async function authenticateSmtp(socket, config, nextReply, ehloRaw) {
  if (!config.user || !config.pass) return;

  const isEncrypted = Boolean(config.secure || (socket instanceof tls.TLSSocket && socket.encrypted));
  const requireTls = Boolean(
    process.env.NODE_ENV === 'production' || config.requireTls || !isLocalhostRelay(config.host)
  );
  if (!isEncrypted && requireTls) {
    throw new Error('La autenticación SMTP requiere obligatoriamente una conexión cifrada (TLS o STARTTLS).');
  }

  const mechanisms = parseAuthMechanisms(ehloRaw);
  if (mechanisms.size > 0 && !mechanisms.has('PLAIN') && !mechanisms.has('LOGIN')) {
    throw new Error('El servidor SMTP no ofrece autenticación PLAIN ni LOGIN.');
  }

  if (!mechanisms.has('PLAIN') && mechanisms.has('LOGIN')) {
    await writeSmtpCommand(socket, 'AUTH LOGIN', nextReply, [334]);
    await writeSmtpCommand(socket, Buffer.from(config.user, 'utf8').toString('base64'), nextReply, [334]);
    await writeSmtpCommand(socket, Buffer.from(config.pass, 'utf8').toString('base64'), nextReply, [235]);
    return;
  }

  const token = Buffer.from(`\0${config.user}\0${config.pass}`, 'utf8').toString('base64');
  await writeSmtpCommand(socket, `AUTH PLAIN ${token}`, nextReply, [235]);
}

async function sendViaSmtp(config, mail) {
  let socket = await connectSmtpSocket(config);
  let activeDetach = null;
  const deadlineMs = Math.max(Number(config.timeoutMs) || SMTP_TIMEOUT_MS, SMTP_SESSION_DEADLINE_MS);
  const deadlineTimer = setTimeout(() => {
    if (!socket.destroyed) socket.destroy(new Error('SMTP session deadline exceeded'));
  }, deadlineMs);
  if (typeof deadlineTimer.unref === 'function') deadlineTimer.unref();

  try {
    const initialReader = createSmtpReader(socket);
    activeDetach = initialReader.detach;

    const greeting = await initialReader.nextReply();
    if (greeting.code !== 220) throw new Error(`SMTP greeting rejected (${greeting.code})`);

    const ehlo = await writeSmtpCommand(socket, 'EHLO nexo360.local', initialReader.nextReply, [250]);
    const tlsState = await negotiateStartTls(socket, config, initialReader, ehlo.raw);
    socket = tlsState.activeSocket;
    activeDetach = tlsState.activeDetach;

    await authenticateSmtp(socket, config, tlsState.activeNextReply, tlsState.ehloRaw);

    const fromAddr = extractAddressOnly(config.from);
    const toAddr = extractAddressOnly(mail.to);
    await writeSmtpCommand(socket, `MAIL FROM:<${fromAddr}>`, tlsState.activeNextReply, [250]);
    await writeSmtpCommand(socket, `RCPT TO:<${toAddr}>`, tlsState.activeNextReply, [250, 251]);
    await writeSmtpCommand(socket, 'DATA', tlsState.activeNextReply, [354]);

    const payload = buildMimeMessage({ from: config.from, ...mail });
    await writeSmtpCommand(socket, `${payload}\r\n.`, tlsState.activeNextReply, [250]);
    await writeSmtpCommand(socket, 'QUIT', tlsState.activeNextReply, [221, 250]).catch(() => {});
  } finally {
    clearTimeout(deadlineTimer);
    if (activeDetach) activeDetach();
    if (!socket.destroyed) socket.destroy();
  }
}

class SmtpAdapter {
  constructor(options = {}) {
    this._host = options.host;
    this._port = options.port;
    this._user = options.user;
    this._pass = options.pass;
    this._from = options.from;
    this._secure = options.secure;
    this.timeoutMs = options.timeoutMs || SMTP_TIMEOUT_MS;
    this._sendSmtpFn = options.sendSmtpFn || null;
    this._verifySmtpFn = options.verifySmtpFn || null;
  }

  get host() {
    return String(this._host ?? process.env.SMTP_HOST ?? '').trim();
  }

  get port() {
    return Number(this._port ?? (process.env.SMTP_PORT || 587));
  }

  get user() {
    return String(this._user ?? process.env.SMTP_USER ?? '').trim();
  }

  get pass() {
    return String(this._pass ?? process.env.SMTP_PASS ?? '');
  }

  get from() {
    return stripHeaderNewlines(
      this._from ?? (process.env.MAIL_FROM || process.env.SMTP_FROM || DEFAULT_FROM_ADDRESS)
    );
  }

  get secure() {
    if (typeof this._secure === 'boolean') return this._secure;
    return process.env.SMTP_SECURE === 'true' || this.port === 465;
  }

  isConfigured() {
    return Boolean(this.host && this.host.length > 3 && this.user);
  }

  hasAuthCredentials() {
    return Boolean(!this.user || this.pass);
  }

  /**
   * Prepara el mensaje validando cabeceras sin despacharlo aún.
   */
  prepareEmail({ to, subject, text = '', html = '', metadata = {} }) {
    const cleanTo = stripHeaderNewlines(to).toLowerCase();
    const cleanSubject = stripHeaderNewlines(subject);
    if (!isValidSingleEmail(cleanTo) || !cleanSubject) {
      return {
        success: false,
        deliveryState: SMTP_DELIVERY_STATES.FALLIDO,
        status: SMTP_DELIVERY_STATES.FALLIDO,
        dsnVerified: false,
        deliveredToRelay: false,
        error: 'Destinatario y asunto válidos son obligatorios.',
      };
    }

    return {
      success: true,
      deliveryState: SMTP_DELIVERY_STATES.PREPARADO,
      status: SMTP_DELIVERY_STATES.PREPARADO,
      dsnVerified: false,
      deliveredToRelay: false,
      envelope: {
        from: this.from,
        to: cleanTo,
        subject: cleanSubject,
        text,
        html,
        metadata,
      },
    };
  }

  /**
   * Envía un correo institucional delegando en el transporte SMTP operativo real.
   * Diferencia MODO_PRUEBA_LOCAL, ENVIADO_SMTP y FALLIDO.
   */
  async sendEmail({ to, subject, text = '', html = '', metadata = {}, forceLocalPreview = false }) {
    const prepared = this.prepareEmail({ to, subject, text, html, metadata });
    if (!prepared.success) {
      return prepared;
    }

    if (!this.isConfigured() || forceLocalPreview) {
      return {
        success: true,
        configured: this.isConfigured(),
        deliveryState: SMTP_DELIVERY_STATES.MODO_PRUEBA_LOCAL,
        status: SMTP_DELIVERY_STATES.MODO_PRUEBA_LOCAL,
        deliveredToRelay: false,
        dsnVerified: false,
        message: 'Correo registrado en modo prueba local (sin envío por servidor SMTP).',
        envelope: prepared.envelope,
      };
    }

    if (process.env.NODE_ENV === 'production' && !this.secure && (this.port === 25 || this.port === 80) && this.user) {
      return {
        success: false,
        configured: true,
        deliveryState: SMTP_DELIVERY_STATES.FALLIDO,
        status: SMTP_DELIVERY_STATES.FALLIDO,
        deliveredToRelay: false,
        dsnVerified: false,
        error: 'La autenticación SMTP sobre conexiones no cifradas está prohibida en producción (se requiere TLS/STARTTLS).',
      };
    }

    if (!this._sendSmtpFn && !this.hasAuthCredentials()) {
      return {
        success: false,
        configured: false,
        deliveryState: SMTP_DELIVERY_STATES.FALLIDO,
        status: SMTP_DELIVERY_STATES.FALLIDO,
        deliveredToRelay: false,
        dsnVerified: false,
        error: 'SMTP_USER configurado sin SMTP_PASS; falta credencial de autenticación SMTP.',
      };
    }

    try {
      if (this._sendSmtpFn) {
        await this._sendSmtpFn({
          host: this.host,
          port: this.port,
          secure: this.secure,
          user: this.user,
          pass: this.pass,
          from: this.from,
          ...prepared.envelope,
        });
      } else {
        await sendViaSmtp(
          {
            host: this.host,
            port: this.port,
            secure: this.secure,
            user: this.user,
            pass: this.pass,
            from: this.from,
            timeoutMs: this.timeoutMs,
          },
          prepared.envelope
        );
      }

      return {
        success: true,
        configured: true,
        deliveryState: SMTP_DELIVERY_STATES.ENVIADO_SMTP,
        status: SMTP_DELIVERY_STATES.ENVIADO_SMTP,
        deliveredToRelay: true,
        dsnVerified: false,
        message: 'Mensaje aceptado por el servidor SMTP (sin confirmación DSN de entrega en buzón).',
        envelope: prepared.envelope,
      };
    } catch (err) {
      return {
        success: false,
        configured: true,
        deliveryState: SMTP_DELIVERY_STATES.FALLIDO,
        status: SMTP_DELIVERY_STATES.FALLIDO,
        deliveredToRelay: false,
        dsnVerified: false,
        error: err.message,
      };
    }
  }

  async _probeSmtpConnection() {
    const socket = await connectSmtpSocket({
      host: this.host,
      port: this.port,
      secure: this.secure,
      timeoutMs: this.timeoutMs,
    });
    const reader = createSmtpReader(socket);
    try {
      const greeting = await reader.nextReply();
      if (greeting.code !== 220) {
        throw new Error(`SMTP greeting rejected (${greeting.code})`);
      }
      await writeSmtpCommand(socket, 'QUIT', reader.nextReply, [221, 250]).catch(() => {});
    } finally {
      reader.detach();
      if (!socket.destroyed) socket.destroy();
    }
  }

  /**
   * Diagnóstico de conectividad SMTP (probe de conexión y saludo inicial, sin despacho de correo).
   */
  async verifyConnection() {
    if (!this.isConfigured()) {
      return {
        ok: false,
        configured: false,
        deliveryState: SMTP_DELIVERY_STATES.MODO_PRUEBA_LOCAL,
        deliveredToRelay: false,
        message: 'Servidor SMTP no configurado.',
      };
    }

    try {
      if (this._verifySmtpFn) {
        await this._verifySmtpFn();
      } else {
        await this._probeSmtpConnection();
      }
      return {
        ok: true,
        configured: true,
        deliveryState: SMTP_DELIVERY_STATES.SMTP_PROBE_ONLY,
        deliveredToRelay: false,
        message: 'Conectividad SMTP verificada (prueba de socket y saludo, sin despacho de correo).',
      };
    } catch (err) {
      return {
        ok: false,
        configured: true,
        deliveryState: SMTP_DELIVERY_STATES.FALLIDO,
        deliveredToRelay: false,
        error: err.message,
      };
    }
  }
}

module.exports = new SmtpAdapter();
module.exports.SmtpAdapter = SmtpAdapter;
module.exports.SMTP_DELIVERY_STATES = SMTP_DELIVERY_STATES;
module.exports.sendViaSmtp = sendViaSmtp;
module.exports.buildMimeMessage = buildMimeMessage;
module.exports.encodeMimeHeader = encodeMimeHeader;
module.exports.stripHeaderNewlines = stripHeaderNewlines;
module.exports.DEFAULT_FROM_ADDRESS = DEFAULT_FROM_ADDRESS;
