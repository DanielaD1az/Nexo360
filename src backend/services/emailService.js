const {
  SmtpAdapter,
  SMTP_DELIVERY_STATES,
  sendViaSmtp,
  stripHeaderNewlines,
  DEFAULT_FROM_ADDRESS,
} = require('./adapters/smtpAdapter');

const MAX_OUTBOX_ITEMS = 50;
const WEBHOOK_TIMEOUT_MS = 10000;
const SUPPORT_EMAIL = 'nexo360.soporte@gmail.com';
const outbox = [];

/**
 * Escapa caracteres especiales HTML para evitar inyección en plantillas de correo.
 */
function escapeHtml(value = '') {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Enmascara una dirección de correo para almacenamiento seguro en outbox y previews.
 */
function maskEmail(email = '') {
  const clean = String(email || '').trim().toLowerCase();
  const atIndex = clean.indexOf('@');
  if (atIndex <= 0) return '***';
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function getAppPublicUrl() {
  const raw = process.env.APP_PUBLIC_URL || process.env.FRONTEND_URL || 'http://localhost:5173';
  let clean = String(raw).trim();
  while (clean.endsWith('/')) {
    clean = clean.slice(0, -1);
  }
  if (process.env.NODE_ENV === 'production' && !clean.startsWith('https://')) {
    clean = clean.replace(/^http:\/\//i, 'https://');
  }
  return clean;
}

function buildResetUrl(email, resetToken) {
  const baseUrl = getAppPublicUrl();
  const params = new URLSearchParams({
    mode: 'reset',
    token: String(resetToken || ''),
    email: String(email || '').trim().toLowerCase(),
  });
  return `${baseUrl}/reset-password?${params.toString()}`;
}

function maskSecretInPreview(text = '', secret = '') {
  const secrets = Array.isArray(secret) ? secret : [secret];
  let result = String(text || '');
  for (const item of secrets) {
    if (item) {
      result = result.split(String(item)).join('***');
    }
  }
  return result;
}

function recordOutboxEntry({
  to,
  subject,
  text,
  html,
  resetUrl,
  resetToken,
  deliveryMode,
  secretToMask = '',
}) {
  const isProd = process.env.NODE_ENV === 'production';
  const safeText = maskSecretInPreview(text, secretToMask).slice(0, 400);
  const safeHtml = maskSecretInPreview(html, secretToMask).slice(0, 600);

  const entry = {
    recipient: maskEmail(to),
    subject: stripHeaderNewlines(subject),
    textPreview: safeText,
    htmlPreview: safeHtml,
    ...(isProd ? {} : { resetUrl, resetToken }),
    timestamp: new Date().toISOString(),
    deliveryMode,
  };

  outbox.unshift(entry);
  if (outbox.length > MAX_OUTBOX_ITEMS) {
    outbox.pop();
  }
  return entry;
}

function buildSmtpConfig() {
  const host = String(process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '');
  const from = stripHeaderNewlines(
    process.env.MAIL_FROM || process.env.SMTP_FROM || DEFAULT_FROM_ADDRESS
  );
  return { host, port, secure, user, pass, from };
}

const PILLAR_ICONS = {
  tasks:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#002B49" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="4" rx="1"/><path d="M9 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3"/><path d="m9 14 2 2 4-4"/></svg>',
  sim:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#002B49" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 18v3"/><path d="m9 11 2 2 4-4"/></svg>',
  support:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#002B49" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>',
};

const WELCOME_PILLARS = [
  {
    icon: 'tasks',
    title: 'Trámites en un solo lugar',
    description: 'Gestiona solicitudes académicas y apoyos PAEDIS sin filas.',
  },
  {
    icon: 'sim',
    title: 'Simulaciones formativas',
    description: 'Practica Toma de Ramos y servicios antes del proceso real.',
  },
  {
    icon: 'support',
    title: 'Acompañamiento continuo',
    description: 'Recibe seguimiento y apoyo oportuno durante tu semestre.',
  },
];

function buildPillarsHtml(pillars = []) {
  if (!Array.isArray(pillars) || pillars.length === 0) return '';
  const columnsHtml = pillars
    .map((pillar) => {
      const iconSvg = PILLAR_ICONS[pillar.icon] || PILLAR_ICONS.tasks;
      return `
                <td width="33.33%" valign="top" style="padding: 8px 6px; text-align: center;">
                  <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin: 0 auto 10px auto;">
                    <tr>
                      <td align="center" valign="middle" width="44" height="44" style="width: 44px; height: 44px; border-radius: 22px; background-color: #EDF4FB; border: 1px solid #D5E2EE; text-align: center;">
                        ${iconSvg}
                      </td>
                    </tr>
                  </table>
                  <p style="margin: 0 0 4px 0; font-size: 13px; font-weight: 700; color: #002B49; line-height: 1.35;">${escapeHtml(pillar.title)}</p>
                  <p style="margin: 0; font-size: 12px; color: #475569; line-height: 1.45;">${escapeHtml(pillar.description)}</p>
                </td>`;
    })
    .join('');

  return `
          <div style="margin: 24px 0 0 0; padding: 22px 0 0 0; border-top: 1px solid #E2ECF5;">
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
              <tr>${columnsHtml}
              </tr>
            </table>
          </div>`;
}

function renderInstitutionalEmailHtml({
  title,
  greetingName,
  preheader = '',
  paragraphs = [],
  ctaLabel = '',
  ctaUrl = '',
  codeLabel = '',
  codeValue = '',
  codeNote = '',
  codeBeforeCta = false,
  pillars = [],
}) {
  const safeTitle = escapeHtml(title);
  const safeGreetingName = escapeHtml(greetingName || 'Usuario Duoc UC');
  const safePreheader = escapeHtml(preheader || title);
  const validCtaUrl = /^https?:\/\//i.test(String(ctaUrl || '').trim())
    ? String(ctaUrl).trim()
    : '';
  const safeCtaUrl = escapeHtml(validCtaUrl);
  const safeCtaLabel = escapeHtml(ctaLabel);
  const safeCodeLabel = escapeHtml(codeLabel);
  const safeCodeValue = escapeHtml(codeValue);
  const safeCodeNote = escapeHtml(codeNote);
  const safeSupportEmail = escapeHtml(SUPPORT_EMAIL);

  const paragraphsHtml = paragraphs
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin: 0 0 14px 0; color: #334155; font-size: 15px; line-height: 1.65; text-align: center;">${escapeHtml(p)}</p>`
    )
    .join('\n          ');

  const ctaHtml =
    validCtaUrl && safeCtaLabel
      ? `
          <div style="margin: 22px 0 18px 0; text-align: center;">
            <a href="${safeCtaUrl}" style="display: inline-block; background-color: #002B49; color: #FFFFFF; text-decoration: none; font-weight: 700; font-size: 15px; padding: 14px 32px; border-radius: 999px;">${safeCtaLabel}</a>
          </div>`
      : '';

  const codeHtml = safeCodeValue
    ? `
          <div style="margin: 18px 0; padding: 16px 18px; background-color: #F4F8FC; border: 1px solid #CFE0F0; border-radius: 12px; text-align: center;">
            <p style="margin: 0 0 6px 0; font-size: 12px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.04em;">${safeCodeLabel || 'Código de recuperación'}</p>
            <p style="margin: 0; font-family: Consolas, Monaco, monospace; font-size: 16px; font-weight: 700; color: #002B49; word-break: break-all;">${safeCodeValue}</p>${
              safeCodeNote
                ? `\n            <p style="margin: 8px 0 0 0; font-size: 12px; color: #475569; line-height: 1.45;">${safeCodeNote}</p>`
                : ''
            }
          </div>`
    : '';

  const actionBlocksHtml = codeBeforeCta ? `${codeHtml}${ctaHtml}` : `${ctaHtml}${codeHtml}`;
  const pillarsHtml = buildPillarsHtml(pillars);

  const fallbackLinkHtml = validCtaUrl
    ? `<p style="margin: 0 0 10px 0; font-size: 12px; color: #64748B; line-height: 1.5; word-break: break-all;">Si el botón no abre, copia y pega este enlace en tu navegador:<br /><a href="${safeCtaUrl}" style="color: #00529B; text-decoration: underline;">${safeCtaUrl}</a></p>`
    : '';

  return `
<!DOCTYPE html>
<html lang="es">
  <body style="margin: 0; padding: 24px 12px; background-color: #EEF3F8; font-family: Arial, Helvetica, sans-serif; color: #1E293B;">
    <div style="display: none; max-height: 0; overflow: hidden; mso-hide: all;">${safePreheader}</div>
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; margin: 0 auto;">
      <tr>
        <td style="padding: 0 8px 14px 8px;">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
            <tr>
              <td align="left" style="font-size: 13px; font-weight: 600; color: #334155;">Hola, ${safeGreetingName}</td>
              <td align="right" style="font-size: 12px; color: #64748B;">Nexo360, Duoc UC Sede Alameda</td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="background-color: #002B49; border-top: 4px solid #FFB800; border-radius: 16px 16px 0 0; padding: 28px 24px 0 24px;">
          <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin: 0 auto 20px auto;">
            <tr>
              <td align="center" valign="middle" width="60" height="60" style="width: 60px; height: 60px; border-radius: 30px; background-color: #FFFFFF; border: 2px solid #FFB800; font-size: 16px; font-weight: 800; color: #002B49; letter-spacing: 0.02em; text-align: center;">N360</td>
            </tr>
          </table>
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
            <tr>
              <td style="background-color: #FFFFFF; border-radius: 14px 14px 0 0; border-top: 1px solid #D8E4F0; border-left: 1px solid #D8E4F0; border-right: 1px solid #D8E4F0; padding: 28px 28px 10px 28px; text-align: center;">
                <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #002B49; line-height: 1.3;">${safeTitle}</h1>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="background-color: #EEF3F8; padding: 0 24px 0 24px;">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color: #FFFFFF; border-radius: 0 0 14px 14px; border: 1px solid #D8E4F0; border-top: 0; box-shadow: 0 12px 28px rgba(0, 43, 73, 0.08);">
            <tr>
              <td style="padding: 8px 28px 28px 28px;">
                ${paragraphsHtml}${actionBlocksHtml}${pillarsHtml}
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding: 20px 16px 8px 16px; text-align: center;">
          <div style="border-top: 1px solid #D8E4F0; padding-top: 18px;">
            ${fallbackLinkHtml}
            <p style="margin: 0 0 8px 0; font-size: 12px; color: #475569; line-height: 1.5;">¿Necesitas ayuda? Escríbenos a <a href="mailto:${safeSupportEmail}" style="color: #00529B; font-weight: 600; text-decoration: underline;">${safeSupportEmail}</a>.</p>
            <p style="margin: 0; font-size: 11px; color: #64748B; line-height: 1.5;">Este correo se envió automáticamente desde Nexo360, Duoc UC Sede Alameda. Resguardamos tus datos personales conforme a la Ley N° 21.719 de Protección de Datos Personales.</p>
          </div>
        </td>
      </tr>
    </table>
  </body>
</html>
  `.trim();
}

async function sendViaWebhook(webhookUrl, mail) {
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(mail),
    signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error('Webhook delivery rejected');
  }
}

async function tryExternalDelivery(smtpConfig, webhookUrl, mail) {
  if (process.env.NODE_ENV === 'test' && process.env.ENABLE_SMTP_IN_TESTS !== 'true') {
    return 'fallback';
  }

  if (smtpConfig.host) {
    if (smtpConfig.user && !smtpConfig.pass) {
      console.error('[EmailService] SMTP_USER configurado sin SMTP_PASS; usando respaldo local hasta configurar la clave.');
      return 'fallback';
    }

    if (smtpConfig.user) {
      const adapter = new SmtpAdapter({
        host: smtpConfig.host,
        port: smtpConfig.port,
        secure: smtpConfig.secure,
        user: smtpConfig.user,
        pass: smtpConfig.pass,
        from: smtpConfig.from,
      });
      const res = await adapter.sendEmail({
        to: mail.to,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
      });
      if (res.deliveryState === SMTP_DELIVERY_STATES.ENVIADO_SMTP) {
        console.log(`[EmailService] Correo enviado vía SMTP a ${maskEmail(mail.to)} (${smtpConfig.host}:${smtpConfig.port}).`);
        return 'smtp';
      }
      console.error(`[EmailService] Entrega SMTP fallida a ${maskEmail(mail.to)} (${res.error || 'error desconocido'}); aplicando respaldo local.`);
      return 'fallback';
    }

    try {
      await sendViaSmtp(smtpConfig, mail);
      console.log(`[EmailService] Correo enviado vía SMTP a ${maskEmail(mail.to)} (${smtpConfig.host}:${smtpConfig.port}).`);
      return 'smtp';
    } catch (err) {
      console.error(`[EmailService] Entrega SMTP fallida a ${maskEmail(mail.to)} (${err?.message || 'error desconocido'}); aplicando respaldo local.`);
      return 'fallback';
    }
  }

  if (webhookUrl) {
    try {
      await sendViaWebhook(webhookUrl, { from: smtpConfig.from, ...mail });
      console.log(`[EmailService] Correo enviado vía webhook a ${maskEmail(mail.to)}.`);
      return 'smtp';
    } catch (err) {
      console.error(`[EmailService] Webhook de correo no disponible para ${maskEmail(mail.to)} (${err?.message || 'error desconocido'}); aplicando respaldo local.`);
      return 'fallback';
    }
  }

  return 'fallback';
}

async function dispatchEmail({ to, subject, text, html, resetToken, resetUrl, secretToMask = '' }) {
  const cleanTo = stripHeaderNewlines(to).toLowerCase();
  if (!cleanTo) {
    return { delivered: false, deliveryMode: 'fallback', devPreview: null };
  }

  const smtpConfig = buildSmtpConfig();
  const webhookUrl = String(process.env.EMAIL_WEBHOOK_URL || '').trim();
  const deliveryMode = await tryExternalDelivery(smtpConfig, webhookUrl, {
    to: cleanTo,
    subject,
    text,
    html,
  });

  const entry = recordOutboxEntry({
    to: cleanTo,
    subject,
    text,
    html,
    resetUrl,
    resetToken,
    deliveryMode,
    secretToMask,
  });

  const isProd = process.env.NODE_ENV === 'production';
  const delivered = deliveryMode === 'smtp' || (!isProd && deliveryMode === 'fallback');
  return {
    delivered,
    deliveryMode: deliveryMode === 'fallback' && isProd ? 'unconfigured_smtp' : deliveryMode,
    devPreview:
      !isProd && deliveryMode === 'fallback'
        ? {
            recipient: entry.recipient,
            subject: entry.subject,
            token: resetToken,
            resetUrl,
          }
        : null,
  };
}

function buildPlainTextFooter(actionLabel, actionUrl) {
  const lines = [];
  if (actionLabel && actionUrl) {
    lines.push(`${actionLabel}: ${actionUrl}`);
  }
  lines.push(
    '',
    `¿Necesitas ayuda? Escríbenos a ${SUPPORT_EMAIL}.`,
    'Este correo se envió automáticamente desde Nexo360, Duoc UC Sede Alameda. Resguardamos tus datos personales conforme a la Ley N° 21.719 de Protección de Datos Personales.'
  );
  return lines;
}

/**
 * Envía el correo de bienvenida institucional: invitación a activar cuenta o confirmación tras activarla.
 */
async function sendWelcomeEmail({
  to,
  fullName,
  activationUrl,
  activationToken,
  resetToken,
  roleLabel,
  initialPassword,
  activated = false,
}) {
  const cleanTo = stripHeaderNewlines(to).toLowerCase();
  const displayName = String(fullName || 'Usuario Duoc UC').trim();
  const displayRole = String(roleLabel || 'Miembro Institucional').trim();
  const targetUrl = activationUrl || (resetToken ? buildResetUrl(cleanTo, resetToken) : '');
  const isActivatedConfirmation = activated || !targetUrl;
  const pillarsText = WELCOME_PILLARS.map((p) => `- ${p.title}: ${p.description}`);

  if (isActivatedConfirmation) {
    const loginUrl = `${getAppPublicUrl()}/login`;
    const includeInitialPassword = !activated && Boolean(initialPassword);
    const subject = 'Bienvenido/a a Nexo360: tu cuenta ya está activa';
    const title = 'Te damos la bienvenida a Nexo360';
    const paragraphs = [
      `Tu cuenta en Nexo360 para Duoc UC, Sede Alameda ya quedó activa con el perfil ${displayRole} para el correo ${cleanTo}.`,
      includeInitialPassword
        ? 'Usa la contraseña inicial temporal que aparece abajo para entrar y cámbiala por una contraseña personal al iniciar sesión.'
        : 'Ya puedes entrar con la contraseña que elegiste para usar los servicios y simuladores de tu sede.',
      `Si tú no activaste esta cuenta, avísanos de inmediato escribiendo a ${SUPPORT_EMAIL}.`,
    ];

    const text = [
      `Hola, ${displayName}`,
      '',
      title,
      '',
      ...paragraphs,
      ...(includeInitialPassword
        ? [
            '',
            `Contraseña inicial temporal: ${initialPassword}`,
            'Cámbiala por una contraseña personal la primera vez que inicies sesión.',
          ]
        : []),
      '',
      'Lo que encuentras en Nexo360:',
      ...pillarsText,
      '',
      ...buildPlainTextFooter('Entrar a Nexo360', loginUrl),
    ].join('\n');

    const html = renderInstitutionalEmailHtml({
      title,
      greetingName: displayName,
      preheader: `Tu cuenta de Nexo360 para ${cleanTo} ya está lista para ingresar.`,
      paragraphs,
      ctaLabel: 'Entrar a Nexo360',
      ctaUrl: loginUrl,
      codeLabel: includeInitialPassword ? 'Contraseña inicial temporal' : '',
      codeValue: includeInitialPassword ? initialPassword : '',
      codeNote: includeInitialPassword
        ? 'Cámbiala por una contraseña personal la primera vez que inicies sesión.'
        : '',
      codeBeforeCta: true,
      pillars: WELCOME_PILLARS,
    });

    return dispatchEmail({
      to: cleanTo,
      subject,
      text,
      html,
      resetToken: undefined,
      resetUrl: loginUrl,
      secretToMask: initialPassword || '',
    });
  }

  const subject = 'Bienvenido/a a Nexo360: activa tu cuenta';
  const title = 'Te damos la bienvenida a Nexo360';
  const paragraphs = [
    `Ya creamos tu cuenta en Nexo360 para Duoc UC, Sede Alameda, con el perfil ${displayRole}. Tu correo de acceso es ${cleanTo}.`,
    initialPassword
      ? 'Usa la contraseña inicial temporal que aparece abajo para entrar por primera vez y cámbiala apenas ingreses. Si prefieres, también puedes activar tu cuenta y elegir tu propia clave desde el botón; el enlace dura 48 horas.'
      : 'Para entrar por primera vez, activa tu cuenta y crea tu contraseña personal desde el botón de abajo. El enlace dura 48 horas.',
  ];

  const text = [
    `Hola, ${displayName}`,
    '',
    title,
    '',
    ...paragraphs,
    ...(initialPassword
      ? [
          '',
          `Contraseña inicial temporal: ${initialPassword}`,
          'Cámbiala por una contraseña personal la primera vez que inicies sesión.',
        ]
      : []),
    '',
    'Lo que encuentras en Nexo360:',
    ...pillarsText,
    '',
    ...buildPlainTextFooter('Activar cuenta y configurar contraseña', targetUrl),
  ].join('\n');

  const html = renderInstitutionalEmailHtml({
    title,
    greetingName: displayName,
    preheader: initialPassword
      ? `Tu cuenta de Nexo360 para ${cleanTo} está lista. Revisa tu contraseña inicial temporal.`
      : `Activa tu cuenta de Nexo360 para ${cleanTo}.`,
    paragraphs,
    ctaLabel: 'Activar cuenta y configurar contraseña',
    ctaUrl: targetUrl,
    codeLabel: initialPassword ? 'Contraseña inicial temporal' : '',
    codeValue: initialPassword || '',
    codeNote: initialPassword
      ? 'Cámbiala por una contraseña personal la primera vez que inicies sesión.'
      : '',
    codeBeforeCta: true,
    pillars: WELCOME_PILLARS,
  });

  const tokenSecret = activationToken || resetToken || '';
  return dispatchEmail({
    to: cleanTo,
    subject,
    text,
    html,
    resetToken: activationToken || resetToken,
    resetUrl: targetUrl,
    secretToMask: [tokenSecret, initialPassword].filter(Boolean),
  });
}

/**
 * Envía un correo de recuperación de contraseña con token criptográfico de un solo uso.
 */
async function sendPasswordResetEmail({ to, fullName, resetToken }) {
  const cleanTo = stripHeaderNewlines(to).toLowerCase();
  const displayName = String(fullName || 'Usuario Duoc UC').trim();
  const resetUrl = buildResetUrl(cleanTo, resetToken);
  const subject = 'Recupera tu contraseña en Nexo360';
  const title = 'Restablece tu contraseña en Nexo360';
  const paragraphs = [
    `Recibimos una solicitud para cambiar la contraseña de tu cuenta (${cleanTo}) en Nexo360.`,
    'Usa el botón de abajo para elegir una nueva clave. Este enlace y el código de respaldo vencen en 30 minutos.',
    'Si no pediste este cambio, puedes ignorar este correo. Tu contraseña actual seguirá igual.',
  ];

  const text = [
    `Hola, ${displayName}`,
    '',
    title,
    '',
    ...paragraphs,
    '',
    `Código de recuperación: ${resetToken}`,
    '',
    ...buildPlainTextFooter('Crear nueva contraseña', resetUrl),
  ].join('\n');

  const html = renderInstitutionalEmailHtml({
    title,
    greetingName: displayName,
    preheader: `Restablece la contraseña de tu cuenta ${cleanTo} en Nexo360.`,
    paragraphs,
    ctaLabel: 'Crear nueva contraseña',
    ctaUrl: resetUrl,
    codeLabel: 'Código de recuperación',
    codeValue: resetToken,
    codeNote: 'Si el botón no abre directamente, ingresa este código de un solo uso en la pantalla de recuperación.',
    codeBeforeCta: false,
    pillars: [],
  });

  return dispatchEmail({
    to: cleanTo,
    subject,
    text,
    html,
    resetToken,
    resetUrl,
    secretToMask: resetToken || '',
  });
}

function getOutbox() {
  return outbox.map((entry) => ({ ...entry }));
}

function clearOutbox() {
  outbox.length = 0;
}

function formatChileanDateTime(rawDate) {
  if (!rawDate) return '';
  const parsed = rawDate instanceof Date ? rawDate : new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('es-CL', {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone: 'America/Santiago',
    }).format(parsed);
  } catch {
    return parsed.toISOString();
  }
}

