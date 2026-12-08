import crypto from 'node:crypto';
import nodemailer, { type SendMailOptions } from 'nodemailer';
import type { SupportTicket } from '../src/types/crypto.ts';

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
  'proton.me',
  'protonmail.com',
]);

function getSmtpConfig() {
  const gmailUser = (process.env.GMAIL_USER || '').trim();
  const gmailPass = (process.env.GMAIL_APP_PASS || '').trim();
  const rawSmtpUser = (process.env.SMTP_USER || '').trim();
  let pass = (gmailPass || process.env.SMTP_PASS || '').trim();

  const rawFromEmail = (process.env.SMTP_FROM_EMAIL || '').trim().toLowerCase();
  const explicitFromEmail = rawFromEmail.includes('@') ? rawFromEmail : '';
  const rawSupportEmail = (
    process.env.SUPPORT_EMAIL ||
    (gmailUser.includes('@') ? gmailUser : '') ||
    (rawSmtpUser.includes('@') ? rawSmtpUser : '') ||
    process.env.ADMIN_EMAIL ||
    process.env.exchang_ADMIN_EMAIL ||
    'support@cryptohub.exchange'
  )
    .trim()
    .toLowerCase();

  const rawHost = (process.env.SMTP_HOST || '').trim();
  const gmailAddressFallback = [gmailUser, rawSmtpUser, explicitFromEmail, rawSupportEmail].find((v) =>
    /@(gmail|googlemail)\.com$/i.test(v)
  );

  // If Gmail App Password / Gmail host is active and SMTP_USER is still stale 'resend' (no @), use the Gmail address
  const isStaleNonEmailUser = Boolean(rawSmtpUser && !rawSmtpUser.includes('@'));
  const user = (
    gmailUser ||
    (!isStaleNonEmailUser ? rawSmtpUser : '') ||
    ((rawHost.toLowerCase().includes('gmail') || Boolean(gmailPass)) && gmailAddressFallback
      ? gmailAddressFallback
      : rawSmtpUser)
  ).trim();

  const isGmailUser = /@(gmail|googlemail)\.com$/i.test(user);
  const host =
    (gmailUser || isGmailUser) && pass ? 'smtp.gmail.com' : rawHost || (isGmailUser ? 'smtp.gmail.com' : '');

  const port = host === 'smtp.gmail.com' ? Number(process.env.SMTP_PORT || '465') || 465 : Number(process.env.SMTP_PORT || '465') || 465;
  const secureEnv = (process.env.SMTP_SECURE || '').trim().toLowerCase();
  // Port 587 requires STARTTLS (secure=false); Port 465 requires implicit TLS (secure=true)
  const secure = port === 587 ? false : port === 465 ? true : secureEnv ? secureEnv === 'true' : false;

  // Google App Passwords are often copied as "xxxx xxxx xxxx xxxx" (16 chars + 3 spaces)
  if ((isGmailUser || host.includes('gmail')) && pass.replace(/\s+/g, '').length === 16) {
    pass = pass.replace(/\s+/g, '');
  }

  const rawFromName = (process.env.SMTP_FROM_NAME || '').trim();
  const fromName =
    !rawFromName || rawFromName.toLowerCase() === 'crypto exchange' ? 'CryptoHub' : rawFromName;
  const supportEmail = rawSupportEmail;

  let fromEmail = gmailUser ? gmailUser.toLowerCase() : explicitFromEmail;
  if (!fromEmail) {
    if (user.includes('@')) {
      fromEmail = user.toLowerCase();
    } else if (host.toLowerCase().includes('resend')) {
      const supportDomain = supportEmail.split('@')[1] || '';
      fromEmail =
        supportDomain && !FREE_EMAIL_DOMAINS.has(supportDomain) && supportDomain !== 'cryptohub.exchange'
          ? supportEmail
          : 'onboarding@resend.dev';
    } else {
      fromEmail = supportEmail;
    }
  }

  return { host, port, secure, user, pass, fromName, fromEmail, supportEmail };
}

export function isEmailConfigured(): boolean {
  const cfg = getSmtpConfig();
  return Boolean(cfg.host && cfg.user && cfg.pass);
}

export function getSupportInboxAddress(): string {
  return getSmtpConfig().supportEmail;
}

