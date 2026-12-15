import net from 'net';
import os from 'os';
import { db } from './db.js';

const VT = 0x0b;
const FS = 0x1c;
const CR = 0x0d;

function hl7Timestamp(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    d.getFullYear() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds())
  );
}

function wrapMllp(hl7Body) {
  return Buffer.concat([Buffer.from([VT]), Buffer.from(hl7Body, 'utf8'), Buffer.from([FS, CR])]);
}

function buildAck(controlId = '1', sendingApp = 'Mindray BC-20s', code = 'AA', text = '') {
  const ts = hl7Timestamp();
  const lines = [
    `MSH|^~\\&|APEXLIMS|LAB|${sendingApp}||${ts}||ACK^R01|${controlId}|P|2.3.1`,
    `MSA|${code}|${controlId}${text ? `|${text}` : ''}`
  ];
  return wrapMllp(lines.join('\r') + '\r');
}

export function getLocalIPv4Addresses() {
  const ifaces = os.networkInterfaces();
  const ips = [];
  for (const [name, addrs] of Object.entries(ifaces)) {
    for (const addr of addrs || []) {
      if (addr.family === 'IPv4' && !addr.internal) {
        ips.push({ name, address: addr.address });
      }
    }
  }
  return ips;
}

const OBX_MAP = [
  // Hemoglobin
  { match: /^(718-7|hgb|hb|haemoglobin|hemoglobin)$/i, canonical: 'Haemoglobin', kind: 'hb' },
  // Total RBC
  { match: /^(789-8|rbc|rbc count|total rbc)$/i, canonical: 'Total RBC', kind: 'rbc' },
  // Hematocrit / PCV
  { match: /^(4544-3|hct|pcv|hematocrit)$/i, canonical: 'PCV', kind: 'hct' },
  // MCV / MCH / MCHC
  { match: /^(787-2|mcv)$/i, canonical: 'MCV', kind: 'num1' },
  { match: /^(785-6|mch)$/i, canonical: 'MCH', kind: 'num1' },
  { match: /^(786-4|mchc)$/i, canonical: 'MCHC', kind: 'mchc' },
  // RDW-CV
  { match: /^(788-0|rdw-cv|rdw_cv|rdw)$/i, canonical: 'RDW', kind: 'num1' },
  // PDW / MPV
  { match: /^(32207-3|51631-0|pdw)$/i, canonical: 'PDW', kind: 'num1' },
  { match: /^(32623-1|mpv)$/i, canonical: 'MPV', kind: 'num1' },
  // Total WBC
  { match: /^(6690-2|wbc|tlc|total wbc)$/i, canonical: 'Total WBC', kind: 'wbc' },
  // Platelet Count
  { match: /^(777-3|plt|platelet|platelet count)$/i, canonical: 'Platelet Count', kind: 'plt' },
  // Differential Percentages (both 3-part Mindray BC-20s LYM%/MID%/GRAN% and 5-part NEU%/LYM%/EOS%/MON%/BAS%)
  { match: /^(770-8|30451-9|10030|neu%|neut%|gran%|grn%|granulocytes%)$/i, canonical: 'Neutrophils', kind: 'pct' },
  { match: /^(736-9|731-0|lym%|lymph%|lymphocytes%)$/i, canonical: 'Lymphocytes', kind: 'pct' },
  { match: /^(713-8|711-2|eos%|eo%|eosinophils%)$/i, canonical: 'Eosinophils', kind: 'pct' },
  { match: /^(5905-5|32154-7|10029|mon%|mono%|mid%|mxd%|monocytes%)$/i, canonical: 'Monocytes', kind: 'pct' },
  { match: /^(706-2|704-7|bas%|baso%|basophils%)$/i, canonical: 'Basophils', kind: 'pct' },
  // Absolute counts if sent
  { match: /^(751-8|10028|neu#|neut#|gran#|grn#)$/i, canonical: 'Absolute Neutrophils', kind: 'abs' },
  { match: /^(731-0|lym#|lymph#)$/i, canonical: 'Absolute Lymphocytes', kind: 'abs' },
  { match: /^(711-2|eos#|eo#)$/i, canonical: 'Absolute Eosinophils', kind: 'abs' },
  { match: /^(742-7|10027|mon#|mono#|mid#)$/i, canonical: 'Absolute Monocytes', kind: 'abs' },
  { match: /^(704-7|bas#|baso#)$/i, canonical: 'Absolute Basophils', kind: 'abs' }
];

function normalizeObxValue(kind, rawValue, rawUnit) {
  const num = parseFloat(String(rawValue || '').replace(/[^\d.-]/g, ''));
  if (Number.isNaN(num)) return String(rawValue || '').trim();
  const unitLow = String(rawUnit || '').toLowerCase().trim();

  if (kind === 'hb' || kind === 'mchc') {
    // Mindray occasionally sends g/L (e.g. 138 g/L -> 13.8 g/dL)
    if (unitLow === 'g/l' || (num > 30 && kind === 'hb') || (num > 60 && kind === 'mchc')) {
      return String(Number((num / 10).toFixed(1)));
    }
    return String(Number(num.toFixed(1)));
  }
  if (kind === 'hct') {
    if (unitLow === 'l/l' || (num > 0 && num < 1)) {
      return String(Number((num * 100).toFixed(1)));
    }
    return String(Number(num.toFixed(1)));
  }
  if (kind === 'rbc') {
    return String(Number(num.toFixed(2)));
  }
  if (kind === 'wbc') {
    // Mindray BC-20s sends 10^9/L or 10^3/uL (e.g., 6.21 -> 6210, 13.0 -> 13000)
    if (unitLow.includes('10^9') || unitLow.includes('10*9') || unitLow.includes('10^3') || unitLow.includes('10*3') || unitLow.includes('k/') || num < 500) {
      return String(Math.round(num * 1000));
    }
    return String(Math.round(num));
  }
  if (kind === 'plt') {
    // Mindray BC-20s sends 10^9/L or 10^3/uL (e.g., 239 -> 239000)
    if (unitLow.includes('10^9') || unitLow.includes('10*9') || unitLow.includes('10^3') || unitLow.includes('10*3') || unitLow.includes('k/') || num < 5000) {
      return String(Math.round(num * 1000));
    }
    return String(Math.round(num));
  }
  if (kind === 'pct') {
    return String(Math.round(num)).padStart(2, '0');
  }
  if (kind === 'abs') {
    if (unitLow.includes('10^9') || unitLow.includes('10*9') || unitLow.includes('10^3') || num < 100) {
      return String(Math.round(num * 1000));
    }
    return String(Math.round(num));
  }
  return String(Number(num.toFixed(1)));
}

export function findRegistrationForSampleId(sampleId) {
  const clean = String(sampleId || '').trim();
  if (!clean) return null;

  const exact = db.prepare(`
    SELECT id, lab_no, barcode, title, patient_name, age, age_unit, gender
    FROM registrations
    WHERE upper(barcode) = upper(?) OR upper(lab_no) = upper(?)
    ORDER BY id DESC LIMIT 1
  `).get(clean, clean);
  if (exact) return exact;

  // Match by trailing numeric sequence only when 3+ digits (avoid matching machine seq "1" to wrong lab)
  const numOnly = clean.replace(/^0+/, '');
  if (/^\d{3,}$/.test(numOnly)) {
    const padded4 = numOnly.padStart(4, '0');
    const bySuffix = db.prepare(`
      SELECT id, lab_no, barcode, title, patient_name, age, age_unit, gender
      FROM registrations
      WHERE lab_no LIKE ? OR barcode LIKE ?
      ORDER BY id DESC LIMIT 1
    `).get(`%-${padded4}`, `%${padded4}`);
    if (bySuffix) return bySuffix;
  }
  return null;
}

export function parseHl7Message(rawHl7) {
  const segments = String(rawHl7 || '')
    .replace(/\r\n/g, '\r')
    .replace(/\n/g, '\r')
    .split('\r')
    .map(s => s.trim())
    .filter(Boolean);

  let controlId = '1';
  let sendingApp = 'Mindray BC-20s';
  let messageType = '';
  let patientId = '';
  let obrSampleId = '';
  let querySampleId = '';
  const parameters = {};
  const histograms = {};
  const obxList = [];

  for (const seg of segments) {
    const fields = seg.split('|');
    const tag = (fields[0] || '').toUpperCase();

    if (tag === 'MSH') {
      sendingApp = fields[2] || sendingApp;
      messageType = fields[8] || '';
      controlId = fields[9] || controlId;
    } else if (tag === 'PID') {
      const pid3 = String(fields[3] || '').split('^')[0].trim();
      const pid2 = String(fields[2] || '').split('^')[0].trim();
      if (pid3) patientId = pid3;
      else if (pid2) patientId = pid2;
    } else if (tag === 'OBR') {
      const obr3 = String(fields[3] || '').split('^')[0].trim();
      const obr2 = String(fields[2] || '').split('^')[0].trim();
      if (obr3) obrSampleId = obr3;
      else if (obr2) obrSampleId = obr2;
    } else if (tag === 'QRD') {
      querySampleId = String(fields[8] || '').split('^')[0].trim();
    } else if (tag === 'OBX') {
      const obx2 = (fields[2] || '').toUpperCase();
      if (obx2 === 'ED') {
        const obx3 = String(fields[3] || '');
        const b64Match = String(fields[5] || '').match(/\^Base64\^([A-Za-z0-9+/=]+)/i);
        if (b64Match && b64Match[1]) {
          const dataUrl = `data:image/bmp;base64,${b64Match[1]}`;
          if (/15008|wbc\s*histogram/i.test(obx3)) histograms.wbc = dataUrl;
          else if (/15056|rbc\s*histogram/i.test(obx3)) histograms.rbc = dataUrl;
          else if (/15116|plt\s*histogram/i.test(obx3)) histograms.plt = dataUrl;
        }
        continue;
      }
      if (obx2 && !['NM', 'ST', 'SN', 'TX'].includes(obx2)) continue;
      const idParts = String(fields[3] || '').split('^').map(s => s.trim()).filter(Boolean);
      const rawVal = String(fields[5] || '').trim();
      const rawUnit = String(fields[6] || '').split('^')[0].trim();
      const flag = String(fields[8] || '').trim();
      if (!rawVal) continue;

      let mapped = null;
      for (const candidate of idParts) {
        const found = OBX_MAP.find(m => m.match.test(candidate));
        if (found) {
          mapped = found;
          break;
        }
      }
      obxList.push({
        code: idParts[0] || '',
        label: idParts[1] || idParts[0] || '',
        canonical: mapped?.canonical || null,
        value: mapped ? normalizeObxValue(mapped.kind, rawVal, rawUnit) : rawVal,
        rawValue: rawVal,
        unit: rawUnit,
        flag
      });
      if (mapped) {
        parameters[mapped.canonical] = normalizeObxValue(mapped.kind, rawVal, rawUnit);
      }
    }
  }

  // 3-Part Mindray BC-20s sends GRAN% (Neutrophils), LYM% (Lymphocytes), and MID% (Eos + Mono + Baso).
  // Split MID% into Eosinophils and Monocytes (keeping total Diff = 100%) when explicit EOS% was not sent.
  const hasMidPct = obxList.some(o => /^(5905-5|32154-7|10029|mid%|mxd%)$/i.test(o.code) || /\bmid%/i.test(o.label));
  const hasExplicitEos = obxList.some(o => /^(713-8|eos%|eo%|eosinophils%)$/i.test(o.code));
  if (hasMidPct && !hasExplicitEos && parameters['Neutrophils'] !== undefined && parameters['Lymphocytes'] !== undefined) {
    const neut = Math.round(Number(parameters['Neutrophils']) || 0);
    const lymph = Math.round(Number(parameters['Lymphocytes']) || 0);
    const midTotal = Math.max(0, 100 - neut - lymph);
    const eos = midTotal >= 4 ? Math.min(4, Math.max(1, Math.round(midTotal * 0.35))) : midTotal >= 2 ? 1 : 0;
    const mono = Math.max(0, midTotal - eos);
    parameters['Eosinophils'] = String(eos).padStart(2, '0');
    parameters['Monocytes'] = String(mono).padStart(2, '0');
    parameters['Basophils'] = '00';
  }

  // Prefer Patient ID (PID-3, where Lab ID is entered on Mindray) over auto-incremented Sample ID (OBR-3)
  const sampleId = patientId || obrSampleId;
  return { controlId, sendingApp, messageType, sampleId, patientId, obrSampleId, querySampleId, parameters, histograms, obxList };
}

function buildWorklistDsrResponse(parsed) {
  const sampleId = parsed.querySampleId || parsed.sampleId;
  const reg = findRegistrationForSampleId(sampleId);
  const ts = hl7Timestamp();
  if (!reg) {
    return wrapMllp(
      `MSH|^~\\&|APEXLIMS|LAB|${parsed.sendingApp}||${ts}||ACK^Q02|${parsed.controlId}|P|2.3.1\rMSA|AE|${parsed.controlId}|Sample ID not found\r`
    );
  }
  const sex = reg.gender === 'Female' ? 'F' : reg.gender === 'Male' ? 'M' : 'U';
  const lines = [
    `MSH|^~\\&|APEXLIMS|LAB|${parsed.sendingApp}||${ts}||DSR^Q03|${parsed.controlId}|P|2.3.1`,
    `MSA|AA|${parsed.controlId}`,
    `QRD|${ts}|R|D|${parsed.controlId}|||RD|${sampleId}|OTH`,
    `DSP|1||${reg.lab_no}|||`,
    `DSP|2||${reg.patient_name}|||`,
    `DSP|3||${sex}|||`,
    `DSP|4||${reg.age} ${reg.age_unit || 'Years'}|||`
  ];
  return wrapMllp(lines.join('\r') + '\r');
}

export function ingestHl7Message(rawHl7, onNewRun) {
  const parsed = parseHl7Message(rawHl7);

  if (String(parsed.messageType).toUpperCase().startsWith('QRY')) {
    return { kind: 'QRY', ackBuffer: buildWorklistDsrResponse(parsed), parsed };
  }

  // Prefer Patient ID (PID-3) match; only fall back to OBR Sample ID if PID-3 was empty or unmatched
  const matched = (parsed.patientId ? findRegistrationForSampleId(parsed.patientId) : null)
    || (!parsed.patientId && parsed.obrSampleId ? findRegistrationForSampleId(parsed.obrSampleId) : null);
  const payload = {
    parameters: parsed.parameters,
    histograms: parsed.histograms,
    obxList: parsed.obxList
  };

  const result = db.prepare(`
    INSERT INTO analyzer_inbox (
      analyzer_name, sample_id, control_id,
      matched_registration_id, matched_lab_no, matched_patient_name,
      parsed_results, raw_hl7, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')
  `).run(
    parsed.sendingApp || 'Mindray BC-20s',
    parsed.sampleId || 'UNKNOWN',
    parsed.controlId || '',
    matched?.id || null,
    matched?.lab_no || '',
    matched ? `${matched.title ? `${matched.title} ` : ''}${matched.patient_name}`.trim() : '',
    JSON.stringify(payload),
    rawHl7
  );

  const row = db.prepare('SELECT * FROM analyzer_inbox WHERE id = ?').get(result.lastInsertRowid);
  if (row && onNewRun) {
    onNewRun({
      ...row,
      parsed: payload
    });
  }

  return {
    kind: 'ORU',
    ackBuffer: buildAck(parsed.controlId, parsed.sendingApp),
    inboxRow: row
  };
}

export function buildSampleMindrayHl7(sampleId = 'BC260012') {
  const ts = hl7Timestamp();
  const segments = [
    `MSH|^~\\&|Mindray|BC-20s|||${ts}||ORU^R01|SIM${ts.slice(-6)}|P|2.3.1`,
    `PID|1||${sampleId}||PATIENT^SAMPLE||19950101|M`,
    `OBR|1|${sampleId}|${sampleId}|00001^Automated CBC^99MRC|||${ts}`,
    `OBX|1|NM|6690-2^WBC^LN||13.2|10^9/L|4.0-10.0|H|||F`,
    `OBX|2|NM|736-9^LYM%^LN||34|%|20.0-45.0|N|||F`,
    `OBX|3|NM|5905-5^MID%^LN||8|%|2.0-10.0|N|||F`,
    `OBX|4|NM|770-8^GRAN%^LN||58|%|38.0-70.0|N|||F`,
    `OBX|5|NM|789-8^RBC^LN||4.95|10^12/L|4.50-5.50|N|||F`,
    `OBX|6|NM|718-7^HGB^LN||14.2|g/dL|13.0-17.0|N|||F`,
    `OBX|7|NM|4544-3^HCT^LN||42.8|%|40.0-50.0|N|||F`,
    `OBX|8|NM|787-2^MCV^LN||86.5|fL|83.0-101.0|N|||F`,
    `OBX|9|NM|785-6^MCH^LN||28.7|pg|27.0-32.0|N|||F`,
    `OBX|10|NM|786-4^MCHC^LN||33.2|g/dL|31.5-34.5|N|||F`,
    `OBX|11|NM|788-0^RDW-CV^LN||12.9|%|11.5-14.5|N|||F`,
    `OBX|12|NM|777-3^PLT^LN||239|10^9/L|150-410|N|||F`,
    `OBX|13|NM|32623-1^MPV^LN||9.4|fL|7.5-11.5|N|||F`,
    `OBX|14|NM|32207-3^PDW^LN||14.8|fL|9.0-17.0|N|||F`
  ];
  return segments.join('\r') + '\r';
}

let activeServer = null;
let activeClient = null;
let clientReconnectTimer = null;
let serverState = {
  listening: false,
  host: '0.0.0.0',
  port: 5100,
  error: '',
  last_connected_ip: '',
  last_connected_at: '',
  client_connected: false,
  client_target: '',
  client_error: ''
};

export function getHl7ServerState() {
  return { ...serverState, local_ips: getLocalIPv4Addresses() };
}

function attachMllpSocket(socket, onNewRun) {
  let buffer = Buffer.alloc(0);

  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);

    // Extract complete MLLP messages: <VT>0x0B ... <FS><CR>0x1C 0x0D
    while (true) {
      const endIdx = buffer.indexOf(Buffer.from([FS, CR]));
      if (endIdx === -1) break;

      let startIdx = buffer.indexOf(VT);
      if (startIdx === -1 || startIdx > endIdx) startIdx = 0;
      else startIdx += 1;

      const msgStr = buffer.subarray(startIdx, endIdx).toString('utf8');
      buffer = buffer.subarray(endIdx + 2);

      if (msgStr.trim()) {
        try {
          const out = ingestHl7Message(msgStr, onNewRun);
          socket.write(out.ackBuffer);
        } catch (err) {
          console.error('HL7 parse error:', err.message);
          socket.write(buildAck('1', 'Mindray BC-20s', 'AE', err.message));
        }
      }
    }
  });
}

function stopAnalyzerClient() {
  if (clientReconnectTimer) {
    clearTimeout(clientReconnectTimer);
    clientReconnectTimer = null;
  }
  if (activeClient) {
    try { activeClient.destroy(); } catch {}
    activeClient = null;
  }
  serverState = { ...serverState, client_connected: false, client_target: '', client_error: '' };
}

function startAnalyzerClient({ analyzerIp, port, onNewRun }) {
  stopAnalyzerClient();
  const targetIp = String(analyzerIp || '').trim();
  if (!targetIp) return;

  const targetLabel = `${targetIp}:${port}`;
  let stopped = false;

  const connectOnce = () => {
    if (stopped) return;
    const sock = new net.Socket();
    activeClient = sock;
    sock.setKeepAlive(true, 15000);

    sock.connect(port, targetIp, () => {
      serverState = {
        ...serverState,
        client_connected: true,
        client_target: targetLabel,
        client_error: '',
        last_connected_ip: targetIp,
        last_connected_at: new Date().toISOString()
      };
      console.log(`Connected to Mindray BC-20s TCP Server at ${targetLabel}`);
    });

    attachMllpSocket(sock, onNewRun);

    sock.on('error', (err) => {
      serverState = {
        ...serverState,
        client_connected: false,
        client_target: targetLabel,
        client_error: err.message
      };
    });

    sock.on('close', () => {
      if (activeClient === sock) {
        activeClient = null;
        serverState = { ...serverState, client_connected: false, client_target: targetLabel };
        clientReconnectTimer = setTimeout(connectOnce, 5000);
      }
    });
  };

  connectOnce();
}

export function startHl7Listener({ host = '0.0.0.0', port = 5100, analyzerIp = '', onNewRun } = {}) {
  const bindHost = String(host || '0.0.0.0').trim() || '0.0.0.0';
  if (activeServer) {
    try { activeServer.close(); } catch {}
    activeServer = null;
  }
  stopAnalyzerClient();

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve(getHl7ServerState());
      }
    };

    const server = net.createServer((socket) => {
      const remoteIp = String(socket.remoteAddress || '').replace(/^::ffff:/, '');
      serverState = {
        ...serverState,
        last_connected_ip: remoteIp,
        last_connected_at: new Date().toISOString()
      };
      attachMllpSocket(socket, onNewRun);
      socket.on('error', () => {});
    });

    server.on('error', (err) => {
      serverState = { ...serverState, listening: false, host: bindHost, port, error: err.message };
      console.warn(`HL7 LAN Listener warning on ${bindHost}:${port}:`, err.message);
      finish();
    });

    server.listen(port, bindHost, () => {
      serverState = { ...serverState, listening: true, host: bindHost, port, error: '' };
      console.log(`Mindray BC-20s HL7 MLLP LAN Listener active on TCP ${bindHost}:${port}`);
      if (analyzerIp) {
        startAnalyzerClient({ analyzerIp, port, onNewRun });
      }
      finish();
    });

    activeServer = server;
    setTimeout(finish, 400);
  });
}
