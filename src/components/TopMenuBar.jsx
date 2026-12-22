import {utilities} from './UtilityTools.jsx';
import {reportNames} from './ReportCentre.jsx';
import React, { useState, useRef, useEffect } from 'react';
import {
  UserPlus, FileEdit, TestTube2, Stethoscope, Building2,
  Wallet, Receipt, Printer, Barcode, Settings, ChevronDown, Search,
  IndianRupee, FileText, Activity, ClipboardCheck, PanelRightClose, PanelRightOpen, Cpu,
  Trash2, Users, TrendingUp, RefreshCw, LogOut, Power, MessageCircle, Wrench, ShieldCheck,
  Sliders, Download, KeyRound
} from 'lucide-react';

export default function TopMenuBar({ desktopKeys,onTool,onReport,
  activeView,
  onNavigate,
  onLocatePatient,
  onOpenAccountsTab,
  onOpenDeletePicker,
  onOpenControlCenter,
  onDownloadBackup,
  onQuickBarcodeLookup,
  labName,
  operatorName = 'ANKIT',
  operatorRole = 'ADMIN',
  onLockOperator,
  onExitAction,
  onRefreshAll,
  showRightPanel,
  onToggleRightPanel,
  onOpenPrintForLatest,
  onOpenWhatsAppForLatest,
  analyzerStatus,
  analyzerPendingCount = 0,
  onOpenAnalyzerModal
}) {
  const [openMenu, setOpenMenu] = useState(null);
  const [scanInput, setScanInput] = useState('');
  const navRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const menus = [
    {
      id: 'transaction',
      label: 'TRANSACTION',
      items: [
        { code: '1', label: 'Registration', shortcut: 'F1', icon: UserPlus, action: () => onNavigate('new-reg') },
        { code: '2', label: 'Reports Entry', shortcut: 'F2', icon: ClipboardCheck, action: () => onNavigate('report-entry') },
        { code: '3', label: 'Reports Editor', icon: FileEdit, action: () => onOpenPrintForLatest('editor') },
        { code: '4', label: 'Report Printing Tool', shortcut: 'PDF', icon: Printer, action: () => onOpenPrintForLatest('letterhead') },
        { code: '5', label: 'Barcode Stickers (24/Sheet)', shortcut: 'F6', icon: Barcode, action: () => onOpenPrintForLatest('barcode') },
        { code: '6', label: 'Reports Delete / Wipe', icon: Trash2, tone: 'rose', action: () => onOpenDeletePicker?.() },
        { code: '7', label: 'Due Receipt', shortcut: 'F4', icon: IndianRupee, action: () => onNavigate('due-list') },
        { divider: true },
        { code: '8', label: 'Locate Patient', shortcut: 'Search', icon: Search, action: () => onLocatePatient?.() },
        { code: '9', label: 'OutSource - Laboratory', icon: Building2, action: () => onNavigate('outsource-track') },
        { code: 'A', label: 'Income - Expense', shortcut: 'F11', icon: Wallet, action: () => onNavigate('income-expense') }
      ]
    },
    {
      id: 'master',
      label: 'MASTER',
      items: [
        { code: '1', label: 'Laboratory Master', shortcut: 'F12', icon: Settings, action: () => onNavigate('settings') },
        { divider: true },
        { code: '2', label: 'Doctor Master', shortcut: 'F8', icon: Stethoscope, action: () => onNavigate('doctor-master') },
        { code: '3', label: 'Test Master & Profiles', shortcut: 'F7', icon: TestTube2, action: () => onNavigate('test-master') },
        { code: '4', label: 'Patient Master', icon: Users, action: () => onNavigate('patient-master') },
        { code: '5', label: 'Outsource Lab Master', shortcut: 'F9', icon: Building2, action: () => onNavigate('outsource-master') },
        { code: '6', label: 'User Master (Staff Credentials)', icon: KeyRound, action: () => onNavigate('user-master') },
        { code: '7', label: 'Signature Master', icon: ShieldCheck, action: () => onNavigate('settings') },
        { divider: true },
        { code: '8', label: 'Report Header & Letterhead', icon: FileText, action: () => onNavigate('settings') },
        { code: '9', label: 'Analyzer Profile (BC-20s LAN)', icon: Cpu, action: () => onOpenAnalyzerModal?.() },
        { code: 'A', label: 'WhatsApp Dispatch', icon: MessageCircle, action: () => onOpenWhatsAppForLatest?.() }
      ]
    },
    {
      id: 'reports',
      label: 'REPORTS',
      items: [
        { code: '1', label: 'Performance Report', icon: TrendingUp, action: () => onOpenAccountsTab?.('payments') },
        { code: '2', label: 'Collection Summary', shortcut: 'F10', icon: IndianRupee, action: () => onOpenAccountsTab?.('payments') },
        { code: '3', label: 'Discount / Less-By Report', icon: FileText, action: () => onOpenAccountsTab?.('discounts') },
        { divider: true },
        { code: '4', label: 'Doctor Referral Report', icon: Stethoscope, action: () => onOpenAccountsTab?.('doctors') },
        { code: '5', label: 'Outsource Lab Ledger', icon: Building2, action: () => onOpenAccountsTab?.('outsource') },
        { code: '6', label: 'Invoice / Bill Receipt', shortcut: 'F5', icon: Receipt, action: () => onOpenPrintForLatest('bill') },
        { code: '7', label: 'Plain Paper Report PDF', icon: FileText, action: () => onOpenPrintForLatest('plain') },
        { code: '8', label: 'Due Report', shortcut: 'F4', icon: IndianRupee, action: () => onNavigate('due-list') },
        { code: '9', label: 'Income Expense Report', shortcut: 'F11', icon: Wallet, action: () => onNavigate('income-expense') },
        { divider: true },
        { code: 'A', label: 'Pending Worklist / Worksheet', icon: ClipboardCheck, action: () => onNavigate('pending-worklist') },
        { code: 'B', label: 'Verified / Approved Reports', icon: Activity, action: () => onNavigate('verified-worklist') },
        {divider:true},...reportNames.map((label,i)=>({code:'R'+(i+1),label,icon:FileText,action:()=>onReport(label)}))
      ]
    },
    {
      id: 'utility',
      label: 'UTILITY',
      items: [
        { code:'L',label:'Lab operations & audit',icon:ClipboardCheck,action:()=>onNavigate('operations') },
        { code: '1', label: 'Control Center (Password Protected)', shortcut: 'T', icon: Sliders, action: () => onOpenControlCenter?.() },
        { code: '2', label: 'Backup / Export Database', icon: Download, action: () => onDownloadBackup?.() },
        { code: '3', label: 'Staff Login & Access (User Master)', icon: KeyRound, action: () => onNavigate('user-master') },
        { code: '4', label: 'Records Delete / Wipe', icon: Trash2, tone: 'rose', action: () => onOpenDeletePicker?.() },
        { divider: true },
        { code: '5', label: 'Mindray BC-20s LAN Console', icon: Cpu, action: () => onOpenAnalyzerModal?.() },
        { code: '6', label: 'Print Bill (Letterhead / Plain)', shortcut: 'F5', icon: Receipt, action: () => onOpenPrintForLatest('bill') },
        { code: '7', label: 'Print Barcode Sheet', shortcut: 'F6', icon: Barcode, action: () => onOpenPrintForLatest('barcode') },
        { code: '8', label: 'WhatsApp Report / Pending Status', icon: MessageCircle, action: () => onOpenWhatsAppForLatest?.() },
        { divider: true },
        { code: '9', label: showRightPanel ? 'Hide Shortcuts Sidebar' : 'Show Shortcuts Sidebar', icon: Wrench, action: () => onToggleRightPanel?.() },
        { code: 'A', label: 'Refresh All Records', icon: RefreshCw, action: () => onRefreshAll?.() },
        { divider: true },
        ...utilities.map((label,i)=>({code:'U'+(i+1),label,icon:Wrench,action:()=>onTool(label)})),{divider:true},
        { code: 'Y', label: `Log Off ${operatorName} (${operatorRole})`, icon: LogOut, action: () => onLockOperator?.() }
      ]
    }
  ];

  const handleScanSubmit = (e) => {
    e.preventDefault();
    if (!scanInput.trim()) return;
    onQuickBarcodeLookup(scanInput.trim());
    setScanInput('');
  };

  const activeGroupForView = () => {
    if (['new-reg', 'edit-reg', 'report-entry', 'due-list', 'outsource-track'].includes(activeView)) return 'transaction';
    if (['test-master', 'doctor-master', 'outsource-master', 'user-master', 'settings', 'patient-master'].includes(activeView)) return 'master';
    if (['collection', 'income-expense', 'pending-worklist', 'verified-worklist'].includes(activeView)) return 'reports';
    return null;
  };
  const currentGroup = activeGroupForView();

  return (
    <header ref={navRef} className="bg-slate-900 text-white border-b border-slate-700 shadow-md z-30 select-none no-print">
      <div className="flex flex-wrap items-center justify-between px-3 py-1.5 min-h-11 gap-2">
        {/* Compact Brand Home */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => { onNavigate('dashboard'); setOpenMenu(null); }}
            className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-800 transition cursor-pointer"
            title="Return to Main Dashboard (Esc)"
          >
            <div className="w-7 h-7 rounded-md bg-gradient-to-br from-sky-500 to-teal-500 flex items-center justify-center font-bold text-white shadow-sm">
              <Activity className="w-4 h-4" />
            </div>
            <div className="text-left leading-tight hidden sm:block">
              <div className="text-xs font-bold tracking-wide text-sky-300">LIFELONG LIMS</div>
              <div className="text-[10px] text-slate-400 truncate max-w-[130px]">{labName || 'Clinical Laboratory'}</div>
            </div>
          </button>
        </div>

        {/* Classic LIMS Structured Top Menu Bar in Modern Theme */}
        <nav className="flex items-center gap-1 overflow-x-auto sm:overflow-visible" data-testid="top-menu-bar">
          {menus.map(menu => {
            const isOpen = openMenu === menu.id;
            const isActiveGroup = currentGroup === menu.id;
            return (
              <div
                key={menu.id}
                className="relative"
                onMouseEnter={() => { if (openMenu && openMenu !== menu.id) setOpenMenu(menu.id); }}
              >
                <button
                  type="button"
                  data-testid={`menu-trigger-${menu.id}`}
                  onClick={() => setOpenMenu(isOpen ? null : menu.id)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-bold tracking-wide transition cursor-pointer whitespace-nowrap ${
                    isOpen
                      ? 'bg-sky-600 text-white shadow-xs'
                      : isActiveGroup
                        ? 'bg-slate-800 text-sky-300 border border-slate-700'
                        : 'text-slate-100 hover:bg-slate-800 hover:text-sky-300'
                  }`}
                >
                  <span>{menu.label}</span>
                  <ChevronDown className={`w-3 h-3 opacity-80 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>

                {isOpen && (
                  <div
                    data-testid={`menu-dropdown-${menu.id}`}
                    className="absolute left-0 top-full mt-1 w-72 max-h-[78vh] overflow-y-auto bg-white text-slate-800 rounded-lg shadow-2xl border border-slate-300 py-1.5 z-50"
                  >
                    {menu.items.map((item, idx) => {
                      if (item.divider) {
                        return <div key={`div-${idx}`} className="my-1 border-t border-slate-200" />;
                      }
                      const ItemIcon = item.icon;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            item.action();
                            setOpenMenu(null);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                            item.tone === 'rose'
                              ? 'hover:bg-rose-50 text-rose-700'
                              : 'hover:bg-sky-50 hover:text-sky-800 text-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-2 font-medium min-w-0">
                            <span className="w-5 h-5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-600 flex items-center justify-center shrink-0">
                              {item.code}
                            </span>
                            <ItemIcon className={`w-3.5 h-3.5 shrink-0 ${item.tone === 'rose' ? 'text-rose-600' : 'text-slate-500'}`} />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.shortcut && !(desktopKeys && ['F3','F5','F7','F9','F10','F11','F12'].includes(item.shortcut)) && (
                            <span className="ml-2 px-1.5 py-0.5 text-[10px] font-mono bg-slate-100 text-slate-600 rounded border border-slate-200 shrink-0">
                              {desktopKeys && item.shortcut==='Search'?'F3':desktopKeys && item.shortcut==='T'?'F12':item.shortcut}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            data-testid="menu-trigger-logoff"
            onClick={() => { setOpenMenu(null); onLockOperator?.(); }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-bold tracking-wide text-amber-300 hover:bg-slate-800 hover:text-amber-200 transition cursor-pointer whitespace-nowrap"
            title="Switch / Lock Active Operator Session"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>LOG OFF - {operatorName}</span>
          </button>

          <button
            type="button"
            data-testid="menu-trigger-exit"
            onClick={() => { setOpenMenu(null); onExitAction?.(); }}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-bold tracking-wide text-rose-300 hover:bg-rose-950/60 hover:text-rose-200 transition cursor-pointer whitespace-nowrap"
            title="Return to Main Dashboard (Esc)"
          >
            <Power className="w-3.5 h-3.5" />
            <span>EXIT</span>
          </button>
        </nav>


        {/* Barcode / Lab No Quick Scanner + Mindray LAN + Toggle Control Centre */}
        <div className="flex items-center gap-2 shrink-0">
          <form onSubmit={handleScanSubmit} className="hidden xl:flex items-center relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
            <input
              type="text"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="Scan Barcode / Lab No..."
              className="bg-slate-800 border border-slate-700 text-white placeholder-slate-400 text-xs rounded-md pl-8 pr-3 py-1.5 w-40 focus:w-52 focus:outline-none focus:border-sky-500 transition-all"
            />
          </form>

          <button
            type="button"
            data-testid="analyzer-lan-pill"
            onClick={onOpenAnalyzerModal}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-semibold border cursor-pointer transition ${
              analyzerPendingCount > 0
                ? 'bg-amber-500 text-slate-950 border-amber-400 animate-pulse'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
            title="Mindray BC-20s LAN Analyzer Connection & Incoming Runs"
          >
            <Cpu className="w-3.5 h-3.5 text-teal-400" />
            <span className="hidden lg:inline text-[11px]">
              BC-20s LAN{analyzerStatus?.port ? ` :${analyzerStatus.port}` : ''}
            </span>
            <span className={`w-2 h-2 rounded-full ${analyzerStatus?.listening ? 'bg-emerald-400' : 'bg-rose-400'}`} />
            {analyzerPendingCount > 0 && (
              <span className="px-1.5 rounded-full bg-slate-900 text-white text-[10px] font-bold">
                {analyzerPendingCount}
              </span>
            )}
          </button>

          <button
            onClick={onToggleRightPanel}
            className="flex items-center gap-1 px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs border border-slate-700 cursor-pointer"
            title={showRightPanel ? 'Hide Shortcuts Control Centre' : 'Show Shortcuts Control Centre'}
          >
            {showRightPanel ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
            <span className="hidden 2xl:inline text-[11px]">Shortcuts</span>
          </button>
        </div>
      </div>
    </header>
  );
}
