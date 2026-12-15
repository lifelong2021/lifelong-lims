import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers } from 'baileys';
import QRCode from 'qrcode';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTH_DIR = path.join(__dirname, 'wa_auth');
const EXPORTS_DIR = path.resolve(__dirname, '../exports');

const silentLogger = {
  level: 'silent',
  child: () => silentLogger,
  trace: () => {},
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {}
};

let sock = null;
let connectingPromise = null;
let waState = {
  status: 'disconnected', // 'disconnected' | 'connecting' | 'qr' | 'connected'
  qrDataUrl: '',
  phone: '',
  name: '',
  error: ''
};

export function hasSavedWhatsAppAuth() {
  return fs.existsSync(path.join(AUTH_DIR, 'creds.json'));
}

export function getWhatsAppState() {
  return { ...waState, has_saved_session: hasSavedWhatsAppAuth() };
}

export function normalizeWaPhoneDigits(raw) {
  let d = String(raw || '').replace(/[^\d]/g, '');
  if (!d) return '';
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return d;
}

export async function connectWhatsApp({ forceNew = false } = {}) {
  if (sock && waState.status === 'connected') {
    return getWhatsAppState();
  }
  if (connectingPromise && !forceNew) {
    return connectingPromise;
  }

  fs.mkdirSync(AUTH_DIR, { recursive: true });
  if (forceNew && sock) {
    try { sock.end(); } catch {}
    sock = null;
  }

  waState = { status: 'connecting', qrDataUrl: '', phone: '', name: '', error: '' };

  connectingPromise = (async () => {
    try {
      const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
      let version;
      try {
        const res = await fetchLatestBaileysVersion();
        version = res.version;
      } catch {
        version = undefined;
      }

      sock = makeWASocket({
        ...(version ? { version } : {}),
        auth: state,
        logger: silentLogger,
        browser: Browsers.windows('Desktop'),
        printQRInTerminal: false,
        syncFullHistory: false,
        markOnlineOnConnect: false
      });

      sock.ev.on('creds.update', saveCreds);

      sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          try {
            const qrDataUrl = await QRCode.toDataURL(qr, { width: 280, margin: 1 });
            waState = { status: 'qr', qrDataUrl, phone: '', name: '', error: '' };
          } catch (err) {
            waState = { ...waState, status: 'qr', error: err.message };
          }
        }

        if (connection === 'open') {
          const userId = sock?.user?.id || '';
          const phone = userId.split(':')[0].split('@')[0];
          waState = {
            status: 'connected',
            qrDataUrl: '',
            phone,
            name: sock?.user?.name || 'Linked Lab WhatsApp',
            error: ''
          };
        }

        if (connection === 'close') {
          const statusCode = lastDisconnect?.error?.output?.statusCode;
          const loggedOut = statusCode === DisconnectReason.loggedOut || statusCode === 401;
          sock = null;
          connectingPromise = null;
          if (loggedOut) {
            try { fs.rmSync(AUTH_DIR, { recursive: true, force: true }); } catch {}
            waState = { status: 'disconnected', qrDataUrl: '', phone: '', name: '', error: 'WhatsApp logged out. Scan QR again.' };
          } else if (hasSavedWhatsAppAuth()) {
            waState = { status: 'connecting', qrDataUrl: '', phone: '', name: '', error: 'Reconnecting WhatsApp...' };
            setTimeout(() => connectWhatsApp().catch(() => {}), 2000);
          } else {
            waState = {
              status: 'disconnected',
              qrDataUrl: '',
              phone: '',
              name: '',
              error: lastDisconnect?.error?.message || 'WhatsApp connection closed.'
            };
          }
        }
      });

      return getWhatsAppState();
    } catch (err) {
      sock = null;
      connectingPromise = null;
      waState = { status: 'disconnected', qrDataUrl: '', phone: '', name: '', error: err.message };
      return getWhatsAppState();
    }
  })();

  return connectingPromise;
}

export async function logoutWhatsApp() {
  try {
    if (sock) {
      await sock.logout();
    }
  } catch {
    // ignore logout error if socket closed
  }
  try { sock?.end(); } catch {}
  sock = null;
  connectingPromise = null;
  try { fs.rmSync(AUTH_DIR, { recursive: true, force: true }); } catch {}
  waState = { status: 'disconnected', qrDataUrl: '', phone: '', name: '', error: '' };
  return getWhatsAppState();
}

export function savePdfExportFile(filename, pdfBuffer) {
  fs.mkdirSync(EXPORTS_DIR, { recursive: true });
  const safeName = String(filename || 'Lab_Report.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
  const fullPath = path.join(EXPORTS_DIR, safeName);
  fs.writeFileSync(fullPath, pdfBuffer);
  return { safeName, fullPath };
}

export async function copyFileToWindowsClipboard(filePath) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve(false);
      return;
    }
    const escaped = filePath.replace(/'/g, "''");
    const psScript = `Add-Type -AssemblyName System.Windows.Forms; $col = New-Object System.Collections.Specialized.StringCollection; [void]$col.Add('${escaped}'); [System.Windows.Forms.Clipboard]::SetFileDropList($col)`;
    execFile('powershell.exe', ['-NoProfile', '-STA', '-Command', psScript], { timeout: 5000 }, (err) => {
      resolve(!err);
    });
  });
}

export async function sendDirectWhatsAppPdf({ phone, filename, message, pdfBase64 }) {
  if (!sock || waState.status !== 'connected') {
    throw new Error('Lab WhatsApp is not linked yet. Click "Link Lab WhatsApp (Scan QR)" once to enable direct PDF sending.');
  }
  const digits = normalizeWaPhoneDigits(phone);
  if (!digits || digits.length < 10) {
    throw new Error('Invalid recipient WhatsApp number.');
  }
  if (!pdfBase64) {
    throw new Error('PDF file data missing.');
  }

  const pdfBuffer = Buffer.from(pdfBase64, 'base64');
  const { safeName, fullPath } = savePdfExportFile(filename, pdfBuffer);

  let jid = `${digits}@s.whatsapp.net`;
  try {
    const check = await sock.onWhatsApp(digits);
    if (Array.isArray(check) && check[0]?.exists && check[0]?.jid) {
      jid = check[0].jid;
    }
  } catch {
    // proceed with standard jid
  }

  const sent = await sock.sendMessage(jid, {
    document: pdfBuffer,
    mimetype: 'application/pdf',
    fileName: safeName,
    caption: message || ''
  });

  return {
    ok: true,
    jid,
    fileName: safeName,
    savedPath: fullPath,
    messageId: sent?.key?.id || ''
  };
}
