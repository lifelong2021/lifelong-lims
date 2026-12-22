import React, { useState, useEffect, useMemo } from 'react';
import { X, Save, Plus, Trash2, CheckCircle2, Settings2 } from 'lucide-react';
import { apiFetch } from '../utils/api.js';

const STANDARD_LAB_UNITS = [
  '%',
  '% of Total Hb',
  '/cmm',
  '/cu.mm',
  '/hpf',
  '/L',
  '/mL',
  '/uL',
  '10^3/uL',
  '10^6/uL',
  '10^9/L',
  '10^12/L',
  'AU/mL',
  'cc',
  'cells/cu.mm',
  'cells/uL',
  'CFU/mL',
  'copies/mL',
  'fL',
  'g/24 hrs',
  'g/dL',
  'g/L',
  'gm%',
  'gm/dL',
  'index',
  'INR',
  'IU/L',
  'IU/mL',
  'K/uL',
  'kU/L',
  'Lac/cmm',
  'mEq/24 hrs',
  'mEq/L',
  'mg/24 hrs',
  'mg/dL',
  'mg/dl',
  'mg/g',
  'mg/L',
  'mill/cmm',
  'million/cmm',
  'min',
  'Minutes',
  'mIU/L',
  'mIU/mL',
  'ml',
  'mL',
  'mL/min',
  'mL/min/1.73m²',
  'mm/1st hr',
  'mm/hr',
  'mmHg',
  'mmol/24 hrs',
  'mmol/L',
  'mOsm/kg',
  'ng/dL',
  'ng/mL',
  'nmol/L',
  'pg',
  'pg/mL',
  'pH',
  'pmol/L',
  'ratio',
  'RU/mL',
  'sec',
  'Seconds',
  'Titre',
  'U/g Hb',
  'U/L',
  'U/mL',
  'ug/24 hrs',
  'ug/dL',
  'ug/L',
  'ug/mL',
  'uIU/mL',
  'umol/L',
  'µg/dL',
  'µg/mL',
  'µIU/mL',
  'µmol/L'
];

const EMPTY_NEONATES = [
  { max_days: 0, min: '', max: '', text: '' },
  { max_days: 0, min: '', max: '', text: '' },
  { max_days: 0, min: '', max: '', text: '' },
  { max_days: 0, min: '', max: '', text: '' },
  { max_days: 0, min: '', max: '', text: '' }
];

function parseNeonates(raw) {
  try {
    const arr = typeof raw === 'string' ? JSON.parse(raw || '[]') : Array.isArray(raw) ? raw : [];
    return EMPTY_NEONATES.map((def, i) => ({
      max_days: arr[i]?.max_days ?? 0,
      min: arr[i]?.min ?? '',
      max: arr[i]?.max ?? '',
      text: arr[i]?.text ?? ''
    }));
  } catch {
    return EMPTY_NEONATES.map(x => ({ ...x }));
  }
}

