import MasterDialog from './MasterDialog.jsx';
import PracticeImport from './PracticeImport.jsx';
import React, { useState, useEffect } from 'react';
import {
  TestTube2, Stethoscope, Building2, Settings, Plus, Trash2, Edit2, Save, CheckCircle2, Search, Link2, ArrowUp, ArrowDown, X, ShieldCheck, KeyRound, Users
} from 'lucide-react';
import { apiFetch, formatCurrency } from '../utils/api.js';
import { convertLetterheadFileToJpg } from '../utils/pdfToImages.js';
import { processSignatureImageToTransparentPng } from '../utils/signatureProcessor.js';

export default function MastersView({
  section, // 'test-master' | 'doctor-master' | 'outsource-master' | 'outsource-track' | 'user-master' | 'settings'
  onNavigate,
  testsMaster: allTests,
  doctorsMaster,
  outsourceLabs,
  settings,
  currentUser,
  onRefreshAll
}) {
  const testsMaster = allTests.filter(t=>t.is_active !== 0);
  const needsSetup = t=>!t.linked_count && !t.parameters?.length;
  const [onlyUnconfigured,setOnlyUnconfigured]=useState(false);
  // Test Master State
  const [testSearch, setTestSearch] = useState('');
  const [editingTest, setEditingTest] = useState(null);
  const [linkingProfile, setLinkingProfile] = useState(null); // { test, childIds: [], search: '', dept: 'ALL', saving: false }
  const [testMsg, setTestMsg] = useState('');

  // Doctor Master State
  const [doctorOpen,setDoctorOpen]=useState(false);
  const [doctorSearch,setDoctorSearch]=useState('');
  const [docForm, setDocForm] = useState({
    id: null, name: '', qualification: '', specialization: '', clinic_hospital: '', phone: '', email: '', commission_pct: 0
  });

  // Outsource Lab State
  const [osForm, setOsForm] = useState({
    id: null, name: '', contact_person: '', phone: '', email: '', address: '', default_tat: '24 Hours', notes: ''
  });
  const [outsourceWorklist, setOutsourceWorklist] = useState([]);

  // Settings State
  const [settingsForm, setSettingsForm] = useState(null);
  const [lessByText, setLessByText] = useState('');
  const [settingsSaved, setSettingsSaved] = useState(false);

  // User Master State
  const ROLE_DEFAULTS = {
    ADMIN: {
      can_control_center: true, can_manage_users: true, can_delete_records: true,
      can_edit_billing: true, can_verify_reports: true, can_edit_masters: true, can_view_accounts: true
    },
    TECHNICIAN: {
      can_control_center: false, can_manage_users: false, can_delete_records: false,
      can_edit_billing: false, can_verify_reports: true, can_edit_masters: false, can_view_accounts: false
    },
    RECEPTION: {
      can_control_center: false, can_manage_users: false, can_delete_records: false,
      can_edit_billing: true, can_verify_reports: false, can_edit_masters: false, can_view_accounts: true
    }
  };
  const [staffUsers, setStaffUsers] = useState([]);
  const [userForm, setUserForm] = useState({
    id: null, username: '', full_name: '', role: 'TECHNICIAN', password: '', is_active: true,
    permissions: { ...ROLE_DEFAULTS.TECHNICIAN }
  });
  const [userMsg, setUserMsg] = useState('');
  const [userErr, setUserErr] = useState('');

  const loadStaffUsers = async () => {
    try {
      const list = await apiFetch('/users');
      setStaffUsers(list);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (section === 'user-master') {
      loadStaffUsers();
    }
  }, [section]);

  const handleUserSubmit = async (e) => {
    e.preventDefault();
    setUserMsg('');
    setUserErr('');
    try {
      if (userForm.id) {
        await apiFetch(`/users/${userForm.id}`, {
          method: 'PUT',
          body: {
            full_name: userForm.full_name,
            role: userForm.role,
            password: userForm.password,
            permissions: userForm.permissions,
            is_active: userForm.is_active
          }
        });
        setUserMsg(`Updated staff user ${userForm.username}.`);
      } else {
        await apiFetch('/users', {
          method: 'POST',
          body: {
            username: userForm.username,
            full_name: userForm.full_name,
            role: userForm.role,
            password: userForm.password,
            permissions: userForm.permissions,
            is_active: userForm.is_active
          }
        });
        setUserMsg(`Created login credentials for ${userForm.username.toUpperCase()} (${userForm.role}).`);
      }
      setUserForm({
        id: null, username: '', full_name: '', role: 'TECHNICIAN', password: '', is_active: true,
        permissions: { ...ROLE_DEFAULTS.TECHNICIAN }
      });
      loadStaffUsers();
    } catch (err) {
      setUserErr(err.message);
    }
  };

  const handleDeleteUser = async (u) => {
    setUserErr('');
    setUserMsg('');
    if (!confirm(`Delete staff user "${u.username}" (${u.full_name})?`)) return;
    try {
      await apiFetch(`/users/${u.id}`, { method: 'DELETE' });
      setUserMsg(`Removed staff user ${u.username}.`);
      loadStaffUsers();
    } catch (err) {
      setUserErr(err.message);
    }
  };

  useEffect(() => {
    if (settings) {
      setSettingsForm(settings);
      setLessByText((settings.less_by_options || []).join(', '));
    }
  }, [settings]);

  useEffect(() => {
    if (section === 'outsource-track') {
      apiFetch('/outsource-worklist').then(setOutsourceWorklist);
    }
  }, [section]);

  // --- TEST MASTER HANDLERS ---
  const startNewTest = () => {
    setTestMsg('');
    setEditingTest({
      id: null,
      code: '',
      name: '',
      department: 'Biochemistry',
      sample_type: 'Serum',
      price: 0,
      tat: 'Same Day',
      is_outsource_default: 0,
      default_outsource_lab_id: '',
      outsource_cost: 0,
      parameters: [
        { name: '', unit: '', input_type: 'number', options: '', male_min: '', male_max: '', female_min: '', female_max: '', child_min: '', child_max: '', normal_text: '', method: '' }
      ]
    });
  };

  const saveTest = async (e) => {
    e.preventDefault();
    setTestMsg('');
    try {
      if (editingTest.id) {
        await apiFetch(`/tests/${editingTest.id}`, { method: 'PUT', body: editingTest });
        setTestMsg('Test updated successfully!');
      } else {
        await apiFetch('/tests', { method: 'POST', body: editingTest });
        setTestMsg('New test created successfully!');
      }
      setEditingTest(null);
      onRefreshAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const openLinkModal = (t) => {
    setLinkingProfile({
      test: t,
      childIds: (t.linked_tests || []).map(x => x.id),
      search: '',
      dept: 'ALL',
      saving: false
    });
  };

  const toggleLinkedChild = (cid) => {
    setLinkingProfile(prev => {
      if (!prev) return prev;
      const exists = prev.childIds.includes(cid);
      return {
        ...prev,
        childIds: exists ? prev.childIds.filter(id => id !== cid) : [...prev.childIds, cid]
      };
    });
  };

  const moveLinkedChild = (idx, delta) => {
    setLinkingProfile(prev => {
      if (!prev) return prev;
      const arr = [...prev.childIds];
      const target = idx + delta;
      if (target < 0 || target >= arr.length) return prev;
      [arr[idx], arr[target]] = [arr[target], arr[idx]];
      return { ...prev, childIds: arr };
    });
  };

  const saveLinkedTests = async () => {
    if (!linkingProfile?.test?.id) return;
    setLinkingProfile(prev => prev ? { ...prev, saving: true } : prev);
    try {
      await apiFetch(`/tests/${linkingProfile.test.id}/links`, {
        method: 'PUT',
        body: { child_test_ids: linkingProfile.childIds }
      });
      const count = linkingProfile.childIds.length;
      const name = linkingProfile.test.name;
      setEditingTest(prev=>prev?.id===linkingProfile.test.id?{...prev,linked_count:count,linked_tests:linkingProfile.childIds.map(id=>({id}))}:prev);
      setLinkingProfile(null);
      setTestMsg(`Linked ${count} test(s) to ${name}. Registered patients with this profile will automatically show all linked tests.`);
      await onRefreshAll();
    } catch (err) {
      alert(err.message);
      setLinkingProfile(prev => prev ? { ...prev, saving: false } : prev);
    }
  };

  const deleteTest = async (id) => {
    if (!confirm('Delete this test from Test Master?')) return;
    try {
      await apiFetch(`/tests/${id}`, { method: 'DELETE' });
      onRefreshAll();
    } catch (err) {
      alert(err.message);
    }
  };

  // --- DOCTOR HANDLERS ---
  const saveDoctor = async (e) => {
    e.preventDefault();
    if (!docForm.name.trim()) return;
    if (docForm.id) {
      await apiFetch(`/doctors/${docForm.id}`, { method: 'PUT', body: docForm });
    } else {
      await apiFetch('/doctors', { method: 'POST', body: docForm });
    }
    setDoctorOpen(false);
    setDocForm({ id: null, name: '', qualification: '', specialization: '', clinic_hospital: '', phone: '', email: '', commission_pct: 0 });
    onRefreshAll();
  };

  const deleteDoctor = async (id) => {
    if (!confirm('Remove this doctor from Doctor Master?')) return;
    await apiFetch(`/doctors/${id}`, { method: 'DELETE' });
    onRefreshAll();
  };

  // --- OUTSOURCE LAB HANDLERS ---
  const saveOutsourceLab = async (e) => {
    e.preventDefault();
    if (!osForm.name.trim()) return;
    if (osForm.id) {
      await apiFetch(`/outsource-labs/${osForm.id}`, { method: 'PUT', body: osForm });
    } else {
      await apiFetch('/outsource-labs', { method: 'POST', body: osForm });
    }
    setOsForm({ id: null, name: '', contact_person: '', phone: '', email: '', address: '', default_tat: '24 Hours', notes: '' });
    onRefreshAll();
  };

  const updateOutsourceStatus = async (item, newStatus) => {
    await apiFetch(`/registration-tests/${item.id}/outsource`, {
      method: 'PUT',
      body: {
        is_outsourced: true,
        outsource_lab_id: item.outsource_lab_id,
        outsource_cost: item.outsource_cost,
        outsource_status: newStatus
      }
    });
    apiFetch('/outsource-worklist').then(setOutsourceWorklist);
  };

  // --- SETTINGS HANDLER ---
  const saveSettings = async (e) => {
    e.preventDefault();
    const lessArr = lessByText.split(',').map(s => s.trim()).filter(Boolean);
    await apiFetch('/settings', {
      method: 'PUT',
      body: { ...settingsForm, less_by_options: lessArr }
    });
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 3000);
    onRefreshAll();
  };

  const tabs = [
    { id: 'test-master', label: 'Test Master (F7)', icon: TestTube2 },
    { id: 'doctor-master', label: 'Doctor Master (F8)', icon: Stethoscope },
    { id: 'outsource-master', label: 'Outsource Lab Master (F9)', icon: Building2 },
    { id: 'outsource-track', label: 'Outsource Dispatch Tracker', icon: Building2 },
    { id: 'user-master', label: 'User Master (Staff Login)', icon: Users },
    { id: 'settings', label: 'Lab & Letterhead Setup (F12)', icon: Settings }
  ];

  const filteredTests = testsMaster.filter(t => {
    if (onlyUnconfigured && !needsSetup(t)) return false;
    const q = testSearch.trim().toLowerCase();
    if (!q) return true;
    return t.name.toLowerCase().includes(q) || t.code.toLowerCase().includes(q) || t.department.toLowerCase().includes(q);
  });

  return (
    <div className="p-4 space-y-3">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white p-2 rounded-xl border border-slate-200 shadow-2xs">
        {tabs.map(tb => {
          const Icon = tb.icon;
          return (
            <button
              key={tb.id}
              onClick={() => onNavigate(tb.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                section === tb.id ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tb.label}
            </button>
          );
        })}
      </div>

      {settings?.practice && currentUser?.role === 'ADMIN' && ['test-master','doctor-master'].includes(section) &&
        <PracticeImport key={section} kind={section === 'test-master' ? 'tests' : 'doctors'} refresh={onRefreshAll}/>}
      {/* 1. TEST MASTER */}
      {section === 'test-master' && (
        <div className="space-y-3">
          <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
            <div>
              <h2 className="text-base font-bold text-slate-900">Test Master &amp; Parameter Reference Ranges</h2>
              <p className="text-xs text-slate-500">{filteredTests.length} of {testsMaster.length} active tests · <label className="cursor-pointer text-amber-800"><input type="checkbox" checked={onlyUnconfigured} onChange={e=>setOnlyUnconfigured(e.target.checked)} /> Needs parameter setup ({testsMaster.filter(needsSetup).length})</label></p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={testSearch}
                  onChange={e => setTestSearch(e.target.value)}
                  placeholder="Search test code / name..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-56"
                />
              </div>
              <button
                onClick={startNewTest}
                className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add New Test / Profile
              </button>
            </div>
          </div>

          {testMsg && (
            <div className="px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
              {testMsg}
            </div>
          )}

          {editingTest && (
            <MasterDialog label="Test editor" close={()=>setEditingTest(null)}>
            <form onSubmit={saveTest} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-md">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-slate-900">
                  {editingTest.id ? `Edit Test: ${editingTest.code}` : 'Create New Pathology Test / Profile'}
                </h3>
                <div className="flex items-center gap-2">
                  {editingTest.id && (
                    <button
                      type="button"
                      onClick={() => openLinkModal(editingTest)}
                      className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      Link Tests to Profile ({editingTest.linked_count || 0})
                    </button>
                  )}
                  <button type="button" onClick={() => setEditingTest(null)} className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer">
                    Close
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Test Code *</label>
                  <input
                    required
                    value={editingTest.code}
                    onChange={e => setEditingTest(t => ({ ...t, code: e.target.value }))}
                    placeholder="e.g. CBC"
                    className="w-full border border-slate-300 rounded px-2 py-1.5 uppercase font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-600 mb-0.5">Test Name *</label>
                  <input
                    required
                    value={editingTest.name}
                    onChange={e => setEditingTest(t => ({ ...t, name: e.target.value }))}
                    placeholder="e.g. Complete Blood Count"
                    className="w-full border border-slate-300 rounded px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Department</label>
                  <input
                    value={editingTest.department}
                    onChange={e => setEditingTest(t => ({ ...t, department: e.target.value }))}
                    className="w-full border border-slate-300 rounded px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Sample Type</label>
                  <input
                    value={editingTest.sample_type}
                    onChange={e => setEditingTest(t => ({ ...t, sample_type: e.target.value }))}
                    className="w-full border border-slate-300 rounded px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Rate (₹) *</label>
                  <input
                    type="number"
                    required
                    value={editingTest.price}
                    onChange={e => setEditingTest(t => ({ ...t, price: e.target.value }))}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">TAT</label>
                  <input
                    value={editingTest.tat}
                    onChange={e => setEditingTest(t => ({ ...t, tat: e.target.value }))}
                    className="w-full border border-slate-300 rounded px-2 py-1.5"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editingTest.is_outsource_default)}
                      onChange={e => setEditingTest(t => ({ ...t, is_outsource_default: e.target.checked ? 1 : 0 }))}
                    />
                    Default Outsource
                  </label>
                </div>
                {Boolean(editingTest.is_outsource_default) && (
                  <>
                    <div className="col-span-2">
                      <label className="block font-semibold text-slate-600 mb-0.5">Outsource Reference Lab</label>
                      <select
                        value={editingTest.default_outsource_lab_id || ''}
                        onChange={e => setEditingTest(t => ({ ...t, default_outsource_lab_id: e.target.value ? Number(e.target.value) : null }))}
                        className="w-full border border-slate-300 rounded px-2 py-1.5"
                      >
                        <option value="">-- Select Outsource Lab --</option>
                        {outsourceLabs.map(ol => (
                          <option key={ol.id} value={ol.id}>{ol.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-0.5">Outsource Cost (₹)</label>
                      <input
                        type="number"
                        value={editingTest.outsource_cost}
                        onChange={e => setEditingTest(t => ({ ...t, outsource_cost: e.target.value }))}
                        className="w-full border border-slate-300 rounded px-2 py-1.5"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Parameters Table */}
              <div className="border-t border-slate-200 pt-2">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-700">Test Parameters ({editingTest.parameters.length})</span>
                  <button
                    type="button"
                    onClick={() => setEditingTest(t => ({
                      ...t,
                      parameters: [...t.parameters, { section_name: '', name: '', unit: '', input_type: 'number', options: '', male_min: '', male_max: '', female_min: '', female_max: '', child_min: '', child_max: '', normal_text: '', method: '' }]
                    }))}
                    className="px-2.5 py-1 bg-slate-800 text-white rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Parameter
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-600">
                        <th className="p-1.5 text-left">Section</th>
                        <th className="p-1.5 text-left">Param Name</th>
                        <th className="p-1.5 text-left">Unit</th>
                        <th className="p-1.5 text-left">Type</th>
                        <th className="p-1.5 text-left">Male Min-Max</th>
                        <th className="p-1.5 text-left">Female Min-Max</th>
                        <th className="p-1.5 text-left">Options / Normal Text</th>
                        <th className="p-1.5 text-left">Method</th>
                        <th className="p-1.5"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {editingTest.parameters.map((p, idx) => (
                        <tr key={idx}>
                          <td className="p-1">
                            <input
                              value={p.section_name || ''}
                              onChange={e => setEditingTest(t => ({
                                ...t,
                                parameters: t.parameters.map((x, i) => i === idx ? { ...x, section_name: e.target.value } : x)
                              }))}
                              placeholder="Section"
                              className="w-28 border border-slate-300 rounded px-1.5 py-1"
                            />
                          </td>
                          <td className="p-1">
                            <input
                              required
                              value={p.name}
                              onChange={e => setEditingTest(t => ({
                                ...t,
                                parameters: t.parameters.map((x, i) => i === idx ? { ...x, name: e.target.value } : x)
                              }))}
                              placeholder="Parameter"
                              className="w-36 border border-slate-300 rounded px-1.5 py-1"
                            />
                          </td>
                          <td className="p-1">
                            <input
                              value={p.unit}
                              onChange={e => setEditingTest(t => ({
                                ...t,
                                parameters: t.parameters.map((x, i) => i === idx ? { ...x, unit: e.target.value } : x)
                              }))}
                              placeholder="mg/dL"
                              className="w-20 border border-slate-300 rounded px-1.5 py-1"
                            />
                          </td>
                          <td className="p-1">
                            <select
                              value={p.input_type}
                              onChange={e => setEditingTest(t => ({
                                ...t,
                                parameters: t.parameters.map((x, i) => i === idx ? { ...x, input_type: e.target.value } : x)
                              }))}
                              className="border border-slate-300 rounded px-1 py-1"
                            >
                              <option value="number">Number</option>
                              <option value="text">Text</option>
                              <option value="select">Dropdown</option>
                            </select>
                          </td>
                          <td className="p-1">
                            <div className="flex gap-1">
                              <input
                                type="number" step="any" placeholder="Min"
                                value={p.male_min ?? ''}
                                onChange={e => setEditingTest(t => ({
                                  ...t,
                                  parameters: t.parameters.map((x, i) => i === idx ? { ...x, male_min: e.target.value } : x)
                                }))}
                                className="w-14 border border-slate-300 rounded px-1 py-1"
                              />
                              <input
                                type="number" step="any" placeholder="Max"
                                value={p.male_max ?? ''}
                                onChange={e => setEditingTest(t => ({
                                  ...t,
                                  parameters: t.parameters.map((x, i) => i === idx ? { ...x, male_max: e.target.value } : x)
                                }))}
                                className="w-14 border border-slate-300 rounded px-1 py-1"
                              />
                            </div>
                          </td>
                          <td className="p-1">
                            <div className="flex gap-1">
                              <input
                                type="number" step="any" placeholder="Min"
                                value={p.female_min ?? ''}
                                onChange={e => setEditingTest(t => ({
                                  ...t,
                                  parameters: t.parameters.map((x, i) => i === idx ? { ...x, female_min: e.target.value } : x)
                                }))}
                                className="w-14 border border-slate-300 rounded px-1 py-1"
                              />
                              <input
                                type="number" step="any" placeholder="Max"
                                value={p.female_max ?? ''}
                                onChange={e => setEditingTest(t => ({
                                  ...t,
                                  parameters: t.parameters.map((x, i) => i === idx ? { ...x, female_max: e.target.value } : x)
                                }))}
                                className="w-14 border border-slate-300 rounded px-1 py-1"
                              />
                            </div>
                          </td>
                          <td className="p-1">
                            <input
                              value={p.input_type === 'select' ? p.options : p.normal_text}
                              onChange={e => setEditingTest(t => ({
                                ...t,
                                parameters: t.parameters.map((x, i) => i === idx ? {
                                  ...x,
                                  [p.input_type === 'select' ? 'options' : 'normal_text']: e.target.value
                                } : x)
                              }))}
                              placeholder={p.input_type === 'select' ? 'Pos,Neg' : 'Normal text'}
                              className="w-28 border border-slate-300 rounded px-1.5 py-1"
                            />
                          </td>
                          <td className="p-1">
                            <input
                              value={p.method}
                              onChange={e => setEditingTest(t => ({
                                ...t,
                                parameters: t.parameters.map((x, i) => i === idx ? { ...x, method: e.target.value } : x)
                              }))}
                              placeholder="Method"
                              className="w-24 border border-slate-300 rounded px-1.5 py-1"
                            />
                          </td>
                          <td className="p-1">
                            <button
                              type="button"
                              onClick={() => setEditingTest(t => ({
                                ...t,
                                parameters: t.parameters.filter((_, i) => i !== idx)
                              }))}
                              className="text-rose-500 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingTest(null)} className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                  <Save className="w-3.5 h-3.5" /> Save Test Master
                </button>
              </div>
            </form></MasterDialog>
          )}

          {/* Tests Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600 text-[11px] uppercase border-b border-slate-200">
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-3">Test / Profile Name</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">Sample</th>
                    <th className="py-2.5 px-3">Params / Linked</th>
                  <th className="py-2.5 px-3">Outsource</th>
                  <th className="py-2.5 px-3 text-right">Rate</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTests.map(t => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-mono font-bold text-sky-800">{t.code}</td>
                    <td className="py-2 px-3 font-semibold text-slate-900">{t.name}</td>
                    <td className="py-2 px-3 text-slate-600">{t.department}</td>
                    <td className="py-2 px-3 text-slate-600">{t.sample_type}</td>
                    <td className="py-2 px-3">
                      {t.linked_count > 0 ? (
                        <div>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] font-bold">
                            <Link2 className="w-3 h-3" />
                            Profile: {t.linked_count} Linked
                          </span>
                          <div className="text-[10px] text-slate-500 truncate max-w-[190px] mt-0.5">
                            {(t.linked_tests || []).map(x => x.code).join(', ')}
                          </div>
                        </div>
                      ) : (
                        needsSetup(t) ? <span className="text-amber-800 bg-amber-50 px-2 py-1 rounded text-[11px]">Setup needed</span> : <span>{t.parameters.length}</span>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      {t.is_outsource_default ? (
                        <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 rounded text-[11px]">
                          {t.outsource_lab_name || 'Yes'} ({formatCurrency(t.outsource_cost)})
                        </span>
                      ) : (
                        <span className="text-slate-400">In-House</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right font-bold">{formatCurrency(t.price)}</td>
                    <td className="py-2 px-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openLinkModal(t)}
                          className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          title="Link available tests to include in this profile"
                        >
                          <Link2 className="w-3 h-3" />
                          Link Tests
                        </button>
                        <button
                          onClick={() => setEditingTest(JSON.parse(JSON.stringify(t)))}
                          className="p-1 text-indigo-600 hover:bg-indigo-50 rounded cursor-pointer"
                          title="Edit test details & parameters"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteTest(t.id)}
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                          title="Delete test"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Link Tests to Profile Modal */}
          {linkingProfile && (() => {
            const pTest = linkingProfile.test;
            const depts = ['ALL', ...Array.from(new Set(testsMaster.map(x => x.department).filter(Boolean)))];
            const q = linkingProfile.search.trim().toLowerCase();
            const avail = testsMaster.filter(c => {
              if (c.id === pTest.id) return false;
              if (linkingProfile.dept !== 'ALL' && c.department !== linkingProfile.dept) return false;
              if (!q) return true;
              return c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
            });
            const selectedObjs = linkingProfile.childIds
              .map(cid => testsMaster.find(x => x.id === cid))
              .filter(Boolean);
            const totalLinkedParams = selectedObjs.reduce((s, o) => s + (o.parameters?.length || 0), 0);

            return (
              <MasterDialog label="Link tests" close={()=>!linkingProfile.saving&&setLinkingProfile(null)}>
                <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-h-[88vh] flex flex-col overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2">
                      <Link2 className="w-4 h-4 text-sky-400" />
                      <span className="text-sm font-bold">
                        Link Tests to Profile — {pTest.name} ({pTest.code})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLinkingProfile(null)}
                      className="p-1 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-3 bg-slate-50 border-b border-slate-200 text-xs text-slate-700 shrink-0 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Choose which available tests to include inside <strong>{pTest.name}</strong>. When a patient registers with this profile, all linked tests and their parameters automatically appear in Report Entry &amp; PDF Printing.
                    </span>
                    <span className="px-2.5 py-1 rounded bg-indigo-100 text-indigo-900 font-bold">
                      {selectedObjs.length} Linked Tests • {totalLinkedParams} Total Parameters
                    </span>
                  </div>

                  <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
                    {/* Left: Available Tests Picker */}
                    <div className="lg:col-span-7 flex flex-col min-h-0 p-3 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="relative flex-1 min-w-[180px]">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                          <input
                            type="text"
                            value={linkingProfile.search}
                            onChange={e => setLinkingProfile(prev => prev ? { ...prev, search: e.target.value } : prev)}
                            placeholder="Search available test (CBC, FBS, HBA1C, LFT, KFT, URINE...)"
                            className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                          />
                        </div>
                        <select
                          value={linkingProfile.dept}
                          onChange={e => setLinkingProfile(prev => prev ? { ...prev, dept: e.target.value } : prev)}
                          className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                        >
                          {depts.map(d => <option key={d} value={d}>{d === 'ALL' ? 'All Departments' : d}</option>)}
                        </select>
                      </div>

                      <div className="flex-1 min-h-0 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                        {avail.map(c => {
                          const checked = linkingProfile.childIds.includes(c.id);
                          return (
                            <label
                              key={c.id}
                              className={`flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-slate-50 ${
                                checked ? 'bg-indigo-50/70' : 'bg-white'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleLinkedChild(c.id)}
                                  className="w-4 h-4 accent-indigo-600 cursor-pointer shrink-0"
                                />
                                <span className="font-mono font-bold text-sky-800 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] shrink-0">
                                  {c.code}
                                </span>
                                <span className="font-semibold text-slate-900 truncate">{c.name}</span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 text-[11px] text-slate-500">
                                <span>{c.department}</span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 font-semibold text-slate-700">
                                  {(c.parameters || []).length} params
                                </span>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Right: Included Tests & Order */}
                    <div className="lg:col-span-5 flex flex-col min-h-0 p-3 bg-slate-50/60 space-y-2">
                      <div className="flex items-center justify-between shrink-0">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                          Included Tests ({selectedObjs.length})
                        </span>
                        {selectedObjs.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setLinkingProfile(prev => prev ? { ...prev, childIds: [] } : prev)}
                            className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                          >
                            Clear All
                          </button>
                        )}
                      </div>

                      <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
                        {selectedObjs.length === 0 ? (
                          <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-300 rounded-lg bg-white">
                            No tests linked yet. Tick checkboxes on the left to add tests to this profile.
                          </div>
                        ) : (
                          selectedObjs.map((obj, idx) => (
                            <div
                              key={obj.id}
                              className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs shadow-2xs"
                            >
                              <div className="min-w-0 flex items-center gap-2">
                                <span className="text-[10px] font-bold text-slate-400 w-4">{idx + 1}.</span>
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 truncate">{obj.name}</div>
                                  <div className="text-[10px] text-slate-500 font-mono">
                                    {obj.code} • {(obj.parameters || []).length} params
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => moveLinkedChild(idx, -1)}
                                  className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                                  title="Move up"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === selectedObjs.length - 1}
                                  onClick={() => moveLinkedChild(idx, 1)}
                                  className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                                  title="Move down"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleLinkedChild(obj.id)}
                                  className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                                  title="Remove from profile"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-2.5 bg-white border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setLinkingProfile(null)}
                      className="px-3.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={linkingProfile.saving}
                      onClick={saveLinkedTests}
                      className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {linkingProfile.saving ? 'Saving...' : 'Save Linked Tests'}
                    </button>
                  </div>
                </div>
              </MasterDialog>
            );
          })()}
        </div>
      )}

      {/* 2. DOCTOR MASTER */}
      {section === 'doctor-master' && (
        <div className="space-y-3">
          <div className="flex gap-3"><input className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm flex-1" placeholder="Search doctor, clinic, speciality or mobile" value={doctorSearch} onChange={e=>setDoctorSearch(e.target.value)}/>
          <button className="bg-teal-700 text-white px-4 py-2 rounded-lg text-sm" onClick={()=>{setDocForm({name:'',qualification:'',specialization:'',clinic_hospital:'',phone:'',email:'',commission_pct:0});setDoctorOpen(true)}}>+ Add doctor</button></div>
          {doctorOpen&&<MasterDialog label="Doctor editor" small close={()=>setDoctorOpen(false)}>
          <form onSubmit={e=>saveDoctor(e).catch(err=>alert(err.message))} className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 space-y-2.5 shadow-2xs h-fit">
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
              {docForm.id ? 'Edit Referring Doctor' : 'Add Referring Doctor'}
            </h3>
            <div className="space-y-2 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-0.5">Doctor Name *</label>
                <input
                  required value={docForm.name}
                  onChange={e => setDocForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="Dr. Full Name"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Qualification</label>
                  <input
                    value={docForm.qualification}
                    onChange={e => setDocForm(f => ({ ...f, qualification: e.target.value }))}
                    placeholder="MD / MS / MBBS"
                    className="w-full border border-slate-300 rounded px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Specialization</label>
                  <input
                    value={docForm.specialization}
                    onChange={e => setDocForm(f => ({ ...f, specialization: e.target.value }))}
                    placeholder="Physician"
                    className="w-full border border-slate-300 rounded px-2 py-1.5"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-0.5">Clinic / Hospital</label>
                <input
                  value={docForm.clinic_hospital}
                  onChange={e => setDocForm(f => ({ ...f, clinic_hospital: e.target.value }))}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Mobile</label>
                  <input
                    value={docForm.phone}
                    onChange={e => setDocForm(f => ({ ...f, phone: e.target.value }))}
                    className="w-full border border-slate-300 rounded px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Referral Comm %</label>
                  <input
                    type="number" step="0.5" min="0" max="100"
                    value={docForm.commission_pct}
                    onChange={e => setDocForm(f => ({ ...f, commission_pct: e.target.value }))}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 font-bold"
                  />
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <button type="submit" className="flex-1 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg font-semibold cursor-pointer">
                  {docForm.id ? 'Update Doctor' : 'Save Doctor'}
                </button>
                <button type="button" onClick={()=>setDoctorOpen(false)} className="px-3 py-2 border rounded-lg">Cancel</button>
              </div>
            </div>
          </form></MasterDialog>}

          <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 shadow-2xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600 text-[11px] uppercase border-b border-slate-200">
                  <th className="py-2.5 px-3">Doctor Name</th>
                  <th className="py-2.5 px-3">Qual / Spec</th>
                  <th className="py-2.5 px-3">Clinic / Hospital</th>
                  <th className="py-2.5 px-3">Phone</th>
                  <th className="py-2.5 px-3 text-right">Ref %</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {doctorsMaster.filter(d=>Object.values(d).join(" ").toLowerCase().includes(doctorSearch.trim().toLowerCase())).map(d => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-bold text-slate-900">{d.name}</td>
                    <td className="py-2 px-3 text-slate-600">{d.qualification} {d.specialization ? `• ${d.specialization}` : ''}</td>
                    <td className="py-2 px-3 text-slate-600">{d.clinic_hospital || '-'}</td>
                    <td className="py-2 px-3 text-slate-600">{d.phone || '-'}</td>
                    <td className="py-2 px-3 text-right font-bold text-emerald-700">{d.commission_pct}%</td>
                    <td className="py-2 px-3 text-right">
                      <div className="inline-flex gap-1">
                        <button aria-label="Edit doctor" onClick={() => {setDocForm(d);setDoctorOpen(true)}} className="p-1 text-indigo-600 hover:bg-indigo-50 rounded cursor-pointer">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => deleteDoctor(d.id)} className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. OUTSOURCE LAB MASTER */}
      {section === 'outsource-master' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <form onSubmit={saveOutsourceLab} className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 space-y-2.5 shadow-2xs h-fit">
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
              {osForm.id ? 'Edit Outsource Lab' : 'Add Outsource / Reference Lab'}
            </h3>
            <div className="space-y-2 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-0.5">Reference Lab Name *</label>
                <input
                  required value={osForm.name}
                  onChange={e => setOsForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Contact Person</label>
                  <input
                    value={osForm.contact_person}
                    onChange={e => setOsForm(f => ({ ...f, contact_person: e.target.value }))}
                    className="w-full border border-slate-300 rounded px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Phone</label>
                  <input
                    value={osForm.phone}
                    onChange={e => setOsForm(f => ({ ...f, phone: e.target.value }))}
                    className="w-full border border-slate-300 rounded px-2 py-1.5"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-0.5">Address</label>
                <input
                  value={osForm.address}
                  onChange={e => setOsForm(f => ({ ...f, address: e.target.value }))}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-0.5">Default Turnaround Time (TAT)</label>
                <input
                  value={osForm.default_tat}
                  onChange={e => setOsForm(f => ({ ...f, default_tat: e.target.value }))}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-0.5">Notes / Courier Schedule</label>
                <input
                  value={osForm.notes}
                  onChange={e => setOsForm(f => ({ ...f, notes: e.target.value }))}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button type="submit" className="flex-1 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg font-semibold cursor-pointer">
                  {osForm.id ? 'Update Lab' : 'Save Outsource Lab'}
                </button>
                {osForm.id && (
                  <button
                    type="button"
                    onClick={() => setOsForm({ id: null, name: '', contact_person: '', phone: '', email: '', address: '', default_tat: '24 Hours', notes: '' })}
                    className="px-3 py-2 border border-slate-300 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </form>

          <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 shadow-2xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600 text-[11px] uppercase border-b border-slate-200">
                  <th className="py-2.5 px-3">Outsource Lab Name</th>
                  <th className="py-2.5 px-3">Contact &amp; Phone</th>
                  <th className="py-2.5 px-3">Address</th>
                  <th className="py-2.5 px-3">TAT</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {outsourceLabs.map(o => (
                  <tr key={o.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-bold text-slate-900">
                      {o.name}
                      {o.notes && <div className="text-[11px] font-normal text-slate-500">{o.notes}</div>}
                    </td>
                    <td className="py-2 px-3 text-slate-600">
                      <div>{o.contact_person || '-'}</div>
                      <div className="text-[11px]">{o.phone}</div>
                    </td>
                    <td className="py-2 px-3 text-slate-600">{o.address || '-'}</td>
                    <td className="py-2 px-3 text-slate-600">{o.default_tat}</td>
                    <td className="py-2 px-3 text-right">
                      <button onClick={() => setOsForm(o)} className="p-1 text-indigo-600 hover:bg-indigo-50 rounded cursor-pointer">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. OUTSOURCE SAMPLE TRACKER */}
      {section === 'outsource-track' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-x-auto">
          <div className="p-3 border-b border-slate-200 bg-slate-50">
            <h2 className="text-sm font-bold text-slate-900">Outsourced Sample Dispatch &amp; Cost Tracking</h2>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-600 text-[11px] uppercase border-b border-slate-200">
                <th className="py-2.5 px-3">Lab No / Barcode</th>
                <th className="py-2.5 px-3">Patient</th>
                <th className="py-2.5 px-3">Test</th>
                <th className="py-2.5 px-3">Outsource Lab</th>
                <th className="py-2.5 px-3 text-right">Patient Rate</th>
                <th className="py-2.5 px-3 text-right">Lab Cost</th>
                <th className="py-2.5 px-3">Dispatch Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {outsourceWorklist.map(item => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="py-2 px-3">
                    <div className="font-bold text-sky-800">{item.lab_no}</div>
                    <div className="text-[11px] font-mono text-slate-500">{item.barcode}</div>
                  </td>
                  <td className="py-2 px-3 font-medium">{item.patient_name} ({item.age}/{item.gender[0]})</td>
                  <td className="py-2 px-3 font-semibold">{item.test_name}</td>
                  <td className="py-2 px-3 text-indigo-700 font-medium">{item.outsource_lab_name || 'Unassigned'}</td>
                  <td className="py-2 px-3 text-right">{formatCurrency(item.price)}</td>
                  <td className="py-2 px-3 text-right font-bold text-rose-700">{formatCurrency(item.outsource_cost)}</td>
                  <td className="py-2 px-3">
                    <select
                      value={item.outsource_status}
                      onChange={e => updateOutsourceStatus(item, e.target.value)}
                      className="border border-slate-300 rounded px-2 py-1 text-xs bg-white font-semibold"
                    >
                      <option value="Sent">Sent to Reference Lab</option>
                      <option value="Received">Result Received</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 4B. USER MASTER (STAFF CREDENTIALS & ROLE PERMISSIONS) */}
      {section === 'user-master' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <form onSubmit={handleUserSubmit} className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-2.5 text-xs h-fit">
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-sky-600" />
              {userForm.id ? `Edit Staff User — ${userForm.username}` : 'Add Staff Login Credentials'}
            </h3>

            {!(currentUser?.role === 'ADMIN' || currentUser?.permissions?.can_manage_users) && (
              <div className="px-2.5 py-2 rounded bg-amber-50 border border-amber-300 text-amber-800 text-[11px] font-semibold">
                Read-only view: Only Admin or authorized managers can create or modify staff logins.
              </div>
            )}
            {userErr && <div className="px-2.5 py-2 rounded bg-rose-50 border border-rose-300 text-rose-700 font-semibold">{userErr}</div>}
            {userMsg && <div className="px-2.5 py-2 rounded bg-emerald-50 border border-emerald-300 text-emerald-800 font-semibold">{userMsg}</div>}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-600 mb-0.5">Username *</label>
                <input
                  required
                  disabled={Boolean(userForm.id)}
                  data-testid="usermaster-username-input"
                  value={userForm.username}
                  onChange={e => setUserForm(f => ({ ...f, username: e.target.value.toUpperCase() }))}
                  placeholder="e.g. TECH1"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-bold uppercase disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-0.5">Role *</label>
                <select
                  data-testid="usermaster-role-select"
                  value={userForm.role}
                  onChange={e => {
                    const nextRole = e.target.value;
                    setUserForm(f => ({
                      ...f,
                      role: nextRole,
                      permissions: { ...(ROLE_DEFAULTS[nextRole] || ROLE_DEFAULTS.TECHNICIAN) }
                    }));
                  }}
                  className="w-full border border-slate-300 rounded px-2 py-1.5 font-semibold"
                >
                  <option value="ADMIN">ADMIN</option>
                  <option value="TECHNICIAN">TECHNICIAN</option>
                  <option value="RECEPTION">RECEPTION</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-0.5">Staff Full Name *</label>
              <input
                required
                data-testid="usermaster-fullname-input"
                value={userForm.full_name}
                onChange={e => setUserForm(f => ({ ...f, full_name: e.target.value }))}
                placeholder="e.g. Rahul Patel (DMLT)"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-0.5">
                {userForm.id ? 'New Password (leave blank to keep existing)' : 'Login Password *'}
              </label>
              <input
                type="password"
                required={!userForm.id}
                data-testid="usermaster-password-input"
                value={userForm.password}
                onChange={e => setUserForm(f => ({ ...f, password: e.target.value }))}
                placeholder={userForm.id ? 'Leave empty to keep unchanged' : 'Assign password'}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5"
              />
            </div>

            <div className="pt-1 border-t border-slate-100 space-y-1.5">
              <div className="font-bold text-slate-700 text-[11px] uppercase tracking-wide flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-sky-600" />
                Access Permissions
              </div>
              {[
                { key: 'can_control_center', label: 'Access Control Center (Password still required)' },
                { key: 'can_verify_reports', label: 'Verify & Sign Lab Reports' },
                { key: 'can_edit_billing', label: 'Edit Billing Rates & Discounts' },
                { key: 'can_delete_records', label: 'Wipe Report / Delete Patient Entry' },
                { key: 'can_edit_masters', label: 'Edit Test, Doctor & Outsource Masters' },
                { key: 'can_view_accounts', label: 'View Accounts & Collection Ledgers' },
                { key: 'can_manage_users', label: 'Manage Staff Credentials (Admin)' }
              ].map(p => (
                <label key={p.key} className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid={`usermaster-perm-${p.key}`}
                    checked={Boolean(userForm.permissions?.[p.key])}
                    onChange={e => setUserForm(f => ({
                      ...f,
                      permissions: { ...f.permissions, [p.key]: e.target.checked }
                    }))}
                    className="rounded accent-sky-600"
                  />
                  <span>{p.label}</span>
                </label>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(userForm.is_active)}
                onChange={e => setUserForm(f => ({ ...f, is_active: e.target.checked }))}
                className="rounded accent-emerald-600"
              />
              <span>Account Active (Allowed to Sign In)</span>
            </label>

            <div className="flex gap-2 pt-1">
              {userForm.id && (
                <button
                  type="button"
                  onClick={() => setUserForm({
                    id: null, username: '', full_name: '', role: 'TECHNICIAN', password: '', is_active: true,
                    permissions: { ...ROLE_DEFAULTS.TECHNICIAN }
                  })}
                  className="px-3 py-1.5 border border-slate-300 rounded font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={!(currentUser?.role === 'ADMIN' || currentUser?.permissions?.can_manage_users)}
                data-testid="usermaster-save-btn"
                className="flex-1 py-2 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white rounded-lg font-bold cursor-pointer"
              >
                {userForm.id ? 'Update Staff User' : 'Add Staff Account'}
              </button>
            </div>
          </form>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden h-fit">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">Staff Login Accounts ({staffUsers.length})</span>
              <span className="text-[11px] text-slate-500">Passwords stored securely with salted scrypt hash</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 text-[11px] uppercase border-b border-slate-200">
                    <th className="py-2 px-3">Username &amp; Name</th>
                    <th className="py-2 px-3">Role</th>
                    <th className="py-2 px-3">Granted Access</th>
                    <th className="py-2 px-3">Last Sign-In</th>
                    <th className="py-2 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staffUsers.map(u => {
                    const permBadges = [
                      u.permissions?.can_control_center && 'Control Center',
                      u.permissions?.can_verify_reports && 'Verify',
                      u.permissions?.can_edit_billing && 'Billing',
                      u.permissions?.can_delete_records && 'Delete',
                      u.permissions?.can_edit_masters && 'Masters',
                      u.permissions?.can_view_accounts && 'Accounts'
                    ].filter(Boolean);
                    return (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3">
                          <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <span>{u.username}</span>
                            {!u.is_active && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px]">DISABLED</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">{u.full_name}</div>
                        </td>
                        <td className="py-2 px-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            u.role === 'ADMIN'
                              ? 'bg-sky-100 text-sky-800'
                              : u.role === 'TECHNICIAN'
                                ? 'bg-teal-100 text-teal-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}>
                            {u.role}
                          </span>
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex flex-wrap gap-1">
                            {permBadges.map(b => (
                              <span key={b} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] border border-slate-200">
                                {b}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-[11px] text-slate-500 font-mono">
                          {u.last_login_at || 'Never'}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setUserForm({
                              id: u.id,
                              username: u.username,
                              full_name: u.full_name,
                              role: u.role,
                              password: '',
                              is_active: u.is_active,
                              permissions: { ...(ROLE_DEFAULTS[u.role] || {}), ...(u.permissions || {}) }
                            })}
                            className="p-1 text-sky-600 hover:bg-sky-50 rounded cursor-pointer mr-1"
                            title="Edit Staff Account & Permissions"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u)}
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                            title="Remove Staff User"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5. LAB & LETTERHEAD SETTINGS */}
      {section === 'settings' && settingsForm && (
        <form onSubmit={saveSettings} className="bg-white rounded-xl border border-slate-200 p-4 space-y-4 shadow-2xs max-w-4xl">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">Lab Profile, Automatic Letterhead &amp; Plain PDF Margin Setup</h2>
              <p className="text-xs text-slate-500">Controls both your Automatic Letterhead Report PDFs and Plain Pre-Printed Paper Margins</p>
            </div>
            {settingsSaved && (
              <span className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-lg text-xs font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Settings Saved!
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-0.5">Laboratory Name</label>
              <input
                value={settingsForm.lab_name}
                onChange={e => setSettingsForm(s => ({ ...s, lab_name: e.target.value }))}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-bold"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-0.5">Tagline / Certification</label>
              <input
                value={settingsForm.tagline}
                onChange={e => setSettingsForm(s => ({ ...s, tagline: e.target.value }))}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-0.5">Full Address</label>
              <input
                value={settingsForm.address}
                onChange={e => setSettingsForm(s => ({ ...s, address: e.target.value }))}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-0.5">Phone Numbers</label>
              <input
                value={settingsForm.phone}
                onChange={e => setSettingsForm(s => ({ ...s, phone: e.target.value }))}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-0.5">Email &amp; Reg No</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={settingsForm.email}
                  onChange={e => setSettingsForm(s => ({ ...s, email: e.target.value }))}
                  placeholder="Email"
                  className="border border-slate-300 rounded px-2 py-1.5"
                />
                <input
                  value={settingsForm.reg_no}
                  onChange={e => setSettingsForm(s => ({ ...s, reg_no: e.target.value }))}
                  placeholder="Reg No"
                  className="border border-slate-300 rounded px-2 py-1.5"
                />
              </div>
            </div>

            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-0.5">Bottom-Right Signatory Name</label>
                <input
                  value={settingsForm.pathologist_name}
                  onChange={e => setSettingsForm(s => ({ ...s, pathologist_name: e.target.value }))}
                  placeholder="e.g. Mr. Ankit D. Tank"
                  className="w-full border border-slate-300 rounded px-2 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-0.5">Qualification (below Name)</label>
                <input
                  value={settingsForm.pathologist_qual}
                  onChange={e => setSettingsForm(s => ({ ...s, pathologist_qual: e.target.value }))}
                  placeholder="e.g. M.Sc. Micro (D.M.L.T.)"
                  className="w-full border border-slate-300 rounded px-2 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-0.5">Designation (below Qualification)</label>
                <input
                  list="designation-options"
                  value={settingsForm.signatory_designation ?? ''}
                  onChange={e => setSettingsForm(s => ({ ...s, signatory_designation: e.target.value }))}
                  placeholder="e.g. Medical Laboratory Technologist"
                  className="w-full border border-slate-300 rounded px-2 py-1.5"
                />
                <datalist id="designation-options">
                  <option value="Medical Laboratory Technologist" />
                  <option value="Consultant Pathologist" />
                  <option value="Chief Microbiologist" />
                  <option value="Lab Director" />
                </datalist>
              </div>
              <div className="sm:col-span-3 flex flex-wrap items-center gap-3 p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                <div className="h-12 min-w-[110px] px-2 rounded border border-dashed border-slate-300 bg-white flex items-center justify-center">
                  {settingsForm.signatory_signature_data ? (
                    <img src={settingsForm.signatory_signature_data} alt="Signatory Signature" className="max-h-10 max-w-[130px] object-contain" />
                  ) : (
                    <span className="text-[10px] text-slate-400">No signature</span>
                  )}
                </div>
                <div className="flex-1 min-w-[200px]">
                  <div className="text-xs font-bold text-slate-800">Authorized Signature (Auto Removes Paper Background)</div>
                  <div className="text-[11px] text-slate-500">Printed cleanly above signatory name in With-Letterhead PDFs</div>
                </div>
                <label className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold cursor-pointer">
                  Upload Sign PNG/JPG
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const cleaned = await processSignatureImageToTransparentPng(file);
                        setSettingsForm(s => ({ ...s, signatory_signature_data: cleaned }));
                      } catch (err) {
                        alert(`Could not process signature image: ${err.message}`);
                      }
                    }}
                  />
                </label>
                {settingsForm.signatory_signature_data && (
                  <button
                    type="button"
                    onClick={() => setSettingsForm(s => ({ ...s, signatory_signature_data: '' }))}
                    className="px-2.5 py-1.5 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Clear Sign
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-sky-50 border border-sky-200 rounded-lg p-2.5">
              <div>
                <label className="block font-semibold text-sky-900 mb-0.5">Letterhead Primary Color</label>
                <input
                  type="color"
                  value={settingsForm.letterhead_color || '#0f4c81'}
                  onChange={e => setSettingsForm(s => ({ ...s, letterhead_color: e.target.value }))}
                  className="w-full h-8 border border-slate-300 rounded cursor-pointer"
                />
              </div>
              <div>
                <label className="block font-semibold text-sky-900 mb-0.5">Letterhead Accent Color</label>
                <input
                  type="color"
                  value={settingsForm.accent_color || '#0d9488'}
                  onChange={e => setSettingsForm(s => ({ ...s, accent_color: e.target.value }))}
                  className="w-full h-8 border border-slate-300 rounded cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
              <div>
                <label className="block font-semibold text-amber-900 mb-0.5">Plain PDF Top Margin (mm)</label>
                <input
                  type="number"
                  value={settingsForm.plain_top_margin_mm}
                  onChange={e => setSettingsForm(s => ({ ...s, plain_top_margin_mm: e.target.value }))}
                  className="w-full border border-amber-300 rounded px-2 py-1.5 bg-white font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold text-amber-900 mb-0.5">Plain PDF Bottom Margin (mm)</label>
                <input
                  type="number"
                  value={settingsForm.plain_bottom_margin_mm}
                  onChange={e => setSettingsForm(s => ({ ...s, plain_bottom_margin_mm: e.target.value }))}
                  className="w-full border border-amber-300 rounded px-2 py-1.5 bg-white font-bold"
                />
              </div>
            </div>

            <div className="sm:col-span-2 bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.include_conditions_page !== 0}
                    onChange={e => setSettingsForm(s => ({ ...s, include_conditions_page: e.target.checked ? 1 : 0 }))}
                  />
                  Include Page 2: &quot;CONDITIONS OF REPORTING&quot; in Letterhead Report PDF
                </label>

                {settingsForm.custom_letterhead_data && (
                  <button
                    type="button"
                    onClick={() => setSettingsForm(s => ({ ...s, custom_letterhead_data: '', custom_letterhead_page2_data: '' }))}
                    className="px-2.5 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded text-[11px] font-semibold cursor-pointer"
                  >
                    Clear Uploaded Letterhead
                  </button>
                )}
              </div>

              <div className="border-t border-slate-200 pt-2 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-800">Upload Exact Letterhead (PDF or JPG/PNG)</div>
                  <div className="text-[11px] text-slate-500">
                    Upload your 1-page or 2-page PDF (or JPG/PNG) — PDF pages are automatically converted to exact high-res JPG so your logo &amp; Page 2 remain 100% identical.
                  </div>
                </div>
                <input
                  type="file"
                  accept=".pdf,application/pdf,image/png,image/jpeg"
                  onChange={async e => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const converted = await convertLetterheadFileToJpg(file);
                      setSettingsForm(s => ({
                        ...s,
                        custom_letterhead_data: converted.page1,
                        custom_letterhead_page2_data: converted.page2 || ''
                      }));
                    } catch (err) {
                      alert(`Could not read letterhead file: ${err.message}`);
                    }
                  }}
                  className="text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-sky-600 file:text-white hover:file:bg-sky-700 cursor-pointer"
                />
              </div>

              {(settingsForm.custom_letterhead_data || settingsForm.custom_letterhead_page2_data) && (
                <div className="flex items-center gap-3 pt-1">
                  {settingsForm.custom_letterhead_data && (
                    <div className="text-center">
                      <img src={settingsForm.custom_letterhead_data} alt="Letterhead Page 1" className="h-24 border border-slate-300 rounded shadow-2xs bg-white" />
                      <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">Page 1 Loaded</div>
                    </div>
                  )}
                  {settingsForm.custom_letterhead_page2_data && (
                    <div className="text-center">
                      <img src={settingsForm.custom_letterhead_page2_data} alt="Letterhead Page 2" className="h-24 border border-slate-300 rounded shadow-2xs bg-white" />
                      <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">Page 2 Loaded</div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-0.5">Authorized &quot;Less By Whom&quot; Approvers (comma-separated)</label>
              <input
                value={lessByText}
                onChange={e => setLessByText(e.target.value)}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-0.5">Report Footer Note</label>
              <input
                value={settingsForm.report_footer_note}
                onChange={e => setSettingsForm(s => ({ ...s, report_footer_note: e.target.value }))}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" className="px-5 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Save className="w-4 h-4" /> Save Lab &amp; Letterhead Settings
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
