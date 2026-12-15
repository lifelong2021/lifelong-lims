import React, { useState, useEffect, useRef } from 'react';
import { X, Cpu, CheckCircle2, AlertCircle, Wifi, Play, Trash2, RefreshCw } from 'lucide-react';
import { apiFetch } from '../utils/api.js';

export default function IncomingAnalyzerModal({
  activeItem = null,
  pendingQueue = [],
  registrations = [],
  initialTab = 'prompt', // 'prompt' | 'console'
  onAccepted,
  onDismissed,
  onRefreshQueue,
  onClose
}) {
  const [tab, setTab] = useState(activeItem ? initialTab : 'console');
  const [targetRegId, setTargetRegId] = useState(activeItem?.matched_registration_id ? String(activeItem.matched_registration_id) : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [lanStatus, setLanStatus] = useState(null);
  const [hostInput, setHostInput] = useState('0.0.0.0');
  const [analyzerIpInput, setAnalyzerIpInput] = useState('');
  const [portInput, setPortInput] = useState('5100');
  const [simSampleId, setSimSampleId] = useState('');
  const [pingResult, setPingResult] = useState(null);
  const [historyRows, setHistoryRows] = useState([]);
  const okBtnRef = useRef(null);

  useEffect(() => {
    if (activeItem) {
      setTab('prompt');
      setTargetRegId(activeItem.matched_registration_id ? String(activeItem.matched_registration_id) : '');
      setErr('');
      setTimeout(() => okBtnRef.current?.focus(), 40);
    }
  }, [activeItem?.id]);

  const loadConsoleData = async () => {
    try {
      const [st, inbox] = await Promise.all([
        apiFetch('/analyzer/status'),
        apiFetch('/analyzer/inbox')
      ]);
      setLanStatus(st);
      setHostInput(st.configured_host || '0.0.0.0');
      setAnalyzerIpInput(st.analyzer_ip || '');
      setPortInput(String(st.configured_port || 5100));
      setHistoryRows(inbox);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadConsoleData();
  }, [activeItem?.id, pendingQueue.length]);

  const currentItem = activeItem || pendingQueue[0] || null;
  const params = currentItem?.parsed?.parameters || {};
  const paramEntries = Object.entries(params);

  const handleAccept = async () => {
    if (!currentItem) return;
    if (!targetRegId) {
      setErr('Please select a patient registration to enter these CBC values.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const resp = await apiFetch(`/analyzer/inbox/${currentItem.id}/accept`, {
        method: 'POST',
        body: { registration_id: Number(targetRegId) }
      });
      await onAccepted?.(resp.registration, currentItem);
      await loadConsoleData();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = async (itemId = currentItem?.id) => {
    if (!itemId) return;
    setBusy(true);
    setErr('');
    try {
      await apiFetch(`/analyzer/inbox/${itemId}/dismiss`, { method: 'POST' });
      await onDismissed?.(itemId);
      await loadConsoleData();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNetwork = async () => {
    setBusy(true);
    setErr('');
    setStatusMsg('');
    try {
      const updated = await apiFetch('/analyzer/settings', {
        method: 'PUT',
        body: {
          hl7_host: hostInput.trim() || '0.0.0.0',
          hl7_port: Number(portInput || 5100),
          analyzer_ip: analyzerIpInput.trim(),
          hl7_enabled: true
        }
      });
      setLanStatus(updated);
      setHostInput(updated.configured_host || '0.0.0.0');
      setAnalyzerIpInput(updated.analyzer_ip || '');
      setPortInput(String(updated.configured_port || 5100));
      if (updated.listening) {
        setStatusMsg(`HL7 LAN Listener active on ${updated.host}:${updated.configured_port}${updated.analyzer_ip ? ` (Mindray IP: ${updated.analyzer_ip})` : ''}.`);
      } else {
        setErr(updated.error || `Failed to bind ${hostInput}:${portInput}. Use 0.0.0.0 or one of the PC's LAN IPs.`);
      }
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePingAnalyzer = async () => {
    setBusy(true);
    setErr('');
    setPingResult(null);
    try {
      const res = await apiFetch('/analyzer/ping', {
        method: 'POST',
        body: { ip: analyzerIpInput.trim() }
      });
      setPingResult(res);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateRun = async () => {
    setBusy(true);
    setErr('');
    setStatusMsg('');
    try {
      const resp = await apiFetch('/analyzer/simulate', {
        method: 'POST',
        body: { sample_id: simSampleId.trim() || undefined }
      });
      setStatusMsg(`Received HL7 MLLP packet for ${resp.sample_id} on TCP port ${resp.port} (ACK returned).`);
      await onRefreshQueue?.();
      await loadConsoleData();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-modal="true" className="fixed inset-0 bg-slate-900/75 z-50 flex items-center justify-center p-3">
      <div className="bg-white rounded-xl shadow-2xl border-2 border-teal-500 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Cpu className="w-4 h-4 text-teal-400" />
            Mindray BC-20s Cell Counter (HL7 LAN)
            {pendingQueue.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-extrabold">
                {pendingQueue.length} Pending
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {currentItem && (
              <button
                type="button"
                onClick={() => setTab('prompt')}
                className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                  tab === 'prompt' ? 'bg-teal-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Incoming CBC Confirm
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab('console')}
              className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                tab === 'console' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              LAN Setup &amp; Logs
            </button>
            <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
          {err && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 font-semibold flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {err}
            </div>
          )}
          {statusMsg && (
            <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {statusMsg}
            </div>
          )}

          {tab === 'prompt' && currentItem ? (
            <>
              <div className="bg-teal-50 border border-teal-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-extrabold text-teal-950">
                    New CBC Result Received from {currentItem.analyzer_name || 'Mindray BC-20s'}
                  </div>
                  <div className="text-slate-700 mt-0.5">
                    Sample ID (OBR-3): <strong className="font-mono text-sky-900">{currentItem.sample_id}</strong> • Received: {currentItem.received_at}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded bg-white border border-teal-300 text-teal-800 font-bold">
                  {paramEntries.length} Parameters Ready
                </span>
              </div>

              {/* Patient Target Match / Override Selector */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
                <label className="block font-bold text-slate-800">
                  Target Patient Registration (Auto-matched by Sample ID / Barcode — verify before clicking OK):
                </label>
                <select
                  data-testid="analyzer-patient-select"
                  value={targetRegId}
                  onChange={e => {
                    setTargetRegId(e.target.value);
                    setErr('');
                  }}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white text-xs font-bold text-slate-900"
                >
                  <option value="">-- Select Patient Registration --</option>
                  {(registrations || []).map(r => (
                    <option key={r.id} value={r.id}>
                      {r.lab_no} | {r.barcode} — {r.title} {r.patient_name} ({r.age}{r.age_unit?.[0] || 'Y'}/{r.gender}) [{r.test_codes}]
                    </option>
                  ))}
                </select>
                {!currentItem.matched_registration_id && (
                  <div className="text-[11px] text-amber-700 font-semibold">
                    No automatic Lab No / Barcode match was found for &quot;{currentItem.sample_id}&quot; — pick the patient above.
                  </div>
                )}
              </div>

              {/* CBC Preview Grid */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-200 font-bold text-slate-700">
                  Received CBC Values Preview (Review &amp; Click OK to Enter)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-slate-200">
                  {paramEntries.map(([name, val]) => (
                    <div key={name} className="bg-white px-2.5 py-1.5 flex items-center justify-between gap-2">
                      <span className="text-slate-600 truncate">{name}</span>
                      <span className="font-mono font-extrabold text-slate-950">{val}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Mindray CBC Histograms Preview */}
              {currentItem?.parsed?.histograms && Object.keys(currentItem.parsed.histograms).length > 0 && (
                <div className="border border-slate-200 rounded-lg p-3 bg-white">
                  <div className="text-[11px] font-bold text-slate-700 mb-2">Analyzer Histograms (WBC / RBC / PLT)</div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { key: 'wbc', label: 'WBC Histogram' },
                      { key: 'rbc', label: 'RBC Histogram' },
                      { key: 'plt', label: 'PLT Histogram' }
                    ].map(g => currentItem.parsed.histograms[g.key] ? (
                      <div key={g.key} className="border border-slate-200 rounded p-1.5 bg-slate-50 text-center">
                        <div className="text-[10px] font-bold text-slate-600 mb-1">{g.label}</div>
                        <img
                          src={currentItem.parsed.histograms[g.key]}
                          alt={g.label}
                          className="w-full h-24 object-contain bg-white rounded border border-slate-100"
                        />
                      </div>
                    ) : null)}
                  </div>
                </div>
              )}
            </>
          ) : tab === 'prompt' ? (
            <div className="py-10 text-center text-slate-500">No pending cell counter runs in the queue.</div>
          ) : (
            /* LAN Setup & Logs Tab */
            <div className="space-y-3">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-slate-800">
                    <Wifi className={`w-4 h-4 ${lanStatus?.listening ? 'text-emerald-600' : 'text-rose-600'}`} />
                    TCP HL7 MLLP Listener Status:{' '}
                    <span className={lanStatus?.listening ? 'text-emerald-700' : 'text-rose-700'}>
                      {lanStatus?.listening
                        ? `ACTIVE on ${lanStatus.host || '0.0.0.0'}:${lanStatus.port}`
                        : `STOPPED (${lanStatus?.error || 'Check IP/Port'})`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {lanStatus?.last_connected_ip && (
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded text-[10px] font-bold">
                        Last Analyzer IP: {lanStatus.last_connected_ip}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={loadConsoleData}
                      className="px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:bg-slate-100"
                    >
                      <RefreshCw className="w-3 h-3" /> Refresh
                    </button>
                  </div>
                </div>

                {/* Editable Server Bind IP, Port & Mindray Analyzer IP */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      PC Listener IP (Editable):
                    </label>
                    <input
                      type="text"
                      data-testid="analyzer-host-input"
                      value={hostInput}
                      onChange={e => setHostInput(e.target.value)}
                      placeholder="0.0.0.0 or 192.168.29.138"
                      className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-mono font-bold text-xs"
                    />
                    <div className="flex flex-wrap gap-1 mt-1">
                      <button
                        type="button"
                        onClick={() => setHostInput('0.0.0.0')}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                          hostInput === '0.0.0.0' ? 'bg-sky-600 text-white border-sky-700' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        0.0.0.0 (All)
                      </button>
                      {(lanStatus?.local_ips || []).map((ip, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setHostInput(ip.address)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                            hostInput === ip.address ? 'bg-sky-600 text-white border-sky-700' : 'bg-white text-sky-900 border-slate-300 hover:bg-slate-100'
                          }`}
                          title={`Click to select ${ip.name}`}
                        >
                          {ip.address}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      HL7 MLLP Port (Default: 5100):
                    </label>
                    <input
                      type="number"
                      data-testid="analyzer-port-input"
                      value={portInput}
                      onChange={e => setPortInput(e.target.value)}
                      className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-mono font-bold text-xs"
                    />
                    <div className="text-[10px] text-slate-500 mt-1">Allow inbound TCP in Windows Firewall.</div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Mindray Device IP (Optional / Ping):
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        data-testid="analyzer-device-ip-input"
                        value={analyzerIpInput}
                        onChange={e => setAnalyzerIpInput(e.target.value)}
                        placeholder="e.g. 192.168.29.200"
                        className="flex-1 min-w-0 border border-slate-300 rounded px-2 py-1.5 bg-white font-mono font-bold text-xs"
                      />
                      <button
                        type="button"
                        data-testid="analyzer-ping-btn"
                        disabled={busy || !analyzerIpInput.trim()}
                        onClick={handlePingAnalyzer}
                        className="px-2 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded text-[11px] font-bold cursor-pointer disabled:opacity-40"
                      >
                        Ping
                      </button>
                    </div>
                    {pingResult && (
                      <div className={`text-[10px] font-bold mt-1 ${pingResult.reachable ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {pingResult.reachable ? `Reachable (${pingResult.latencyMs}ms)` : 'Not reachable on router yet'}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="text-[11px] text-slate-600">
                    PC LAN IP(s):{' '}
                    <span className="font-mono font-bold text-sky-900">
                      {lanStatus?.local_ips?.length ? lanStatus.local_ips.map(i => `${i.address} (${i.name})`).join(', ') : '127.0.0.1'}
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="analyzer-save-network-btn"
                    disabled={busy}
                    onClick={handleSaveNetwork}
                    className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Save &amp; Apply IP / Port
                  </button>
                </div>

                <div className="text-[11px] text-slate-700 bg-sky-50 border border-sky-200 rounded p-2.5 space-y-1">
                  <div>
                    <strong>Router LAN Connection (Router → PC &amp; Router → Mindray BC-20s):</strong> Yes, connecting both cables to your router puts them on the same LAN.
                  </div>
                  <div>
                    In Mindray BC-20s <strong>Setup → Communication</strong>: Mode = <strong>Network / TCP Client</strong>, Protocol = <strong>HL7 v2.3.1</strong>, Server IP ={' '}
                    <strong className="font-mono text-sky-900">
                      {hostInput && hostInput !== '0.0.0.0' ? hostInput : (lanStatus?.local_ips?.[0]?.address || '192.168.29.138')}
                    </strong>, Port = <strong className="font-mono text-sky-900">{lanStatus?.port || 5100}</strong>. Keep PC IP static in Router DHCP Reservation so it never changes.
                  </div>
                </div>
              </div>

              {/* Test Simulator */}
              <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-800">Test LAN Connection (Send Sample HL7 ORU^R01 Packet)</div>
                  <div className="text-[11px] text-slate-500">
                    Sends a real MLLP-framed packet over TCP {lanStatus?.host && lanStatus.host !== '0.0.0.0' ? lanStatus.host : '127.0.0.1'}:{lanStatus?.port || 5100} to verify the Ask-OK popup.
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={simSampleId}
                    onChange={e => setSimSampleId(e.target.value)}
                    placeholder="Barcode / LAB-No (optional)..."
                    className="w-44 border border-slate-300 rounded px-2 py-1.5 text-xs font-mono"
                  />
                  <button
                    type="button"
                    data-testid="analyzer-simulate-btn"
                    disabled={busy}
                    onClick={handleSimulateRun}
                    className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" /> Test Mindray Run
                  </button>
                </div>
              </div>

              {/* Inbox Log */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-200 font-bold text-slate-700">
                  Recent Analyzer Runs Log
                </div>
                <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                  {historyRows.length === 0 ? (
                    <div className="py-5 text-center text-slate-400">No HL7 runs received yet.</div>
                  ) : (
                    historyRows.map(item => (
                      <div key={item.id} className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50">
                        <div>
                          <div className="font-bold text-slate-800">
                            Sample: <span className="font-mono text-sky-800">{item.sample_id}</span>
                            {item.matched_lab_no ? ` → ${item.matched_lab_no} (${item.matched_patient_name})` : ' (Unmatched)'}
                          </div>
                          <div className="text-[10px] text-slate-400">{item.received_at}</div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            item.status === 'ACCEPTED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : item.status === 'DISMISSED'
                                ? 'bg-slate-100 text-slate-500'
                                : 'bg-amber-100 text-amber-800'
                          }`}>
                            {item.status}
                          </span>
                          {item.status === 'PENDING' && (
                            <button
                              type="button"
                              onClick={() => handleDismiss(item.id)}
                              title="Dismiss"
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Close
          </button>

          {tab === 'prompt' && currentItem && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="analyzer-dismiss-btn"
                disabled={busy}
                onClick={() => handleDismiss(currentItem.id)}
                className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 rounded-lg text-xs font-bold cursor-pointer"
              >
                Dismiss
              </button>
              <button
                ref={okBtnRef}
                type="button"
                data-testid="analyzer-accept-ok-btn"
                disabled={busy}
                onClick={handleAccept}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <CheckCircle2 className="w-4 h-4" />
                {busy ? 'Saving CBC...' : 'OK — Enter Into Patient Report'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
