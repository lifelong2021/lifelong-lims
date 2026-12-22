import React, { useState, useEffect } from 'react';
import {
  UserPlus, ClipboardCheck, FileEdit, IndianRupee, Receipt, Barcode,
  TestTube2, Stethoscope, Building2, TrendingUp, Wallet, Settings,
  Search, Clock, ShieldCheck
} from 'lucide-react';
import { formatCurrency } from '../utils/api.js';

export default function RightControlCentre({ desktopKeys,
  dashboardStats,
  activeView,
  onNavigate,
  onOpenPrintForLatest,
  onQuickBarcodeLookup
}) {
  const [clock, setClock] = useState(new Date());
  const [quickCode, setQuickCode] = useState('');

  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const shortcuts = [
    { key: 'F1', label: 'New Registration', view: 'new-reg', icon: UserPlus, color: 'bg-sky-600 hover:bg-sky-700 text-white' },
    { key: 'F2', label: 'Report Entry / Edit', view: 'report-entry', icon: ClipboardCheck, color: 'bg-teal-600 hover:bg-teal-700 text-white' },
    { key: 'F3', label: 'Edit Registration', view: 'edit-reg', icon: FileEdit, color: 'bg-indigo-600 hover:bg-indigo-700 text-white' },
    { key: 'F4', label: 'Collect Due', view: 'due-list', icon: IndianRupee, color: 'bg-amber-600 hover:bg-amber-700 text-white' },
    { key: 'F5', label: 'Bill Generator', action: () => onOpenPrintForLatest('bill'), icon: Receipt, color: 'bg-emerald-600 hover:bg-emerald-700 text-white' },
    { key: 'F6', label: 'Barcode Sticker', action: () => onOpenPrintForLatest('barcode'), icon: Barcode, color: 'bg-slate-700 hover:bg-slate-800 text-white' },
    { key: 'F7', label: 'Test Master', view: 'test-master', icon: TestTube2, color: 'bg-white hover:bg-sky-50 text-slate-800 border border-slate-200' },
    { key: 'F8', label: 'Doctor Master', view: 'doctor-master', icon: Stethoscope, color: 'bg-white hover:bg-sky-50 text-slate-800 border border-slate-200' },
    { key: 'F9', label: 'Outsource Lab', view: 'outsource-master', icon: Building2, color: 'bg-white hover:bg-sky-50 text-slate-800 border border-slate-200' },
    { key: 'F10', label: 'Total Collection', view: 'collection', icon: TrendingUp, color: 'bg-white hover:bg-emerald-50 text-slate-800 border border-slate-200' },
    { key: 'F11', label: 'Income / Expense', view: 'income-expense', icon: Wallet, color: 'bg-white hover:bg-rose-50 text-slate-800 border border-slate-200' },
    { key: 'F12', label: 'Lab & Letterhead', view: 'settings', icon: Settings, color: 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-200' }
  ];

  const handleLookup = (e) => {
    e.preventDefault();
    if (!quickCode.trim()) return;
    onQuickBarcodeLookup(quickCode.trim());
    setQuickCode('');
  };

  return (
    <aside className="w-72 xl:w-80 shrink-0 bg-slate-50 border-l border-slate-200 flex flex-col h-full overflow-y-auto no-print">
      {/* Control Centre Header */}
      <div className="px-3.5 py-2.5 bg-gradient-to-r from-slate-800 to-slate-900 text-white flex items-center justify-between">
        <div>
          <div className="text-xs font-bold tracking-wider uppercase text-sky-300 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Control Centre
          </div>
          <div className="text-[11px] text-slate-300 flex items-center gap-1 mt-0.5">
            <Clock className="w-3 h-3" />
            {clock.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} •{' '}
            {clock.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
          </div>
        </div>
        <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 rounded-full border border-emerald-500/30">
          ONLINE
        </span>
      </div>

      {/* Quick Barcode / Lab No Lookup */}
      <div className="p-3 border-b border-slate-200 bg-white">
        <form onSubmit={handleLookup} className="flex gap-1.5">
          <div className="relative flex-1">
            <Barcode className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              value={quickCode}
              onChange={(e) => setQuickCode(e.target.value)}
              placeholder="Barcode / LAB-No..."
              className="w-full pl-8 pr-2 py-1.5 text-xs border border-slate-300 rounded focus:outline-none focus:border-sky-500"
            />
          </div>
          <button
            type="submit"
            className="px-2.5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded text-xs font-medium flex items-center gap-1 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      {/* Shortcuts Grid */}
      <div className="p-3 border-b border-slate-200">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
          Quick Shortcuts (F1 – F12)
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {shortcuts.map((sc) => {
            const Icon = sc.icon;
            const isActive = sc.view && activeView === sc.view;
            return (
              <button
                key={sc.key}
                onClick={() => (sc.action ? sc.action() : onNavigate(sc.view))}
                className={`relative flex flex-col items-start justify-between p-2 rounded-lg text-left transition shadow-xs cursor-pointer ${sc.color} ${
                  isActive ? 'ring-2 ring-sky-400 ring-offset-1' : ''
                }`}
              >
                <div className="w-full flex items-center justify-between mb-1">
                  <Icon className="w-4 h-4 opacity-90" />
                  <span className="text-[10px] font-mono px-1 py-0.5 rounded bg-black/15 font-semibold">
                    {desktopKeys && ['F3','F5','F7','F9','F10','F11','F12'].includes(sc.key)?'':sc.key}
                  </span>
                </div>
                <span className="text-[11px] font-semibold leading-tight">{sc.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Today's Live Collection Snapshot */}
      <div className="p-3 space-y-2 flex-1">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Today&apos;s Live Cashbook
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-2.5 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600">Cash Collected</span>
            <span className="font-bold text-emerald-700">{formatCurrency(dashboardStats?.cash_collected)}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600">Online / UPI / Card</span>
            <span className="font-bold text-sky-700">{formatCurrency(dashboardStats?.online_collected)}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600">Today&apos;s Expenses</span>
            <span className="font-bold text-rose-600">- {formatCurrency(dashboardStats?.total_expense)}</span>
          </div>
          <div className="border-t border-slate-100 pt-1.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">Net Cash in Hand</span>
            <span className="font-extrabold text-slate-900">{formatCurrency(dashboardStats?.net_cash_in_hand)}</span>
          </div>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-amber-800">Total Pending Due</div>
            <div className="text-[10px] text-amber-700">{dashboardStats?.overall_due_count || 0} patients with balance</div>
          </div>
          <button
            onClick={() => onNavigate('due-list')}
            className="text-xs font-extrabold text-amber-900 underline cursor-pointer"
          >
            {formatCurrency(dashboardStats?.overall_due)}
          </button>
        </div>
      </div>
    </aside>
  );
}
