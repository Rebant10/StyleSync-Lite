import nodemailer from "nodemailer";
import { config } from "../config.js";

let transport = null;
function smtp() {
  if (!config.smtp.host) return null;
  if (!transport) {
    transport = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    });
  }
  return transport;
}

// Free hosts such as Render block outgoing SMTP, so Brevo's HTTPS API is tried first when it has a key.
export const emailDelivery = () => (config.brevo.apiKey ? "brevo" : config.smtp.host ? "smtp" : "console");

function sender() {
  const raw = config.brevo.from || config.smtp.from;
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(raw);
  return m ? { name: m[1] || "StyleSync", email: m[2] } : { name: "StyleSync", email: raw.trim() };
}

async function sendWithBrevo({ to, subject, text, html }) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": config.brevo.apiKey, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ sender: sender(), to: [{ email: to }], subject, textContent: text, htmlContent: html }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(`Brevo couldn't send the email (${res.status}${body.message ? `: ${body.message}` : ""})`);
  }
}

const PURPOSE = {
  verify: { subject: "Your StyleSync verification code", lead: "Use this code to confirm your email and finish creating your StyleSync account." },
  reset: { subject: "Reset your StyleSync password", lead: "Use this code to set a new password for your StyleSync account." },
};

/** Sends a one-time code by Brevo or SMTP. Without either, the code is printed to the server console instead. */
export async function sendCode(to, code, purpose = "verify") {
  const p = PURPOSE[purpose] || PURPOSE.verify;
  const delivery = emailDelivery();
  if (delivery === "console") {
    console.log(`\n[mail] No email service configured — ${purpose} code for ${to}: ${code}\n`);
    return "console";
  }
  const minutes = Math.round(config.otpTtlMs / 60000);
  const message = {
    to,
    subject: p.subject,
    text: `${p.lead}\n\nCode: ${code}\n\nIt expires in ${minutes} minutes. If you didn't ask for this, ignore this email — nobody can use your address without the code.`,
    html: `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:420px;margin:auto;padding:24px;color:#14121c">
  <h2 style="margin:0 0 8px">StyleSync</h2>
  <p style="margin:0 0 16px;line-height:1.5">${p.lead}</p>
  <p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:0 0 16px">${code}</p>
  <p style="margin:0;color:#6b6878;font-size:13px;line-height:1.5">It expires in ${minutes} minutes. If you didn't ask for this, ignore this email — nobody can use your address without the code.</p>
</div>`,
  };
  if (delivery === "brevo") await sendWithBrevo(message);
  else await smtp().sendMail({ from: config.smtp.from, ...message });
  return delivery;
}