/**
 * Envía notificación institucional por correo al agendar seguimiento o registrar una observación SAT.
 * Nunca lanza excepciones si SMTP externo no está disponible; reporta el estado real del envío.
 */
async function sendSatFollowupEmail({
  to,
  cc = '',
  studentName = 'Estudiante Duoc UC',
  actionType = 'FOLLOWUP',
  statusLabel = 'En seguimiento',
  assignedTo = 'Coordinación PAEDIS Duoc UC',
  notes = '',
  scheduledAt = null,
  courseCode = '',
  riskTierLabel = '',
} = {}) {
  const recipientsRaw = [stripHeaderNewlines(to).toLowerCase(), stripHeaderNewlines(cc).toLowerCase()]
    .filter((addr, idx, arr) => addr && addr.includes('@') && arr.indexOf(addr) === idx);

  const isFollowup = String(actionType || '').trim().toUpperCase() === 'FOLLOWUP';
  const actionHeading = isFollowup
    ? 'Seguimiento académico agendado'
    : 'Observación de acompañamiento registrada';
  const displayStudent = String(studentName || 'Estudiante Duoc UC').trim();
  const subject = `[Nexo360 SAT] ${actionHeading} — ${displayStudent}`;

  if (recipientsRaw.length === 0) {
    return {
      sent: false,
      deliveryMode: 'no_recipients',
      recipients: [],
      subject,
      devPreview: null,
    };
  }

  const formattedDate = formatChileanDateTime(scheduledAt);
  const cleanCourse = String(courseCode || '').trim();
  const cleanTier = String(riskTierLabel || '').trim();
  const cleanAssigned = String(assignedTo || 'Coordinación PAEDIS Duoc UC').trim();
  const cleanNotes = String(notes || '').trim();
  const portalUrl = `${getAppPublicUrl()}/centro-de-ayuda`;

  const paragraphs = [
    isFollowup
      ? `Se ha agendado una instancia de seguimiento académico para ${displayStudent} en el Sistema de Alerta Temprana (SAT) de Nexo360.`
      : `Se ha registrado una observación de acompañamiento para ${displayStudent} en el Sistema de Alerta Temprana (SAT) de Nexo360.`,
    formattedDate ? `Fecha y hora programada: ${formattedDate}.` : null,
    `Estado de seguimiento: ${statusLabel}. Responsable: ${cleanAssigned}.`,
    cleanCourse || cleanTier
      ? `Contexto académico: ${[cleanCourse && `Asignatura ${cleanCourse}`, cleanTier && `Nivel ${cleanTier}`].filter(Boolean).join(' · ')}.`
      : null,
    cleanNotes ? `Resumen registrado: ${cleanNotes}` : null,
  ].filter(Boolean);

  const deliveredModes = [];
  const maskedRecipients = [];
  let firstPreview = null;

  for (let i = 0; i < recipientsRaw.length; i++) {
    const recipientEmail = recipientsRaw[i];
    const greetingName = i === 0 ? displayStudent : cleanAssigned;
    const text = [
      `Hola, ${greetingName}`,
      '',
      actionHeading,
      '',
      ...paragraphs,
      '',
      ...buildPlainTextFooter('Ingresar a Nexo360', portalUrl),
    ].join('\n');

    const html = renderInstitutionalEmailHtml({
      title: actionHeading,
      greetingName,
      preheader: `${actionHeading} para ${displayStudent}${formattedDate ? ` (${formattedDate})` : ''}.`,
      paragraphs,
      ctaLabel: 'Ingresar a Nexo360',
      ctaUrl: portalUrl,
      codeLabel: formattedDate ? 'Cita / Plazo de seguimiento' : 'Estado de seguimiento',
      codeValue: formattedDate || statusLabel,
      codeNote: `Responsable asignado: ${cleanAssigned}.`,
      codeBeforeCta: true,
      pillars: [],
    });

    const result = await dispatchEmail({
      to: recipientEmail,
      subject,
      text,
      html,
    });
    deliveredModes.push(result.deliveryMode);
    maskedRecipients.push(maskEmail(recipientEmail));
    if (!firstPreview && result.devPreview) {
      firstPreview = result.devPreview;
    }
  }

  const anyDelivered = deliveredModes.some((mode) => mode === 'smtp' || mode === 'fallback');
  const primaryMode = deliveredModes.includes('smtp') ? 'smtp' : deliveredModes[0] || 'fallback';

  return {
    sent: anyDelivered,
    deliveryMode: primaryMode,
    recipients: maskedRecipients,
    subject,
    devPreview: firstPreview,
  };
}

module.exports = {
  sendWelcomeEmail,
  sendPasswordResetEmail,
  sendSatFollowupEmail,
  getOutbox,
  clearOutbox,
  sendViaSmtp,
  buildSmtpConfig,
  getAppPublicUrl,
  buildResetUrl,
};
