import LabSetup,{Viewer} from './components/LabSetup.jsx';
import UtilityTools from './components/UtilityTools.jsx';
import ReportCentre from './components/ReportCentre.jsx';
import PatientMaster from './components/PatientMaster.jsx';
import VisitPicker from './components/VisitPicker';
import Operations from './components/Operations.jsx';
import React, { useState, useEffect, useCallback } from 'react';
import { apiFetch, todayISO } from './utils/api.js';
import TopMenuBar from './components/TopMenuBar.jsx';
import RightControlCentre from './components/RightControlCentre.jsx';
import DashboardView from './components/DashboardView.jsx';
import RegistrationForm from './components/RegistrationForm.jsx';
import ReportEntryView from './components/ReportEntryView.jsx';
import MastersView from './components/MastersView.jsx';
import AccountsView from './components/AccountsView.jsx';
import DueCollectionModal from './components/DueCollectionModal.jsx';
import BillAndPrintModal from './components/BillAndPrintModal.jsx';
import WhatsAppModal from './components/WhatsAppModal.jsx';
import IncomingAnalyzerModal from './components/IncomingAnalyzerModal.jsx';
import SignInScreen from './components/SignInScreen.jsx';
import ControlCenterModal from './components/ControlCenterModal.jsx';

const SESSION_KEY = 'lims_auth_session_v1';

