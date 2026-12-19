import nodemailer from "nodemailer";

export function isEmailProviderConfigured(): boolean {
  const hasSmtp = Boolean(
    (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) ||
      (process.env.SMTP_USER && process.env.SMTP_PASS)
  );
  const hasBrevo = Boolean(process.env.BREVO_API_KEY);
  const hasResend = Boolean(process.env.RESEND_API_KEY);
  return hasSmtp || hasBrevo || hasResend;
}

export async function sendOtpEmail(params: {
  to: string;
  otp: string;
  purpose: "signup" | "login";
  libraryName?: string;
}): Promise<void> {
  const { to, otp, purpose, libraryName } = params;
  const appLabel = libraryName ? `KaroPadhai (${libraryName})` : "KaroPadhai";
  const subject =
    purpose === "signup"
      ? `${otp} is your KaroPadhai email verification code`
      : `${otp} is your ${appLabel} new-device sign-in code`;

  const actionText =
    purpose === "signup"
      ? "verify your email address and complete library registration"
      : `confirm your sign-in on a new device for ${libraryName || "your library workspace"}`;

  const text = `Your ${appLabel} verification code is: ${otp}\n\nUse this 6-digit code to ${actionText}. It expires in 10 minutes.\n\nIf you did not request this, you can safely ignore this email.`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
      <h2 style="margin: 0 0 12px; color: #111827;">${appLabel} Verification</h2>
      <p style="color: #374151; font-size: 14px; line-height: 1.5;">
        Use the 6-digit code below to ${actionText}:
      </p>
      <div style="margin: 20px 0; padding: 16px; background: #f9fafb; border: 1px dashed #d1d5db; border-radius: 10px; text-align: center;">
        <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #e11d48; font-family: monospace;">${otp}</span>
      </div>
      <p style="color: #6b7280; font-size: 12px;">
        This code expires in 10 minutes. If you did not request this, please change your password immediately.
      </p>
    </div>
  `;

  // 1. Gmail SMTP / Custom SMTP (free with Gmail App Password)
  const smtpUser = process.env.GMAIL_USER || process.env.SMTP_USER;
  const smtpPass = process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS;
  if (smtpUser && smtpPass) {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: Number(process.env.SMTP_PORT || 465),
      secure: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) === 465 : true,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({
      from: process.env.EMAIL_FROM || `"KaroPadhai Security" <${smtpUser}>`,
      to,
      subject,
      text,
      html,
    });
    return;
  }

  // 2. Brevo REST API (300/day free)
  if (process.env.BREVO_API_KEY) {
    const senderEmail = process.env.EMAIL_FROM || "noreply@karopadhai.com";
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": process.env.BREVO_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender: { name: "KaroPadhai Security", email: senderEmail },
        to: [{ email: to }],
        subject,
        textContent: text,
        htmlContent: html,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Brevo email failed: ${errText}`);
    }
    return;
  }

  // 3. Resend REST API (3000/month free)
  if (process.env.RESEND_API_KEY) {
    const from = process.env.EMAIL_FROM || "KaroPadhai <onboarding@resend.dev>";
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Resend email failed: ${errText}`);
    }
    return;
  }

  throw new Error("No email provider configured (set GMAIL_USER + GMAIL_APP_PASSWORD, BREVO_API_KEY, or RESEND_API_KEY).");
}
