import {ageAt} from '../utils/age.js';
import ChangeNumber from './ChangeNumber.jsx';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  UserPlus, Search, Trash2, Save, Receipt, Barcode, Check, AlertTriangle, Building2, ArrowLeft, ChevronDown
} from 'lucide-react';
import { apiFetch, formatCurrency, todayISO } from '../utils/api.js';
import BarcodeSvg from './BarcodeSvg.jsx';
import TimestampMaskedInput, { MaskedTimeInput, subtractMinutesFromTs } from './MaskedTimeInput.jsx';

export default function RegistrationForm({
  editId = null,
  testsMaster = [],
  doctorsMaster = [],
  outsourceLabs = [],
  settings,
  currentUser = null,
  registrationsList = [],
  onSaved,
  onDeleteEntry,
  onCancel,
  onSelectEditId,onRefresh
}) {
  const cc = settings?.control_center_config || {};
  const canEditRates = cc.allow_rate_editing !== false || currentUser?.role === 'ADMIN' || Boolean(currentUser?.permissions?.can_edit_billing);
  const canEditDiscount = !currentUser || currentUser.role === 'ADMIN' || Boolean(currentUser.permissions?.can_edit_billing);
  const isEdit = Boolean(editId);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [discountPwdInput, setDiscountPwdInput] = useState('');
  const [testSearch, setTestSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [regSearch, setRegSearch] = useState('');

  const nowTimestamp = () => `${todayISO()} ${new Date().toTimeString().slice(0, 5)}`;

  const [form, setForm] = useState(() => {
    const d = todayISO();
    const t = new Date().toTimeString().slice(0, 5);
    const ts = `${d} ${t}`;
    return {
      lab_no: '',
      barcode: '',
      reg_date: d,
      reg_time: t,
      sample_collected_at: subtractMinutesFromTs(ts, 15),
      sample_received_at: ts,
      reported_at: '',
      title: 'Mr.',
      patient_name: '',
      age: '',
      age_unit: 'Years',
      gender: 'Male',
      phone: '',
      email: '',
      address: '',
      doctor_id: '',
      referred_by_name: 'Self',
      discount_amount: 0,
      less_by: '',
      discount_reason: '',
      payment_mode: 'Cash',
      cash_paid: '',
      online_paid: '',
      payment_ref: '',
      notes: '',
      visit_by: '',
      ward_bed: '',
      channel: '',
      phlebotomist: '',
      priority: '',
      fasting: '',
      dispatch_to: '',
      tests: []
    };
  });

  const [paidTouched, setPaidTouched] = useState(false);
  const [sampleCollectedTouched, setSampleCollectedTouched] = useState(false);
  const [sampleReceivedTouched, setSampleReceivedTouched] = useState(false);
  const [barcodeTouched, setBarcodeTouched] = useState(false);
  const [doctorOpen, setDoctorOpen] = useState(false);
  const [doctorQuery, setDoctorQuery] = useState('');
  const [doctorHighlightIdx, setDoctorHighlightIdx] = useState(0);
  const [testHighlightIdx, setTestHighlightIdx] = useState(-1);

  const formRootRef = useRef(null);
  const doctorInputRef = useRef(null);
  const doctorListRef = useRef(null);
  const testSearchInputRef = useRef(null);
  const testGridRef = useRef(null);

  useEffect(() => {
    setError('');
    if (editId) {
      setLoading(true);
      apiFetch(`/registrations/${editId}`)
        .then(data => {
          const defaultTs = `${data.reg_date || todayISO()} ${data.reg_time || ''}`.trim();
          const collectedTs = data.sample_collected_at || defaultTs;
          const receivedTs = data.sample_received_at || collectedTs;
          setForm({
            branch_id:data.branch_id,patient_uid:data.patient_uid,dob:data.dob,local_name:data.local_name,other_doctors:data.other_doctors,home_at:data.home_at,organisation:data.organisation,
            lab_no: data.lab_no,
            barcode: data.barcode,
            reg_date: data.reg_date,
            reg_time: data.reg_time,
            sample_collected_at: collectedTs,
            sample_received_at: receivedTs,
            reported_at: data.reported_at || '',
            title: data.title || 'Mr.',
            patient_name: data.patient_name,
            age: data.age,
            age_unit: data.age_unit || 'Years',
            gender: data.gender || 'Male',
            phone: data.phone || '',
            email: data.email || '',
            address: data.address || '',
            doctor_id: data.doctor_id ? String(data.doctor_id) : '',
            referred_by_name: data.referred_by_name || 'Self',
            discount_amount: data.discount_amount || 0,
            less_by: data.less_by || '',
            discount_reason: data.discount_reason || '',
            payment_mode: data.payment_mode || 'Cash',
            cash_paid: data.cash_paid || 0,
            online_paid: data.online_paid || 0,
            paid_amount_existing: data.paid_amount || 0,
            payment_ref: data.payment_ref || '',
            notes: data.notes || '',
            visit_by: data.visit_by || '',
            ward_bed: data.ward_bed || '',
            channel: data.channel || '',
            phlebotomist: data.phlebotomist || '',
            priority: data.priority || '',
            fasting: data.fasting || '',
            dispatch_to: data.dispatch_to || '',
            tests: ((data.bill_items && data.bill_items.length > 0) ? data.bill_items : (data.tests || [])).map(t => ({
              test_id: t.test_id,
              test_code: t.test_code,
              test_name: t.test_name,
              department: t.department || 'Profile',
              sample_type: t.sample_type,
              price: Number(t.price),
              is_outsourced: Boolean(t.is_outsourced),
              outsource_lab_id: t.outsource_lab_id || '',
              outsource_cost: Number(t.outsource_cost || 0)
            }))
          });
          setPaidTouched(true);
          setBarcodeTouched(true);
          setSampleCollectedTouched(true);
          setSampleReceivedTouched(true);
        })
        .catch(e => setError(e.message))
        .finally(() => setLoading(false));
    } else {
      const ts = nowTimestamp();
      setForm(prev => ({
        ...prev,
        lab_no: '',
        barcode: '',
        reg_date: todayISO(),
        reg_time: new Date().toTimeString().slice(0, 5),
        sample_collected_at: subtractMinutesFromTs(ts, 15),
        sample_received_at: ts,
        reported_at: '',
        patient_name: '',
        age: '',
        phone: '',
        email: '',
        address: '',
        doctor_id: '',
        referred_by_name: 'Self',
        discount_amount: 0,
        less_by: '',
        discount_reason: '',
        payment_mode: 'Cash',
        cash_paid: '',
        online_paid: '',
        payment_ref: '',
        notes: '',
        visit_by: '',
        ward_bed: '',
        channel: '',
        phlebotomist: '',
        priority: '',
        fasting: '',
        dispatch_to: '',
        tests: []
      }));
      setPaidTouched(false);
      setBarcodeTouched(false);
      setSampleCollectedTouched(false);
      setSampleReceivedTouched(false);
    }
  }, [editId]);

  const [pins,setPins]=useState(()=>JSON.parse(localStorage.getItem('lims.pins')||'[]'));
  const [recent,setRecent]=useState(()=>JSON.parse(localStorage.getItem('lims.recentTests')||'[]'));
  const [quick,setQuick]=useState('All');
  const [lastVisit,setLastVisit]=useState('');
  useEffect(()=>{const computed=ageAt(form.dob,form.reg_date);if(computed)setForm(f=>({...f,...computed}))},[form.dob,form.reg_date]);
  const phoneKey=String(form.phone||'').replace(/\D/g,'');
  const matches=registrationsList.filter(x=>x.id!==editId && ((phoneKey.length===10&&String(x.phone||'').replace(/\D/g,'')===phoneKey)||
    (form.patient_name?.trim().length>=4 && x.patient_name.toLowerCase().trim()===form.patient_name.trim().toLowerCase())));
  const sampleGroups=[...new Set(form.tests.map(t=>t.sample_type||'Not specified'))];
  const [changeId,setChangeId]=useState(false);
  const manualNumber=useRef(false),requestNo=useRef(0);
  const nextNumber=async(force=false,date=form.reg_date)=>{const token=++requestNo.current;
    try{const next=await apiFetch('/registrations/next-numbers?date='+encodeURIComponent(date));
      if(token!==requestNo.current||manualNumber.current)return;
      setForm(f=>!force&&(f.lab_no||f.barcode)?f:{...f,lab_no:next.lab_no,barcode:barcodeTouched?f.barcode:next.barcode});
    }catch(e){setError(e.message)}
  };
  useEffect(()=>{manualNumber.current=false;if(!editId&&cc.auto_lab_id!==false)nextNumber(true,todayISO())},[editId,cc.lab_mode,cc.day_first,cc.auto_lab_id]);
  useEffect(()=>{const fn=e=>{if(e.ctrlKey&&e.key.toLowerCase()==='s'&&!saving&&!document.querySelector('[data-modal=true]')){e.preventDefault();handleSubmit('none')}};
    window.addEventListener('keydown',fn);return ()=>window.removeEventListener('keydown',fn)});
  const departments = useMemo(() => {
    const set = new Set(testsMaster.filter(t => t.is_active !== 0).map(t => t.department));
    return ['ALL', ...Array.from(set)];
  }, [testsMaster]);

  const [branches,loadBranches]=useState([]);
  useEffect(()=>{if(!settings?.local_lab)return;const reload=()=>apiFetch('/local/branches').then(loadBranches).catch(e=>setError(e.message));reload();window.addEventListener('branches-changed',reload);return ()=>window.removeEventListener('branches-changed',reload)},[settings?.local_lab]);
  const [rates,setRates]=useState([]);
  const loadRates=()=>{if(settings?.local_lab)apiFetch('/local/rates').then(setRates).catch(e=>setError(e.message))};
  useEffect(()=>{loadRates();window.addEventListener('rates-changed',loadRates);return ()=>window.removeEventListener('rates-changed',loadRates)},[settings?.local_lab]);
  const rateFor=t=>rates.find(r=>r.company.toLowerCase()===String(form.organisation||'').trim().toLowerCase()&&r.test_id===t.id)?.price??Number(t.price);
  const filteredTests = useMemo(() => {
    const q = testSearch.trim().toLowerCase();
    const list = testsMaster.filter(t => {
      if (t.is_active === 0) return false;
      if (deptFilter !== 'ALL' && t.department !== deptFilter) return false;
      if (!q) return true;
      return t.name.toLowerCase().includes(q) || t.code.toLowerCase().includes(q) || t.department.toLowerCase().includes(q);
    });
    if (!q && quick!=='All')return (quick==='Pinned'?pins:recent).map(id=>list.find(t=>t.id===id)).filter(Boolean);
    if (!q) return list;
    return [...list].sort((a, b) => {
      const aCode = (a.code || '').toLowerCase();
      const bCode = (b.code || '').toLowerCase();
      const aName = (a.name || '').toLowerCase();
      const bName = (b.name || '').toLowerCase();
      const score = (c, n) => (c === q ? 0 : n===q ? 1 : c.startsWith(q) ? 2 : n.startsWith(q) ? 2 : c.includes(q) ? 3 : 4);
      return score(aCode, aName) - score(bCode, bName) || aName.localeCompare(bName);
    });
  }, [testsMaster, testSearch, deptFilter,quick,pins,recent]);

  const doctorOptions = useMemo(() => {
    const base = [
      { id: '', name: 'Self', specialization: 'Walk-in', label: 'Self (Walk-in)' },
      ...doctorsMaster
        .filter(d => d.is_active !== 0)
        .map(d => ({
          id: String(d.id),
          name: d.name,
          specialization: d.specialization || 'Doctor',
          label: `${d.name}${d.specialization ? ` (${d.specialization})` : ''}`
        }))
    ];
    const q = doctorQuery.trim().toLowerCase();
    if (!q) return base;
    const filtered = base.filter(d =>
      d.name.toLowerCase().includes(q) ||
      d.specialization.toLowerCase().includes(q) ||
      d.label.toLowerCase().includes(q)
    );
    return filtered.sort((a, b) => {
      const aName = a.name.toLowerCase();
      const bName = b.name.toLowerCase();
      const aStripped = aName.replace(/^dr\.?\s*/i, '');
      const bStripped = bName.replace(/^dr\.?\s*/i, '');
      const rank = (full, stripped) => (full.startsWith(q) || stripped.startsWith(q) ? 0 : 1);
      return rank(aName, aStripped) - rank(bName, bStripped) || aName.localeCompare(bName);
    });
  }, [doctorsMaster, doctorQuery]);

  useEffect(() => {
    if (testSearch.trim()) {
      setTestHighlightIdx(filteredTests.length > 0 ? 0 : -1);
    } else {
      setTestHighlightIdx(-1);
    }
  }, [testSearch, filteredTests.length]);

  useEffect(() => {
    if (!doctorOpen || !doctorListRef.current) return;
    const active = doctorListRef.current.querySelector(`[data-doc-idx="${doctorHighlightIdx}"]`);
    active?.scrollIntoView({ block: 'nearest' });
  }, [doctorHighlightIdx, doctorOpen]);

  useEffect(() => {
    if (testHighlightIdx < 0 || !testGridRef.current) return;
    const active = testGridRef.current.querySelector(`[data-test-idx="${testHighlightIdx}"]`);
    active?.scrollIntoView({ block: 'nearest' });
  }, [testHighlightIdx]);

  const focusNextRegField = (currentEl) => {
    if (!formRootRef.current || !currentEl) return;
    const nodes = Array.from(formRootRef.current.querySelectorAll('[data-reg-nav="true"]:not(:disabled)'));
    const idx = nodes.indexOf(currentEl);
    if (idx >= 0 && idx + 1 < nodes.length) {
      const next = nodes[idx + 1];
      // Defer focus slightly so the triggering Enter key event never activates/opens the next <select> or button
      setTimeout(() => {
        next.focus();
        if (next.tagName === 'INPUT' && next.type !== 'date' && next.type !== 'time') {
          next.select?.();
        }
      }, 10);
    }
  };

  const selectDoctorOption = (docOpt, moveNext = false) => {
    setForm(f => ({
      ...f,
      doctor_id: docOpt ? docOpt.id : '',
      referred_by_name: docOpt ? docOpt.name : 'Self'
    }));
    setDoctorOpen(false);
    setDoctorQuery('');
    if (moveNext) {
      setTimeout(() => focusNextRegField(doctorInputRef.current), 15);
    }
  };

  const handleDoctorKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!doctorOpen) {
        setDoctorOpen(true);
        setDoctorHighlightIdx(0);
      } else if (doctorOptions.length > 0) {
        setDoctorHighlightIdx(prev => (prev + 1) % doctorOptions.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!doctorOpen) {
        setDoctorOpen(true);
        setDoctorHighlightIdx(Math.max(0, doctorOptions.length - 1));
      } else if (doctorOptions.length > 0) {
        setDoctorHighlightIdx(prev => (prev <= 0 ? doctorOptions.length - 1 : prev - 1));
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (doctorOpen && doctorOptions.length > 0) {
        const picked = doctorOptions[Math.max(0, Math.min(doctorHighlightIdx, doctorOptions.length - 1))];
        selectDoctorOption(picked, true);
      } else {
        setDoctorOpen(false);
        focusNextRegField(doctorInputRef.current);
      }
      return;
    }
    if (e.key === 'Escape' && doctorOpen) {
      e.preventDefault();
      e.stopPropagation();
      setDoctorOpen(false);
      setDoctorQuery('');
    }
  };

  const handleTestSearchKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredTests.length > 0) {
        setTestHighlightIdx(prev => (prev < 0 ? 0 : (prev + 1) % filteredTests.length));
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredTests.length > 0) {
        setTestHighlightIdx(prev => (prev <= 0 ? filteredTests.length - 1 : prev - 1));
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredTests.length > 0 && (testHighlightIdx >= 0 || testSearch.trim() !== '')) {
        const idx = testHighlightIdx >= 0 && testHighlightIdx < filteredTests.length ? testHighlightIdx : 0;
        if(form.tests.some(t=>t.test_id===filteredTests[idx].id)){setError('Test already selected. Remove it from the order to change it.');return;}
        setError('');toggleTest(filteredTests[idx]);
        setTestSearch('');
        setTestHighlightIdx(-1);
        testSearchInputRef.current?.focus();
      } else {
        focusNextRegField(testSearchInputRef.current);
      }
      return;
    }
    if (e.key === 'Escape' && (testSearch.trim() || testHighlightIdx >= 0)) {
      e.preventDefault();
      e.stopPropagation();
      setTestSearch('');
      setTestHighlightIdx(-1);
    }
  };

  const handleFormEnterCapture = (e) => {
    if(e.target.closest('dialog'))return;
    if (e.key !== 'Enter') return;
    const el = e.target;
    if (!el || el === doctorInputRef.current || el === testSearchInputRef.current) return;
    if (el.getAttribute('data-reg-nav') !== 'true') return;
    if (el.tagName === 'BUTTON') return;
    e.preventDefault();
    focusNextRegField(el);
  };

  const grossTotal = useMemo(
    () => form.tests.reduce((acc, t) => acc + Number(t.price || 0), 0),
    [form.tests]
  );

  const percentMode = form.percentInput != null && form.payment_mode !== 'FOC';
  const roundMoney = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const discountAmt = form.payment_mode === 'FOC' ? grossTotal : roundMoney(Math.min(grossTotal,
    Math.max(0, percentMode ? grossTotal * Number(form.percentInput) / 100 : Number(form.discount_amount || 0))));
  const discountPct = percentMode ? form.percentInput : grossTotal ? roundMoney(discountAmt * 100 / grossTotal) : 0;
  const netAmount = roundMoney(Math.max(0, grossTotal - discountAmt));

  // Auto-fill full payment when adding tests if user hasn't manually edited paid amount
  useEffect(() => {
    if (form.payment_mode === 'FOC') {
      setForm(f => ({ ...f, discount_amount: grossTotal, cash_paid: 0, online_paid: 0 }));
      return;
    }
    if (isEdit || paidTouched) return;
    if (form.payment_mode === 'Cash') {
      setForm(f => ({ ...f, cash_paid: netAmount, online_paid: 0 }));
    } else if (form.payment_mode === 'Online') {
      setForm(f => ({ ...f, cash_paid: 0, online_paid: netAmount }));
    } else if (form.payment_mode === 'Unpaid') {
      setForm(f => ({ ...f, cash_paid: 0, online_paid: 0 }));
    }
  }, [grossTotal, netAmount, form.payment_mode, isEdit, paidTouched]);

  const effectivePaid = isEdit
    ? Number(form.paid_amount_existing || 0)
    : form.payment_mode === 'Cash'
      ? Number(form.cash_paid || 0)
      : form.payment_mode === 'Online'
        ? Number(form.online_paid || 0)
        : form.payment_mode === 'Split'
          ? Number(form.cash_paid || 0) + Number(form.online_paid || 0)
          : 0;

  const dueAmount = Math.max(0, netAmount - effectivePaid);

  const toggleTest = (t) => {
    const exists = form.tests.some(item => item.test_id === t.id);
    if (exists) {
      setError('Already selected. Remove this test using the order list.');
    } else {
      setError('');
      setForm(f => ({
        ...f,
        tests: [
          ...f.tests,
          {
            test_id: t.id,
            test_code: t.code,
            test_name: t.name,
            department: t.department,
            sample_type: t.sample_type,
            price: rateFor(t),
            is_outsourced: Boolean(t.is_outsource_default),
            outsource_lab_id: t.default_outsource_lab_id || '',
            outsource_cost: Number(t.outsource_cost || 0)
          }
        ]
      }));
    }
  };

  const handleTitleChange = (title) => {
    let gender = form.gender;
    if (title === 'Mr.' || title === 'Master') gender = 'Male';
    else if (title === 'Ms./Mrs.' || title === 'Mrs.' || title === 'Ms.') gender = 'Female';
    setForm(f => ({ ...f, title, gender }));
  };

  const handleDiscountPctChange = value => {
    const percentInput = value === '' ? '' : String(Math.max(0, Math.min(100, Number(value))));
    setForm(prev => ({ ...prev, percentInput }));
  };

  const handleSubmit = async (postAction = 'none') => {
    setError('');
    if (!form.lab_no.trim()) {
      setError('Lab ID is required. Please enter a Lab ID (e.g. 9865).');
      return;
    }
    if(form.dob&&!ageAt(form.dob,form.reg_date)){setError('Check date of birth.');return}
    if (!form.patient_name.trim()) {
      setError('Patient Name is required.');
      return;
    }
    if (form.age === '' || Number(form.age) < 0) {
      setError('Valid Age is required.');
      return;
    }
    const phoneDigits = String(form.phone || '').replace(/\D/g, '');
    if (phoneDigits.length > 0 && phoneDigits.length !== 10) {
      setError('Mobile Number must be exact 10 digits.');
      return;
    }
    if (form.tests.length === 0) {
      setError('Please select at least one test.');
      return;
    }
    if (discountAmt > 0 && form.payment_mode !== 'FOC' && !form.less_by.trim()) {
      setError('Please specify "Less By Whom" (who approved the discount).');
      return;
    }
    if (discountAmt > 0 && form.payment_mode !== 'FOC' && String(cc.password_for_discount || '').trim()) {
      if (!discountPwdInput) {
        setError('Discount approval password required (configured in Control Center).');
        return;
      }
      try {
        await apiFetch('/auth/verify-discount-password', {
          method: 'POST',
          body: { password: discountPwdInput }
        });
      } catch (pwdErr) {
        setError(pwdErr.message || 'Invalid discount approval password.');
        return;
      }
    }

    setSaving(true);
    try {
      const fallbackTs = `${form.reg_date} ${form.reg_time}`.trim();
      const collectedTs = (form.sample_collected_at || '').trim() || fallbackTs;
      const receivedTs = (form.sample_received_at || '').trim() || collectedTs;
      const payload = {
        ...form,
        sample_collected_at: collectedTs,
        sample_received_at: receivedTs,
        reported_at: (form.reported_at || '').trim(),
        age: Number(form.age),
        doctor_id: form.doctor_id ? Number(form.doctor_id) : null,
        discount_amount: form.payment_mode === 'FOC' ? grossTotal : discountAmt,
        less_by: form.payment_mode === 'FOC' ? (form.less_by.trim() || 'FOC') : form.less_by,
        discount_reason: form.payment_mode === 'FOC' ? (form.discount_reason.trim() || 'Free Of Cost (FOC)') : form.discount_reason,
        cash_paid: form.payment_mode === 'Cash' || form.payment_mode === 'Split' ? Number(form.cash_paid || 0) : 0,
        online_paid: form.payment_mode === 'Online' || form.payment_mode === 'Split' ? Number(form.online_paid || 0) : 0,
        paid_amount: form.payment_mode === 'FOC' ? 0 : effectivePaid
      };

      const saved = isEdit
        ? await apiFetch(`/registrations/${editId}`, { method: 'PUT', body: payload })
        : await apiFetch('/registrations', { method: 'POST', body: payload });

      const ordered=[...new Set([...form.tests.map(t=>t.test_id),...recent])].slice(0,24);
      localStorage.setItem('lims.recentTests',JSON.stringify(ordered));setRecent(ordered);
      onSaved(saved, postAction);
    } catch (e) {
      if(/already exists/i.test(e.message))alert(e.message);
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading registration details...</div>;
  }

  return (
    <div ref={formRootRef} onKeyDownCapture={handleFormEnterCapture} className="p-4 space-y-3">
      <details className="rounded-xl border bg-white p-3 text-sm" open={!!form.source_visit}>
        <summary className="cursor-pointer font-semibold text-sky-900">{form.patient_uid||'New patient'} · Date of birth, ગુજરાતી નામ, referrals and home collection</summary>
        <div className="desk-row mt-2">{[['dob','Date of birth','date'],['local_name','ગુજરાતી નામ'],['other_doctors','Additional doctors'],['home_at','Home collection','datetime-local'],['organisation','Company / hospital']].map(([k,label,type])=><label key={k}>{label}{cc['require_'+k]?' *':''}<br/><input type={type||'text'} max={k==='dob'?form.reg_date:undefined} value={form[k]||''} onChange={e=>setForm({...form,[k]:e.target.value})}/></label>)}
        {form.source_visit&&<button type="button" onClick={()=>setForm({...form,source_visit:null,patient_uid:''})}>Use a separate ID</button>}</div></details>
      {matches.length>0&&!editId&&<div className="desk-row bg-amber-50"><b>Possible previous visit</b>
        <select aria-label="Choose previous patient" value={lastVisit} onChange={e=>setLastVisit(e.target.value)}><option value="">Check identity before copying</option>{matches.map(x=><option key={x.id} value={x.id}>{x.patient_uid} · {x.lab_no} · {x.patient_name} · {x.reg_date} · {x.gender} · Due {formatCurrency(x.due_amount)}</option>)}</select>
        <button disabled={!lastVisit} onClick={()=>{const p=matches.find(x=>x.id===+lastVisit);if(p)setForm(f=>({...f,source_visit:p.id,patient_uid:p.patient_uid,local_name:p.local_name,dob:p.dob,title:p.title,patient_name:p.patient_name,gender:p.gender,phone:p.phone,email:p.email,address:p.address,age:p.dob?ageAt(p.dob,f.reg_date)?.age:''}))}}>Link returning patient</button><button type="button" disabled={!lastVisit} onClick={()=>{const p=matches.find(x=>x.id===+lastVisit);if(p)setForm({...form,source_visit:null,patient_uid:'',phone:p.phone,address:p.address})}}>Family · copy contact only</button></div>}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <button onClick={onCancel} className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-sky-600" />
              {isEdit ? `Edit Registration & Bill — ${form.lab_no}` : 'New Patient Registration & Billing'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {isEdit
                ? 'Use Change Lab ID / Date for corrections. Edit tests, patient info, discount (Less By) or save updated bill. Entered test results are preserved.'
                : 'Enter or Tab moves forward · Shift + Enter moves back · Ctrl + S saves'}
            </p>
          </div>
        </div>

        {/* If user entered Edit Registration from Menu/F3, let them pick any registration right here */}
        <div className="flex items-center gap-3">
          <button type="button" className="rounded-lg bg-teal-700 text-white text-xs px-3 py-2" onClick={()=>setChangeId(true)}>Change Lab ID / Date</button>
          {changeId&&<ChangeNumber rows={registrationsList} selected={registrationsList.find(x=>x.id===editId)} close={()=>setChangeId(false)} done={r=>{
            setChangeId(false);onRefresh?.();
            if(r.id===editId)setForm(f=>({...f,lab_no:r.lab_no,reg_date:r.reg_date}));
            else if(!editId&&cc.auto_lab_id!==false)nextNumber(true);
            alert('Saved Lab ID '+r.lab_no);
          }}/>}
          {registrationsList.length > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-slate-500 font-medium">Load Existing:</span>
              <select
                value={editId || ''}
                onChange={(e) => {
                  if (e.target.value) onSelectEditId(Number(e.target.value));
                }}
                className="text-xs border border-slate-300 rounded-lg px-2 py-1.5 bg-slate-50 max-w-[230px]"
              >
                <option value="">-- Select to Edit --</option>
                {registrationsList.map(r => (
                  <option key={r.id} value={r.id}>
                    {r.lab_no} | {r.patient_name} ({r.reg_date})
                  </option>
                ))}
              </select>
            </div>
          )}

          {form.barcode && (
            <div className="bg-white border border-slate-200 rounded-lg px-2 py-0.5 hidden sm:block">
              <BarcodeSvg value={form.barcode} height={24} width={1.2} fontSize={9} />
            </div>
          )}
          {isEdit && (
            <button
              type="button"
              onClick={() => onDeleteEntry?.({ id: editId, lab_no: form.lab_no, patient_name: form.patient_name }, () => onCancel?.())}
              className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Delete entire patient entry & bill"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Entry
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Left 7 Cols: Patient Demographics + Test Selector */}
        <div className="lg:col-span-7 space-y-3">
          {/* Patient Info Card */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">1. Patient & Referral Details</span>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <label className="text-[11px] font-bold text-slate-700">Lab ID *</label>
                  <input
                    type="text"
                    data-reg-nav="true"
                    data-testid="reg-lab-no-input"
                    autoFocus={!isEdit}
                    readOnly={isEdit} value={form.lab_no}
                    onChange={e => {
                      const val = e.target.value;
                      manualNumber.current=true;
                      setForm(f => ({
                        ...f,
                        lab_no: val,
                        barcode: barcodeTouched ? f.barcode : val.trim()
                      }));
                    }}
                    placeholder="Enter Lab ID (e.g. 9865)"
                    className="w-36 border border-sky-400 bg-sky-50/40 rounded px-2 py-1 text-xs font-mono font-bold text-sky-900 focus:outline-none focus:border-sky-600 focus:bg-white"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600">Barcode</label>
                  <input
                    type="text"
                    data-reg-nav="true"
                    data-testid="reg-barcode-input"
                    value={form.barcode}
                    onChange={e => {
                      setBarcodeTouched(true);
                      setForm(f => ({ ...f, barcode: e.target.value }));
                    }}
                    placeholder="Same as Lab ID"
                    className="w-28 border border-slate-300 rounded px-2 py-1 text-xs font-mono font-semibold text-slate-800 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2">
              <div className="col-span-3 sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Title</label>
                <select
                  data-reg-nav="true"
                  value={(form.title === 'Mrs.' || form.title === 'Ms.') ? 'Ms./Mrs.' : form.title}
                  onChange={e => handleTitleChange(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs bg-white focus:outline-none focus:border-sky-500"
                >
                  {['Mr.', 'Ms./Mrs.', 'Master', 'Baby', 'Dr.'].map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div className="col-span-9 sm:col-span-5">
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Patient Full Name *</label>
                <input
                  type="text"
                  data-reg-nav="true"
                  data-testid="reg-patient-name-input"
                  value={form.patient_name}
                  onChange={e => setForm(f => ({ ...f, patient_name: e.target.value }))}
                  placeholder="Enter patient name"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="col-span-4 sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Age *</label>
                <div className="flex">
                  <input
                    type="number"
                    min="0"
                    data-reg-nav="true"
                    data-testid="reg-age-input"
                    value={form.age}
                    onChange={e => setForm(f => ({ ...f, age: e.target.value }))}
                    placeholder="Age"
                    className="w-full border border-slate-300 rounded-l px-2 py-1.5 text-xs focus:outline-none focus:border-sky-500"
                  />
                  <select
                    data-reg-nav="true"
                    value={form.age_unit}
                    onChange={e => setForm(f => ({ ...f, age_unit: e.target.value }))}
                    className="border border-l-0 border-slate-300 rounded-r px-1 py-1.5 text-[11px] bg-slate-50 focus:outline-none focus:border-sky-500"
                  >
                    <option value="Years">Yr</option>
                    <option value="Months">Mo</option>
                    <option value="Days">Dy</option>
                  </select>
                </div>
              </div>
              <div className="col-span-4 sm:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Gender *</label>
                <select
                  data-reg-nav="true"
                  value={form.gender}
                  onChange={e => setForm(f => ({ ...f, gender: e.target.value }))}
                  className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs bg-white focus:outline-none focus:border-sky-500"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="col-span-6 sm:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                  Mobile Number
                  {form.phone && form.phone.length !== 10 && (
                    <span className="ml-1 text-rose-600 font-bold">({form.phone.length}/10)</span>
                  )}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  data-reg-nav="true"
                  data-testid="reg-phone-input"
                  value={form.phone}
                  onChange={e => setForm(f => ({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                  placeholder="10-digit mobile"
                  className={`w-full border rounded px-2.5 py-1.5 text-xs focus:outline-none focus:border-sky-500 ${
                    form.phone && form.phone.length !== 10 ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                  }`}
                />
              </div>
              <div className="col-span-6 sm:col-span-4 relative">
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Referred By (Doctor — Type &amp; ↑↓ Enter)</label>
                <div className="relative">
                  <input
                    ref={doctorInputRef}
                    type="text"
                    data-reg-nav="true"
                    data-testid="reg-doctor-input"
                    value={doctorOpen ? doctorQuery : (form.doctor_id ? form.referred_by_name : 'Self (Walk-in)')}
                    onFocus={() => {
                      setDoctorOpen(true);
                      setDoctorQuery('');
                      setDoctorHighlightIdx(0);
                    }}
                    onChange={e => {
                      setDoctorOpen(true);
                      setDoctorQuery(e.target.value);
                      setDoctorHighlightIdx(0);
                    }}
                    onKeyDown={handleDoctorKeyDown}
                    onBlur={() => {
                      setTimeout(() => {
                        setDoctorOpen(false);
                        setDoctorQuery('');
                      }, 150);
                    }}
                    placeholder="Type doctor name..."
                    className="w-full border border-slate-300 rounded pl-2 pr-6 py-1.5 text-xs bg-white font-medium focus:outline-none focus:border-sky-500"
                  />
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-1.5 top-2 pointer-events-none" />
                </div>
                {doctorOpen && (
                  <div
                    ref={doctorListRef}
                    data-testid="reg-doctor-dropdown"
                    className="absolute z-40 left-0 right-0 mt-1 max-h-52 overflow-y-auto bg-white border border-sky-400 rounded-lg shadow-xl divide-y divide-slate-100"
                  >
                    {doctorOptions.length === 0 ? (
                      <div className="px-2.5 py-2 text-[11px] text-slate-400">No matching doctor</div>
                    ) : (
                      doctorOptions.map((docOpt, dIdx) => {
                        const isHi = dIdx === doctorHighlightIdx;
                        const isCurr = String(form.doctor_id || '') === String(docOpt.id || '');
                        return (
                          <button
                            key={docOpt.id || 'self'}
                            type="button"
                            data-doc-idx={dIdx}
                            onMouseDown={e => {
                              e.preventDefault();
                              selectDoctorOption(docOpt, true);
                            }}
                            onMouseEnter={() => setDoctorHighlightIdx(dIdx)}
                            className={`w-full text-left px-2.5 py-1.5 text-xs flex items-center justify-between gap-1 cursor-pointer ${
                              isHi ? 'bg-sky-600 text-white font-semibold' : isCurr ? 'bg-sky-50 text-sky-900 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="truncate">{docOpt.name}</span>
                            <span className={`text-[10px] shrink-0 ${isHi ? 'text-sky-100' : 'text-slate-400'}`}>
                              {docOpt.specialization}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
              <div className="col-span-6 sm:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Reg. Date</label>
                <input
                  type="date"
                  data-reg-nav="true"
                  readOnly={isEdit} value={form.reg_date}
                  onChange={e => {
                    const nextDate = e.target.value;
                    if(nextDate&&!isEdit&&cc.lab_mode==='daily'&&cc.auto_lab_id!==false)nextNumber(true,nextDate);
                    setForm(f => {
                      const nextTs = `${nextDate} ${f.reg_time || ''}`.trim();
                      return {
                        ...f,
                        reg_date: nextDate,
                        sample_collected_at: !sampleCollectedTouched ? subtractMinutesFromTs(nextTs, 15) : f.sample_collected_at,
                        sample_received_at: !sampleReceivedTouched ? nextTs : f.sample_received_at
                      };
                    });
                  }}
                  className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="col-span-6 sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Time</label>
                <MaskedTimeInput
                  navAttr={true}
                  value={form.reg_time}
                  onChange={nextTime => {
                    setForm(f => {
                      const nextTs = `${f.reg_date || todayISO()} ${nextTime}`.trim();
                      return {
                        ...f,
                        reg_time: nextTime,
                        sample_collected_at: !sampleCollectedTouched ? subtractMinutesFromTs(nextTs, 15) : f.sample_collected_at,
                        sample_received_at: !sampleReceivedTouched ? nextTs : f.sample_received_at
                      };
                    });
                  }}
                  className="w-full text-center border border-slate-300 rounded px-2 py-1.5 text-xs font-mono font-bold focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="col-span-12 sm:col-span-4">
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Sample Collection Time (-15m)</label>
                <TimestampMaskedInput
                  navAttr={true}
                  timeTestId="reg-sample-collected-input"
                  defaultDate={form.reg_date}
                  value={form.sample_collected_at}
                  onChange={val => {
                    setSampleCollectedTouched(true);
                    setForm(f => ({ ...f, sample_collected_at: val }));
                  }}
                />
              </div>
              <div className="col-span-12 sm:col-span-4">
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Sample Receiving Time</label>
                <TimestampMaskedInput
                  navAttr={true}
                  timeTestId="reg-sample-received-input"
                  defaultDate={form.reg_date}
                  value={form.sample_received_at}
                  onChange={val => {
                    setSampleReceivedTouched(true);
                    setForm(f => ({
                      ...f,
                      sample_received_at: val,
                      sample_collected_at: !sampleCollectedTouched ? subtractMinutesFromTs(val, 15) : f.sample_collected_at
                    }));
                  }}
                />
              </div>
              {isEdit && (
                <div className="col-span-12 sm:col-span-4">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Reporting Time</label>
                  <TimestampMaskedInput
                    navAttr={true}
                    timeTestId="reg-reported-at-input"
                    defaultDate={form.reg_date}
                    value={form.reported_at}
                    onChange={val => setForm(f => ({ ...f, reported_at: val }))}
                  />
                </div>
              )}

              <div className={isEdit ? 'col-span-12 sm:col-span-7' : 'col-span-12 sm:col-span-4'}>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Address / Area</label>
                <input
                  type="text"
                  data-reg-nav="true"
                  value={form.address}
                  onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
                  placeholder="City / Sector / Address"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className={isEdit ? 'col-span-12 sm:col-span-5' : 'col-span-12 sm:col-span-12'}>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Clinical Notes</label>
                <input
                  type="text"
                  data-reg-nav="true"
                  value={form.notes}
                  onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                  placeholder="Optional clinical note"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="col-span-12 grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2">
                {[
                  ['visit_by', 'Visit by', ['Walk-in', 'Home collection', 'Centre', 'Hospital']],
                  ['ward_bed', 'Ward / Bed'],
                  ['channel', 'Channel'],
                  ['phlebotomist', 'Phlebotomist'],
                  ['priority', 'Priority', ['Routine', 'Urgent', 'STAT']],
                  ['fasting', 'Fasting', ['Yes', 'No', 'Unknown']],
                  ['dispatch_to', 'Dispatch to', ['Patient', 'Doctor', 'Centre', 'Collect at lab']]
                ].map(([key, label, choices]) => {
                  const props = {
                    'aria-label': label,
                    'data-testid': 'reg-' + key,
                    'data-reg-nav': 'true',
                    className: 'w-full border border-slate-300 bg-white rounded px-2 py-1.5 text-xs focus:border-sky-500',
                    value: form[key] ?? '',
                    onChange: event => {
                      const value = event.target.value;
                      setForm(prev => ({ ...prev, [key]: value }));
                    }
                  };
                  return <label key={key} className="text-[11px] font-semibold text-slate-600">{label}
                    {choices ? <select {...props}><option value="" />{choices.map(c => <option key={c}>{c}</option>)}</select>
                      : <input type="text" {...props} />}
                  </label>;
                })}
              </div>
            </div>
          </div>

          {/* Test Picker Card */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">2. Select Pathology Tests & Panels</span>
                <span className="text-[10px] text-slate-400 hidden sm:inline">Type + ↑↓ + Enter to add • Enter when blank for billing</span>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  ref={testSearchInputRef}
                  type="text"
                  data-reg-nav="true"
                  data-testid="reg-test-search-input"
                  value={testSearch}
                  onChange={e => setTestSearch(e.target.value)}
                  onKeyDown={handleTestSearchKeyDown}
                  placeholder="Type test code/name + ↑↓ Enter..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-64 focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            {settings?.local_lab&&<div className="desk-row"><label>Branch <select disabled={isEdit} value={form.branch_id||1} onChange={e=>setForm({...form,branch_id:e.target.value})}>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label><b>Price list</b><select value={form.organisation||''} onChange={e=>{const company=e.target.value;setForm({...form,organisation:company})}}><option value="">Standard</option>{[...new Set([...rates.map(x=>x.company),form.organisation].filter(Boolean))].map(c=><option key={c}>{c}</option>)}</select><button type="button" onClick={()=>{if(window.confirm('Replace the prices on all selected orders with this price list?'))setForm({...form,tests:form.tests.map(t=>{const match=testsMaster.find(x=>x.id===t.test_id);return match?{...t,price:rateFor(match)}:t})})}}>Reprice selected tests</button><small>Applies to new orders · standard price where no rate is set</small></div>}
            <div className="quick-strip">{['All','Pinned','Recent'].map(x=><button type="button" key={x} className={quick===x?'active':''} onClick={()=>{setQuick(x);setTestSearch('');setDeptFilter('ALL')}}>{x}</button>)}<small>{filteredTests.length} tests · ★ pins a test</small></div>
            <div className="flex items-center gap-1 overflow-x-auto pb-1">
              {departments.map(dept => (
                <button
                  key={dept}
                  type="button"
                  onClick={() => setDeptFilter(dept)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                    deptFilter === dept
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {dept}
                </button>
              ))}
            </div>

            {/* Test Grid */}
            <div ref={testGridRef} className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-72 overflow-y-auto pr-1">
              {filteredTests.map((t, tIdx) => {
                const selected = form.tests.some(item => item.test_id === t.id);
                const isHighlighted = tIdx === testHighlightIdx;
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-test-idx={tIdx}
                    onClick={() => toggleTest(t)}
                    className={`flex items-center justify-between p-2 rounded-lg border text-left transition cursor-pointer ${
                      isHighlighted
                        ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-400'
                        : selected
                          ? 'bg-sky-50 border-sky-500 ring-1 ring-sky-400'
                          : 'bg-white border-slate-200 hover:border-sky-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          {t.code}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 truncate">{t.name}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {t.department} • {t.sample_type}
                        {t.linked_count > 0 ? ` • Profile (${t.linked_count} linked tests)` : ''}
                        {t.is_outsource_default ? ' • Outsource' : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-bold text-slate-900">{formatCurrency(rateFor(t))}</span>
                      <span title="Pin or unpin" className="text-lg px-1 text-amber-600" onClick={e=>{e.stopPropagation();const next=pins.includes(t.id)?pins.filter(id=>id!==t.id):[...pins,t.id];setPins(next);localStorage.setItem('lims.pins',JSON.stringify(next))}}>{pins.includes(t.id)?'★':'☆'}</span>
                      {selected && <Check className="w-4 h-4 text-sky-600" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Selected Tests + Discount/Less By + Payment Mode + Save Bill */}
        <div className="lg:col-span-5 space-y-3">
          {/* Selected Tests Cart */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                3. Ordered Tests ({form.tests.length})
              </span>
              <span className="text-xs font-bold text-slate-900">Gross: {formatCurrency(grossTotal)}</span>
            </div>

            {!!sampleGroups.length&&<div className="quick-strip">{sampleGroups.map(s=><span key={s}>{s}</span>)}</div>}
            {form.tests.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                Click tests from the left panel to add to bill.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                {form.tests.map((item, idx) => (
                  <div key={item.test_id} className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-slate-800 truncate">
                        <span className="font-mono text-[10px] text-sky-700 mr-1">[{item.test_code}]</span>
                        {item.test_name}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="number"
                          disabled={!canEditRates}
                          value={item.price}
                          onChange={e => {
                            const val = Number(e.target.value || 0);
                            setForm(f => ({
                              ...f,
                              tests: f.tests.map((x, i) => (i === idx ? { ...x, price: val } : x))
                            }));
                          }}
                          className="w-16 text-right border border-slate-300 rounded px-1.5 py-0.5 text-xs font-bold bg-white disabled:bg-slate-100 disabled:text-slate-500"
                        />
                        <button
                          type="button"
                          onClick={() => setForm(f => ({ ...f, tests: f.tests.filter((_, i) => i !== idx) }))}
                          className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Outsource toggle per test */}
                    <div className="flex items-center justify-between text-[11px] text-slate-600">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.is_outsourced}
                          onChange={e => {
                            const checked = e.target.checked;
                            setForm(f => ({
                              ...f,
                              tests: f.tests.map((x, i) => (i === idx ? { ...x, is_outsourced: checked } : x))
                            }));
                          }}
                        />
                        <Building2 className="w-3 h-3 text-indigo-600" />
                        Outsource
                      </label>
                      {item.is_outsourced && (
                        <select
                          value={item.outsource_lab_id || ''}
                          onChange={e => {
                            const lid = e.target.value ? Number(e.target.value) : '';
                            setForm(f => ({
                              ...f,
                              tests: f.tests.map((x, i) => (i === idx ? { ...x, outsource_lab_id: lid } : x))
                            }));
                          }}
                          className="border border-slate-300 rounded px-1.5 py-0.5 text-[11px] bg-white max-w-[160px]"
                        >
                          <option value="">Select Ref Lab</option>
                          {outsourceLabs.map(ol => (
                            <option key={ol.id} value={ol.id}>{ol.name}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Billing, Discount (Less By), Payment Mode & Save Card */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-1.5">
              4. Billing, Discount & Payment Mode
            </div>

            {/* Discount / Less By Whom */}
            <div className="grid grid-cols-12 gap-2 bg-amber-50/60 border border-amber-200/80 rounded-lg p-2.5">
              <div className="col-span-3">
                <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">Disc %</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  disabled={!canEditDiscount || form.payment_mode === 'FOC'}
                  data-reg-nav="true"
                  data-testid="reg-discount-percent" step="0.01"
                  onFocus={e => e.target.select()}
                  value={discountPct}
                  onChange={e => handleDiscountPctChange(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs bg-white disabled:bg-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="col-span-4">
                <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">Discount (₹)</label>
                <input
                  type="number"
                  min="0"
                  max={grossTotal}
                  disabled={!canEditDiscount || form.payment_mode === 'FOC'}
                  data-reg-nav="true"
                  data-testid="reg-discount-input"
                  step="0.01" onFocus={e => e.target.select()}
                  value={percentMode ? discountAmt : form.discount_amount}
                  onChange={e => {
                    const amount = e.target.value;
                    setForm(f => ({ ...f, percentInput: null, discount_amount: amount }));
                  }}
                  onBlur={() => setForm(f => ({ ...f, discount_amount: discountAmt }))}
                  className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs font-bold bg-white disabled:bg-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="col-span-5">
                <label className="block text-[11px] font-semibold text-amber-900 mb-0.5">Less By Whom *</label>
                <input
                  list="less-by-list"
                  data-reg-nav="true"
                  value={form.less_by}
                  onChange={e => setForm(f => ({ ...f, less_by: e.target.value }))}
                  placeholder="Approved by..."
                  className="w-full border border-amber-300 rounded px-2 py-1.5 text-xs bg-white focus:outline-none focus:border-sky-500"
                />
                <datalist id="less-by-list">
                  {(settings?.less_by_options || []).map((opt, i) => (
                    <option key={i} value={opt} />
                  ))}
                </datalist>
              </div>
              {discountAmt > 0 && (
                <div className="col-span-12 grid grid-cols-12 gap-2">
                  <div className={String(cc.password_for_discount || '').trim() ? 'col-span-7' : 'col-span-12'}>
                    <input
                      type="text"
                      data-reg-nav="true"
                      value={form.discount_reason}
                      onChange={e => setForm(f => ({ ...f, discount_reason: e.target.value }))}
                      placeholder="Discount reason / remarks (optional)"
                      className="w-full border border-amber-200 rounded px-2 py-1 text-xs bg-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  {String(cc.password_for_discount || '').trim() && (
                    <div className="col-span-5">
                      <input
                        type="password"
                        data-reg-nav="true"
                        value={discountPwdInput}
                        onChange={e => setDiscountPwdInput(e.target.value)}
                        placeholder="Discount Approval Password *"
                        className="w-full border border-rose-300 rounded px-2 py-1 text-xs bg-white focus:outline-none focus:border-rose-500"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Totals Banner */}
            <div className="bg-slate-900 text-white rounded-lg p-2.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-slate-400">Net Payable Amount</div>
                <div className="text-xl font-extrabold text-sky-300">{formatCurrency(netAmount)}</div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-400">Balance Due</div>
                <div className={`text-lg font-extrabold ${dueAmount > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {formatCurrency(dueAmount)}
                </div>
              </div>
            </div>

            {/* Payment Mode Selection (for new reg; in edit mode show current paid + link to Due Collect) */}
            {!isEdit ? (
              <div className="space-y-2">
                <label className="block text-[11px] font-semibold text-slate-700">Payment Mode</label>
                <div className="grid grid-cols-5 gap-1.5">
                  {['Cash', 'Online', 'Split', 'Unpaid', 'FOC'].map(mode => (
                    <button
                      key={mode}
                      type="button"
                      data-testid={`reg-paymode-${mode.toLowerCase()}`}
                      onClick={() => {
                        setPaidTouched(false);
                        setForm(f => {
                          if (mode === 'FOC') {
                            return {
                              ...f,
                              payment_mode: 'FOC', percentInput: null,
                              discount_amount: grossTotal,
                              less_by: f.less_by || 'FOC',
                              discount_reason: f.discount_reason || 'Free Of Cost (FOC)',
                              cash_paid: 0,
                              online_paid: 0
                            };
                          }
                          const wasFoc = f.payment_mode === 'FOC';
                          const nextDisc = wasFoc ? 0 : discountAmt;
                          const nextNet = Math.max(0, grossTotal - nextDisc);
                          return {
                            ...f,
                            payment_mode: mode,
                            discount_amount: nextDisc,
                            less_by: wasFoc && f.less_by === 'FOC' ? '' : f.less_by,
                            discount_reason: wasFoc && f.discount_reason === 'Free Of Cost (FOC)' ? '' : f.discount_reason,
                            cash_paid: mode === 'Cash' ? nextNet : mode === 'Split' ? Math.round(nextNet / 2) : 0,
                            online_paid: mode === 'Online' ? nextNet : mode === 'Split' ? nextNet - Math.round(nextNet / 2) : 0
                          };
                        });
                      }}
                      className={`py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        form.payment_mode === mode
                          ? mode === 'FOC'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-sky-600 text-white border-sky-600'
                          : mode === 'FOC'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                {form.payment_mode === 'FOC' && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
                    FOC (Free Of Cost) selected — 100% discount applied, Net Payable ₹0.00.
                  </div>
                )}

                {form.payment_mode !== 'Unpaid' && form.payment_mode !== 'FOC' && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {(form.payment_mode === 'Cash' || form.payment_mode === 'Split') && (
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Cash Paid (₹)</label>
                        <input
                          type="number"
                          min="0"
                          data-reg-nav="true"
                          value={form.cash_paid}
                          onChange={e => {
                            setPaidTouched(true);
                            setForm(f => ({ ...f, cash_paid: e.target.value }));
                          }}
                          className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs font-bold focus:outline-none focus:border-sky-500"
                        />
                      </div>
                    )}
                    {(form.payment_mode === 'Online' || form.payment_mode === 'Split') && (
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Online / UPI Paid (₹)</label>
                        <input
                          type="number"
                          min="0"
                          data-reg-nav="true"
                          value={form.online_paid}
                          onChange={e => {
                            setPaidTouched(true);
                            setForm(f => ({ ...f, online_paid: e.target.value }));
                          }}
                          className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs font-bold focus:outline-none focus:border-sky-500"
                        />
                      </div>
                    )}
                    {(form.payment_mode === 'Online' || form.payment_mode === 'Split') && (
                      <div className="col-span-2">
                        <input
                          type="text"
                          data-reg-nav="true"
                          value={form.payment_ref}
                          onChange={e => setForm(f => ({ ...f, payment_ref: e.target.value }))}
                          placeholder="UPI / Card / NetBanking Transaction Ref No."
                          className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs focus:outline-none focus:border-sky-500"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs flex items-center justify-between">
                <div>
                  <div className="text-slate-600">Already Paid: <strong className="text-emerald-700">{formatCurrency(effectivePaid)}</strong></div>
                  <div className="text-[11px] text-slate-500">Use &quot;Collect Due&quot; button after saving to add a new payment.</div>
                </div>
                <span className="font-bold text-slate-800">{form.payment_mode}</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button className="primary p-2 rounded text-xs font-semibold" type="button" disabled={saving} onClick={()=>handleSubmit('entry')}>Save &amp; enter results</button>
              <button type="button" data-reg-nav="true" data-testid="reg-save-bill-btn"
                disabled={saving}
                onClick={() => handleSubmit('none')}
                className="flex items-center justify-center gap-1.5 py-2 px-3 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 focus:ring-2 focus:ring-sky-400"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Bill'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSubmit('bill')}
                className="flex items-center justify-center gap-1.5 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Receipt className="w-3.5 h-3.5" />
                Save &amp; Bill PDF
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSubmit('barcode')}
                className="flex items-center justify-center gap-1.5 py-2 px-3 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Barcode className="w-3.5 h-3.5" />
                Save &amp; Barcode
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