function createSmtpTransporter(overridePort?: number) {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) return null;
  const actualPort = overridePort ?? cfg.port;
  const actualSecure = actualPort === 465 ? true : actualPort === 587 ? false : cfg.secure;

  return nodemailer.createTransport({
    host: cfg.host,
    port: actualPort,
    secure: actualSecure,
    requireTLS: !actualSecure,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    tls: {
      rejectUnauthorized: true,
    },
  });
}

async function sendWithAutoPortFallback(mailOptions: SendMailOptions): Promise<void> {
  const cfg = getSmtpConfig();
  const primary = createSmtpTransporter(cfg.port);
  if (!primary) {
    throw new Error('SMTP credentials not configured');
  }
  try {
    await primary.sendMail(mailOptions);
  } catch (err) {
    const msg = String((err as Error)?.message || err);
    const isNetworkOrTlsErr =
      /ETIMEDOUT|ECONNREFUSED|ECONNRESET|Greeting never received|wrong version number|socket/i.test(msg);
    const altPort = cfg.port === 465 ? 587 : 465;
    if (!isNetworkOrTlsErr) {
      throw err;
    }
    const fallbackTransporter = createSmtpTransporter(altPort);
    if (!fallbackTransporter) throw err;
    await fallbackTransporter.sendMail(mailOptions);
  }
}

function maskAddressForHealth(val: string): string {
  const clean = val.trim();
  if (!clean) return '(empty)';
  if (!clean.includes('@')) return `${clean.slice(0, 2)}*** (no @ domain)`;
  const [local, domain] = clean.split('@');
  return `${local.slice(0, 2)}***@${domain}`;
}

export async function verifyEmailTransport(): Promise<{
  configured: boolean;
  verified: boolean;
  host: string;
  port: number;
  secure: boolean;
  smtpUser: string;
  fromAddress: string;
  fromName: string;
  passLength: number;
  reason?: string;
}> {
  const cfg = getSmtpConfig();
  const maskedFrom = maskAddressForHealth(cfg.fromEmail);
  const maskedUser = maskAddressForHealth(cfg.user);
  if (!cfg.host || !cfg.user || !cfg.pass) {
    return {
      configured: false,
      verified: false,
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      smtpUser: maskedUser,
      fromAddress: maskedFrom,
      fromName: cfg.fromName,
      passLength: cfg.pass.length,
      reason: 'SMTP_HOST / SMTP_USER / SMTP_PASS not set.',
    };
  }

  const primary = createSmtpTransporter(cfg.port);
  try {
    await primary!.verify();
    return {
      configured: true,
      verified: true,
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      smtpUser: maskedUser,
      fromAddress: maskedFrom,
      fromName: cfg.fromName,
      passLength: cfg.pass.length,
    };
  } catch (err) {
    const primaryReason = String((err as Error)?.message || err).slice(0, 220);
    const altPort = cfg.port === 465 ? 587 : 465;
    if (/ETIMEDOUT|ECONNREFUSED|Greeting|wrong version|socket/i.test(primaryReason)) {
      try {
        const alt = createSmtpTransporter(altPort);
        await alt!.verify();
        return {
          configured: true,
          verified: true,
          host: cfg.host,
          port: altPort,
          secure: altPort === 465,
          smtpUser: maskedUser,
          fromAddress: maskedFrom,
          fromName: cfg.fromName,
          passLength: cfg.pass.length,
        };
      } catch (altErr) {
        return {
          configured: true,
          verified: false,
          host: cfg.host,
          port: cfg.port,
          secure: cfg.secure,
          smtpUser: maskedUser,
          fromAddress: maskedFrom,
          fromName: cfg.fromName,
          passLength: cfg.pass.length,
          reason: String((altErr as Error)?.message || altErr).slice(0, 220),
        };
      }
    }
    return {
      configured: true,
      verified: false,
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      smtpUser: maskedUser,
      fromAddress: maskedFrom,
      fromName: cfg.fromName,
      passLength: cfg.pass.length,
      reason: primaryReason,
    };
  }
}

