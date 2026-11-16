/**
 * Notification dispatcher.
 *
 * Every notification is always recorded in-app. If SMTP and/or an SMS gateway
 * are configured via environment variables, the same message is additionally
 * delivered by email and/or SMS. All external delivery is best-effort: failures
 * are logged but never break the triggering request.
 *
 * Environment:
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM   → email via nodemailer
 *   SMS_API_URL, SMS_API_KEY, SMS_SENDER_ID                 → generic HTTP SMS gateway
 *     (POST SMS_API_URL with JSON {to, message, sender}; bearer SMS_API_KEY)
 */
import { config } from '../config.js';

export interface OutboundMessage {
  toUserId: string;
  /** Phone in international format, e.g. +23276123456 (optional) */
  phone?: string | null;
  /** Email address (optional) */
  email?: string | null;
  title: string;
  body: string;
}

interface MailTransport {
  sendMail(opts: { from: string; to: string; subject: string; text: string }): Promise<unknown>;
}

let mailer: MailTransport | null | undefined; // undefined = not initialised, null = unavailable
let sendMailFn: ((opts: { from: string; to: string; subject: string; text: string }) => Promise<unknown>) | null = null;

async function getMailer(): Promise<MailTransport | null> {
  if (mailer !== undefined) return mailer;
  mailer = null;
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  try {
    // Lazy import so the API boots without nodemailer configured/installed in minimal setups.
    const nodemailer = (await import('nodemailer')) as any;
    const transport = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: Number(process.env.SMTP_PORT ?? 587) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    sendMailFn = (opts) => transport.sendMail(opts);
    mailer = { sendMail: sendMailFn };
  } catch (err) {
    console.warn('[notify] SMTP configured but nodemailer unavailable:', (err as Error).message);
  }
  return mailer;
}

/** Fire-and-forget SMS via a generic HTTP gateway. */
async function sendSms(phone: string, message: string): Promise<void> {
  const url = process.env.SMS_API_URL;
  if (!url) return;
  try {
    await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(process.env.SMS_API_KEY ? { authorization: `Bearer ${process.env.SMS_API_KEY}` } : {}),
      },
      body: JSON.stringify({ to: phone, message, sender: process.env.SMS_SENDER_ID ?? 'SIS' }),
    });
  } catch (err) {
    console.warn('[notify] SMS delivery failed:', (err as Error).message);
  }
}

/**
 * Deliver a message by email and/or SMS (best-effort, never throws).
 * Returns which channels were used.
 */
export async function deliverExternal(msg: { phone?: string | null; email?: string | null; title: string; body: string }): Promise<string[]> {
  const used: string[] = [];
  if (msg.email) {
    const m = await getMailer();
    if (m && sendMailFn) {
      try {
        await sendMailFn({ from: process.env.SMTP_FROM ?? 'SIS <no-reply@sis.sl>', to: msg.email, subject: msg.title, text: msg.body });
        used.push('email');
      } catch (err) {
        console.warn('[notify] email delivery failed:', (err as Error).message);
      }
    }
  }
  if (msg.phone) {
    await sendSms(msg.phone, `${msg.title}: ${msg.body}`);
    used.push('sms');
  }
  return used;
}

export const notifyConfigured = (): { email: boolean; sms: boolean } => ({
  email: Boolean(process.env.SMTP_HOST),
  sms: Boolean(process.env.SMS_API_URL),
});
