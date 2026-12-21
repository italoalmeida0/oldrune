// Native Bun 1.5.0 Zero-Dependency SMTP Mailer (Bun.connect + Implicit TLS 465 / STARTTLS 587)
// Compiles 100% cleanly inside `bun compile` with ZERO external native dependencies.

import type { Socket, SocketHandler } from 'bun';
import { randomBytes } from 'node:crypto';

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean; // true = implicit TLS (port 465)
  user: string;
  pass: string;
  from: string;
  publicUrl: string;
  rejectUnauthorized: boolean;
}

export interface MailSendResult {
  ok: boolean;
  delivered: boolean;
  mode: 'smtp' | 'dev_noop';
  error?: string;
}

export function getSmtpConfig(): SmtpConfig {
  const host = (process.env.SMTP_HOST ?? '').trim();
  const portRaw = Number(process.env.SMTP_PORT || 587);
  const port = Number.isFinite(portRaw) && portRaw > 0 && portRaw <= 65535 ? Math.floor(portRaw) : 587;
  const secureEnv = (process.env.SMTP_SECURE ?? '').trim().toLowerCase();
  const secure = secureEnv === 'true' || secureEnv === '1' || (secureEnv === '' && port === 465);
  const user = (process.env.SMTP_USER ?? '').trim();
  const pass = process.env.SMTP_PASS ?? '';
  const from = (process.env.SMTP_FROM ?? '').trim() || 'Open OldRune <no-reply@oldrune.cc>';
  const publicUrl = ((process.env.PUBLIC_URL ?? '').trim() || 'https://oldrune.cc').replace(/\/+$/, '');
  const rejectEnv = (process.env.SMTP_REJECT_UNAUTHORIZED ?? 'true').trim().toLowerCase();
  const rejectUnauthorized = rejectEnv !== 'false' && rejectEnv !== '0';

  return { host, port, secure, user, pass, from, publicUrl, rejectUnauthorized };
}

export function isSmtpConfigured(): boolean {
  return getSmtpConfig().host.length > 0;
}

function sanitizeHeader(val: string): string {
  return val.replace(/[\r\n\x00]/g, '').trim();
}

