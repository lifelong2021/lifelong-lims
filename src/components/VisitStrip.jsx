import React,{useState} from 'react';
import MasterDialog from './MasterDialog.jsx';
import {apiFetch} from '../utils/api.js';
import {Expand,Shrink,History,Save} from 'lucide-react';
const fmt=d=>String(d||'').split('-').reverse().join('/');
export default function VisitStrip({reg,tests,full,setFull,selected,setSelected,save,saving,history,setHistory,canVerify,amended}){
 const [mode,open]=useState(reg.historySummary?.visits?'ask':''),[issue,error]=useState(reg.historyProblem||''),[reason,explain]=useState(''),[busy,wait]=useState(false);
 const [query,filter]=useState(''),[lab,select]=useState(''),[priorId,lookup]=useState(''),[versions,archive]=useState([]);
 const released=reg.was_sent||tests.some(t=>t.verified_at||['VERIFIED','APPROVED','FINAL','SENT','RELEASED'].includes(t.result_status))||['APPROVED','VERIFIED','SENT','DISPATCHED','FINAL','RELEASED'].includes(reg.report_status);
 function close(){if(!busy){open('');filter('');select('');error('')}}
 async function perform(fn){
  wait(true);error('');
  try{await fn()}catch(e){error(e.message)}finally{wait(false)}
 }
 function review(id=''){
  perform(async()=>{
   const list=await apiFetch('/desk/previous/'+reg.id+(id?'?lab='+encodeURIComponent(id):''));
   if(!list.length){error('No matching earlier results. Check the old Lab ID, date, name and gender.');return}
   setHistory(id?[...history.filter(v=>v.lab_no!==list[0].lab_no),...list].sort((a,b)=>b.reg_date.localeCompare(a.reg_date)||b.visit_id-a.visit_id):list);
   select(id?list[0].lab_no:'');filter('');lookup('');open('results')
  })
 }
 function amend(){perform(async()=>{
  const result=await apiFetch('/desk/amend/'+reg.id,{method:'POST',body:{reason,revision:reg.revision}});
  amended(result);open('');explain('');
 })}
 const filtered=history.filter(v=>(!lab||v.lab_no===lab)&&[v.reg_date,fmt(v.reg_date),v.lab_no,v.test_name,v.test_code,v.parameter_name].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 const count=t=>t.results.filter(r=>String(r.result_value??'').trim()).length;
 const done=tests.filter(t=>count(t)>0).length;
 return <div className="visit-strip">
   <div className="quick-strip" style={{flexWrap:'wrap'}}><strong>{reg.lab_no}</strong><b>{reg.patient_name}</b><span>{reg.age} {reg.age_unit} · {reg.gender}</span><span>{reg.referred_by_name||'Self'}</span>
   <small>{reg.sample_collected_at}</small><button type="button" className="ml-auto" onClick={()=>open(history.length?"results":"ask")}><History size={13}/> History</button>
   {released&&!canVerify&&<small>Verifier required for corrections</small>}
   {released&&canVerify&&<button type="button" className="active" disabled={saving} onClick={()=>open('amend')}>Edit verified report</button>}
   {!!reg.revision&&<button type="button" onClick={()=>{open('versions');perform(async()=>archive(await apiFetch('/desk/versions/'+reg.id)))}}>Versions ({reg.revision})</button>}
   <button type="button" disabled={saving||(reg.revision_pending&&!canVerify)||reg.was_sent||['VERIFIED','APPROVED'].includes(reg.report_status)} onClick={save}><Save size={13}/> Save draft</button><button type="button" onClick={()=>setFull(!full)}>{full?<Shrink size={14}/>:<Expand size={14}/>} {full?'Queue':'Focus'}</button></div>
   <div className="quick-strip"><button className={!selected?'active':''} onClick={()=>setSelected(null)}>All · {done}/{tests.length} started</button>
    {tests.map(t=><button type="button" key={t.id} className={selected===t.id?'active':''} title={t.test_name} onClick={()=>setSelected(t.id)}>{t.test_code.startsWith('LIST-')?t.test_name:t.test_code} <small>{count(t)} filled</small></button>)}
   </div>

   {!!reg.revision&&<div className="px-3 py-2 text-xs bg-amber-50 text-amber-900">Correction {reg.revision} · {reg.revision_pending?'Draft — verify again before printing or dispatch.':reg.dispatch_state==='Reissue required'?'Verified · reissue required':reg.dispatch_state||reg.report_status}</div>}
   {!mode&&issue&&<p className="text-amber-800 p-2">{issue}</p>}
   {mode&&<MasterDialog small={mode==='ask'||mode==='amend'} label="Report review" close={close}>
   <div className="ll-panel text-left whitespace-normal">
    <div className="ll-actions"><h2>{mode==='versions'?'Original reports':mode==='amend'?'Correct signed results':mode==='ask'?'View earlier reports for this patient?':'Earlier results'}</h2>
    <button disabled={busy} onClick={close}>Close</button></div>
    <strong>{reg.patient_name} · {reg.gender} · {reg.age} {reg.age_unit} · {reg.lab_no} · {fmt(reg.reg_date)}</strong>
    {issue&&<p role="alert" className="bg-amber-50 p-2">{issue}</p>}
    {mode==='ask'&&<>
     <p>{reg.historySummary?.visits?reg.historySummary.visits+' earlier visit(s) with matching parameters. Name, mobile and gender match. Confirm the patient before viewing.':'No automatic match. You can check an earlier Lab ID for this patient.'}</p>
     <div className="ll-actions"><button disabled={busy} onClick={close}>No, enter results</button>
     {!!reg.historySummary?.visits&&<button className="primary" disabled={busy} onClick={()=>review()}>Yes, show earlier reports</button>}</div>
    </>}
    {(mode==='ask'||mode==='results')&&<details open={mode==='ask'&&!reg.historySummary?.visits}><summary className="cursor-pointer">Check a specific earlier Lab ID</summary>
     <div className="ll-actions"><input aria-label="Earlier Lab ID" className="border rounded p-2" value={priorId} onChange={e=>lookup(e.target.value)} placeholder="Earlier Lab ID"/><button disabled={busy||!priorId.trim()} onClick={()=>review(priorId.trim())}>Confirm same patient and view</button></div></details>}
    {mode==='results'&&<>
      <div className="ll-form"><label>Search parameter, test, date or Lab ID<input value={query} onChange={e=>filter(e.target.value)}/></label>
      <label>Visit<select value={lab} onChange={e=>select(e.target.value)}><option value="">All earlier visits</option>
       {[...new Map(history.map(v=>[v.lab_no,v.reg_date]))].map(([id,day])=><option key={id} value={id}>{fmt(day)} · {id}</option>)}</select></label></div>
      <p>Newest first · {filtered.length} matching results. Only comparable verified values appear beside entry fields. Drafts are labelled.</p>
      <div className="max-h-[46vh] overflow-auto"><table><thead><tr>{['Date','Lab ID','Test','Parameter','Result','Unit','Flag','Reference','Method','Status'].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{filtered.map((v,i)=><tr key={i}><td>{fmt(v.reg_date)}</td><td>{v.lab_no}</td><td>{v.test_name}</td><td>{v.parameter_name}</td><td><strong>{v.result_value}</strong></td><td>{v.unit}</td><td>{v.flag==='HIGH'?'H':v.flag==='LOW'?'L':v.flag}</td><td>{v.ref_range}</td><td>{v.method}</td><td>{v.verified?v.result_status:'Draft'}</td></tr>)}</tbody></table></div>
      <div className="ll-actions"><button onClick={()=>{setHistory([]);close()}}>Hide comparisons</button><button className="primary" onClick={close}>Continue to report entry</button></div>
    </>}
    {mode==='amend'&&<>
     <p>The current report will be archived. This opens the full visit for correction and removes its signatures until verified again. {reg.was_sent?'The previous copy has already been dispatched. Reissue the corrected report.':''}</p>
     <label>Reason for correction<textarea className="block border p-2 w-full rounded mt-1" maxLength={500} rows={3} value={reason} onChange={e=>explain(e.target.value)}/></label>
     <div className="ll-actions"><button disabled={busy} onClick={close}>Cancel</button><button className="primary" disabled={!reason.trim()||busy} onClick={amend}>Archive and edit</button></div>
    </>}
    {mode==='versions'&&versions.map(v=><details key={v.version} open={v.version===reg.revision}>
     <summary className="font-semibold cursor-pointer">Version {v.version} · {v.report.lab_no} · {v.dispatched?'Dispatched':v.report.report_status} · archived {v.created} by {v.staff}</summary>
     <p>Reason · {v.reason}</p>
     {v.report.tests.map(t=><section key={t.id} className="mt-3"><h3>{t.test_name} · {t.result_status} · {t.verified_by} {t.verified_at}</h3>
     <table><tbody>{t.results.filter(r=>String(r.result_value??'').trim()).map(r=><tr key={r.id}><td>{r.parameter_name}</td><td>{r.result_value}</td><td>{r.unit}</td><td>{r.flag}</td><td>{r.ref_range}</td></tr>)}</tbody></table><p>{t.interpretation}</p></section>)}
    </details>)}
    {busy&&<p>Loading…</p>}
   </div></MasterDialog>}
 </div>
}
export function deltaReview(row,history,config){
 const prior=history.find(v=>v.comparable.includes(row.id));
 const rule=(config?.delta_limits||[]).find(r=>String(r.id)===String(row.parameter_id)&&r.unit===String(row.unit||''));
 const valid=v=>/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(String(v??'').trim());
 return !!prior&&Number(rule?.limit)>0&&valid(row.result_value)&&valid(prior.result_value)&&Math.abs(+row.result_value-Number(prior.result_value))>=Number(rule.limit);
}
export function Previous({row,history,config}){
 const prior=history.find(v=>v.comparable.includes(row.id));
 if(!prior)return null;
 const numeric=v=>/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(String(v??'').trim());
 const delta=row.input_type==='number'&&numeric(prior.result_value)&&numeric(row.result_value)?Number((Number(row.result_value)-Number(prior.result_value)).toFixed(4)):null;
 return <small className="block text-sky-800 font-medium whitespace-normal" title={prior.test_name}>{deltaReview(row,history,config)&&<strong className="text-amber-900 bg-amber-100">Review Δ · </strong>}Prior {fmt(prior.reg_date)} · {prior.lab_no} · {prior.result_value} {row.unit}{Number.isFinite(delta)?' · Δ '+(delta>0?'+':'')+delta:''}</small>
}
