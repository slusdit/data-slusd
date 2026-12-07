import "server-only";
import nodemailer from "nodemailer";

/**
 * Outgoing email, through SMTP. Settings come from the server's .env:
 *
 *   SMTP_USER / SMTP_PASSWORD  the sending account and its Google app password
 *   SMTP_HOST / SMTP_PORT      default smtp.gmail.com / 587 (STARTTLS); 465 uses TLS from the start
 *   MAIL_FROM                  default SMTP_USER
 *
 * A relay that trusts this server's address needs no login: set SMTP_HOST (for Google
 * Workspace, smtp-relay.gmail.com) and MAIL_FROM, and leave SMTP_USER empty.
 */

export type MailAttachment = { filename: string; content: Buffer; contentType?: string };
export type Mail = { to: string[]; subject: string; text: string; attachments?: MailAttachment[] };

const env = (name: string) => (process.env[name] ?? "").trim();

/** Whether the server has what it needs to send mail at all. */
export function mailConfigured(): boolean {
  return Boolean(env("SMTP_USER") ? env("SMTP_PASSWORD") : env("SMTP_HOST") && env("MAIL_FROM"));
}

/** The address mail is sent from, for showing to an admin. */
export function mailFrom(): string {
  return env("MAIL_FROM") || env("SMTP_USER");
}

/** Sends one message. Throws when mail is not configured or the server refuses it. */
export async function sendMail(mail: Mail): Promise<void> {
  if (!mailConfigured()) throw new Error("Mail is not configured (SMTP_USER and SMTP_PASSWORD)");
  if (mail.to.length === 0) throw new Error("No recipient");
  const port = Number(env("SMTP_PORT")) || 587;
  const user = env("SMTP_USER");
  const transport = nodemailer.createTransport({
    host: env("SMTP_HOST") || "smtp.gmail.com",
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: user ? { user, pass: env("SMTP_PASSWORD") } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 60_000,
  });
  try {
    await transport.sendMail({
      from: mailFrom(),
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      attachments: mail.attachments,
      // keep the PDF out of any pass-through hands: never fetch or read attachments from paths or URLs
      disableFileAccess: true,
      disableUrlAccess: true,
    });
  } finally {
    transport.close();
  }
}