function extractAddress(mailbox: string): string {
  const clean = sanitizeHeader(mailbox);
  const match = clean.match(/<([^<>]+)>/);
  return (match ? match[1] : clean).trim();
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function dotStuffBody(raw: string): string {
  const crlf = raw.replace(/\r?\n/g, '\r\n');
  return crlf.replace(/(^|\r\n)\./g, '$1..');
}

interface SmtpResponse {
  code: number;
  lines: string[];
  raw: string;
}

class NativeSmtpSession {
  private sock!: Socket<undefined>;
  private buffer = '';
  private responseQueue: SmtpResponse[] = [];
  private waiter: { resolve: (r: SmtpResponse) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> } | null = null;
  private handshakeWaiter: { resolve: () => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> } | null = null;
  private closed = false;
  private closeError: Error | null = null;

  constructor(private readonly timeoutMs = 15_000) {}

  private buildHandlers(): SocketHandler<undefined> {
    return {
      data: (_socket, chunk) => {
        const text = typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8');
        this.buffer += text;
        this.drainResponses();
      },
      handshake: (_socket, success, authorizationError) => {
        if (this.handshakeWaiter) {
          const hw = this.handshakeWaiter;
          this.handshakeWaiter = null;
          clearTimeout(hw.timer);
          if (success) {
            hw.resolve();
          } else {
            hw.reject(authorizationError ?? new Error('SMTP TLS handshake failed'));
          }
        }
      },
      error: (_socket, err) => {
        this.failPending(err instanceof Error ? err : new Error(String(err)));
      },
      close: () => {
        this.closed = true;
        this.failPending(new Error('SMTP connection closed unexpectedly'));
      },
      end: () => {
        this.closed = true;
        this.failPending(new Error('SMTP connection ended unexpectedly'));
      },
    };
  }

  private failPending(err: Error): void {
    this.closeError = this.closeError ?? err;
    if (this.waiter) {
      const w = this.waiter;
      this.waiter = null;
      clearTimeout(w.timer);
      w.reject(err);
    }
    if (this.handshakeWaiter) {
      const hw = this.handshakeWaiter;
      this.handshakeWaiter = null;
      clearTimeout(hw.timer);
      hw.reject(err);
    }
  }

  private drainResponses(): void {
    while (true) {
      const lines: string[] = [];
      let scanPos = 0;
      let complete = false;
      let code = 0;

      while (true) {
        const nl = this.buffer.indexOf('\n', scanPos);
        if (nl === -1) break;
        const line = this.buffer.slice(scanPos, nl).replace(/\r$/, '');
        scanPos = nl + 1;
        if (line.length < 3) continue;
        lines.push(line);
        const parsedCode = Number(line.slice(0, 3));
        const sep = line[3];
        if (Number.isInteger(parsedCode) && (sep === ' ' || sep === undefined)) {
          code = parsedCode;
          complete = true;
          break;
        }
      }

      if (!complete) break;
      this.buffer = this.buffer.slice(scanPos);
      const resp: SmtpResponse = { code, lines, raw: lines.join('\n') };
      if (this.waiter) {
        const w = this.waiter;
        this.waiter = null;
        clearTimeout(w.timer);
        w.resolve(resp);
      } else {
        this.responseQueue.push(resp);
      }
    }
  }

  async connect(cfg: SmtpConfig): Promise<SmtpResponse> {
    const handlers = this.buildHandlers();
    if (cfg.secure) {
      this.sock = await Bun.connect<undefined>({
        hostname: cfg.host,
        port: cfg.port,
        tls: {
          serverName: cfg.host,
          rejectUnauthorized: cfg.rejectUnauthorized,
        },
        socket: handlers,
      });
    } else {
      this.sock = await Bun.connect<undefined>({
        hostname: cfg.host,
        port: cfg.port,
        socket: handlers,
      });
    }
    return this.readResponse();
  }

  async upgradeToTls(cfg: SmtpConfig): Promise<void> {
    const handshakeDone = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.handshakeWaiter = null;
        reject(new Error('SMTP STARTTLS handshake timed out'));
      }, this.timeoutMs);
      this.handshakeWaiter = { resolve, reject, timer };
    });

    const [, tlsSock] = this.sock.upgradeTLS<undefined>({
      tls: {
        serverName: cfg.host,
        rejectUnauthorized: cfg.rejectUnauthorized,
      },
      socket: this.buildHandlers(),
    });
    this.sock = tlsSock;
    await handshakeDone;
  }

  readResponse(): Promise<SmtpResponse> {
    if (this.responseQueue.length > 0) {
      return Promise.resolve(this.responseQueue.shift()!);
    }
    if (this.closed) {
      return Promise.reject(this.closeError ?? new Error('SMTP socket closed'));
    }
    return new Promise<SmtpResponse>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiter = null;
        reject(new Error('SMTP server response timed out'));
      }, this.timeoutMs);
      this.waiter = { resolve, reject, timer };
    });
  }

  async command(line: string, expectedCodes: number[]): Promise<SmtpResponse> {
    this.sock.write(`${line}\r\n`);
    const resp = await this.readResponse();
    if (!expectedCodes.includes(resp.code)) {
      throw new Error(`SMTP error (${resp.code}) on "${line.split(' ')[0]}": ${resp.raw}`);
    }
    return resp;
  }

  async sendData(payload: string): Promise<SmtpResponse> {
    this.sock.write(`${dotStuffBody(payload)}\r\n.\r\n`);
    const resp = await this.readResponse();
    if (resp.code !== 250) {
      throw new Error(`SMTP DATA rejected (${resp.code}): ${resp.raw}`);
    }
    return resp;
  }

  close(): void {
    try {
      if (this.sock && !this.closed) {
        this.sock.write('QUIT\r\n');
        this.sock.end();
      }
    } catch {
      // ignore close errors
    }
    this.closed = true;
  }
}