export default function App(){
 const path=location.pathname;
 return path==='/patient'||path==='/doctor'?<Viewer audience={path==='/doctor'?'Doctor':'Patient'}/>:<StaffWorkspace/>;
}
function StaffWorkspace(){
  const [activeView, setActiveView] = useState('dashboard');
  const [showRightPanel, setShowRightPanel] = useState(()=>localStorage.getItem('desk.shortcuts')==='yes');

  const [settings, setSettings] = useState(null);
  const [dashboardStats, setDashboardStats] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [testsMaster, setTestsMaster] = useState([]);
  const [doctorsMaster, setDoctorsMaster] = useState([]);
  const [outsourceLabs, setOutsourceLabs] = useState([]);

  const [selectedEditRegId, setSelectedEditRegId] = useState(null);
  const [selectedReportRegId, setSelectedReportRegId] = useState(null);
  const [dueModalRegId, setDueModalRegId] = useState(null);
  const [printModal, setPrintModal] = useState(null); // { regId, mode }
  const [whatsappModal, setWhatsappModal] = useState(null); // { regId, attachType, pdfOptions }
  const [analyzerStatus, setAnalyzerStatus] = useState(null);
  const [analyzerQueue, setAnalyzerQueue] = useState([]);
  const [analyzerModalOpen, setAnalyzerModalOpen] = useState(false); // false | 'prompt' | 'console'
  const [reportRefreshSignal, setReportRefreshSignal] = useState(0);
  const [confirmAction, setConfirmAction] = useState(null); // { title, description, confirmLabel, tone, onConfirm }
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [dashboardSearchTick, setDashboardSearchTick] = useState(0);
  const [accountsSubTab, setAccountsSubTab] = useState('payments');
  const [accountsSubTabTick, setAccountsSubTabTick] = useState(0);
  const [deletePickerOpen, setDeletePickerOpen] = useState(false);
  const [deletePickerSearch, setDeletePickerSearch] = useState('');
  const [currentUser,setCurrentUser]=useState(()=>{try{return JSON.parse(localStorage.getItem(SESSION_KEY)||'null')}catch{return null}});
  const [checking,checked]=useState(true);
  useEffect(()=>{apiFetch('/auth/me').then(x=>{if('user' in x)setCurrentUser(x.user)}).catch(()=>setCurrentUser(null)).finally(()=>checked(false))},[]);
  const [controlCenterOpen, setControlCenterOpen] = useState(false);
  const [toast, setToast] = useState('');

  const handleSignOut = useCallback((reason = 'Signed out cleanly.') => {
    localStorage.removeItem(SESSION_KEY);
    apiFetch('/auth/logout',{method:'POST',body:{}}).catch(()=>{});
    setRegistrations([]);setSelectedReportRegId(null);setSelectedEditRegId(null);setTool('');setPicker(null);setConfirmAction(null);setAnalyzerModalOpen(false);
    setCurrentUser(null);
    setControlCenterOpen(false);
    setDeletePickerOpen(false);
    setPrintModal(null);
    setWhatsappModal(null);
    setDueModalRegId(null);
    setActiveView('dashboard');
    if (reason) setToast(reason);
  }, []);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const refreshAll = useCallback(async () => {
    try {
      const [s, dash, regs, tests, docs, osLabs] = await Promise.all([
        apiFetch('/settings'),
        apiFetch(`/dashboard?date=${todayISO()}`),
        apiFetch('/registrations'),
        apiFetch('/tests'),
        apiFetch('/doctors'),
        apiFetch('/outsource-labs')
      ]);
      setSettings(s);
      setDashboardStats(dash);
      setRegistrations(regs);
      setTestsMaster(tests);
      setDoctorsMaster(docs);
      setOutsourceLabs(osLabs);
    } catch (err) {
      console.error('Failed to load LIMS data:', err);
    }
  }, []);

  const loadAnalyzerState = useCallback(async () => {
    try {
      const [st, pending] = await Promise.all([
        apiFetch('/analyzer/status'),
        apiFetch('/analyzer/inbox?status=PENDING')
      ]);
      setAnalyzerStatus(st);
      setAnalyzerQueue(pending);
      if (pending.length > 0) {
        setAnalyzerModalOpen(prev => prev || 'prompt');
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if(!currentUser||checking)return;
    refreshAll();loadAnalyzerState();
    window.addEventListener('ledger-posted',refreshAll);
    const expired=()=>handleSignOut('Session expired');
    window.addEventListener('ll-expired',expired);
    return ()=>{window.removeEventListener('ledger-posted',refreshAll);window.removeEventListener('ll-expired',expired)}
  }, [currentUser,checking,refreshAll,loadAnalyzerState,handleSignOut]);

  // Idle Auto Log-Off based on Control Center General setting
  useEffect(() => {
    const mins = Number(settings?.control_center_config?.auto_logoff_minutes || 0);
    if (!currentUser || !mins || mins <= 0) return;
    let timer=null,last=Date.now();
    const resetIdleTimer=()=>{
      if(Date.now()-last>20000){last=Date.now();apiFetch('/auth/activity',{method:'POST',body:{}}).catch(()=>{})}
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        handleSignOut(`Session locked automatically after ${mins} minute(s) of inactivity.`);
      }, mins * 60 * 1000);
    };
    const events = ['mousemove', 'keydown', 'mousedown', 'touchstart'];
    events.forEach(ev => window.addEventListener(ev, resetIdleTimer));
    resetIdleTimer();
    return () => {
      if (timer) clearTimeout(timer);
      events.forEach(ev => window.removeEventListener(ev, resetIdleTimer));
    };
  }, [currentUser, settings?.control_center_config?.auto_logoff_minutes, handleSignOut]);

  // Real-time SSE listener for Mindray BC-20s incoming LAN runs
  useEffect(() => {
    const es = new EventSource('/api/analyzer/stream');
    es.addEventListener('incoming_cbc', (ev) => {
      try {
        const item = JSON.parse(ev.data);
        setAnalyzerQueue(prev => (prev.some(x => x.id === item.id) ? prev : [item, ...prev]));
        setAnalyzerModalOpen('prompt');
      } catch {
        loadAnalyzerState();
      }
    });
    return () => es.close();
  }, [loadAnalyzerState]);

  const hasPerm = useCallback((permKey) => {
    if (!currentUser) return false;
    if (currentUser.role === 'ADMIN') return true;
    return Boolean(currentUser.permissions?.[permKey]);
  }, [currentUser]);

  const checkPrintAllowed = useCallback((regObj, mode = '') => {
    if (String(mode || '').startsWith('bill') || mode === 'barcode') return true;
    const cc = settings?.control_center_config || {};
    if(regObj?.revision && !['VERIFIED','APPROVED'].includes(regObj.report_status)){showToast('Verify the corrected report before printing or sharing.');return false}
    if (mode!=='partial' && (settings?.local_lab||cc.require_verification_to_print) && regObj && regObj.report_status !== 'VERIFIED' && regObj.report_status !== 'APPROVED') {
      showToast('Print blocked by Control Center: Report must be VERIFIED before printing/sending.');
      return false;
    }
    if (cc.stop_print_when_dues && regObj && Number(regObj.due_amount || 0) > 0) {
      showToast(`Print blocked by Control Center: Pending balance due (₹${Math.round(Number(regObj.due_amount))}). Collect due first.`);
      return false;
    }
    return true;
  }, [settings]);

  const handleWipeReport = (regItem, rt = null, afterCb = null) => {
    if (!regItem?.id) return;
    if (!hasPerm('can_delete_records')) {
      showToast('Access Denied: Admin must grant Wipe/Delete permission in User Master.');
      return;
    }
    setConfirmAction({
      title: rt ? `Wipe Test Results — ${rt.test_name}` : `Wipe Entire Report — ${regItem.lab_no}`,
      description: rt
        ? `Clear all entered results, flags, and remarks for "${rt.test_name}" on ${regItem.patient_name} and reset status to PENDING? Billing will stay unchanged.`
        : `Clear ALL entered test results, flags, interpretations, and verification for ${regItem.patient_name} (${regItem.lab_no}) and reset report status to PENDING? Patient & bill will be kept.`,
      confirmLabel: rt ? 'Yes — Wipe Test' : 'Yes — Wipe Report',
      tone: 'amber',
      onConfirm: async () => {
        const updated = await apiFetch(`/registrations/${regItem.id}/wipe-report`, {
          method: 'POST',
          body: rt ? { registration_test_id: rt.id } : {}
        });
        await refreshAll();
        showToast(rt ? `Wiped results for ${rt.test_name}.` : `Wiped report results for ${regItem.lab_no}.`);
        afterCb?.(updated);
      }
    });
  };

  const handleDeleteTestReport = (regItem, rt, afterCb = null) => {
    if (!regItem?.id || !rt?.id) return;
    if (!hasPerm('can_delete_records')) {
      showToast('Access Denied: Admin must grant Wipe/Delete permission in User Master.');
      return;
    }
    setConfirmAction({
      title: `Delete Test Report — ${rt.test_name}`,
      description: `Remove "${rt.test_name}" and its results from ${regItem.patient_name} (${regItem.lab_no})? Bill totals will recalculate automatically.`,
      confirmLabel: 'Yes — Delete Report',
      tone: 'rose',
      onConfirm: async () => {
        const updated = await apiFetch(`/registration-tests/${rt.id}`, { method: 'DELETE' });
        await refreshAll();
        showToast(`Deleted "${rt.test_name}" from ${regItem.lab_no}.`);
        afterCb?.(updated);
      }
    });
  };

  const handleDeleteEntry = (regItem, afterCb = null) => {
    if (!regItem?.id) return;
    if (!hasPerm('can_delete_records')) {
      showToast('Access Denied: Admin must grant Wipe/Delete permission in User Master.');
      return;
    }
    setConfirmAction({
      title: `Delete Patient Entry — ${regItem.lab_no}`,
      description: `Permanently delete ${regItem.patient_name} (${regItem.lab_no}), including the bill, payment history, and all test reports? This cannot be undone.`,
      confirmLabel: 'Yes — Delete Entry',
      tone: 'rose',
      onConfirm: async () => {
        await apiFetch(`/registrations/${regItem.id}`, { method: 'DELETE' });
        await refreshAll();
        if (selectedReportRegId === regItem.id) setSelectedReportRegId(null);
        if (selectedEditRegId === regItem.id) setSelectedEditRegId(null);
        showToast(`Deleted entry ${regItem.lab_no} (${regItem.patient_name}).`);
        afterCb?.();
      }
    });
  };

  const handleNavigate = useCallback((view) => {
    const masterEditViews = ['test-master', 'doctor-master', 'outsource-master', 'outsource-track', 'settings'];
    if (masterEditViews.includes(view) && !hasPerm('can_edit_masters')) {
      showToast('Access Denied: Admin must grant Edit Masters permission in User Master.');
      return;
    }
    if (['collection', 'income-expense'].includes(view) && !hasPerm('can_view_accounts')) {
      showToast('Access Denied: Admin must grant Accounts Ledger permission in User Master.');
      return;
    }
    if (view === 'edit-reg' && !selectedEditRegId && registrations.length > 0) {
      setSelectedEditRegId(registrations[0].id);
    }
    if (view === 'report-entry' && !selectedReportRegId && registrations.length > 0) {
      setSelectedReportRegId(registrations[0].id);
    }
    setActiveView(view);
  }, [selectedEditRegId, selectedReportRegId, registrations, hasPerm]);

  const [tool,setTool]=useState(''),[report,setReport]=useState('');
  const [picker,setPicker]=useState(null);
  const handleOpenPrintForLatest=useCallback(mode=>{setPicker({mode});refreshAll()},[refreshAll]);
  const openChosenVisit=r=>{
    if(picker.mode==='editor'){
      setSelectedReportRegId(r.id);
      setActiveView('report-entry');
    } else {
      if(!checkPrintAllowed(r,picker.mode))return;
      setPrintModal({regId:r.id,mode:picker.mode});
    }
    setPicker(null);
  };

  const handleOpenWhatsAppForLatest = useCallback(() => {
    const targetId = selectedReportRegId || selectedEditRegId || registrations[0]?.id;
    const regObj = registrations.find(r => r.id === targetId);
    if (!targetId) {
      showToast('No patient registration found yet.');
      return;
    }
    if (!checkPrintAllowed(regObj, 'whatsapp')) return;
    setWhatsappModal({ regId: targetId });
  }, [selectedReportRegId, selectedEditRegId, registrations, checkPrintAllowed]);

  const handleLocatePatient = useCallback(() => {
    setActiveView('dashboard');
    setDashboardSearchTick(t => t + 1);
  }, []);

  const handleOpenAccountsTab = useCallback((tab) => {
    if (!hasPerm('can_view_accounts')) {
      showToast('Access Denied: Admin must grant Accounts Ledger permission in User Master.');
      return;
    }
    setAccountsSubTab(tab);
    setAccountsSubTabTick(t => t + 1);
    setActiveView('collection');
  }, [hasPerm]);

  const handleDownloadBackup = async () => {
    try {
      const snap = await apiFetch('/backup/export');
      const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Lifelong_LIMS_Backup_${todayISO()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Database backup JSON downloaded!');
    } catch (err) {
      showToast(`Backup error: ${err.message}`);
    }
  };

  // Global F1-F12 Shortcuts + Esc returns to Main Screen (F8 inside Report Entry is handled by ReportEntryView for Parameter Settings)
  useEffect(() => {
    const onKeyDown = (e) => {
      if(e.ctrlKey&&e.key.toLowerCase()==='k'&&!tool&&!controlCenterOpen&&!confirmAction&&currentUser){e.preventDefault();setPicker({mode:'editor'});return}
      if(tool){if(e.key==='Escape'&&tool==='Alarm timer')setTool('');return}
      if (document.querySelector('[aria-label="Parameter settings"]')) return;
      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;
        if (document.querySelector('[data-submodal="true"]')) return;
        if (confirmAction) { e.preventDefault(); setConfirmAction(null); return; }
        if (controlCenterOpen) { e.preventDefault(); setControlCenterOpen(false); return; }
        if (deletePickerOpen) { e.preventDefault(); setDeletePickerOpen(false); return; }
        if (whatsappModal) { e.preventDefault(); setWhatsappModal(null); return; }
        if (printModal) { e.preventDefault(); setPrintModal(null); return; }
        if (dueModalRegId) { e.preventDefault(); setDueModalRegId(null); return; }
        if (analyzerModalOpen) { e.preventDefault(); setAnalyzerModalOpen(false); return; }
        if (activeView !== 'dashboard') {
          e.preventDefault();
          setActiveView('dashboard');
        }
        return;
      }
      if (e.key === 'F8' && activeView === 'report-entry') {
        return;
      }
      if(!currentUser||controlCenterOpen||printModal||dueModalRegId||whatsappModal||analyzerModalOpen||document.querySelector('[data-modal=true]'))return;
      if(e.ctrlKey && e.key.toLowerCase()==='n' && activeView==='dashboard'){e.preventDefault();handleNavigate('new-reg');return}
      const map = {
        F1: () => handleNavigate('new-reg'),
        F2: () => handleNavigate('report-entry'),
        F3: () => handleNavigate('edit-reg'),
        F4: () => handleNavigate('due-list'),
        F5: () => handleOpenPrintForLatest('bill'),
        F6: () => handleOpenPrintForLatest('barcode'),
        F7: () => handleNavigate('test-master'),
        F8: () => handleNavigate('doctor-master'),
        F9: () => handleNavigate('outsource-master'),
        F10: () => handleNavigate('collection'),
        F11: () => handleNavigate('income-expense'),
        F12: () => handleNavigate('settings')
      };
      if(settings?.control_center_config?.desk_shortcuts!==false){
        map.F3=handleLocatePatient;
        map.F5=()=>refreshAll();
        map.F7=()=>handleOpenPrintForLatest('barcode');
        map.F10=handleOpenWhatsAppForLatest;
        map.F12=()=>setControlCenterOpen(true);
        delete map.F11;
        if(activeView==='report-entry')map.F9=()=>document.getElementById('verify-visit')?.click();
        if(e.ctrlKey&&e.key.toLowerCase()==='p'&&activeView==='report-entry'){e.preventDefault();handleOpenPrintForLatest('plain');return}
      }
      if (map[e.key]) {
        e.preventDefault();
        map[e.key]();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tool,activeView,currentUser,settings,handleOpenPrintForLatest,handleOpenWhatsAppForLatest,handleNavigate, confirmAction, controlCenterOpen, deletePickerOpen, whatsappModal, printModal, dueModalRegId, analyzerModalOpen, handleNavigate, handleOpenPrintForLatest]);

  const handleQuickBarcodeLookup = async (code) => {
    try {
      const found = await apiFetch(`/registrations/lookup/${encodeURIComponent(code)}`);
      setSelectedReportRegId(found.id);
      setActiveView('report-entry');
      showToast(`Loaded ${found.lab_no} — ${found.patient_name}`);
    } catch {
      setPicker({mode:'editor',initial:code});
      refreshAll();
    }
  };

  const handleRegSaved = (savedReg, postAction) => {
    refreshAll();
    setSelectedEditRegId(savedReg.id);
    setSelectedReportRegId(savedReg.id);
    showToast(`Saved ${savedReg.lab_no} (${savedReg.patient_name})`);
    if(postAction==='entry'){setActiveView('report-entry');return}
    if (postAction === 'bill') {
      setPrintModal({ regId: savedReg.id, mode: 'bill' });
      setActiveView('dashboard');
    } else if (postAction === 'barcode') {
      setPrintModal({ regId: savedReg.id, mode: 'barcode' });
      setActiveView('dashboard');
    } else {
      setActiveView('dashboard');
    }
  };

  const isDashboardView = ['dashboard', 'due-list', 'pending-worklist', 'verified-worklist'].includes(activeView);
  const dashboardFilter =
    activeView === 'due-list'
      ? 'DUE'
      : activeView === 'pending-worklist'
        ? 'PENDING_REPORT'
        : activeView === 'verified-worklist'
          ? 'VERIFIED'
          : 'ALL';
  const isMasterView = ['test-master', 'doctor-master', 'outsource-master', 'outsource-track', 'user-master', 'settings'].includes(activeView);
  const isAccountsView = ['collection', 'income-expense'].includes(activeView);

  if(checking)return <p className="p-6">Opening Lifelong LIMS…</p>;
  if (!currentUser) {
    return (
      <SignInScreen
        labName={settings?.lab_name}
        onSignedIn={(user) => {
          localStorage.setItem(SESSION_KEY, JSON.stringify(user));
          setCurrentUser(user);
          refreshAll();
          showToast(`Signed in as ${user.username} (${user.role})`);
        }}
      />
    );
  }

  return (
    <div data-density={settings?.control_center_config?.ui_density || 'standard'} data-contrast={settings?.control_center_config?.high_contrast ? 'high':'normal'} className="lims-shell h-screen flex flex-col overflow-hidden bg-slate-100">
      {settings?.local_lab&&<LabSetup rows={registrations} admin={currentUser.role==='ADMIN'}/>}
            {/* Top Bar with Structured LIMS Menus */}
      <UtilityTools name={tool} admin={currentUser.role==='ADMIN'} rows={registrations} settings={settings} close={()=>setTool('')}/>
      <TopMenuBar onTool={name=>{refreshAll();setTool(name)}} onReport={name=>{refreshAll();setReport(name);setActiveView('report-centre')}} desktopKeys={settings?.control_center_config?.desk_shortcuts!==false}
        activeView={activeView}
        onNavigate={handleNavigate}
        onLocatePatient={handleLocatePatient}
        onOpenAccountsTab={handleOpenAccountsTab}
        onOpenDeletePicker={() => {
          if (!hasPerm('can_delete_records')) {
            showToast('Access Denied: Admin must grant Wipe/Delete permission in User Master.');
            return;
          }
          setDeletePickerSearch('');
          setDeletePickerOpen(true);
        }}
        onOpenControlCenter={() => setControlCenterOpen(true)}
        onDownloadBackup={handleDownloadBackup}
        onQuickBarcodeLookup={handleQuickBarcodeLookup}
        labName={settings?.lab_name}
        operatorName={currentUser.username}
        operatorRole={currentUser.role}
        onLockOperator={() => handleSignOut(`Signed off (${currentUser.username}). Sign in to continue.`)}
        onExitAction={() => {
          if (activeView !== 'dashboard') {
            setActiveView('dashboard');
            showToast('Returned to Main Screen');
          } else {
            handleSignOut(`Signed off (${currentUser.username}).`);
          }
        }}
        onRefreshAll={async () => {
          await refreshAll();
          showToast('All laboratory records refreshed!');
        }}
        showRightPanel={showRightPanel}
        onToggleRightPanel={() => setShowRightPanel(v => {localStorage.setItem('desk.shortcuts',v?'no':'yes');return !v})}
        onOpenPrintForLatest={handleOpenPrintForLatest}
        onOpenWhatsAppForLatest={handleOpenWhatsAppForLatest}
        analyzerStatus={analyzerStatus}
        analyzerPendingCount={analyzerQueue.length}
        onOpenAnalyzerModal={() => setAnalyzerModalOpen(analyzerQueue.length > 0 ? 'prompt' : 'console')}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-slate-900 text-white px-4 py-2 rounded-lg shadow-xl text-xs font-semibold z-50 border border-sky-500">
          {toast}
        </div>
      )}

      {/* Main Content + Right Side Shortcuts Control Centre */}
      <div className="flex-1 flex overflow-hidden">
        <main className="flex-1 overflow-y-auto">
          {activeView==='report-centre'&&<ReportCentre key={report} initial={report} rows={registrations} admin={currentUser.role==='ADMIN'}/>}
          {activeView==='operations' && <Operations user={currentUser} registrations={registrations} onRefresh={refreshAll}/>}
          {activeView==='patient-master'&&<PatientMaster rows={registrations} admin={currentUser?.role==='ADMIN'} refresh={refreshAll} edit={id=>{setSelectedEditRegId(id);setActiveView('edit-reg')}} report={id=>{setSelectedReportRegId(id);setActiveView('report-entry')}}/>}
          {isDashboardView && (
            <DashboardView
              key={activeView}
              stats={dashboardStats}
              onDesk={()=>handleNavigate('operations')}
              onSettings={()=>setControlCenterOpen(true)}
              refresh={refreshAll}
              cc={settings?.control_center_config||{}}
              registrations={registrations}
              initialFilter={dashboardFilter}
              searchFocusTick={dashboardSearchTick}
              onNewReg={() => setActiveView('new-reg')}
              onOpenReport={(id) => {
                setSelectedReportRegId(id);
                setActiveView('report-entry');
              }}
              onEditReg={(id) => {
                setSelectedEditRegId(id);
                setActiveView('edit-reg');
              }}
              onCollectDue={(id) => setDueModalRegId(id)}
              onOpenPrintModal={(id, mode) => {
                const regObj = registrations.find(x => x.id === id);
                if (!checkPrintAllowed(regObj, mode)) return;
                setPrintModal({ regId: id, mode });
              }}
              onOpenWhatsApp={(id) => {
                const regObj = registrations.find(x => x.id === id);
                if (!checkPrintAllowed(regObj, 'whatsapp')) return;
                setWhatsappModal({ regId: id });
              }}
              onWipeReport={(reg) => handleWipeReport(reg)}
              onDeleteEntry={(reg) => handleDeleteEntry(reg)}
            />
          )}

          {(activeView === 'new-reg' || activeView === 'edit-reg') && (
            <RegistrationForm onRefresh={refreshAll}
              editId={activeView === 'edit-reg' ? selectedEditRegId : null}
              testsMaster={testsMaster}
              doctorsMaster={doctorsMaster}
              outsourceLabs={outsourceLabs}
              settings={settings}
              currentUser={currentUser}
              registrationsList={registrations}
              onSelectEditId={(id) => {
                setSelectedEditRegId(id);
                setActiveView('edit-reg');
              }}
              onSaved={handleRegSaved}
              onDeleteEntry={handleDeleteEntry}
              onCancel={() => setActiveView('dashboard')}
            />
          )}

          {activeView === 'report-entry' && (
            <ReportEntryView
              regId={selectedReportRegId}
              registrationsList={registrations}
              settings={settings}
              currentUser={currentUser}
              refreshSignal={reportRefreshSignal}
              onSelectRegId={(id) => setSelectedReportRegId(id)}
              onSaved={() => refreshAll()}
              onOpenPrintModal={(id, mode) => {
                const regObj = registrations.find(x => x.id === id);
                if (!checkPrintAllowed(regObj, mode)) return;
                setPrintModal({ regId: id, mode });
              }}
              onOpenWhatsApp={(id) => {
                const regObj = registrations.find(x => x.id === id);
                if (!checkPrintAllowed(regObj, 'whatsapp')) return;
                setWhatsappModal({ regId: id });
              }}
              onWipeReport={handleWipeReport}
              onDeleteTestReport={handleDeleteTestReport}
              onDeleteEntry={handleDeleteEntry}
              onBack={() => setActiveView('dashboard')}
            />
          )}

          {isMasterView && (
            <MastersView
              section={activeView}
              onNavigate={handleNavigate}
              testsMaster={testsMaster}
              doctorsMaster={doctorsMaster}
              outsourceLabs={outsourceLabs}
              settings={settings}
              currentUser={currentUser}
              onRefreshAll={refreshAll}
            />
          )}

          {isAccountsView && (
            <AccountsView
              section={activeView}
              initialSubTab={accountsSubTab}
              subTabTick={accountsSubTabTick}
              onNavigate={handleNavigate}
            />
          )}
        </main>

        {/* Right Side Shortcuts Control Centre */}
        {showRightPanel && (
          <RightControlCentre desktopKeys={settings?.control_center_config?.desk_shortcuts!==false}
            dashboardStats={dashboardStats}
            activeView={activeView}
            onNavigate={handleNavigate}
            onOpenPrintForLatest={handleOpenPrintForLatest}
            onQuickBarcodeLookup={handleQuickBarcodeLookup}
          />
        )}
      </div>

      {/* Due Collection Modal */}
      {dueModalRegId && (
        <DueCollectionModal
          regId={dueModalRegId}
          onClose={() => setDueModalRegId(null)}
          onCollected={() => {
            setDueModalRegId(null);
            refreshAll();
            showToast('Due balance collected & updated in cashbook!');
          }}
        />
      )}

      {picker && <VisitPicker {...picker} rows={registrations} onPick={openChosenVisit} onClose={()=>setPicker(null)}/>}
      {/* Bill / Plain PDF / Letterhead PDF / Barcode Studio Modal */}
      {printModal && (
        <BillAndPrintModal
          regId={printModal.regId}
          initialMode={printModal.mode}
          settings={settings}
          refreshSignal={reportRefreshSignal}
          onSettingsUpdated={(updated) => {
            setSettings(updated);
            showToast('Exact PDF/JPG letterhead updated!');
          }}
          onOpenWhatsApp={(id, opts) => setWhatsappModal({ regId: id, ...opts })}
          onClose={() => setPrintModal(null)}
        />
      )}

      {/* Direct WhatsApp Sender (Patient / Referring Doctor) */}
      {whatsappModal && (
        <WhatsAppModal
          regId={whatsappModal.regId}
          settings={settings}
          doctorsMaster={doctorsMaster}
          initialAttachType={whatsappModal.attachType || 'letterhead'}
          initialPdfOptions={whatsappModal.pdfOptions || null}
          onSent={(resp) => {
            refreshAll();
            setReportRefreshSignal(n => n + 1);
            if (resp?.approved) {
              showToast('Report sent on WhatsApp & marked APPROVED!');
            }
          }}
          onClose={() => setWhatsappModal(null)}
        />
      )}

      {/* Mindray BC-20s LAN Analyzer Incoming Confirmation & Console */}
      {analyzerModalOpen && (
        <IncomingAnalyzerModal
          activeItem={analyzerQueue[0] || null}
          pendingQueue={analyzerQueue}
          registrations={registrations}
          initialTab={analyzerModalOpen}
          onAccepted={async (updatedReg, item) => {
            setAnalyzerQueue(prev => prev.filter(x => x.id !== item.id));
            await refreshAll();
            setReportRefreshSignal(n => n + 1);
            setSelectedReportRegId(updatedReg.id);
            showToast(`Entered Mindray BC-20s CBC into ${updatedReg.lab_no} (${updatedReg.patient_name}).`);
            if (analyzerQueue.length <= 1) {
              setAnalyzerModalOpen(false);
              setActiveView('report-entry');
            }
          }}
          onDismissed={async (itemId) => {
            setAnalyzerQueue(prev => {
              const next = prev.filter(x => x.id !== itemId);
              if (next.length === 0) setAnalyzerModalOpen(false);
              return next;
            });
          }}
          onRefreshQueue={loadAnalyzerState}
          onClose={() => setAnalyzerModalOpen(false)}
        />
      )}

      {/* Reports Delete / Wipe Picker Modal */}
      {deletePickerOpen && (
        <div data-modal="true" className="fixed inset-0 bg-slate-900/65 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-300 w-full max-w-2xl overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between">
              <span className="font-bold text-sm">Reports Delete / Wipe Utility</span>
              <button
                type="button"
                onClick={() => setDeletePickerOpen(false)}
                className="text-slate-300 hover:text-white text-xs font-bold cursor-pointer"
              >
                Close (Esc)
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <input
                type="text"
                autoFocus
                value={deletePickerSearch}
                onChange={e => setDeletePickerSearch(e.target.value)}
                placeholder="Filter by Lab No or Patient Name..."
                className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-sky-500"
              />
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {(registrations || [])
                  .filter(r => {
                    const q = deletePickerSearch.trim().toLowerCase();
                    return !q || r.lab_no.toLowerCase().includes(q) || r.patient_name.toLowerCase().includes(q);
                  })
                  .slice(0, 30)
                  .map(r => (
                    <div key={r.id} className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50">
                      <div>
                        <div className="font-bold text-slate-900">
                          <span className="text-sky-700 mr-1.5">{r.lab_no}</span>
                          {r.title} {r.patient_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {r.reg_date} • Status: {r.report_status} • Due: ₹{Math.round(Number(r.due_amount || 0))}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setDeletePickerOpen(false);
                            handleWipeReport(r);
                          }}
                          className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded font-semibold cursor-pointer"
                        >
                          Wipe Results
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeletePickerOpen(false);
                            handleDeleteEntry(r);
                          }}
                          className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 rounded font-semibold cursor-pointer"
                        >
                          Delete Entry
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Control Center Password-Protected Modal */}
      {controlCenterOpen && (
        <ControlCenterModal
          settings={settings}
          currentUser={currentUser}
          onDownloadBackup={handleDownloadBackup}
          onSaved={(updatedSettings) => {
            setSettings(updatedSettings);
            showToast('Control Center configuration updated!');
          }}
          onClose={() => setControlCenterOpen(false)}
        />
      )}

      {/* Wipe Report / Delete Report / Delete Entry Confirmation Modal */}
      {confirmAction && (
        <div data-modal="true" className="fixed inset-0 bg-slate-900/65 z-50 flex items-center justify-center p-4">
          <div className={`bg-white rounded-xl shadow-2xl border-2 w-full max-w-md overflow-hidden ${
            confirmAction.tone === 'amber' ? 'border-amber-400' : 'border-rose-400'
          }`}>
            <div className={`px-4 py-2.5 text-white font-bold text-sm ${
              confirmAction.tone === 'amber' ? 'bg-amber-600' : 'bg-rose-700'
            }`}>
              {confirmAction.title}
            </div>
            <div className="p-4 space-y-4 text-xs">
              <p className="text-slate-700 leading-relaxed">{confirmAction.description}</p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={confirmBusy}
                  onClick={() => setConfirmAction(null)}
                  className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={confirmBusy}
                  onClick={async () => {
                    setConfirmBusy(true);
                    try {
                      await confirmAction.onConfirm();
                      setConfirmAction(null);
                    } catch (err) {
                      showToast(`Error: ${err.message}`);
                      setConfirmAction(null);
                    } finally {
                      setConfirmBusy(false);
                    }
                  }}
                  className={`px-4 py-2 text-white rounded-lg font-bold cursor-pointer disabled:opacity-50 ${
                    confirmAction.tone === 'amber' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {confirmBusy ? 'Processing...' : confirmAction.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
