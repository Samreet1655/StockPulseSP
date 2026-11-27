// Email sending via SMTP (Nodemailer). Sending never throws: a failed email must not break an order or approval.
// - SMTP configured  -> real email
// - test             -> collected in `outbox` so tests can inspect it
// - development      -> printed to the console (so password-reset links work without SMTP)
// - production w/o SMTP -> skipped with a warning (message bodies, which contain secrets, are never logged)
const nodemailer = require('nodemailer'), logger = require('../utils/logger');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
exports.esc = esc;
exports.outbox = [];
exports.appUrl = () => (process.env.APP_URL || (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0]).replace(/\/$/, '');

let transport = null;
const smtpOn = () => !!process.env.SMTP_HOST;
function getTransport() {
  if (!transport) transport = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT) || 587, secure: process.env.SMTP_SECURE === 'true', auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined });
  return transport;
}
// Simple branded layout. All dynamic values must already be escaped by the caller (use esc()).
exports.render = ({ title, intro, rows = [], cta, outro }) => {
  const html = `<div style="background:#FAF8F4;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#0B1B2E"><div style="max-width:520px;margin:auto;background:#fff;border:1px solid #E7E2D8;border-radius:8px;padding:28px">
<div style="font-weight:700;font-size:18px;color:#0E8A63;margin-bottom:16px">StockPulse</div><h2 style="margin:0 0 12px;font-size:20px">${title}</h2><p style="line-height:1.5;margin:0 0 16px">${intro}</p>
${rows.length ? `<table style="width:100%;border-collapse:collapse;margin-bottom:16px;font-size:14px">${rows.map(([k, v]) => `<tr><td style="padding:6px 0;color:#3C5671;width:40%">${k}</td><td style="padding:6px 0;font-weight:600">${v}</td></tr>`).join('')}</table>` : ''}
${cta ? `<a href="${cta.url}" style="display:inline-block;background:#0E8A63;color:#fff;text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:600">${cta.label}</a>` : ''}
${outro ? `<p style="line-height:1.5;margin:16px 0 0;color:#3C5671;font-size:13px">${outro}</p>` : ''}</div></div>`;
  const strip = (s) => String(s).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const text = [strip(title), '', strip(intro), ...rows.map(([k, v]) => `${strip(k)}: ${strip(v)}`), cta ? `\n${strip(cta.label)}: ${cta.url}` : '', outro ? `\n${strip(outro)}` : ''].join('\n');
  return { html, text };
};
exports.send = async ({ to, subject, html, text }) => {
  const recipients = [].concat(to).filter(Boolean);
  if (!recipients.length) return false;
  try {
    if (process.env.NODE_ENV === 'test') { exports.outbox.push({ to: recipients, subject, html, text }); return true; }
    if (smtpOn()) {
      await getTransport().sendMail({ from: process.env.EMAIL_FROM || 'StockPulse <no-reply@stockpulse.local>', to: recipients.join(', '), subject, html, text });
      logger.info('email_sent', { to: recipients.length, subject });
      return true;
    }
    if (process.env.NODE_ENV === 'production') { logger.warn('email_skipped_no_smtp', { subject }); return false; }
    console.log(`\n--- EMAIL (SMTP not configured, printing instead) ---\nTo: ${recipients.join(', ')}\nSubject: ${subject}\n\n${text}\n--- END EMAIL ---\n`);
    return true;
  } catch (e) { logger.error('email_failed', { subject, message: e.message }); return false; }
};