export async function sendMail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<MailSendResult> {
  const cfg = getSmtpConfig();
  if (!cfg.host) {
    console.log(
      `[Open OldRune Mailer] SMTP_HOST not configured — dev no-op email to=${sanitizeHeader(params.to)} subject="${sanitizeHeader(params.subject)}"`
    );
    return { ok: true, delivered: false, mode: 'dev_noop' };
  }

  const fromHeader = sanitizeHeader(cfg.from);
  const fromAddr = extractAddress(fromHeader);
  const toAddr = extractAddress(params.to);
  const subjectHeader = sanitizeHeader(params.subject);
  const boundary = `oldrune_${randomBytes(12).toString('hex')}`;
  const ehloHost = cfg.publicUrl.replace(/^https?:\/\//, '').split('/')[0] || 'oldrune.cc';
  const msgId = `<${randomBytes(12).toString('hex')}@${ehloHost}>`;

  const mime = [
    `From: ${fromHeader}`,
    `To: <${toAddr}>`,
    `Subject: ${subjectHeader}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${msgId}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    ``,
    `--${boundary}`,
    `Content-Type: text/plain; charset=utf-8`,
    `Content-Transfer-Encoding: 8bit`,
    ``,
    params.text,
    ``,
    `--${boundary}`,
    `Content-Type: text/html; charset=utf-8`,
    `Content-Transfer-Encoding: 8bit`,
    ``,
    params.html,
    ``,
    `--${boundary}--`,
  ].join('\r\n');

  const session = new NativeSmtpSession(15_000);
  try {
    const greeting = await session.connect(cfg);
    if (greeting.code !== 220) {
      throw new Error(`Unexpected SMTP greeting (${greeting.code}): ${greeting.raw}`);
    }

    let ehlo = await session.command(`EHLO ${ehloHost}`, [250]);

    // Upgrade via STARTTLS if not implicit TLS and server advertises STARTTLS
    const supportsStartTls = ehlo.lines.some((l) => /\bSTARTTLS\b/i.test(l));
    if (!cfg.secure && supportsStartTls) {
      await session.command('STARTTLS', [220]);
      await session.upgradeToTls(cfg);
      ehlo = await session.command(`EHLO ${ehloHost}`, [250]);
    }

    if (cfg.user && cfg.pass) {
      const caps = ehlo.lines.join(' ').toUpperCase();
      if (caps.includes('PLAIN')) {
        const plainToken = Buffer.from(`\0${cfg.user}\0${cfg.pass}`, 'utf8').toString('base64');
        await session.command(`AUTH PLAIN ${plainToken}`, [235]);
      } else {
        await session.command('AUTH LOGIN', [334]);
        await session.command(Buffer.from(cfg.user, 'utf8').toString('base64'), [334]);
        await session.command(Buffer.from(cfg.pass, 'utf8').toString('base64'), [235]);
      }
    }

    await session.command(`MAIL FROM:<${fromAddr}>`, [250]);
    await session.command(`RCPT TO:<${toAddr}>`, [250, 251]);
    await session.command('DATA', [354]);
    await session.sendData(mime);

    return { ok: true, delivered: true, mode: 'smtp' };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[Open OldRune Mailer] SMTP delivery failed: ${message}`);
    return { ok: false, delivered: false, mode: 'smtp', error: message };
  } finally {
    session.close();
  }
}

export async function sendPasswordResetEmail(params: {
  to: string;
  username: string;
  resetToken: string;
  resetCode: string;
}): Promise<MailSendResult> {
  const cfg = getSmtpConfig();
  const resetLink = `${cfg.publicUrl}/play?reset_token=${encodeURIComponent(params.resetToken)}`;
  const safeUser = escapeHtml(params.username);
  const safeCode = escapeHtml(params.resetCode);
  const safeLink = escapeHtml(resetLink);

  const text = [
    `Hello ${params.username},`,
    ``,
    `We received a request to reset the password for your Open OldRune account.`,
    ``,
    `Reset Link (valid for 30 minutes):`,
    `${resetLink}`,
    ``,
    `Or enter this 6-digit recovery code on the Reset Password screen:`,
    `${params.resetCode}`,
    ``,
    `If you did not request a password reset, you can safely ignore this email.`,
    ``,
    `-- Open OldRune (${cfg.publicUrl})`,
  ].join('\n');

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#120f0c;font-family:Georgia,'Times New Roman',serif;color:#e8dcc2;">
  <div style="max-width:540px;margin:0 auto;background:#1f1913;border:2px solid #7d6237;border-radius:6px;padding:28px;">
    <h1 style="margin:0 0 8px;color:#f5c85c;font-size:24px;letter-spacing:0.5px;">Open OldRune</h1>
    <p style="margin:0 0 18px;color:#b9a788;font-size:13px;">Account Security &amp; Password Recovery</p>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5;">Hello <strong>${safeUser}</strong>,</p>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.5;">We received a request to reset your Open OldRune password. Click the button below or use the 6-digit recovery code within <strong>30 minutes</strong>:</p>
    <div style="text-align:center;margin:22px 0;">
      <a href="${safeLink}" style="display:inline-block;padding:12px 26px;background:#8c5d1a;border:1px solid #f5c85c;color:#fff7e0;text-decoration:none;font-weight:bold;border-radius:4px;font-size:15px;">Reset Your Password</a>
    </div>
    <div style="background:#14100c;border:1px solid #574428;border-radius:4px;padding:14px;text-align:center;margin:18px 0;">
      <div style="font-size:12px;color:#b9a788;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">6-Digit Recovery Code</div>
      <div style="font-family:monospace;font-size:28px;font-weight:bold;letter-spacing:6px;color:#f5c85c;">${safeCode}</div>
    </div>
    <p style="margin:16px 0 0;font-size:12px;color:#9d8d72;word-break:break-all;">Direct link: <a href="${safeLink}" style="color:#d4ae58;">${safeLink}</a></p>
    <hr style="border:none;border-top:1px solid #3c2f1f;margin:20px 0;" />
    <p style="margin:0;font-size:12px;color:#8c7c63;">If you did not request this reset, you may safely ignore this email — your password has not been changed.</p>
  </div>
</body>
</html>`;

  return sendMail({
    to: params.to,
    subject: 'Open OldRune — Password Reset Request',
    text,
    html,
  });
}
