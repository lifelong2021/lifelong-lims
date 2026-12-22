import {DesktopSettings,FontSettings} from './DesktopSettings.jsx';
import React, { useState, useEffect } from 'react';
import {
  Sliders, Lock, Unlock, Save, RotateCcw, Download, X, ShieldAlert, CheckCircle2, Cpu, Upload, Trash2
} from 'lucide-react';
import { apiFetch } from '../utils/api.js';
import { processSignatureImageToTransparentPng } from '../utils/signatureProcessor.js';

const DEFAULT_CFG = {
  desk_shortcuts:true,auto_lab_id:true,show_methods:true,ui_density:'standard', high_contrast:false, draft_delay:700, cbc_table:false,
  default_payment_mode: 'Cash',
  allow_rate_editing: true,
  password_for_discount: '',
  input_print_sample_timings: true,
  sync_drawn_from_receive: false,
  age_sex_compulsory: true,
  show_pending_dues_at_reg: true,
  alert_dues_pending: true,
  auto_calculate_indices: true,
  extreme_value_popups: true,
  wbc_plt_shorthand: true,
  enforce_diff_wbc_100: true,
  auto_save_drafts: true,
  abnormality_style: 'BOLD',
  print_high_low_indicators: true,
  print_dues_on_report: true,
  print_lab_number: true,
  auto_signature_on_report: true,
  print_summary_line: true,
  summary_line_text: '*** END OF REPORT ***',
  print_notes_on_report: true,
  print_department_sample_header: true,
  print_patient_name_bold: true,
  require_verification_to_print: false,
  stop_print_when_dues: false,
  default_report_layout: 'merge',
  report_font_size: 8.9,
  auto_logoff_minutes: 0,
  editing_permitted: true
};

