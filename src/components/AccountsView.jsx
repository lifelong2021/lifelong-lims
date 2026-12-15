import React, { useState, useEffect } from 'react';
import {
  TrendingUp, Wallet, IndianRupee, Plus, Trash2, Printer
} from 'lucide-react';
import { apiFetch, formatCurrency, todayISO } from '../utils/api.js';

export default function AccountsView({ section, initialSubTab = 'payments', subTabTick = 0, onNavigate }) {
  const [fromDate, setFromDate] = useState(todayISO());
  const [toDate, setToDate] = useState(todayISO());
  const [data, setData] = useState(null);
  const [subTab, setSubTab] = useState(initialSubTab); // 'payments' | 'discounts' | 'doctors' | 'outsource'

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab, subTabTick]);

  // Income/Expense Form
  const [ieForm, setIeForm] = useState({
    entry_date: todayISO(),
    entry_type: 'EXPENSE',
    category: 'Reagents & Kits',
    description: '',
    party_name: '',
    amount: '',
    payment_mode: 'Cash',
    reference_no: ''
  });

  const loadData = () => {
    apiFetch(`/accounts/collection?from=${fromDate}&to=${toDate}`).then(setData);
  };

  useEffect(() => {
    loadData();
  }, [fromDate, toDate]);

  const setPreset = (daysBack) => {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - daysBack);
    if (daysBack === 1) {
      end.setDate(end.getDate() - 1);
    }
    setFromDate(start.toISOString().slice(0, 10));
    setToDate(end.toISOString().slice(0, 10));
  };

  const setThisMonth = () => {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    setFromDate(first.toISOString().slice(0, 10));
    setToDate(todayISO());
  };

  const addIE = async (e) => {
    e.preventDefault();
    if (!ieForm.description.trim() || Number(ieForm.amount) <= 0) return;
    await apiFetch('/income-expenses', { method: 'POST', body: ieForm });
    setIeForm(f => ({ ...f, description: '', party_name: '', amount: '', reference_no: '' }));
    loadData();
  };

  const deleteIE = async (id) => {
    if (!confirm('Delete this ledger entry?')) return;
    await apiFetch(`/income-expenses/${id}`, { method: 'DELETE' });
    loadData();
  };

  const bs = data?.billingSummary || {};
  const ps = data?.paymentSummary || {};
  const ies = data?.ieSummary || {};

  return (
    <div className="p-4 space-y-3">
      {/* Top Switch + Date Filter */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onNavigate('collection')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              section === 'collection' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" /> Total Collection (F10)
          </button>
          <button
            onClick={() => onNavigate('income-expense')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              section === 'income-expense' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" /> Income &amp; Expense Ledger (F11)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button onClick={() => setPreset(0)} className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer">Today</button>
          <button onClick={() => setPreset(1)} className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer">Yesterday</button>
          <button onClick={() => setPreset(7)} className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer">Last 7D</button>
          <button onClick={setThisMonth} className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer">This Month</button>
          <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="border border-slate-300 rounded px-2 py-1" />
          <span>to</span>
          <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} className="border border-slate-300 rounded px-2 py-1" />
          <button onClick={() => window.print()} className="px-2.5 py-1 bg-sky-600 text-white rounded flex items-center gap-1 cursor-pointer no-print">
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
        </div>
      </div>

      {/* Summary KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Patients / Net Billed</div>
          <div className="text-lg font-extrabold text-slate-900 mt-0.5">{formatCurrency(bs.net_billed)}</div>
          <div className="text-[11px] text-slate-500">{bs.patient_count || 0} bills • Disc {formatCurrency(bs.total_discount)}</div>
        </div>
        <div className="bg-emerald-50 rounded-xl border border-emerald-200 p-3 shadow-2xs">
          <div className="text-[11px] font-semibold text-emerald-700 uppercase">Cash Collected</div>
          <div className="text-lg font-extrabold text-emerald-900 mt-0.5">{formatCurrency(ps.total_cash)}</div>
          <div className="text-[11px] text-emerald-700">Initial + Due Cash</div>
        </div>
        <div className="bg-sky-50 rounded-xl border border-sky-200 p-3 shadow-2xs">
          <div className="text-[11px] font-semibold text-sky-700 uppercase">Online / UPI / Card</div>
          <div className="text-lg font-extrabold text-sky-900 mt-0.5">{formatCurrency(ps.total_online)}</div>
          <div className="text-[11px] text-sky-700">Bank / Digital Receipts</div>
        </div>
        <div className="bg-indigo-50 rounded-xl border border-indigo-200 p-3 shadow-2xs">
          <div className="text-[11px] font-semibold text-indigo-700 uppercase">Total Lab Collection</div>
          <div className="text-lg font-extrabold text-indigo-900 mt-0.5">{formatCurrency(ps.total_collected)}</div>
          <div className="text-[11px] text-indigo-700">Due Recd: {formatCurrency(ps.due_collected)}</div>
        </div>
        <div className="bg-rose-50 rounded-xl border border-rose-200 p-3 shadow-2xs">
          <div className="text-[11px] font-semibold text-rose-700 uppercase">Total Expenses</div>
          <div className="text-lg font-extrabold text-rose-900 mt-0.5">{formatCurrency(ies.total_expense)}</div>
          <div className="text-[11px] text-rose-700">Cash {formatCurrency(ies.expense_cash)} • Online {formatCurrency(ies.expense_online)}</div>
        </div>
        <div className="bg-slate-900 text-white rounded-xl p-3 shadow-2xs">
          <div className="text-[11px] font-semibold text-sky-300 uppercase">Net Cash in Hand</div>
          <div className="text-lg font-extrabold mt-0.5">{formatCurrency(data?.net_cash_in_hand)}</div>
          <div className="text-[11px] text-slate-300">Net Online: {formatCurrency(data?.net_online_balance)}</div>
        </div>
      </div>

      {/* SECTION A: TOTAL COLLECTION */}
      {section === 'collection' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-1.5">
            {[
              { id: 'payments', label: `Payment Mode Receipts (${data?.paymentsList?.length || 0})` },
              { id: 'discounts', label: `Discount / Less-By Audit (${data?.discountAudit?.length || 0})` },
              { id: 'doctors', label: 'Doctor Referral Summary' },
              { id: 'outsource', label: 'Outsource Lab Payable' }
            ].map(t => (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  subTab === t.id ? 'bg-sky-600 text-white' : 'bg-white text-slate-700 border border-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto">
            {subTab === 'payments' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 text-[11px] uppercase border-b border-slate-200">
                    <th className="py-2 px-3">Date &amp; Time</th>
                    <th className="py-2 px-3">Lab No</th>
                    <th className="py-2 px-3">Patient Name</th>
                    <th className="py-2 px-3">Type</th>
                    <th className="py-2 px-3">Mode</th>
                    <th className="py-2 px-3 text-right">Cash</th>
                    <th className="py-2 px-3 text-right">Online</th>
                    <th className="py-2 px-3 text-right">Total</th>
                    <th className="py-2 px-3">Ref / Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.paymentsList || []).map(p => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3">{p.payment_date} {p.payment_time}</td>
                      <td className="py-2 px-3 font-bold text-sky-800">{p.lab_no}</td>
                      <td className="py-2 px-3 font-medium">{p.patient_name}</td>
                      <td className="py-2 px-3">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          p.payment_type === 'DUE_COLLECTION' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {p.payment_type}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-semibold">{p.payment_mode}</td>
                      <td className="py-2 px-3 text-right">{formatCurrency(p.cash_amount)}</td>
                      <td className="py-2 px-3 text-right">{formatCurrency(p.online_amount)}</td>
                      <td className="py-2 px-3 text-right font-bold">{formatCurrency(p.total_amount)}</td>
                      <td className="py-2 px-3 text-slate-500">{p.reference_no || p.notes || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {subTab === 'discounts' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 text-[11px] uppercase border-b border-slate-200">
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3">Lab No</th>
                    <th className="py-2 px-3">Patient</th>
                    <th className="py-2 px-3 text-right">Gross</th>
                    <th className="py-2 px-3 text-right">Discount / Less</th>
                    <th className="py-2 px-3">Less By Whom</th>
                    <th className="py-2 px-3">Reason</th>
                    <th className="py-2 px-3 text-right">Net Bill</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.discountAudit || []).map(d => (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3">{d.reg_date}</td>
                      <td className="py-2 px-3 font-bold text-sky-800">{d.lab_no}</td>
                      <td className="py-2 px-3 font-medium">{d.patient_name}</td>
                      <td className="py-2 px-3 text-right">{formatCurrency(d.gross_total)}</td>
                      <td className="py-2 px-3 text-right font-bold text-amber-700">
                        {formatCurrency(d.discount_amount)} ({d.discount_pct}%)
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-900">{d.less_by || '-'}</td>
                      <td className="py-2 px-3 text-slate-500">{d.discount_reason || '-'}</td>
                      <td className="py-2 px-3 text-right font-bold">{formatCurrency(d.net_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {subTab === 'doctors' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 text-[11px] uppercase border-b border-slate-200">
                    <th className="py-2 px-3">Referring Doctor</th>
                    <th className="py-2 px-3 text-right">Patients</th>
                    <th className="py-2 px-3 text-right">Net Business</th>
                    <th className="py-2 px-3 text-right">Comm %</th>
                    <th className="py-2 px-3 text-right">Referral Payable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.doctorSummary || []).map((doc, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-bold text-slate-900">{doc.doctor_name}</td>
                      <td className="py-2 px-3 text-right">{doc.patient_count}</td>
                      <td className="py-2 px-3 text-right">{formatCurrency(doc.net_business)}</td>
                      <td className="py-2 px-3 text-right">{doc.commission_pct}%</td>
                      <td className="py-2 px-3 text-right font-bold text-emerald-700">{formatCurrency(doc.referral_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {subTab === 'outsource' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 text-[11px] uppercase border-b border-slate-200">
                    <th className="py-2 px-3">Outsource Reference Lab</th>
                    <th className="py-2 px-3 text-right">Tests Sent</th>
                    <th className="py-2 px-3 text-right">Patient Billed</th>
                    <th className="py-2 px-3 text-right">Payable to Lab</th>
                    <th className="py-2 px-3 text-right">Lab Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.outsourceSummary || []).map((o, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-bold text-indigo-800">{o.outsource_lab_name}</td>
                      <td className="py-2 px-3 text-right">{o.test_count}</td>
                      <td className="py-2 px-3 text-right">{formatCurrency(o.billed_amount)}</td>
                      <td className="py-2 px-3 text-right font-bold text-rose-700">{formatCurrency(o.payable_cost)}</td>
                      <td className="py-2 px-3 text-right font-bold text-emerald-700">{formatCurrency(o.billed_amount - o.payable_cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* SECTION B: INCOME & EXPENSE LEDGER */}
      {section === 'income-expense' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <form onSubmit={addIE} className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 space-y-2.5 shadow-2xs h-fit">
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-1.5">
              <IndianRupee className="w-4 h-4 text-rose-600" />
              Add Income / Expense Entry
            </h3>
            <div className="space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIeForm(f => ({ ...f, entry_type: 'EXPENSE', category: 'Reagents & Kits' }))}
                  className={`py-1.5 rounded-lg font-bold border cursor-pointer ${
                    ieForm.entry_type === 'EXPENSE' ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Expense (-)
                </button>
                <button
                  type="button"
                  onClick={() => setIeForm(f => ({ ...f, entry_type: 'INCOME', category: 'Home Collection Charge' }))}
                  className={`py-1.5 rounded-lg font-bold border cursor-pointer ${
                    ieForm.entry_type === 'INCOME' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Other Income (+)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Date</label>
                  <input
                    type="date"
                    value={ieForm.entry_date}
                    onChange={e => setIeForm(f => ({ ...f, entry_date: e.target.value }))}
                    className="w-full border border-slate-300 rounded px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Payment Mode</label>
                  <select
                    value={ieForm.payment_mode}
                    onChange={e => setIeForm(f => ({ ...f, payment_mode: e.target.value }))}
                    className="w-full border border-slate-300 rounded px-2 py-1.5"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Online">Online / UPI / Bank</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-0.5">Category</label>
                <input
                  list="ie-categories"
                  value={ieForm.category}
                  onChange={e => setIeForm(f => ({ ...f, category: e.target.value }))}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                />
                <datalist id="ie-categories">
                  <option value="Reagents & Kits" />
                  <option value="Consumables & Vacutainers" />
                  <option value="Outsource Lab Settlement" />
                  <option value="Doctor Commission Payout" />
                  <option value="Staff Salary" />
                  <option value="Rent & Electricity" />
                  <option value="Tea / Pantry / Misc" />
                  <option value="Home Collection Charge" />
                </datalist>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-0.5">Description *</label>
                <input
                  required
                  value={ieForm.description}
                  onChange={e => setIeForm(f => ({ ...f, description: e.target.value }))}
                  placeholder="Details of expense or income"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Party / Vendor</label>
                  <input
                    value={ieForm.party_name}
                    onChange={e => setIeForm(f => ({ ...f, party_name: e.target.value }))}
                    className="w-full border border-slate-300 rounded px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Amount (₹) *</label>
                  <input
                    type="number" required min="1" step="any"
                    value={ieForm.amount}
                    onChange={e => setIeForm(f => ({ ...f, amount: e.target.value }))}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 font-bold"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Save Entry
              </button>
            </div>
          </form>

          <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 shadow-2xs overflow-x-auto">
            <div className="p-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Income &amp; Expense Ledger ({fromDate} to {toDate})
              </span>
              <span className="text-xs">
                Other Income: <strong className="text-emerald-700">{formatCurrency(ies.other_income)}</strong> •{' '}
                Expenses: <strong className="text-rose-700">{formatCurrency(ies.total_expense)}</strong>
              </span>
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600 text-[11px] uppercase border-b border-slate-200">
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Type</th>
                  <th className="py-2 px-3">Category &amp; Description</th>
                  <th className="py-2 px-3">Party</th>
                  <th className="py-2 px-3">Mode</th>
                  <th className="py-2 px-3 text-right">Amount</th>
                  <th className="py-2 px-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.ieRows || []).map(row => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3">{row.entry_date}</td>
                    <td className="py-2 px-3">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        row.entry_type === 'INCOME' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        {row.entry_type}
                      </span>
                    </td>
                    <td className="py-2 px-3">
                      <div className="font-semibold text-slate-800">{row.category}</div>
                      <div className="text-[11px] text-slate-500">{row.description}</div>
                    </td>
                    <td className="py-2 px-3 text-slate-600">{row.party_name || '-'}</td>
                    <td className="py-2 px-3 font-medium">{row.payment_mode}</td>
                    <td className={`py-2 px-3 text-right font-bold ${row.entry_type === 'INCOME' ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {row.entry_type === 'INCOME' ? '+' : '-'} {formatCurrency(row.amount)}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button onClick={() => deleteIE(row.id)} className="text-rose-500 hover:text-rose-700 cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