function buildHeaders(domainHost: string, refId: string) {
  const domain = domainHost.includes('@') ? domainHost.split('@')[1] : 'cryptohub.exchange';
  return {
    'Message-ID': `<${crypto.randomUUID()}@${domain}>`,
    'X-Entity-Ref-ID': refId,
    'X-Auto-Response-Suppress': 'All',
  };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isResendSandboxError(reason: string): boolean {
  return /you can only send testing emails to your own email address|verify a domain at resend\.com|use our testing email address instead of domains|550\s+Invalid\s+`?to`?\s+field/i.test(
    reason
  );
}

export async function sendOtpEmail(params: {
  to: string;
  code: string;
  purpose: 'signup' | 'login';
  recipientName?: string;
}): Promise<{ sent: boolean; sandboxRestricted?: boolean; reason?: string }> {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    return { sent: false, reason: 'SMTP credentials not configured' };
  }

  const greetingName = escapeHtml(params.recipientName || 'Trader');
  const actionLabel =
    params.purpose === 'signup' ? 'account registration' : 'two-factor sign-in';
  const subject =
    params.purpose === 'signup'
      ? `CryptoHub verification code: ${params.code}`
      : `CryptoHub sign-in verification code: ${params.code}`;

  const textBody = [
    `Hello ${params.recipientName || 'Trader'},`,
    '',
    `Your verification code for CryptoHub ${actionLabel} is: ${params.code}`,
    '',
    'This code expires in 10 minutes. Never share this code with anyone, including support staff.',
    '',
    `If you did not request this ${actionLabel}, please ignore this message or contact ${cfg.supportEmail}.`,
    '',
    'CryptoHub Security Desk',
  ].join('\n');

  const htmlBody = `
<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background-color:#0f1116;font-family:Arial,Helvetica,sans-serif;color:#f1f5f9;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#14161d;border:1px solid #2b3139;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="background:#0b0e11;padding:20px 24px;border-bottom:1px solid #232732;">
        <span style="color:#f0b90b;font-size:19px;font-weight:700;">CryptoHub</span>
        <span style="color:#94a3b8;font-size:13px;margin-left:8px;">Security Verification</span>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 24px;background:#14161d;">
        <p style="margin:0 0 14px;font-size:15px;color:#f8fafc;">Hello ${greetingName},</p>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#93a8f4;">
          Use the one-time verification code below to complete your ${escapeHtml(actionLabel)}:
        </p>
        <div style="background:#181b24;border:1px solid #475569;border-radius:10px;padding:16px 18px;text-align:center;font-family:Courier,monospace;font-size:28px;font-weight:700;letter-spacing:6px;color:#ffffff;">
          ${escapeHtml(params.code)}
        </div>
        <p style="margin:20px 0 0;font-size:12.5px;line-height:1.5;color:#94a3b8;">
          This code expires in 10 minutes. Never share your 2FA code with anyone.
        </p>
      </td>
    </tr>
    <tr>
      <td style="background:#12141b;padding:16px 24px;border-top:1px solid #232732;font-size:12px;color:#94a3b8;">
        Need assistance? Reply to <span style="color:#93a8f4;">${escapeHtml(cfg.supportEmail)}</span>.
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  try {
    await sendWithAutoPortFallback({
      from: `"${cfg.fromName}" <${cfg.fromEmail}>`,
      to: params.to,
      replyTo: cfg.supportEmail,
      subject,
      text: textBody,
      html: htmlBody,
      headers: buildHeaders(cfg.fromEmail, `otp-${Date.now()}`),
    });
    return { sent: true };
  } catch (err) {
    const reason = String((err as Error)?.message || err).slice(0, 240);
    const sandboxRestricted = isResendSandboxError(reason);
    if (!sandboxRestricted) {
      console.warn('[Mailer] sendOtpEmail failed:', reason);
    }
    return { sent: false, sandboxRestricted, reason };
  }
}

export async function sendVerificationLinkEmail(params: {
  to: string;
  verificationUrl: string;
  recipientName?: string;
}): Promise<{ sent: boolean; sandboxRestricted?: boolean; reason?: string }> {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    return { sent: false, reason: 'SMTP credentials not configured' };
  }

  const greetingName = escapeHtml(params.recipientName || 'Trader');
  const safeUrl = escapeHtml(params.verificationUrl);
  const subject = 'Verify Your Email — CryptoHub Security Verification';

  const textBody = [
    `Hello ${params.recipientName || 'Trader'},`,
    '',
    'Welcome to CryptoHub Exchange. Click the verification link below to verify your email address and activate your account:',
    '',
    params.verificationUrl,
    '',
    'This verification link expires in 30 minutes. Never share this verification link with anyone.',
    '',
    `Need assistance? Reply to ${cfg.supportEmail}.`,
    '',
    'CryptoHub Security Desk',
  ].join('\n');

  const htmlBody = `
<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background-color:#0f1116;font-family:Arial,Helvetica,sans-serif;color:#f1f5f9;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#14161d;border:1px solid #2b3139;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="background:#0b0e11;padding:20px 24px;border-bottom:1px solid #232732;">
        <span style="color:#f0b90b;font-size:19px;font-weight:700;">CryptoHub</span>
        <span style="color:#94a3b8;font-size:13px;margin-left:8px;">Security Verification</span>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 24px;background:#14161d;">
        <p style="margin:0 0 14px;font-size:15px;color:#f8fafc;">Hello ${greetingName},</p>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#93a8f4;">
          Click the verification button below to confirm your email address and complete your account registration:
        </p>
        <div style="background:#181b24;border:1px solid #475569;border-radius:10px;padding:18px;text-align:center;">
          <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#f0b90b;color:#0b0e11;font-size:15px;font-weight:700;text-decoration:none;padding:13px 28px;border-radius:8px;letter-spacing:0.3px;">
            Verify Your Email
          </a>
        </div>
        <p style="margin:16px 0 0;font-size:11.5px;line-height:1.5;color:#64748b;word-break:break-all;">
          Or copy and open this link: <a href="${safeUrl}" style="color:#93a8f4;text-decoration:underline;">${safeUrl}</a>
        </p>
        <p style="margin:16px 0 0;font-size:12.5px;line-height:1.5;color:#94a3b8;">
          This verification link expires in 30 minutes. Never share your verification link with anyone.
        </p>
      </td>
    </tr>
    <tr>
      <td style="background:#12141b;padding:16px 24px;border-top:1px solid #232732;font-size:12px;color:#94a3b8;">
        Need assistance? Reply to <span style="color:#93a8f4;">${escapeHtml(cfg.supportEmail)}</span>.
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  try {
    await sendWithAutoPortFallback({
      from: `"${cfg.fromName}" <${cfg.fromEmail}>`,
      to: params.to,
      replyTo: cfg.supportEmail,
      subject,
      text: textBody,
      html: htmlBody,
      headers: buildHeaders(cfg.fromEmail, `verify-link-${Date.now()}`),
    });
    return { sent: true };
  } catch (err) {
    const reason = String((err as Error)?.message || err).slice(0, 240);
    const sandboxRestricted = isResendSandboxError(reason);
    if (!sandboxRestricted) {
      console.warn('[Mailer] sendVerificationLinkEmail failed:', reason);
    }
    return { sent: false, sandboxRestricted, reason };
  }
}