export default function ControlCenterModal({
  settings,
  currentUser,
  onSaved,
  onDownloadBackup,
  onClose
}) {
  const hasAccess = currentUser?.role === 'ADMIN' || Boolean(currentUser?.permissions?.can_control_center);

  const [find,setFind]=useState('');
  const [nextLab,setNextLab]=useState('');
  const [tab, setTab] = useState('registration');
  const [cfg, setCfg] = useState(() => ({ ...DEFAULT_CFG, ...(settings?.control_center_config || {}) }));
  const [sig1, setSig1] = useState(settings?.pathologist_name || '');
  const [sig2, setSig2] = useState(settings?.pathologist_qual || '');
  const [sig3, setSig3] = useState(settings?.signatory_designation || '');
  const [sigImage, setSigImage] = useState(settings?.signatory_signature_data || '');
  const [topMargin, setTopMargin] = useState(settings?.plain_top_margin_mm ?? 10);
  const [bottomMargin, setBottomMargin] = useState(settings?.plain_bottom_margin_mm ?? 46);
  const [includeCond, setIncludeCond] = useState(settings?.include_conditions_page !== 0);

  const [unlockPwd, setUnlockPwd] = useState('');
  const [verifiedPwd, setVerifiedPwd] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [newCcPwd, setNewCcPwd] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    if (!settings || unlocked) return;
    setCfg({ ...DEFAULT_CFG, ...(settings.control_center_config || {}) });
    setSig1(settings.pathologist_name || '');
    setSig2(settings.pathologist_qual || '');
    setSig3(settings.signatory_designation || '');
    setSigImage(settings.signatory_signature_data || '');
    setTopMargin(settings.plain_top_margin_mm ?? 10);
    setBottomMargin(settings.plain_bottom_margin_mm ?? 46);
    setIncludeCond(settings.include_conditions_page !== 0);
  }, [settings]);

  const handleUnlock = async (e) => {
    e?.preventDefault();
    setError('');
    setInfoMsg('');
    if (!hasAccess) {
      setError('Access denied: Admin must enable Control Center permission for your account.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/auth/verify-control-password', {
        method: 'POST',
        body: { password: unlockPwd }
      });
      setVerifiedPwd(unlockPwd);
      setUnlocked(true);
      setInfoMsg('Control Center unlocked. You may edit settings and click Save.');
    } catch (err) {
      setError(err.message || 'Incorrect Control Center password.');
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    setError('');
    setInfoMsg('');
    if (!unlocked) {
      setError('Enter the Control Center password below and click Unlock first.');
      return;
    }
    setBusy(true);
    try {
      const updated = await apiFetch('/control-center', {
        method: 'PUT',
        body: {
          control_password: verifiedPwd,
          new_control_password: newCcPwd.trim(),
          config: cfg,next_lab_id:cfg.lab_mode==='daily'?'':nextLab,
          settings_patch: {
            pathologist_name: sig1,
            pathologist_qual: sig2,
            signatory_designation: sig3,
            signatory_signature_data: sigImage,
            plain_top_margin_mm: Number(topMargin || 10),
            plain_bottom_margin_mm: Number(bottomMargin || 46),
            include_conditions_page: includeCond
          }
        }
      });
      if (newCcPwd.trim()) {
        setVerifiedPwd(newCcPwd.trim());
        setUnlockPwd(newCcPwd.trim());
        setNewCcPwd('');
      }
      setNextLab('');
      onSaved?.(updated);
      setInfoMsg('Control Center settings saved & applied live!');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleApplyDefaults = () => {
    if (!unlocked) return;
    setCfg({ ...DEFAULT_CFG });
    setInfoMsg('Default options restored (click Save to persist).');
  };

  const setField = (key, val) => {
    if (!unlocked) return;
    setCfg(prev => ({ ...prev, [key]: val }));
  };

  const CheckItem = ({ k, label, sub }) => (
    <label className={`flex items-start gap-2.5 p-2 rounded-lg border text-xs transition ${
      unlocked
        ? 'bg-white border-slate-200 hover:border-sky-300 cursor-pointer'
        : 'bg-slate-50 border-slate-200/70 text-slate-500 cursor-not-allowed'
    }`}>
      <input
        type="checkbox"
        disabled={!unlocked}
        checked={Boolean(cfg[k])}
        onChange={e => setField(k, e.target.checked)}
        className="mt-0.5 rounded accent-sky-600"
      />
      <span>
        <span className="font-semibold text-slate-800 block">{label}</span>
        {sub && <span className="text-[11px] text-slate-500">{sub}</span>}
      </span>
    </label>
  );

  const tabs = [
    { id: 'registration', label: 'Registration', color: 'text-rose-700' },
    { id: 'report-entry', label: 'Report Entry', color: 'text-sky-700' },
    { id: 'report-print', label: 'Report Print', color: 'text-emerald-700' },
    { id: 'report-print-2', label: 'Print rules', color: 'text-amber-700' },
    { id: 'page-setup', label: 'Page Setup', color: 'text-purple-700' },
    { id: 'workspace', label:'Workspace', color:'text-teal-700' },
    {id:'fonts',label:'PDF typography'},
    {id:'storage',label:'Backups & login'},
    { id: 'general', label: 'General', color: 'text-pink-700' }
  ];

  return (
    <div data-modal="true" className="fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-3 select-none">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-300 w-full max-w-6xl h-[92vh] flex flex-col overflow-hidden">
        {/* Title Bar */}
        <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-sky-400" />
            <span className="font-bold text-sm">Control Center — System Configuration</span>
            <span className={`ml-2 px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 ${
              unlocked ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
            }`}>
              {unlocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
              {unlocked ? 'UNLOCKED FOR EDITING' : 'LOCKED (PASSWORD REQUIRED)'}
            </span>
          </div>
          <button onClick={onClose} className="text-slate-300 hover:text-white cursor-pointer p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Access Blocked Banner */}
        {!hasAccess ? (
          <div className="p-8 text-center space-y-3">
            <ShieldAlert className="w-12 h-12 text-rose-600 mx-auto" />
            <h3 className="text-base font-bold text-slate-900">Control Center Access Restricted</h3>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Signed-in user <span className="font-bold">{currentUser?.username}</span> ({currentUser?.role}) does not have Control Center permission.
              Ask an Admin to enable <span className="font-semibold">Access Control Center</span> under <span className="font-semibold">MASTER &gt; User Master</span>.
            </p>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 text-white rounded-lg text-xs font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
        ) : (
          <>
            <div className="desk-layout cc-layout">
             <aside><h3>Preferences</h3><input className="w-full" placeholder="Search settings" value={find} onChange={e=>setFind(e.target.value)}/>
             {tabs.filter(t=>(t.label+' '+({registration:'patient billing rate discount lab id',workspace:'contrast spacing autosave shortcuts cbc',fonts:'size method result unit spacing',storage:'database password',general:'security session signature', 'report-entry':'indices high low draft formula','page-setup':'margin letterhead signature','report-print':'indicator arrow flags method abnormal'}[t.id]||'')).toLowerCase().includes(find.trim().toLowerCase())).map(t=>
                <button key={t.id} type="button" data-testid={'cc-tab-'+t.id} onClick={()=>setTab(t.id)} className={tab===t.id?'active':''}>{t.label}</button>)}</aside>
            {/* Tab Content Body */}
            <div className="flex-1 overflow-y-auto p-4 bg-slate-50/60 space-y-3">
              {error && (
                <div className="px-3 py-2 bg-rose-50 border border-rose-300 text-rose-700 rounded-lg text-xs font-semibold">
                  {error}
                </div>
              )}
              {infoMsg && (
                <div className="px-3 py-2 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-lg text-xs font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{infoMsg}</span>
                </div>
              )}

              {tab==='fonts'&&<FontSettings cfg={cfg} setField={setField} unlocked={unlocked}/>}
              {tab==='storage'&&<DesktopSettings unlocked={unlocked} practice={settings?.practice||settings?.local_lab}/>}
              {tab==='registration'&&<fieldset className="ll-form" disabled={!unlocked}><label>Lab ID numbering<select value={cfg.lab_mode||'continuous'} onChange={e=>setField('lab_mode',e.target.value)}><option value="continuous">Continue across dates</option><option value="daily">Restart every day</option></select></label>
              {cfg.lab_mode==='daily'?<label>Daily first number<input value={cfg.day_first??'0001'} onChange={e=>setField('day_first',e.target.value)}/>Date prefix keeps IDs unique · YYYYMMDD-0001</label>:<label>Set next Lab ID once<input placeholder="Leave blank to continue" value={nextLab} onChange={e=>setNextLab(e.target.value.trim())}/>Saving 8801 suggests 8802 next, even tomorrow.</label>}</fieldset>}
              {tab==='registration'&&['phone','address','dob'].map(field=><CheckItem key={field} k={'require_'+field} label={'Require '+field.toUpperCase()} sub="Enforce when saving a visit."/>)}
              {tab==='registration'&&<CheckItem k="auto_lab_id" label="Suggest the next lab ID and barcode" sub="Both can be edited before saving."/>}
              {tab==='report-print'&&<label className="block text-sm font-semibold">Report remarks and advice · one template per line<textarea className="block border rounded w-full p-2" rows={4} disabled={!unlocked} value={cfg.remark_templates||''} onChange={e=>setField('remark_templates',e.target.value)}/></label>}
              {tab==='report-print'&&<DeltaLimits unlocked={unlocked} rules={cfg.delta_limits||[]} save={v=>setField('delta_limits',v)}/>}
              {tab==='report-print'&&<CheckItem k="show_methods" label="Show methods on reports"/>}
              {tab==='workspace'&&<CheckItem k="desk_shortcuts" label="Desktop shortcuts" sub="Ctrl+K patient search · F3 search · F5 refresh · F6 print menu · F7 barcode · F8 parameter settings in results · F9 review verification · F10 WhatsApp · F12 Control Centre. Turn off for legacy keys."/>}
              {tab === 'registration' && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                  <CheckItem k="allow_rate_editing" label="1. Entry Charges Editing" sub="Allow editing test price at Registration" />
                  <CheckItem k="input_print_sample_timings" label="2. Input & Print Sample Timings" sub="Collection & Receiving time on form & PDF" />
                  <CheckItem k="sync_drawn_from_receive" label="3. Drawn Time Synced From Receive" sub="Auto-match drawn & received timestamps" />
                  <CheckItem k="age_sex_compulsory" label="4. Age / Gender Compulsory" sub="Require patient age & sex before save" />
                  <CheckItem k="show_pending_dues_at_reg" label="5. Show Patient Pending Dues" sub="Highlight unpaid balances cleanly" />

                  <div className="p-2.5 rounded-lg border border-slate-200 bg-white space-y-1.5">
                    <label className="font-semibold text-slate-800 block">6. Default Transaction Mode</label>
                    <select
                      disabled={!unlocked}
                      value={cfg.default_payment_mode}
                      onChange={e => setField('default_payment_mode', e.target.value)}
                      className="w-full border border-slate-300 rounded px-2 py-1 text-xs disabled:bg-slate-100"
                    >
                      <option value="Cash">CASH (Default)</option>
                      <option value="Online">ONLINE / UPI</option>
                    </select>
                  </div>

                  <div className="p-2.5 rounded-lg border border-slate-200 bg-white space-y-1.5 md:col-span-2">
                    <label className="font-semibold text-slate-800 block">7. Password For Giving Discount (Leave blank = no prompt)</label>
                    <input
                      type="password"
                      disabled={!unlocked}
                      value={cfg.password_for_discount || ''}
                      onChange={e => setField('password_for_discount', e.target.value)}
                      placeholder="Optional approval password when applying discount > ₹0"
                      className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs disabled:bg-slate-100"
                    />
                  </div>
                </div>
              )}

              {tab === 'report-entry' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                  <CheckItem k="alert_dues_pending" label="1. Alert If Dues Pending" sub="Show unpaid balance warning banner inside Report Entry" />
                  <CheckItem k="auto_calculate_indices" label="2. Auto Calculate Indices & Formulas" sub="MCV, MCH, MCHC, INR, BUN, A/G, eGFR, VLDL/LDL" />
                  <CheckItem k="extreme_value_popups" label="3. High / Low Extreme Value Confirmation" sub="Prompt re-entry check on Hb, WBC, RBC, Platelets" />
                  <CheckItem k="wbc_plt_shorthand" label="4. WBC & Platelet Shorthand Multiplier" sub="Auto-expand 130 → 13000 WBC and 239 → 239000 PLT" />
                  <CheckItem k="enforce_diff_wbc_100" label="5. Enforce Differential WBC Total = 100%" sub="Warn & open Basophils if differential doesn't sum to 100%" />
                  <CheckItem k="auto_save_drafts" label="6. Automatic Draft Auto-Save" sub="Silently save entered values after typing" />
                </div>
              )}

              {tab === 'report-print' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-lg border border-slate-200 bg-white space-y-1.5">
                    <label className="font-semibold text-slate-800 block">1. Abnormality Print Style</label>
                    <select
                      disabled={!unlocked}
                      value={cfg.abnormality_style}
                      onChange={e => setField('abnormality_style', e.target.value)}
                      className="w-full border border-slate-300 rounded px-2 py-1 text-xs disabled:bg-slate-100"
                    >
                      <option value="BOLD">BOLD</option>
                      <option value="BOLD_UNDERLINE">BOLD &amp; UNDERLINE</option>
                      <option value="NORMAL">NORMAL</option>
                    </select>
                  </div>
                  <CheckItem k="print_high_low_indicators" label="2. Print H / L indicators" sub="Show H for high and L for low beside the result" />
                  <CheckItem k="print_dues_on_report" label="3. Print Dues On Report" sub="Show Due Amt in header whenever due balance > ₹0" />
                  <CheckItem k="print_lab_number" label="4. Print Lab Number" sub="Show Lab No. prominently on report header" />
                  <CheckItem k="auto_signature_on_report" label="5. Auto Signature On Report" sub="Print signatory block at bottom-right" />
                  <CheckItem k="print_summary_line" label="6. Print Report Summary Line" sub="Show *** END OF REPORT *** marker" />
                  <CheckItem k="print_notes_on_report" label="7. Print Notes & Clinical Interpretation" sub="Include test-specific therapeutic ranges & comments" />
                  <CheckItem k="print_department_sample_header" label="8. Print Department & Sample Header" sub="Show e.g. Haematology • Sample: Sodium Citrate Plasma" />
                </div>
              )}

              {tab === 'report-print-2' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                  <CheckItem k="print_patient_name_bold" label="1. Print Patient Name Bold" sub="Strong bold emphasis on Report Of name" />
                  <CheckItem k="require_verification_to_print" label="2. Report Verification Required For Printing" sub="Block PDF/WhatsApp dispatch until report is VERIFIED" />
                  <CheckItem k="stop_print_when_dues" label="3. Stop Report Printing When Dues" sub="Prevent PDF printing while patient due balance > ₹0" />
                  <div className="p-2.5 rounded-lg border border-slate-200 bg-white space-y-1.5">
                    <label className="font-semibold text-slate-800 block">4. Default PDF Layout Mode</label>
                    <select
                      disabled={!unlocked}
                      value={cfg.default_report_layout}
                      onChange={e => setField('default_report_layout', e.target.value)}
                      className="w-full border border-slate-300 rounded px-2 py-1 text-xs disabled:bg-slate-100"
                    >
                      <option value="merge">Merge (Pack tests tightly)</option>
                      <option value="grouped">Multiple In One (Grouped by department/panel)</option>
                    </select>
                  </div>
                </div>
              )}

              {tab === 'page-setup' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-2">
                    <div className="font-bold text-slate-800">Right Footer Signatory Lines</div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Line 1 (Name)</label>
                      <input
                        type="text"
                        disabled={!unlocked}
                        value={sig1}
                        onChange={e => setSig1(e.target.value)}
                        className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Line 2 (Qualification)</label>
                      <input
                        type="text"
                        disabled={!unlocked}
                        value={sig2}
                        onChange={e => setSig2(e.target.value)}
                        className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Line 3 (Designation)</label>
                      <input
                        type="text"
                        disabled={!unlocked}
                        value={sig3}
                        onChange={e => setSig3(e.target.value)}
                        className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs disabled:bg-slate-100"
                      />
                    </div>
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      <label className="block text-[11px] font-bold text-slate-700">
                        Authorized Signature Image (Letterhead Only — Auto Removes Background)
                      </label>
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="h-14 min-w-[120px] px-2 rounded border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center">
                          {sigImage ? (
                            <img src={sigImage} alt="Signatory Signature" className="max-h-12 max-w-[140px] object-contain" />
                          ) : (
                            <span className="text-[10px] text-slate-400">No signature uploaded</span>
                          )}
                        </div>
                        <label className={`px-2.5 py-1.5 rounded border text-xs font-semibold flex items-center gap-1.5 ${
                          unlocked
                            ? 'bg-sky-50 hover:bg-sky-100 text-sky-800 border-sky-300 cursor-pointer'
                            : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                        }`}>
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload Sign (Remove BG)</span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={!unlocked}
                            data-testid="cc-signature-upload-input"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              try {
                                const cleaned = await processSignatureImageToTransparentPng(file);
                                setSigImage(cleaned);
                                setInfoMsg('Signature background removed cleanly — click Save to apply on Letterhead PDFs!');
                              } catch (err) {
                                setError(`Signature processing failed: ${err.message}`);
                              }
                            }}
                          />
                        </label>
                        {sigImage && unlocked && (
                          <button
                            type="button"
                            onClick={() => setSigImage('')}
                            className="px-2 py-1.5 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            title="Clear uploaded signature"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-2">
                    <div className="font-bold text-slate-800">Margins, Font &amp; Summary Line</div>
                    <label className="block text-xs"><input type="checkbox" disabled={!unlocked}
                      checked={cfg.sample_report_style !== false}
                      onChange={e => setCfg({...cfg,sample_report_style:e.target.checked})}/> Use demo report fonts · body size applies to both styles</label>
                    <div className="flex gap-2 items-center text-xs">
                      {[[8,'Compact'],[8.9,'Standard'],[10,'Large']].map(([pt,name]) =>
                        <button key={pt} type="button" disabled={!unlocked} onClick={()=>setField('report_font_size',pt)}
                          className={Number(cfg.report_font_size)===pt?'rounded px-2 py-1 bg-teal-700 text-white':'rounded px-2 py-1 border'}>
                          {name} · {pt} pt
                        </button>)}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        ['report_header_mm', 'Letterhead top', 9.5, 5, 65],
                        ['report_footer_mm', 'Letterhead bottom', 43, 36, 75],
                        ['report_left_mm', 'Table left', 14, 5, 22],
                        ['report_right_mm', 'Table right', 18, 5, 22]
                      ].map(([key, label, fallback, min, max]) => {
                        const linked = key === 'report_right_mm' && cfg.equal_report_margins;
                        return <label key={key} className="text-[11px] font-semibold text-slate-600">{label} (mm)
                          <input type="number" step="0.5" min={min} max={max} disabled={!unlocked || Boolean(linked)}
                            className="w-full border border-slate-300 rounded px-2 py-1 text-xs"
                            value={linked ? cfg.report_left_mm ?? 14 : cfg[key] ?? fallback}
                            onChange={e => setCfg({ ...cfg, [key]: e.target.value })}
                            onBlur={e => setCfg({ ...cfg, [key]: Math.min(max, Math.max(min, Number(e.target.value || fallback))) })} />
                        </label>;
                      })}
                    </div>
                    <label className="text-xs"><input type="checkbox" disabled={!unlocked}
                      checked={Boolean(cfg.equal_report_margins)}
                      onChange={e => setCfg({ ...cfg, equal_report_margins: e.target.checked })} /> Equal left and right table margins</label>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Plain Top Margin (mm)</label>
                        <input
                          type="number"
                          disabled={!unlocked}
                          value={topMargin}
                          onChange={e => setTopMargin(e.target.value)}
                          className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs disabled:bg-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Plain Bottom Margin (mm)</label>
                        <input
                          type="number"
                          disabled={!unlocked}
                          value={bottomMargin}
                          onChange={e => setBottomMargin(e.target.value)}
                          className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs disabled:bg-slate-100"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Report Body Font Size (pt)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="7.5"
                          max="10.5"
                          disabled={!unlocked}
                          value={cfg.report_font_size ?? 8.9}
                          onChange={e => setField('report_font_size', Number(e.target.value || 8.9))}
                          className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs disabled:bg-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Summary Line Text</label>
                        <input
                          type="text"
                          disabled={!unlocked}
                          value={cfg.summary_line_text || '*** END OF REPORT ***'}
                          onChange={e => setField('summary_line_text', e.target.value)}
                          className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs disabled:bg-slate-100"
                        />
                      </div>
                    </div>
                    <label className="flex items-center gap-2 pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!unlocked}
                        checked={includeCond}
                        onChange={e => setIncludeCond(e.target.checked)}
                        className="rounded accent-sky-600"
                      />
                      <span className="font-semibold text-slate-700">Include &quot;CONDITIONS OF REPORTING&quot; Last Page (Letterhead Only)</span>
                    </label>
                  </div>
                </div>
              )}

              {tab === 'workspace' && (
                <section className="grid md:grid-cols-2 gap-4 text-xs">
                  <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
                    <h3 className="font-bold text-sm">Desktop appearance</h3>
                    <label className="block">Table spacing
                      <select disabled={!unlocked} value={cfg.ui_density} onChange={e=>setField('ui_density',e.target.value)} className="block w-full mt-2 p-2 border rounded">
                        <option value="compact">Compact</option><option value="standard">Standard</option><option value="relaxed">Comfortable</option>
                      </select>
                    </label>
                    <CheckItem k="high_contrast" label="Stronger field borders and text" />
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
                    <h3 className="font-bold text-sm">Results workspace</h3>
                    <CheckItem k="cbc_table" label="Open CBC in table view" sub="See full units, methods and reference intervals. Switch back to the grid during entry." />
                    <label className="block">Draft autosave delay
                      <select disabled={!unlocked} value={cfg.draft_delay} onChange={e=>setField('draft_delay',Number(e.target.value))} className="block w-full mt-2 p-2 border rounded">
                        <option value="400">Fast · 0.4 seconds</option><option value="700">Standard · 0.7 seconds</option><option value="1500">After 1.5 seconds</option>
                      </select>
                    </label>
                    <span className="block text-slate-600">Applies when automatic draft saving is enabled in Report Entry.</span>
                  </div>
                </section>
              )}
              {tab === 'general' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-2.5">
                    <div className="font-bold text-slate-800">Security &amp; Session Settings</div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Change Control Center Password</label>
                      <input
                        type="password"
                        disabled={!unlocked}
                        value={newCcPwd}
                        onChange={e => setNewCcPwd(e.target.value)}
                        placeholder="Leave blank to keep current password"
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Auto Log-Off User After Idle (Minutes, 0 = Off)</label>
                      <input
                        type="number"
                        min="0"
                        max="240"
                        disabled={!unlocked}
                        value={cfg.auto_logoff_minutes ?? 0}
                        onChange={e => setField('auto_logoff_minutes', Number(e.target.value || 0))}
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                      />
                    </div>
                    <CheckItem
                      k="editing_permitted"
                      label="Editing Permitted on Verified Reports"
                      sub="Allow non-Admin staff to edit results after verification"
                    />
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-3">
                    <div className="font-bold text-slate-800">Backup &amp; Instrument Status</div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                          <Cpu className="w-3.5 h-3.5 text-teal-600" />
                          Mindray BC-20s LAN Listener
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Host: {settings?.hl7_host || '0.0.0.0'} • Port: {settings?.hl7_port || 5100}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        {settings?.hl7_enabled !== 0 ? 'ENABLED' : 'PAUSED'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDownloadBackup?.()}
                      className="w-full py-2 px-3 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-300 rounded-lg font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      Download Full Database JSON Backup
                    </button>
                  </div>
                </div>
              )}
            </div>

            </div>
            {/* Bottom Control Center Password & Save Footer Bar */}
            <div className="px-4 py-2.5 bg-slate-100 border-t border-slate-300 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!unlocked || busy}
                  onClick={handleApplyDefaults}
                  className="px-3 py-1.5 bg-white hover:bg-slate-50 disabled:opacity-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Apply Default
                </button>
              </div>

              <form onSubmit={handleUnlock} className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700">Password :</span>
                <input
                  type="password"
                  data-testid="cc-password-input"
                  value={unlockPwd}
                  onChange={e => setUnlockPwd(e.target.value)}
                  disabled={unlocked}
                  placeholder={unlocked ? 'Unlocked' : 'Enter password...'}
                  className="border border-slate-300 bg-white rounded px-2.5 py-1 text-xs w-40 focus:outline-none focus:border-sky-500 disabled:bg-emerald-50 disabled:text-emerald-800"
                />
                {!unlocked && (
                  <button
                    type="submit"
                    disabled={busy}
                    data-testid="cc-unlock-btn"
                    className="px-3 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded text-xs font-bold cursor-pointer"
                  >
                    Unlock
                  </button>
                )}
              </form>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!unlocked || busy}
                  data-testid="cc-save-btn"
                  onClick={handleSave}
                  className="px-4 py-1.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {busy ? 'Saving...' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Exit
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function DeltaLimits({unlocked,rules,save}){
 const [options,set]=useState([]),[id,pick]=useState(''),[limit,change]=useState(''),[error,fail]=useState('');
 useEffect(()=>{if(unlocked)apiFetch('/tests').then(list=>set(list.flatMap(t=>t.parameters.map(p=>({id:p.id,label:t.code+' · '+p.name,unit:p.unit||''}))))).catch(e=>fail(e.message))},[unlocked]);
 const chosen=options.find(o=>o.id===+id);
 return <fieldset disabled={!unlocked} className="rounded-lg border p-3 text-sm">
  <legend className="font-bold">Previous results · delta checks</legend>
  <p>Flag an absolute change at or above the lab-approved limit. Applies after opening history, with matching units, method and specimen.</p>
  <div className="desk-row"><select aria-label="Delta parameter" value={id} onChange={e=>pick(e.target.value)} className="max-w-xs"><option value="">Select parameter</option>{options.map(o=><option key={o.id} value={o.id}>{o.label} ({o.unit})</option>)}</select>
  <input type="number" step="any" min="0" placeholder="Absolute change" value={limit} onChange={e=>change(e.target.value)}/>{chosen?.unit}
  <button type="button" disabled={!chosen||!(+limit>0)} onClick={()=>{save([...rules.filter(r=>r.id!==chosen.id),{...chosen,limit:+limit}]);change('')}}>Set limit</button></div>
  {error}{rules.map(r=><div className="desk-row" key={r.id}>{r.label} · ≥ {r.limit} {r.unit} <button type="button" onClick={()=>save(rules.filter(o=>o.id!==r.id))}>Remove</button></div>)}
 </fieldset>
}