import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X, MessageCircle, User, Stethoscope, Copy, CheckCircle2, Send,
  AlertCircle, QrCode, Wifi, RefreshCw
} from 'lucide-react';
import { apiFetch, formatCurrency } from '../utils/api.js';
import { generateBillPdf, generateLabReportPdf, prepareRegHistogramsForPdf } from '../utils/pdfGenerator.js';

export function normalizeWhatsAppDigits(rawPhone) {
  let digits = String(rawPhone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function formatPatientSalutationName(reg) {
  const rawName = String(reg.patient_name || '').trim();
  const rawTitle = String(reg.title || '').trim();
  const gLower = String(reg.gender || '').toLowerCase();

  if (/^(MR|MRS|MS|MISS|MASTER|BABY|DR)\.?\s+/i.test(rawName)) {
    return rawName.replace(/^(mr|mrs|ms|miss|master|baby|dr)\.?\s+/i, (_m, t) => {
      const low = t.toLowerCase();
      if (low === 'mr') return gLower === 'female' ? 'Ms./Mrs. ' : 'Mr. ';
      if (low === 'mrs') return 'Mrs. ';
      if (low === 'ms' || low === 'miss') return 'Ms. ';
      if (low === 'master') return 'Master ';
      if (low === 'baby') return 'Baby ';
      if (low === 'dr') return 'Dr. ';
      return `${t} `;
    }).trim();
  }

  let salutation = rawTitle;
  if (!salutation) {
    salutation = gLower === 'female' ? 'Ms./Mrs.' : gLower === 'male' ? 'Mr.' : '';
  } else if (/^mrs\.?$/i.test(salutation)) {
    salutation = 'Mrs.';
  } else if (/^ms\.?$|^miss\.?$/i.test(salutation)) {
    salutation = 'Ms.';
  } else if (/^mr\.?$/i.test(salutation)) {
    salutation = gLower === 'female' ? 'Ms./Mrs.' : 'Mr.';
  }
  return `${salutation ? `${salutation} ` : ''}${rawName}`.trim();
}

function formatRegDatePretty(rawDate) {
  const s = String(rawDate || '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return s || '-';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = parseInt(m[2], 10) - 1;
  return `${m[3]}-${months[idx] || m[2]}-${m[1]}`;
}

function buildDefaultMessage(reg, settings, targetRole, doctorName, attachType) {
  if (!reg) return '';
  const labName = (settings?.lab_name || 'LIFELONG CLINICAL LABORATORY').trim();
  const patientFull = formatPatientSalutationName(reg);
  const prettyDate = formatRegDatePretty(reg.reg_date);
  const allTests = reg.tests || [];
  const allTestNames = allTests.map(t => t.test_code || t.test_name).join(', ');
  const pendingTests = allTests.filter(t => t.result_status === 'PENDING').map(t => t.test_code || t.test_name);
  const readyTests = allTests.filter(t => t.result_status !== 'PENDING').map(t => t.test_code || t.test_name);
  const isBill = attachType === 'bill-plain' || attachType === 'bill-letterhead';
  const dueNum = Number(reg.due_amount || 0);

  const dueLine = dueNum > 0
    ? `*Due Amount:* ₹${dueNum.toLocaleString('en-IN')}`
    : `*Due Amount:* ₹0 (Paid)`;

  const lines = [];
  if (targetRole === 'doctor') {
    const docGreeting = doctorName && !/self/i.test(doctorName) ? `Respected ${doctorName},` : 'Respected Doctor,';
    lines.push(docGreeting, '');
  }

  lines.push(
    isBill ? '*Laboratory Bill Details:*' : '*Laboratory Report Details:*',
    '',
    `*Lab ID:* ${reg.lab_no}`,
    '',
    `*Patient Name:* ${patientFull}`,
    '',
    `*Reg. Date:* ${prettyDate}`,
    ''
  );

  if (isBill) {
    lines.push(`*Reports:* ${allTestNames || '-'}`, '');
  } else if (pendingTests.length > 0) {
    if (readyTests.length > 0) {
      lines.push(`*Ready Reports:* ${readyTests.join(', ')}`, '');
    }
    lines.push(`*Pending Reports:* ${pendingTests.join(', ')}`, '');
  } else {
    lines.push(`*Ready Reports:* ${allTestNames || '-'}`, '');
  }

  lines.push(
    dueLine,
    '',
    `Thank you for choosing *${labName.toUpperCase()}*`
  );

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export default function WhatsAppModal({
  regId,
  settings,
  doctorsMaster = [],
  initialTarget = 'patient',
  initialAttachType = 'letterhead',
  initialPdfOptions = null,
  onSent,
  onClose
}) {
  const [reg, setReg] = useState(null);
  const [targetRole, setTargetRole] = useState(initialTarget); // 'patient' | 'doctor'
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [doctorPhone, setDoctorPhone] = useState('');
  const [attachType, setAttachType] = useState(initialAttachType === 'none' ? 'letterhead' : initialAttachType);
  const [message, setMessage] = useState('');
  const [editedManually, setEditedManually] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [errorNote, setErrorNote] = useState('');
  const [copied, setCopied] = useState(false);
  const [sendingVariant, setSendingVariant] = useState('');
  const [pendingSendVariant, setPendingSendVariant] = useState('');
  const [waStatus, setWaStatus] = useState({ status: 'disconnected', qrDataUrl: '', phone: '', name: '' });
  const initConnectStartedRef = useRef(false);

  const loadWaStatus = async () => {
    try {
      const st = await apiFetch('/whatsapp/status');
      setWaStatus(st);
      if (st.status === 'disconnected' && !initConnectStartedRef.current) {
        initConnectStartedRef.current = true;
        const next = await apiFetch('/whatsapp/connect', { method: 'POST', body: { force_new: false } });
        setWaStatus(next);
      }
      return st;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    apiFetch(`/registrations/${regId}`).then(data => {
      setReg(data);
      setPatientPhone(data.phone || '');
      const docId = data.doctor_id ? String(data.doctor_id) : '';
      setSelectedDoctorId(docId);
      setDoctorPhone(data.doctor?.phone || '');
    });
    loadWaStatus();
  }, [regId]);

  useEffect(() => {
    if (waStatus.status === 'connected') return;
    const t = setInterval(loadWaStatus, 1800);
    return () => clearInterval(t);
  }, [waStatus.status]);

  const activeDoctorName = useMemo(() => {
    if (selectedDoctorId) {
      const found = doctorsMaster.find(d => String(d.id) === String(selectedDoctorId));
      if (found) return found.name;
    }
    return reg?.referred_by_name || '';
  }, [selectedDoctorId, doctorsMaster, reg]);

  useEffect(() => {
    if (!reg || editedManually) return;
    setMessage(buildDefaultMessage(reg, settings, targetRole, activeDoctorName, attachType));
  }, [reg, settings, targetRole, activeDoctorName, attachType, editedManually]);

  const activePhone = targetRole === 'patient' ? patientPhone : doctorPhone;
  const waDigits = normalizeWhatsAppDigits(activePhone);

  const handleDoctorSelect = (docId) => {
    setSelectedDoctorId(docId);
    const found = doctorsMaster.find(d => String(d.id) === String(docId));
    if (found) {
      setDoctorPhone(found.phone || '');
    }
    setErrorNote('');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const generateSelectedPdfPayload = async (variant = attachType) => {
    let ab = null;
    let suffix = 'Report';
    const isReportVariant = variant === 'plain' || variant === 'letterhead';
    const reportOpts = { ...(initialPdfOptions || {}), reportStatusOverride: 'APPROVED' };

    if (variant === 'bill-plain') {
      ab = await generateBillPdf(reg, settings, 'plain', 'arraybuffer');
      suffix = 'Bill_Plain';
    } else if (variant === 'bill-letterhead') {
      ab = await generateBillPdf(reg, settings, 'letterhead', 'arraybuffer');
      suffix = 'Bill_WLH';
    } else if (variant === 'plain') {
      await prepareRegHistogramsForPdf(reg);
      ab = generateLabReportPdf(reg, settings, 'plain', 'arraybuffer', reportOpts);
      suffix = 'Report_Plain';
    } else {
      await prepareRegHistogramsForPdf(reg);
      ab = generateLabReportPdf(reg, settings, 'letterhead', 'arraybuffer', reportOpts);
      suffix = 'Report_WLH';
    }
    const cleanPatient = String(reg.patient_name || 'Patient').replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `${reg.lab_no}_${cleanPatient}_${suffix}.pdf`;
    return {
      filename,
      isReportVariant,
      pdfBase64: arrayBufferToBase64(ab)
    };
  };

  const handleRefreshQr = async () => {
    setErrorNote('');
    try {
      const st = await apiFetch('/whatsapp/connect', { method: 'POST', body: { force_new: true } });
      setWaStatus(st);
    } catch (err) {
      setErrorNote(err.message);
    }
  };

  const handleLogoutWa = async () => {
    try {
      initConnectStartedRef.current = true;
      setPendingSendVariant('');
      const st = await apiFetch('/whatsapp/logout', { method: 'POST' });
      setWaStatus(st);
      setStatusNote('Lab WhatsApp disconnected.');
    } catch (err) {
      setErrorNote(err.message);
    }
  };

  const handleSendDirectPdf = async (explicitVariant = null) => {
    const chosenVariant = explicitVariant || attachType;
    if (explicitVariant && explicitVariant !== attachType) {
      setAttachType(explicitVariant);
    }
    setErrorNote('');
    setStatusNote('');
    if (!waDigits || waDigits.length < 10) {
      setErrorNote(`Please enter a valid 10-digit WhatsApp mobile number for the ${targetRole}.`);
      return;
    }
    if (!reg || !settings) return;

    if (waStatus.status !== 'connected') {
      setPendingSendVariant(chosenVariant);
      const label = chosenVariant === 'plain' ? 'Plain Report' : chosenVariant === 'letterhead' ? 'With Letterhead (WLH) Report' : chosenVariant === 'bill-plain' ? 'Plain Bill' : 'With Letterhead Bill';
      setStatusNote(`Waiting for QR scan — your ${label} PDF will be sent directly to +${waDigits} automatically once linked.`);
      if (waStatus.status === 'disconnected') {
        handleRefreshQr();
      }
      return;
    }

    setSendingVariant(chosenVariant);
    setPendingSendVariant('');
    try {
      const pdfPayload = await generateSelectedPdfPayload(chosenVariant);
      const resp = await apiFetch('/whatsapp/send-pdf', {
        method: 'POST',
        body: {
          phone: waDigits,
          filename: pdfPayload.filename,
          message,
          pdfBase64: pdfPayload.pdfBase64,
          regId: reg.id,
          markApproved: pdfPayload.isReportVariant
        }
      });
      if (resp.registration) {
        setReg(resp.registration);
      }
      onSent?.(resp);
      setStatusNote(
        `PDF "${resp.fileName}" sent directly to ${targetRole === 'doctor' ? 'Doctor' : 'Patient'} (+${waDigits}) on WhatsApp${resp.approved ? ' & Status marked APPROVED!' : '!'}`
      );
    } catch (err) {
      setErrorNote(err.message);
    } finally {
      setSendingVariant('');
    }
  };

  // Automatically complete sending the PDF if the user clicked Send right while scanning the QR
  useEffect(() => {
    if (pendingSendVariant && waStatus.status === 'connected' && reg && settings) {
      handleSendDirectPdf(pendingSendVariant);
    }
  }, [pendingSendVariant, waStatus.status]);

  return (
    <div data-modal="true" className="fixed inset-0 bg-slate-900/75 z-50 flex items-center justify-center p-3">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[93vh]">
        {/* Header */}
        <div className="px-4 py-3 bg-emerald-700 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-sm font-bold">
            <MessageCircle className="w-4 h-4" />
            Send PDF Directly on WhatsApp {reg ? `— ${reg.lab_no} (${reg.patient_name})` : ''}
          </div>
          <button type="button" onClick={onClose} className="p-1 text-emerald-100 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs flex-1">
          {/* Linked Lab WhatsApp Connection Box */}
          {waStatus.status === 'connected' ? (
            <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-2.5 flex flex-wrap items-center justify-between gap-2 text-emerald-950">
              <div className="flex items-center gap-2 font-bold">
                <Wifi className="w-4 h-4 text-emerald-600 shrink-0" />
                Lab WhatsApp Connected (+{waStatus.phone}) — Ready to Send PDFs Directly
              </div>
              <button
                type="button"
                onClick={handleLogoutWa}
                className="px-2.5 py-1 bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 rounded text-[11px] font-semibold cursor-pointer"
              >
                Disconnect
              </button>
            </div>
          ) : (
            <div data-testid="wa-qr-panel" className="bg-emerald-50/60 border-2 border-emerald-400 rounded-lg p-3 flex flex-col sm:flex-row items-center gap-4">
              <div className="w-36 h-36 bg-white border border-slate-200 rounded flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
                {waStatus.qrDataUrl ? (
                  <img src={waStatus.qrDataUrl} alt="WhatsApp Link QR Code" className="w-full h-full object-contain" />
                ) : (
                  <div className="text-[11px] text-slate-500 text-center px-2 flex flex-col items-center gap-1">
                    <RefreshCw className="w-4 h-4 animate-spin text-emerald-600" />
                    Loading QR...
                  </div>
                )}
              </div>
              <div className="space-y-1.5 text-slate-700 flex-1">
                <div className="font-bold text-sm text-emerald-900 flex items-center gap-1.5">
                  <QrCode className="w-4 h-4" />
                  Scan Once with Lab WhatsApp to Send PDFs Directly
                </div>
                <ol className="list-decimal pl-4 space-y-0.5 text-[11px]">
                  <li>Open <strong>WhatsApp</strong> on your lab phone → <strong>Linked Devices → Link a Device</strong>.</li>
                  <li>Scan this QR once. After linking, clicking <strong>Send PDF to Patient / Doctor</strong> delivers the actual PDF directly in 1 click.</li>
                </ol>
                {waStatus.error && <div className="text-[11px] text-rose-700 font-semibold">{waStatus.error}</div>}
                <button
                  type="button"
                  data-testid="wa-connect-qr-btn"
                  onClick={handleRefreshQr}
                  className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Refresh QR
                </button>
              </div>
            </div>
          )}

          {!reg ? (
            <div className="py-8 text-center text-slate-500">Loading patient &amp; doctor details...</div>
          ) : (
            <>
              {/* Recipient Mode Tabs */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="wa-target-patient"
                  onClick={() => {
                    setTargetRole('patient');
                    setEditedManually(false);
                    setErrorNote('');
                  }}
                  className={`p-2.5 rounded-lg border text-left flex items-center gap-2.5 cursor-pointer transition ${
                    targetRole === 'patient'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-1 ring-emerald-500'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <User className="w-4 h-4 text-emerald-700 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold">Send to Patient</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {reg.patient_name} • {patientPhone || 'No phone saved'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="wa-target-doctor"
                  onClick={() => {
                    setTargetRole('doctor');
                    setEditedManually(false);
                    setErrorNote('');
                  }}
                  className={`p-2.5 rounded-lg border text-left flex items-center gap-2.5 cursor-pointer transition ${
                    targetRole === 'doctor'
                      ? 'bg-sky-50 border-sky-500 text-sky-950 ring-1 ring-sky-500'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Stethoscope className="w-4 h-4 text-sky-700 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold">Send to Doctor</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {activeDoctorName || 'Select Doctor'} • {doctorPhone || 'Enter phone'}
                    </div>
                  </div>
                </button>
              </div>

              {/* Recipient Details Row */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {targetRole === 'doctor' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Select Doctor (Doctor Master)</label>
                    <select
                      data-testid="wa-doctor-select"
                      value={selectedDoctorId}
                      onChange={e => handleDoctorSelect(e.target.value)}
                      className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white text-xs font-semibold"
                    >
                      <option value="">-- {reg.referred_by_name || 'Pick Doctor'} --</option>
                      {doctorsMaster.map(d => (
                        <option key={d.id} value={d.id}>
                          {d.name}{d.phone ? ` (${d.phone})` : ' (No Phone)'}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    {targetRole === 'patient' ? 'Patient WhatsApp Mobile' : 'Doctor WhatsApp Mobile'}
                  </label>
                  <input
                    type="text"
                    data-testid="wa-phone-input"
                    value={activePhone}
                    onChange={e => {
                      setErrorNote('');
                      if (targetRole === 'patient') setPatientPhone(e.target.value);
                      else setDoctorPhone(e.target.value);
                    }}
                    placeholder="e.g. 9818234510"
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white text-xs font-mono font-bold"
                  />
                  {waDigits && (
                    <div className="text-[10px] text-slate-500 mt-0.5">WhatsApp target: +{waDigits}</div>
                  )}
                </div>

                <div className={targetRole === 'patient' ? '' : 'sm:col-span-2'}>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Send Plain or With Letterhead (WLH)?
                  </label>
                  <div className="grid grid-cols-2 gap-1.5" data-testid="wa-attach-choice-grid">
                    {[
                      { id: 'letterhead', label: 'Report (WLH)' },
                      { id: 'plain', label: 'Report (Plain)' },
                      { id: 'bill-letterhead', label: 'Bill (WLH)' },
                      { id: 'bill-plain', label: 'Bill (Plain)' }
                    ].map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`wa-attach-opt-${opt.id}`}
                        onClick={() => {
                          setAttachType(opt.id);
                          setEditedManually(false);
                        }}
                        className={`px-2 py-1.5 rounded border text-[11px] font-bold cursor-pointer transition ${
                          attachType === opt.id
                            ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Editable Caption */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-700">WhatsApp PDF Caption Message</label>
                  <div className="flex items-center gap-2">
                    {editedManually && (
                      <button
                        type="button"
                        onClick={() => setEditedManually(false)}
                        className="text-[11px] text-sky-700 hover:underline font-semibold cursor-pointer"
                      >
                        Reset Auto Message
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="text-[11px] text-slate-600 hover:text-slate-900 flex items-center gap-1 font-semibold cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> {copied ? 'Copied!' : 'Copy Text'}
                    </button>
                  </div>
                </div>
                <textarea
                  rows={8}
                  data-testid="wa-message-textarea"
                  value={message}
                  onChange={e => {
                    setEditedManually(true);
                    setMessage(e.target.value);
                  }}
                  className="w-full border border-slate-300 rounded-lg p-2.5 text-xs font-sans bg-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              {errorNote && (
                <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 font-semibold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {errorNote}
                </div>
              )}

              {statusNote && (
                <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {statusNote}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions — Direct 1-Click Send Plain / Send With WLH */}
        <div className="px-4 py-3 bg-slate-100 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Close
          </button>
          {attachType === 'bill-plain' || attachType === 'bill-letterhead' ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="wa-send-plain-btn"
                disabled={!reg || Boolean(sendingVariant)}
                onClick={() => handleSendDirectPdf('bill-plain')}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
              >
                <Send className="w-3.5 h-3.5" />
                {sendingVariant === 'bill-plain' ? 'Sending Plain Bill...' : 'Send Plain Bill'}
              </button>
              <button
                type="button"
                data-testid="wa-send-wlh-btn"
                disabled={!reg || Boolean(sendingVariant)}
                onClick={() => handleSendDirectPdf('bill-letterhead')}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
              >
                <Send className="w-3.5 h-3.5" />
                {sendingVariant === 'bill-letterhead' ? 'Sending Bill WLH...' : 'Send Bill With WLH'}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="wa-send-plain-btn"
                disabled={!reg || Boolean(sendingVariant)}
                onClick={() => handleSendDirectPdf('plain')}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
              >
                <Send className="w-3.5 h-3.5" />
                {sendingVariant === 'plain'
                  ? 'Sending Plain...'
                  : targetRole === 'doctor'
                    ? 'Send Plain to Doctor'
                    : 'Send Plain to Patient'}
              </button>
              <button
                type="button"
                data-testid="wa-send-wlh-btn"
                disabled={!reg || Boolean(sendingVariant)}
                onClick={() => handleSendDirectPdf('letterhead')}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
              >
                <Send className="w-3.5 h-3.5" />
                {sendingVariant === 'letterhead'
                  ? 'Sending WLH...'
                  : targetRole === 'doctor'
                    ? 'Send With WLH to Doctor'
                    : 'Send With WLH to Patient'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
