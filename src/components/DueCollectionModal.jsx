import React, { useState, useEffect } from 'react';
import { X, IndianRupee, CheckCircle2 } from 'lucide-react';
import { apiFetch, formatCurrency, todayISO } from '../utils/api.js';

export default function DueCollectionModal({ regId, onClose, onCollected }) {
  const [reg, setReg] = useState(null);
  const [mode, setMode] = useState('Cash');
  const [cashAmt, setCashAmt] = useState('');
  const [onlineAmt, setOnlineAmt] = useState('');
  const [refNo, setRefNo] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch(`/registrations/${regId}`).then(data => {
      setReg(data);
      setCashAmt(String(data.due_amount || 0));
      setOnlineAmt('0');
    });
  }, [regId]);

  if (!reg) return null;

  const handleModeChange = (m) => {
    setMode(m);
    const due = Number(reg.due_amount || 0);
    if (m === 'Cash') {
      setCashAmt(String(due));
      setOnlineAmt('0');
    } else if (m === 'Online') {
      setCashAmt('0');
      setOnlineAmt(String(due));
    } else {
      const half = Math.round(due / 2);
      setCashAmt(String(half));
      setOnlineAmt(String(due - half));
    }
  };

  const totalPaying =
    mode === 'Cash'
      ? Number(cashAmt || 0)
      : mode === 'Online'
        ? Number(onlineAmt || 0)
        : Number(cashAmt || 0) + Number(onlineAmt || 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (totalPaying <= 0) {
      setError('Enter a valid amount greater than 0.');
      return;
    }
    setSaving(true);
    try {
      const updated = await apiFetch(`/registrations/${regId}/collect-due`, {
        method: 'POST',
        body: {
          payment_date: todayISO(),
          payment_mode: mode,
          cash_amount: mode === 'Cash' || mode === 'Split' ? Number(cashAmt || 0) : 0,
          online_amount: mode === 'Online' || mode === 'Split' ? Number(onlineAmt || 0) : 0,
          reference_no: refNo,
          notes
        }
      });
      onCollected(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
        <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm">
            <IndianRupee className="w-4 h-4 text-amber-400" />
            Collect Due Payment — {reg.lab_no}
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
            <div className="font-bold text-slate-900 text-sm">{reg.title} {reg.patient_name}</div>
            <div className="flex justify-between text-slate-600">
              <span>Net Bill: <strong>{formatCurrency(reg.net_amount)}</strong></span>
              <span>Paid: <strong className="text-emerald-700">{formatCurrency(reg.paid_amount)}</strong></span>
              <span>Due: <strong className="text-rose-600">{formatCurrency(reg.due_amount)}</strong></span>
            </div>
          </div>

          {error && <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 p-2 rounded">{error}</div>}

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Payment Mode</label>
            <div className="grid grid-cols-3 gap-2">
              {['Cash', 'Online', 'Split'].map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleModeChange(m)}
                  className={`py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    mode === m ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(mode === 'Cash' || mode === 'Split') && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Cash Amount (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={cashAmt}
                  onChange={e => setCashAmt(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-bold"
                />
              </div>
            )}
            {(mode === 'Online' || mode === 'Split') && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Online Amount (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={onlineAmt}
                  onChange={e => setOnlineAmt(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-bold"
                />
              </div>
            )}
          </div>

          {(mode === 'Online' || mode === 'Split') && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">UPI / Card Reference No.</label>
              <input
                type="text"
                value={refNo}
                onChange={e => setRefNo(e.target.value)}
                placeholder="Transaction ID..."
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Remarks</label>
            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Optional receipt notes"
              className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <div className="text-xs">
              Collecting: <strong className="text-emerald-700 text-sm">{formatCurrency(totalPaying)}</strong>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer">
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Mark Paid'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