export async function sendSupportTicketToAdmin(params: {
  ticket: SupportTicket;
  latestMessage: string;
}): Promise<{ sent: boolean; sandboxRestricted?: boolean; reason?: string }> {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    return { sent: false, reason: 'SMTP credentials not configured' };
  }

  const { ticket, latestMessage } = params;
  const subject = `[${ticket.ticketNumber}] ${ticket.subject} (${ticket.userUid})`;

  const textBody = [
    `Support Ticket: ${ticket.ticketNumber}`,
    `Client: ${ticket.userName} (${ticket.userUid})`,
    `Client Email: ${ticket.userEmail}`,
    `Category: ${ticket.category}`,
    `Reply SLA: Within 24 hours`,
    '',
    'Message:',
    latestMessage,
    '',
    'Reply from CryptoHub Admin Panel -> Support Tickets to update the client dashboard and email thread.',
  ].join('\n');

  const htmlBody = `
<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background-color:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#0b0e11;padding:18px 24px;color:#ffffff;font-weight:700;font-size:16px;">
        Support Ticket ${escapeHtml(ticket.ticketNumber)}
      </td>
    </tr>
    <tr>
      <td style="padding:20px 24px;font-size:13px;line-height:1.5;">
        <p style="margin:0 0 6px;"><strong>Client:</strong> ${escapeHtml(ticket.userName)} (${escapeHtml(ticket.userUid)})</p>
        <p style="margin:0 0 6px;"><strong>Email:</strong> ${escapeHtml(ticket.userEmail)}</p>
        <p style="margin:0 0 12px;"><strong>Category:</strong> ${escapeHtml(ticket.category)}</p>
        <div style="background:#f8fafc;border-left:3px solid #f0b90b;padding:12px 14px;border-radius:4px;white-space:pre-wrap;">${escapeHtml(latestMessage)}</div>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  try {
    await sendWithAutoPortFallback({
      from: `"${cfg.fromName}" <${cfg.fromEmail}>`,
      to: cfg.supportEmail,
      replyTo: ticket.userEmail,
      subject,
      text: textBody,
      html: htmlBody,
      headers: buildHeaders(cfg.fromEmail, ticket.ticketNumber),
    });
    return { sent: true };
  } catch (err) {
    const reason = String((err as Error)?.message || err).slice(0, 240);
    const sandboxRestricted = isResendSandboxError(reason);
    if (!sandboxRestricted) {
      console.warn('[Mailer] sendSupportTicketToAdmin failed:', reason);
    }
    return { sent: false, sandboxRestricted, reason };
  }
}

export async function sendSupportReplyToUser(params: {
  ticket: SupportTicket;
  replyText: string;
  senderName: string;
}): Promise<{ sent: boolean; sandboxRestricted?: boolean; reason?: string }> {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    return { sent: false, reason: 'SMTP credentials not configured' };
  }

  const { ticket, replyText, senderName } = params;
  const subject = `CryptoHub Support Update (${ticket.ticketNumber}): ${ticket.subject}`;

  const textBody = [
    `Hello ${ticket.userName},`,
    '',
    `Our Support Desk has replied to your ticket ${ticket.ticketNumber}:`,
    '',
    replyText,
    '',
    `Status: ${ticket.status.toUpperCase()}`,
    `Handled by: ${senderName}`,
    '',
    'You can also view this full conversation inside your CryptoHub Account Dashboard -> Support Desk.',
  ].join('\n');

  const htmlBody = `