export default function ParameterSettingsModal({
  testId = null,
  testName = '',
  initialParameterId = null,
  registrationId = null,
  onSaved,
  onClose
}) {
  const [tab, setTab] = useState('details'); // 'details' | 'list' | 'normals' | 'notes'
  const [scopeAll, setScopeAll] = useState(!testId);
  const [paramsList, setParamsList] = useState([]);
  const [incomplete,setIncomplete]=useState(false);
  const [library,setLibrary]=useState([]);
  const [filterText, setFilterText] = useState('');
  const [selected, setSelected] = useState(null);
  const [neonateRows, setNeonateRows] = useState(EMPTY_NEONATES);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const original = paramsList.find(p=>p.id===selected?.id);
  const dirty = !!original && (JSON.stringify(selected)!==JSON.stringify(original) ||
    JSON.stringify(neonateRows)!==JSON.stringify(parseNeonates(original.neonate_ranges)));
  const canLeave = () => !saving && (!dirty || window.confirm('Discard unsaved parameter changes?'));
  const closeEditor = () => { if (canLeave()) onClose(); };
  const allUnitsAlpha = useMemo(() => {
    const map = new Map();
    for (const u of STANDARD_LAB_UNITS) map.set(u, u);
    for (const p of (paramsList || [])) {
      const u = String(p.unit || '').trim();
      if (u && !map.has(u)) map.set(u, u);
    }
    if (selected?.unit && !map.has(String(selected.unit).trim())) {
      const u = String(selected.unit).trim();
      if (u) map.set(u, u);
    }
    return [...map.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  }, [paramsList, selected?.unit]);

  const loadParameters = async (selectId = null) => {
    const url = !scopeAll && testId ? `/parameters?test_id=${testId}` : '/parameters';
    const rows = await apiFetch(url);
    setLibrary(scopeAll||!testId?rows:await apiFetch('/parameters'));
    setParamsList(rows);
    const targetId = selectId || selected?.id || initialParameterId;
    const found = rows.find(r => r.id === targetId) || rows[0] || null;
    if (found) {
      setSelected({ ...found });
      setNeonateRows(parseNeonates(found.neonate_ranges));
    } else {
      setSelected(null);
    }
  };

  useEffect(() => {
    loadParameters(initialParameterId);
  }, [scopeAll, testId]);

  React.useLayoutEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeEditor();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose,dirty,saving]);

  const handleSelectRow = (row) => {
    if (!canLeave()) return;
    setSavedMsg('');
    setSelected({ ...row });
    setNeonateRows(parseNeonates(row.neonate_ranges));
  };

  const handleSave = async (advance=false) => {
    if (!selected || saving) return;
    setSaving(true);
    setSavedMsg('');
    try {
      const payload = {
        ...selected,
        name: selected.name.trim(),
        options: [...new Set((selected.options || '').split(/[,\r\n]+/).map(v=>v.trim()).filter(Boolean))].join(','),
        neonate_ranges: neonateRows.filter(r=>r.max_days || r.min!=='' || r.max!=='' || r.text).sort((a,b)=>a.max_days-b.max_days),
        sync_registration_id: registrationId || null
      };
      const updated = await apiFetch(`/parameters/${selected.id}`, {
        method: 'PUT',
        body: payload
      });
      const target=advance===true && nextRow ? nextRow : updated;
      setSelected({...target});
      setNeonateRows(parseNeonates(target.neonate_ranges));
      setParamsList(prev => prev.map(p => (p.id === updated.id ? updated : p)));
      await onSaved?.(updated);
      setSavedMsg(`Updated "${updated.name}"!`);
    } catch (err) {
      alert(`Failed to update parameter: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleAddParam = async () => {
    if (!canLeave()) return;
    const targetTestId = selected?.test_id || testId;
    if (!targetTestId) return;
    const name = prompt('Enter new Parameter Name:');
    if (!name || !name.trim()) return;
    if (paramsList.some(p=>p.test_id===targetTestId && p.name.trim().toLowerCase()===name.trim().toLowerCase())) {
      alert('This parameter already exists in the selected test.');
      return;
    }
    const created = await apiFetch(`/tests/${targetTestId}/parameters`, {
      method: 'POST',
      body: {
        sort_order: 1 + Math.max(0,...paramsList.filter(p=>p.test_id===targetTestId).map(p=>p.sort_order || 0)),
        section_name: selected?.section_name || '',
        name: name.trim(),
        unit: '',
        input_type: 'number',
        print_if_blank: 0
      }
    });
    setFilterText('');
    await loadParameters(created.id);
    await onSaved?.(created);
    setSavedMsg('Added to Test Master. Use Sync Params for existing drafts.');
  };

  const handleDeleteParam = async () => {
    if (!selected) return;
    if (!confirm(`Delete parameter "${selected.name}" from ${selected.test_name}?`)) return;
    await apiFetch(`/parameters/${selected.id}`, { method: 'DELETE' });
    await loadParameters();
    if (onSaved) onSaved();
  };

  const rangeFields=['male_min','male_max','female_min','female_max','child_min','child_max','male_range_text','female_range_text','normal_text','neonate_ranges'];
  const hasRange=p=>rangeFields.some(k=>p[k]!=null&&!['','[]'].includes(String(p[k]).trim()));
  const sources=selected?library.filter(p=>p.test_id!==selected.test_id&&p.input_type===selected.input_type&&p.name.trim().toLowerCase()===selected.name.trim().toLowerCase()&&hasRange(p)&&(!selected.unit||selected.unit===p.unit)&&(!selected.method||selected.method===p.method)):[];
  function copyPanel(p){
    if(!p)return;
    if(!window.confirm('Replace draft reference intervals with '+p.test_name+' ('+p.test_code+')? Check specimen, method and age groups before saving.'))return;
    setSelected({...selected,...Object.fromEntries(rangeFields.map(k=>[k,p[k]])),unit:selected.unit||p.unit,method:selected.method||p.method});
    setNeonateRows(parseNeonates(p.neonate_ranges));setTab('normals');setSavedMsg('');
  }
  const filteredParams = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const pool=incomplete?paramsList.filter(p=>p.input_type==="number"&&(!p.unit||!hasRange(p))):paramsList;
    if (!q) return pool;
    return pool.filter(p =>
      (p.name || '').toLowerCase().includes(q) ||
      (p.section_name || '').toLowerCase().includes(q) ||
      (p.test_name || '').toLowerCase().includes(q) ||
      [p.unit,p.report_name,p.test_code,p.method].some(x=>String(x||'').toLowerCase().includes(q))
    );
  }, [paramsList, filterText,incomplete]);

  const group=filteredParams.filter(p=>p.test_id===selected?.test_id);
  const position=group.findIndex(p=>p.id===selected?.id);
  const nextRow=position>=0 && group[position+1];
  const tabItems = [
    { id: 'details', label: 'Details', color: 'text-rose-700' },
    { id: 'list', label: 'List / Options', color: 'text-blue-700' },
    { id: 'normals', label: 'Normals & Critical', color: 'text-pink-700' },
    { id: 'notes', label: 'Notes / Help', color: 'text-amber-700' }
  ];

  return (
    <div role="dialog" aria-label="Parameter settings" data-modal="true" data-submodal="true" onKeyDown={e=>{if((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='s'){e.preventDefault();handleSave();}}} className="fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-3">
      <div className="bg-slate-100 rounded-xl shadow-2xl border border-slate-400 w-full max-w-6xl h-[92vh] flex flex-col overflow-hidden text-xs">
        {/* Title Bar */}
        <div className="px-3.5 py-2 bg-gradient-to-r from-sky-900 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 font-bold text-sm">
            <Settings2 className="w-4 h-4 text-sky-300" />
            <span>F8 - Parameter Settings</span>
            {testName && !scopeAll && (
              <span className="px-2 py-0.5 bg-sky-700/70 text-sky-100 rounded text-[11px] font-semibold">
                {testName}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {saving && <span className="text-sky-100 text-xs">Saving…</span>}
            {!saving && dirty && <span className="text-amber-200 text-xs">Unsaved changes · Ctrl+S</span>}
            {!dirty && savedMsg && (
              <span className="px-2 py-0.5 bg-emerald-600 text-white rounded text-[11px] font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> {savedMsg}
              </span>
            )}
            <button onClick={closeEditor} className="p-1 text-slate-300 hover:text-white cursor-pointer" title="Close (Esc)">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {selected && <div className="flex flex-wrap items-center gap-3 px-3 py-2 bg-white text-xs border-b border-slate-200">
          <button disabled={saving||position<1} className="disabled:opacity-40 text-sky-800" onClick={()=>handleSelectRow(group[position-1])}>Previous</button>
          <span>{position<0?'Filtered out':(position+1)+' / '+group.length}</span>
          <button disabled={saving||!nextRow} className="disabled:opacity-40 text-sky-800" onClick={()=>handleSelectRow(nextRow)}>Next</button>
          <button disabled={saving||!original||!dirty} className="disabled:opacity-40" onClick={()=>handleSelectRow(original)}>Reset edits</button>
          {sources.length>0&&<select className="max-w-52 border rounded p-1" aria-label="Copy reference settings" disabled={saving} value="" onChange={e=>copyPanel(sources.find(p=>String(p.id)===e.target.value))}><option value="">Copy reference settings…</option>{sources.map(p=><option key={p.id} value={p.id}>{p.test_code} · {p.test_name} · {p.unit} {p.method}</option>)}</select>}
          <span className="flex-1 truncate text-slate-600">Print preview · {Number(selected.hide_from_print)?'Hidden':<><span style={{fontWeight:Number(selected.print_param_bold)?700:400}}>{selected.report_name||selected.name}</span> · ____ {selected.unit} · {selected.method||'—'}</>}</span>
          <button disabled={saving||!nextRow} className="disabled:opacity-40 bg-teal-700 text-white px-3 py-1 rounded" onClick={()=>handleSave(true)}>Save &amp; next</button>
        </div>}
        <div className="px-3 pt-2 bg-slate-200 border-b border-slate-300 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1">
            {tabItems.map(tb => (
              <button
                key={tb.id}
                type="button"
                onClick={() => setTab(tb.id)}
                className={`px-3 py-1.5 rounded-t-lg font-bold border border-b-0 cursor-pointer transition ${
                  tab === tb.id
                    ? `bg-white ${tb.color} border-slate-300 -mb-px pb-2`
                    : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {tb.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 pb-1">
            <label className="text-xs"><input type="checkbox" checked={incomplete} onChange={e=>setIncomplete(e.target.checked)}/> Missing range or unit</label>
            {testId && (
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={scopeAll}
                  onChange={e => canLeave() && setScopeAll(e.target.checked)}
                />
                Show All Tests&apos; Parameters
              </label>
            )}
          </div>
        </div>

        {/* Selected Parameter Editor Area */}
        <div className="p-3 bg-white border-b border-slate-300 shrink-0 overflow-y-auto max-h-[46vh]">
          {!selected ? (
            <div className="py-6 text-center text-slate-400">Select a parameter from the list below.</div>
          ) : (
            <>
              {/* TAB 1: DETAILS */}
              {tab === 'details' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <label className="col-span-2 font-semibold text-blue-900">1. Index / Order</label>
                    <input
                      type="number"
                      value={selected.sort_order ?? 0}
                      onChange={e => setSelected(s => ({ ...s, sort_order: e.target.value }))}
                      className="col-span-2 border border-slate-300 rounded px-2 py-1 font-bold bg-white"
                    />
                    <label className="col-span-2 font-semibold text-slate-700 text-right pr-1">Print Index</label>
                    <input
                      type="text"
                      value={selected.print_index || ''}
                      onChange={e => setSelected(s => ({ ...s, print_index: e.target.value }))}
                      placeholder="e.g. 1.01"
                      className="col-span-2 border border-slate-300 rounded px-2 py-1 bg-white"
                    />
                    <span className="col-span-4 text-[11px] text-slate-500 truncate">
                      Test: <strong className="text-slate-800">{selected.test_name}</strong>
                    </span>

                    <label className="col-span-2 font-semibold text-blue-900">2. Group Header</label>
                    <input
                      type="text"
                      value={selected.section_name || ''}
                      onChange={e => setSelected(s => ({ ...s, section_name: e.target.value }))}
                      placeholder="e.g. BLOOD COUNTS & INDICES"
                      className="col-span-4 border border-slate-300 rounded px-2 py-1 font-semibold bg-white"
                    />
                    <label className="col-span-2 font-semibold text-slate-700 text-right pr-1">Method</label>
                    <input
                      type="text"
                      value={selected.method || ''}
                      onChange={e => setSelected(s => ({ ...s, method: e.target.value }))}
                      placeholder="e.g. Photometric"
                      className="col-span-4 border border-slate-300 rounded px-2 py-1 bg-white"
                    />

                    <label className="col-span-2 font-semibold text-blue-900">3. Screen Name</label>
                    <input
                      type="text"
                      aria-label="Parameter name" value={selected.name || ''}
                      onChange={e => setSelected(s => ({ ...s, name: e.target.value }))}
                      className="col-span-4 border border-slate-300 rounded px-2 py-1 font-bold bg-white"
                    />
                    <label className="col-span-2 font-semibold text-slate-700 text-right pr-1">Report Name</label>
                    <input
                      type="text"
                      aria-label="Report display name" value={selected.report_name || ''}
                      onChange={e => setSelected(s => ({ ...s, report_name: e.target.value }))}
                      placeholder="Same as Screen Name if blank"
                      className="col-span-4 border border-slate-300 rounded px-2 py-1 bg-white"
                    />

                    <label className="col-span-2 font-semibold text-blue-900">4. Unit</label>
                    <div className="col-span-4 flex items-center gap-1">
                      <select
                        data-testid="param-unit-select"
                        value={allUnitsAlpha.includes(selected.unit || '') ? (selected.unit || '') : '__CUSTOM__'}
                        onChange={e => {
                          const val = e.target.value;
                          if (val !== '__CUSTOM__') setSelected(s => ({ ...s, unit: val }));
                        }}
                        className="w-1/2 border border-slate-300 rounded px-1.5 py-1 bg-white text-xs font-semibold cursor-pointer"
                        title="Select Unit (Alphabetical)"
                      >
                        <option value="">(None / Blank)</option>
                        {!allUnitsAlpha.includes(selected.unit || '') && selected.unit && (
                          <option value="__CUSTOM__">{selected.unit} (Custom)</option>
                        )}
                        {allUnitsAlpha.map(u => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        list="param-units-datalist"
                        value={selected.unit || ''}
                        onChange={e => setSelected(s => ({ ...s, unit: e.target.value }))}
                        placeholder="Or type unit..."
                        className="w-1/2 border border-slate-300 rounded px-2 py-1 bg-white text-xs"
                      />
                      <datalist id="param-units-datalist">
                        {allUnitsAlpha.map(u => <option key={u} value={u} />)}
                      </datalist>
                    </div>
                    <label className="col-span-2 font-semibold text-slate-700 text-right pr-1">Default Value</label>
                    <input
                      type="text"
                      value={selected.default_value || ''}
                      onChange={e => setSelected(s => ({ ...s, default_value: e.target.value }))}
                      placeholder="Auto-filled on new registration"
                      className="col-span-4 border border-slate-300 rounded px-2 py-1 bg-white"
                    />

                    <label className="col-span-2 font-semibold text-blue-900">5. Formula</label>
                    <input
                      type="text"
                      value={selected.formula || ''}
                      onChange={e => setSelected(s => ({ ...s, formula: e.target.value }))}
                      placeholder="Reference only · formulas entered here are not executed"
                      className="col-span-10 border border-slate-300 rounded px-2 py-1 font-mono text-[11px] bg-white"
                    />
                  </div>

                  {/* Print Options Checkboxes */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="flex items-center gap-1.5 font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(selected.print_param_bold)}
                          onChange={e => setSelected(s => ({ ...s, print_param_bold: e.target.checked ? 1 : 0 }))}
                        />
                        Print Parameter Bold
                      </label>
                      <label className="flex items-center gap-1.5 font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(selected.print_result_bold)}
                          onChange={e => setSelected(s => ({ ...s, print_result_bold: e.target.checked ? 1 : 0 }))}
                        />
                        Print Result Bold
                      </label>
                      <label className="flex items-center gap-1.5 font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selected.print_if_blank !== 0}
                          onChange={e => setSelected(s => ({ ...s, print_if_blank: e.target.checked ? 1 : 0 }))}
                        />
                        Print empty row
                      </label>
                      <label className="flex items-center gap-1.5 font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(selected.hide_from_print)}
                          onChange={e => setSelected(s => ({ ...s, hide_from_print: e.target.checked ? 1 : 0 }))}
                        />
                        Hide on PDF
                      </label>
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSave}
                      className="px-4 py-1.5 bg-sky-700 hover:bg-sky-800 text-white rounded font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {saving ? 'Updating...' : 'Update'}
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: LIST / DROPDOWN OPTIONS */}
              {tab === 'list' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <label className="col-span-3 font-semibold text-blue-900">Input Control Type</label>
                    <select
                      value={selected.input_type || 'number'}
                      onChange={e => setSelected(s => ({ ...s, input_type: e.target.value }))}
                      className="col-span-4 border border-slate-300 rounded px-2 py-1.5 font-bold bg-white"
                    >
                      <option value="number">Number (Numeric with High/Low Range)</option>
                      <option value="text">Text (Free text)</option>
                      <option value="select">Dropdown List (Select from options below)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-blue-900 mb-1">
                      Dropdown Options (comma or new line, e.g. <span className="font-mono text-slate-600">Negative,Positive</span>)
                    </label>
                    <textarea
                      rows={3}
                      value={selected.options || ''}
                      onChange={e => setSelected(s => ({ ...s, options: e.target.value }))}
                      placeholder="Option 1, Option 2, Option 3..."
                      className="w-full border border-slate-300 rounded p-2 font-medium bg-white"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSave}
                      className="px-4 py-1.5 bg-sky-700 hover:bg-sky-800 text-white rounded font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" /> Save List Options
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 3: NORMALS & CRITICAL RANGE (Matching Screenshot 2) */}
              {tab === 'normals' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <label className="col-span-2 font-semibold text-slate-700">Unit</label>
                    <div className="col-span-3 flex items-center gap-1">
                      <select
                        value={allUnitsAlpha.includes(selected.unit || '') ? (selected.unit || '') : '__CUSTOM__'}
                        onChange={e => {
                          const val = e.target.value;
                          if (val !== '__CUSTOM__') setSelected(s => ({ ...s, unit: val }));
                        }}
                        className="w-1/2 border border-slate-300 rounded px-1 py-1 font-semibold bg-white text-xs cursor-pointer"
                        title="Select Unit (Alphabetical)"
                      >
                        <option value="">(None)</option>
                        {!allUnitsAlpha.includes(selected.unit || '') && selected.unit && (
                          <option value="__CUSTOM__">{selected.unit}</option>
                        )}
                        {allUnitsAlpha.map(u => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        list="param-units-datalist"
                        value={selected.unit || ''}
                        onChange={e => setSelected(s => ({ ...s, unit: e.target.value }))}
                        placeholder="Unit..."
                        className="w-1/2 border border-slate-300 rounded px-1.5 py-1 font-bold bg-white text-xs"
                      />
                    </div>
                    <label className="col-span-3 font-semibold text-slate-700 text-right pr-1">Character / Text Normal</label>
                    <input
                      type="text"
                      value={selected.normal_text || ''}
                      onChange={e => setSelected(s => ({ ...s, normal_text: e.target.value }))}
                      placeholder="e.g. Negative / 1.5 - 4.0 Lac/cmm."
                      className="col-span-4 border border-emerald-400 rounded px-2 py-1 bg-white font-semibold"
                    />
                  </div>

                  <div className="border-t border-slate-100 pt-2 space-y-1.5">
                    <div className="grid grid-cols-12 gap-2 items-center text-[11px] font-bold">
                      <span className="col-span-2 text-rose-700">Adult / Child</span>
                      <span className="col-span-2 text-blue-700">Starting</span>
                      <span className="col-span-2 text-emerald-700">Ending</span>
                      <span className="col-span-6 text-amber-700">Display Range Text (Optional override)</span>
                    </div>

                    {/* Male */}
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <span className="col-span-2 font-semibold text-slate-800">Male</span>
                      <input
                        type="number" step="any"
                        value={selected.male_min ?? ''}
                        onChange={e => setSelected(s => ({ ...s, male_min: e.target.value }))}
                        className="col-span-2 border border-blue-400 rounded px-2 py-1 font-bold"
                      />
                      <input
                        type="number" step="any"
                        value={selected.male_max ?? ''}
                        onChange={e => setSelected(s => ({ ...s, male_max: e.target.value }))}
                        className="col-span-2 border border-emerald-500 rounded px-2 py-1 font-bold"
                      />
                      <input
                        type="text"
                        value={selected.male_range_text || ''}
                        onChange={e => setSelected(s => ({ ...s, male_range_text: e.target.value }))}
                        placeholder="Auto from Starting - Ending if blank"
                        className="col-span-6 border border-amber-400 rounded px-2 py-1"
                      />
                    </div>

                    {/* Female */}
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <span className="col-span-2 font-semibold text-slate-800">Female</span>
                      <input
                        type="number" step="any"
                        value={selected.female_min ?? ''}
                        onChange={e => setSelected(s => ({ ...s, female_min: e.target.value }))}
                        className="col-span-2 border border-blue-400 rounded px-2 py-1 font-bold"
                      />
                      <input
                        type="number" step="any"
                        value={selected.female_max ?? ''}
                        onChange={e => setSelected(s => ({ ...s, female_max: e.target.value }))}
                        className="col-span-2 border border-emerald-500 rounded px-2 py-1 font-bold"
                      />
                      <input
                        type="text"
                        value={selected.female_range_text || ''}
                        onChange={e => setSelected(s => ({ ...s, female_range_text: e.target.value }))}
                        placeholder="Auto from Starting - Ending if blank"
                        className="col-span-6 border border-amber-400 rounded px-2 py-1"
                      />
                    </div>

                    {/* Child */}
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <span className="col-span-2 font-semibold text-slate-800">Child (&lt;12Y)</span>
                      <input
                        type="number" step="any"
                        value={selected.child_min ?? ''}
                        onChange={e => setSelected(s => ({ ...s, child_min: e.target.value }))}
                        className="col-span-2 border border-blue-400 rounded px-2 py-1 font-bold"
                      />
                      <input
                        type="number" step="any"
                        value={selected.child_max ?? ''}
                        onChange={e => setSelected(s => ({ ...s, child_max: e.target.value }))}
                        className="col-span-2 border border-emerald-500 rounded px-2 py-1 font-bold"
                      />
                      <span className="col-span-6 text-[11px] text-slate-400">Used when age &lt; 12 years (or Months/Days)</span>
                    </div>
                  </div>

                  {/* Neonates 5 Stages + Critical Range */}
                  <div className="grid grid-cols-12 gap-3 pt-2 border-t border-slate-100">
                    <div className="col-span-8 space-y-1">
                      <div className="text-[11px] font-bold text-rose-700">Neonates (Days Stages 1–5)</div>
                      {neonateRows.map((nr, i) => (
                        <div key={i} className="grid grid-cols-12 gap-1.5 items-center">
                          <span className="col-span-1 text-[11px] font-bold text-slate-600">{i + 1}</span>
                          <input
                            type="number" placeholder="Days"
                            value={nr.max_days}
                            onChange={e => setNeonateRows(prev => prev.map((x, idx) => idx === i ? { ...x, max_days: Number(e.target.value || 0) } : x))}
                            className="col-span-2 border border-rose-400 rounded px-1.5 py-0.5 text-[11px]"
                          />
                          <input
                            type="number" step="any" placeholder="Min"
                            value={nr.min}
                            onChange={e => setNeonateRows(prev => prev.map((x, idx) => idx === i ? { ...x, min: e.target.value } : x))}
                            className="col-span-2 border border-blue-400 rounded px-1.5 py-0.5 text-[11px]"
                          />
                          <input
                            type="number" step="any" placeholder="Max"
                            value={nr.max}
                            onChange={e => setNeonateRows(prev => prev.map((x, idx) => idx === i ? { ...x, max: e.target.value } : x))}
                            className="col-span-2 border border-emerald-500 rounded px-1.5 py-0.5 text-[11px]"
                          />
                          <input
                            type="text" placeholder="Display text"
                            value={nr.text}
                            onChange={e => setNeonateRows(prev => prev.map((x, idx) => idx === i ? { ...x, text: e.target.value } : x))}
                            className="col-span-5 border border-amber-300 rounded px-1.5 py-0.5 text-[11px]"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="col-span-4 flex flex-col justify-between bg-fuchsia-50/60 border border-fuchsia-200 rounded-lg p-2.5">
                      <div className="space-y-2">
                        <div className="text-[11px] font-bold text-fuchsia-800">Critical Range</div>
                        <div className="flex items-center gap-2">
                          <label className="w-12 text-[11px] font-semibold text-fuchsia-900">Lower</label>
                          <input
                            type="number" step="any"
                            value={selected.critical_low ?? ''}
                            onChange={e => setSelected(s => ({ ...s, critical_low: e.target.value }))}
                            className="flex-1 border border-fuchsia-400 rounded px-2 py-1 font-bold bg-white"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="w-12 text-[11px] font-semibold text-fuchsia-900">Upper</label>
                          <input
                            type="number" step="any"
                            value={selected.critical_high ?? ''}
                            onChange={e => setSelected(s => ({ ...s, critical_high: e.target.value }))}
                            className="flex-1 border border-fuchsia-400 rounded px-2 py-1 font-bold bg-white"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleSave}
                        className="w-full mt-3 py-1.5 bg-sky-700 hover:bg-sky-800 text-white rounded font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" /> Save
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: NOTES / HELP */}
              {tab === 'notes' && (
                <div className="space-y-2.5">
                  <label className="block font-semibold text-slate-700">Clinical Notes / Parameter Help</label>
                  <textarea
                    rows={4}
                    value={selected.help_notes || ''}
                    onChange={e => setSelected(s => ({ ...s, help_notes: e.target.value }))}
                    placeholder="Notes, clinical interpretation guide, or analyzer instructions for this parameter..."
                    className="w-full border border-slate-300 rounded p-2 bg-white"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSave}
                      className="px-4 py-1.5 bg-sky-700 hover:bg-sky-800 text-white rounded font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" /> Save Notes
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom Scrollable Parameter Grid (Just like Screenshots) */}
        <div className="flex-1 min-h-0 overflow-y-auto bg-white">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-200 text-slate-700 text-[11px] font-bold border-b border-slate-300">
              <tr>
                <th className="py-1.5 px-2 w-14">Order</th>
                <th className="py-1.5 px-2 w-16">Print #</th>
                <th className="py-1.5 px-2">Group Header</th>
                <th className="py-1.5 px-2">Parameter Name</th>
                {scopeAll && <th className="py-1.5 px-2">Test</th>}
                <th className="py-1.5 px-2 w-20">Unit</th>
                <th className="py-1.5 px-2 w-28">Male range</th>
                <th className="px-2">Female range</th><th className="px-2">Child range</th><th className="px-2">PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredParams.map(row => {
                const isSel = selected?.id === row.id;
                const maleRange = row.male_range_text || (row.male_min != null && row.male_max != null ? `${row.male_min} - ${row.male_max}` : row.normal_text || '-');
                return (
                  <tr
                    key={row.id}
                    onClick={() => handleSelectRow(row)}
                    className={`cursor-pointer ${
                      isSel ? 'bg-sky-600 text-white font-semibold' : 'hover:bg-sky-50 text-slate-800'
                    }`}
                  >
                    <td className="py-1 px-2">{row.sort_order}</td>
                    <td className="py-1 px-2 font-mono">{row.print_index || '-'}</td>
                    <td className="py-1 px-2 text-[11px]">{row.section_name || '-'}</td>
                    <td className="py-1 px-2 font-semibold">{row.name}</td>
                    {scopeAll && <td className="py-1 px-2 text-[11px] opacity-85">{row.test_code}</td>}
                    <td className="py-1 px-2">{row.unit || '-'}</td>
                    <td className="py-1 px-2 text-[11px]">{maleRange}</td>
                    <td className="px-2">{row.female_range_text || [row.female_min,row.female_max].map(x=>x??'–').join(' – ')}</td>
                    <td className="px-2">{[row.child_min,row.child_max].map(x=>x??'–').join(' – ')}</td>
                    <td className="px-2">{row.hide_from_print?'Hidden':row.print_if_blank?'Always':'If filled'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Bottom Filter & Action Bar */}
        <div className="px-3 py-2 bg-slate-200 border-t border-slate-300 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <span className="px-2 py-1 bg-white border border-slate-300 rounded font-bold text-slate-800">
              {filteredParams.length}
            </span>
            <span className="font-semibold text-slate-700">Filter</span>
            <input
              type="text"
              value={filterText}
              onChange={e => setFilterText(e.target.value)}
              placeholder="Search parameter..."
              className="border border-slate-300 rounded px-2.5 py-1 bg-white w-52 focus:outline-none focus:border-sky-600"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={saving} onClick={()=>handleAddParam().catch(err=>alert(err.message))}
              className="px-3 py-1 bg-white hover:bg-slate-50 border border-slate-300 rounded font-semibold text-emerald-700 flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Param
            </button>
            <button
              type="button"
              onClick={()=>handleDeleteParam().catch(err=>alert(err.message))}
              disabled={!selected || saving}
              className="px-3 py-1 bg-white hover:bg-rose-50 border border-slate-300 rounded font-semibold text-rose-700 flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!selected || saving}
              className="px-3 py-1 bg-sky-700 hover:bg-sky-800 text-white rounded font-bold cursor-pointer disabled:opacity-50"
            >
              Save / Update
            </button>
            <button
              type="button"
              onClick={closeEditor}
              className="px-3 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded font-semibold text-slate-800 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
