import React, { useState, useRef, useEffect } from 'react';
import {
  Users, IndianRupee, Clock, CheckCircle2, AlertCircle, Search,
  ClipboardCheck, FileEdit, Receipt, FileText, Printer, Barcode, UserPlus, Eraser, Trash2, MessageCircle
} from 'lucide-react';
import { formatCurrency } from '../utils/api.js';

export default function DashboardView({
  stats,
  registrations,
  onNewReg,
  onOpenReport,
  onEditReg,
  onCollectDue,
  onOpenPrintModal,
  onOpenWhatsApp,
  onWipeReport,
  onDeleteEntry,
  initialFilter = 'ALL',
  searchFocusTick = 0
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialFilter);
  const searchInputRef = useRef(null);

  useEffect(() => {
    setStatusFilter(initialFilter);
  }, [initialFilter]);

  useEffect(() => {
    if (searchFocusTick > 0) {
      setTimeout(() => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select?.();
      }, 40);
    }
  }, [searchFocusTick]);

  const filtered = (registrations || []).filter(r => {
    const q = search.trim().toLowerCase();
    const matchesSearch = !q ||
      r.lab_no.toLowerCase().includes(q) ||
      r.barcode.toLowerCase().includes(q) ||
      r.patient_name.toLowerCase().includes(q) ||
      (r.phone || '').includes(q);
    if (!matchesSearch) return false;
    if (statusFilter === 'DUE') return Number(r.due_amount) > 0;
    if (statusFilter === 'PENDING_REPORT') return r.report_status !== 'VERIFIED' && r.report_status !== 'APPROVED';
    if (statusFilter === 'VERIFIED') return r.report_status === 'VERIFIED' || r.report_status === 'APPROVED';
    return true;
  });

  const kpis = [
    {
      label: "Today's Patients",
      value: stats?.total_patients ?? 0,
      sub: `${stats?.verified_reports ?? 0} verified reports`,
      icon: Users,
      tone: 'bg-sky-50 border-sky-200 text-sky-700'
    },
    {
      label: "Today's Net Billed",
      value: formatCurrency(stats?.net_billed),
      sub: `Disc: ${formatCurrency(stats?.total_discount)}`,
      icon: Receipt,
      tone: 'bg-indigo-50 border-indigo-200 text-indigo-700'
    },
    {
      label: "Today's Collection",
      value: formatCurrency(stats?.total_collected),
      sub: `Cash ${formatCurrency(stats?.cash_collected)} • Online ${formatCurrency(stats?.online_collected)}`,
      icon: IndianRupee,
      tone: 'bg-emerald-50 border-emerald-200 text-emerald-700'
    },
    {
      label: 'Pending Reports',
      value: stats?.pending_reports ?? 0,
      sub: 'Awaiting entry / verify',
      icon: Clock,
      tone: 'bg-amber-50 border-amber-200 text-amber-700'
    },
    {
      label: 'Total Outstanding Due',
      value: formatCurrency(stats?.overall_due),
      sub: `${stats?.overall_due_count ?? 0} bills with balance`,
      icon: AlertCircle,
      tone: 'bg-rose-50 border-rose-200 text-rose-700'
    }
  ];

  const reportBadge = (st) => {
    if (st === 'VERIFIED' || st === 'APPROVED') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (st === 'ENTERED') return 'bg-sky-100 text-sky-800 border-sky-200';
    if (st === 'PARTIAL') return 'bg-amber-100 text-amber-800 border-amber-200';
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  const payBadge = (st) => {
    if (st === 'PAID') return 'bg-emerald-100 text-emerald-800';
    if (st === 'PARTIAL') return 'bg-amber-100 text-amber-800';
    return 'bg-rose-100 text-rose-800';
  };

  return (
    <div className="p-4 space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Pathology LIMS — Main Operations Desk</h1>
          <p className="text-xs text-slate-500">Live patient queue, billing status, report verification & instant PDF/barcode output</p>
        </div>
        <button
          onClick={onNewReg}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold shadow-xs cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          New Patient Registration (F1)
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {kpis.map((k, i) => {
          const Icon = k.icon;
          return (
            <div key={i} className={`rounded-xl border p-3 ${k.tone} shadow-2xs`}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{k.label}</span>
                <Icon className="w-4 h-4 opacity-80" />
              </div>
              <div className="text-xl font-extrabold mt-1">{k.value}</div>
              <div className="text-[11px] opacity-80 mt-0.5 truncate">{k.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Worklist Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'ALL', label: 'All Patients' },
              { id: 'PENDING_REPORT', label: 'Pending Reports' },
              { id: 'VERIFIED', label: 'Verified Reports' },
              { id: 'DUE', label: 'Due / Balance' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              ref={searchInputRef}
              type="text"
              data-testid="dashboard-search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Name, Lab No, Barcode, Mobile..."
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-72 bg-white focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-600 text-[11px] uppercase tracking-wider border-b border-slate-200">
                <th className="py-2.5 px-3">Lab No / Barcode</th>
                <th className="py-2.5 px-3">Patient Details</th>
                <th className="py-2.5 px-3">Tests Ordered</th>
                <th className="py-2.5 px-3">Billing & Mode</th>
                <th className="py-2.5 px-3">Report Status</th>
                <th className="py-2.5 px-3 text-right">Quick Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No matching patient registrations found.
                  </td>
                </tr>
              ) : (
                filtered.map(r => (
                  <tr key={r.id} className="hover:bg-sky-50/40 transition">
                    <td className="py-2.5 px-3 align-top">
                      <div className="font-bold text-sky-800">{r.lab_no}</div>
                      <div className="text-[11px] font-mono text-slate-500">{r.barcode}</div>
                      <div className="text-[10px] text-slate-400">{r.reg_date} {r.reg_time}</div>
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <div className="font-semibold text-slate-900">
                        {r.title} {r.patient_name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {r.age}{r.age_unit?.[0] || 'Y'} / {r.gender} • {r.phone || 'No Phone'}
                      </div>
                      <div className="text-[11px] text-slate-500">Ref: {r.referred_by_name || 'Self'}</div>
                    </td>
                    <td className="py-2.5 px-3 align-top max-w-[200px]">
                      <div className="font-medium text-slate-800 truncate" title={r.test_codes}>
                        {r.test_codes || '-'}
                      </div>
                      <div className="text-[11px] text-slate-500">{r.test_count} test(s)</div>
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900">{formatCurrency(r.net_amount)}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${payBadge(r.payment_status)}`}>
                          {r.payment_status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Paid: {formatCurrency(r.paid_amount)} ({r.payment_mode})
                      </div>
                      {Number(r.due_amount) > 0 && (
                        <div className="text-[11px] font-bold text-rose-600">
                          Due: {formatCurrency(r.due_amount)}
                        </div>
                      )}
                      {Number(r.discount_amount) > 0 && (
                        <div className="text-[10px] text-amber-700">
                          Disc: {formatCurrency(r.discount_amount)} ({r.less_by || 'Authorized'})
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${reportBadge(r.report_status)}`}>
                        {(r.report_status === 'VERIFIED' || r.report_status === 'APPROVED') && <CheckCircle2 className="w-3 h-3" />}
                        {r.report_status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 align-top text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1">
                        <button
                          onClick={() => onOpenReport(r.id)}
                          className="px-2 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                          title="Enter / Edit Report"
                        >
                          <ClipboardCheck className="w-3 h-3" />
                          Report
                        </button>
                        <button
                          onClick={() => onEditReg(r.id)}
                          className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                          title="Edit Registration / Tests / Discount"
                        >
                          <FileEdit className="w-3 h-3" />
                          Edit
                        </button>
                        {Number(r.due_amount) > 0 && (
                          <button
                            onClick={() => onCollectDue(r.id)}
                            className="px-2 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            title="Collect Balance Due"
                          >
                            <IndianRupee className="w-3 h-3" />
                            Due
                          </button>
                        )}
                        <button
                          onClick={() => onOpenPrintModal(r.id, 'bill')}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                          title="Bill Generator"
                        >
                          <Receipt className="w-3 h-3" />
                          Bill
                        </button>
                        <button
                          onClick={() => onOpenPrintModal(r.id, 'plain')}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                          title="Plain Report PDF"
                        >
                          <FileText className="w-3 h-3" />
                          Plain
                        </button>
                        <button
                          onClick={() => onOpenPrintModal(r.id, 'letterhead')}
                          className="px-2 py-1 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                          title="Letterhead Report PDF"
                        >
                          <Printer className="w-3 h-3" />
                          LH PDF
                        </button>
                        <button
                          onClick={() => onOpenWhatsApp?.(r.id)}
                          className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          title="Send on WhatsApp to Patient or Doctor"
                        >
                          <MessageCircle className="w-3 h-3" />
                          WhatsApp
                        </button>
                        <button
                          onClick={() => onOpenPrintModal(r.id, 'barcode')}
                          className="px-1.5 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded text-[11px] font-medium flex items-center cursor-pointer"
                          title="Barcode Stickers"
                        >
                          <Barcode className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => onWipeReport?.(r)}
                          className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                          title="Wipe / Clear All Report Results (keeps registration & bill)"
                        >
                          <Eraser className="w-3 h-3" />
                          Wipe
                        </button>
                        <button
                          onClick={() => onDeleteEntry?.(r)}
                          className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                          title="Delete Entire Patient Entry, Bill & Reports"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