<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background-color:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#0b0e11;padding:18px 24px;">
        <span style="color:#f0b90b;font-size:17px;font-weight:700;">CryptoHub Support Desk</span>
        <span style="color:#94a3b8;font-size:12px;margin-left:8px;">${escapeHtml(ticket.ticketNumber)}</span>
      </td>
    </tr>
    <tr>
      <td style="padding:22px 24px;font-size:13.5px;line-height:1.55;">
        <p style="margin:0 0 12px;">Hello ${escapeHtml(ticket.userName)},</p>
        <p style="margin:0 0 12px;">We have updated your support request <strong>${escapeHtml(ticket.ticketNumber)}</strong>:</p>
        <div style="background:#f8fafc;border-left:3px solid #0ecb81;padding:12px 14px;border-radius:4px;white-space:pre-wrap;color:#0f172a;">${escapeHtml(replyText)}</div>
        <p style="margin:14px 0 0;font-size:12px;color:#64748b;">
          Ticket Status: <strong>${escapeHtml(ticket.status.toUpperCase())}</strong> · Reply directly to ${escapeHtml(cfg.supportEmail)} or from your Dashboard.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  try {
    await sendWithAutoPortFallback({
      from: `"${cfg.fromName}" <${cfg.fromEmail}>`,
      to: ticket.userEmail,
      replyTo: cfg.supportEmail,
      subject,
      text: textBody,
      html: htmlBody,
      headers: buildHeaders(cfg.fromEmail, `${ticket.ticketNumber}-reply`),
    });
    return { sent: true };
  } catch (err) {
    const reason = String((err as Error)?.message || err).slice(0, 240);
    const sandboxRestricted = isResendSandboxError(reason);
    if (!sandboxRestricted) {
      console.warn('[Mailer] sendSupportReplyToUser failed:', reason);
    }
    return { sent: false, sandboxRestricted, reason };
  }
}
