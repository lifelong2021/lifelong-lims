import React,{useState,useEffect} from 'react';
import MasterDialog from './MasterDialog.jsx';
import {apiFetch} from '../utils/api.js';
export default function LabSetup({admin,rows}){
 const [page,tab]=useState("Test approval");
 const [open,show]=useState(false),[tests,list]=useState([]),[id,choose]=useState(''),[review,load]=useState(null),[message,notify]=useState(''),[ref,source]=useState(''),[rates,prices]=useState([]),[query,find]=useState('');
 useEffect(()=>{if(open)Promise.all([apiFetch('/tests'),apiFetch('/local/rates')]).then(([t,r])=>{list(t);prices(r)}).catch(e=>notify(e.message))},[open]);
 useEffect(()=>{let live=true;load(null);source('');notify('');if(id)apiFetch('/local/review/'+id).then(data=>{if(live)load(data)}).catch(e=>notify(e.message));return ()=>{live=false}},[id]);
 function close(){show(false);choose('');find('')}
 async function rate(e){
  e.preventDefault();const form=e.currentTarget;
  try{await apiFetch('/local/rates',{method:'POST',body:{test_id:id,...Object.fromEntries(new FormData(form))}});prices(await apiFetch('/local/rates'));window.dispatchEvent(new Event('rates-changed'));form.reset();notify('Rate saved.')}catch(e){notify(e.message)}
 }
 async function approve(){
  if(!confirm('Record laboratory approval for these exact parameters? Confirm only after independent verification of reference intervals, units, methods and calculations.'))return;
  try{load(await apiFetch('/local/review/'+id,{method:'POST',body:{reference:ref,revision:review.revision,confirm:true}}));notify('Review recorded.')}catch(e){notify(e.message)}
 }
 return <>
 <div className="bg-teal-900 text-white px-4 py-1 text-xs flex items-center gap-4"><strong>LOCAL LAB</strong><span>Manual entry · This PC only</span><span className="ml-auto">Analyzer and automated delivery offline</span>{admin&&<button className="rounded bg-white text-teal-900 px-3 py-1 font-bold" onClick={()=>show(true)}>Lab setup</button>}</div>
 {open&&<MasterDialog label="Lab setup" close={close}><div className="ll-panel">
 <div className="desk-row"><h2>Test approval &amp; corporate rates</h2><button onClick={close}>Close</button></div>
 <div className="desk-row">{['Test approval','Refunds & credit','WhatsApp schedule'].map(p=><button key={p} onClick={()=>tab(p)} className={page===p?'primary':''}>{p}</button>)}</div>
 {page!=='Test approval'?<VisitActions key={page} rows={rows} queue={page==='WhatsApp schedule'}/>:<>
 <div className="desk-row"><input placeholder="Find test by name or code" value={query} onChange={e=>{choose('');find(e.target.value)}}/>
 <select aria-label="Review test" value={id} onChange={e=>choose(e.target.value)}><option value="">Select test</option>
 {tests.filter(t=>t.is_active&&[t.code,t.name].join(' ').toLowerCase().includes(query.toLowerCase())).map(t=><option key={t.id} value={t.id}>{t.code} · {t.name}</option>)}</select></div>
 {message&&<p role="status" className="p-2 bg-amber-50 text-amber-900">{message}</p>}
 {id&&review&&<>
 <form className="desk-row" onSubmit={rate}><input name="company" placeholder="Hospital or company" required/><input type="number" min="0" step="0.01" name="price" placeholder="Rate ₹" required/><button className="primary">Save rate</button></form>
 <p>{rates.filter(r=>r.test_id===+id).map(r=>r.company+' ₹'+r.price).join(' · ')}</p>
 <h3>{review.reviewed?'Reviewed by '+review.reviewed.reviewer+' · '+review.reviewed.created+' · '+review.reviewed.reference:'Awaiting laboratory review'}</h3>
 <p>Check missing values (—) against the method and approved SOP. Edit limits in Test Master. Review calculated results using independently validated examples.</p>
 <div className="desk-scroll"><table><thead><tr>{['Parameter','Unit','Method','Male','Female','Child','Text interval'].map(k=><th key={k}>{k}</th>)}</tr></thead>
 <tbody>{review.rows.map(p=><tr key={p.id}><td>{p.name}</td><td>{p.unit||'—'}</td><td>{p.method||'—'}</td>{['male','female','child'].map(g=><td key={g}>{p[g+'_min']??'—'} to {p[g+'_max']??'—'}</td>)}<td>{p.normal_text||'—'}</td></tr>)}</tbody></table></div>
 {review.issues.map((s,i)=><p key={i} className="text-red-700">{s}</p>)}
 {!review.rows.length?<p>Review individual component tests for profiles.</p>:<div className="desk-row"><input value={ref} onChange={e=>source(e.target.value)} placeholder="Signed approval / SOP reference"/><button className="primary" disabled={ref.trim().length<6||!!review.issues.length} onClick={approve}>Record approval</button></div>}
 </>}
 </>}
 </div></MasterDialog>}
 </>
}
function VisitActions({rows,queue}){
 const [visit,select]=useState(''),[data,set]=useState(null),[error,notice]=useState(''),[busy,wait]=useState(false),[tick,update]=useState(0);
 const path=queue?'/local/queue':'/local/ledger/'+visit;
 useEffect(()=>{let alive=true;const refresh=()=>{if(queue||visit)apiFetch(path).then(d=>{if(alive)set(d)}).catch(e=>notice(e.message))};
 refresh();const timer=setInterval(refresh,30000);return ()=>{alive=false;clearInterval(timer)}},[path,tick]);
 async function save(body,url=path,form){
  wait(true);notice('');
  try{await apiFetch(url,{method:'POST',body});form?.reset();update(x=>x+1);notice('Saved.')}catch(e){notice(e.message)}finally{wait(false)}
 }
 return <>
 <p>{queue?'Service messages only. Open each due draft manually, verify the recipient and send in WhatsApp. No automatic transmission.':'Separate adjustment ledger. Record completed refunds or credits. Original invoices, dues and cash reports remain unchanged. Reconcile separately.'}</p>
 <select className="border rounded p-2" value={visit} onChange={e=>{select(e.target.value);if(!queue)set(null);notice('')}}><option value="">Select visit</option>{rows.map(r=><option key={r.id} value={r.id}>{r.lab_no} · {r.patient_name} · {r.patient_uid}</option>)}</select>
 {visit&&<form key={visit} className="desk-row" onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const body=Object.fromEntries(new FormData(form));if(queue)body.due=new Date(body.due).toISOString();if(queue||confirm('Record '+body.kind+' ₹'+body.amount+'?'))save({...body,visit},path,form)}}>
 {queue?<><input required name="due" type="datetime-local"/><textarea required name="body" placeholder="Service message · English / ગુજરાતી / हिंदी" maxLength={1500}/><label><input type="checkbox" name="consent" required/> Recipient agreed</label></>:<>
 <select required name="kind"><option value=""></option><option>Refund</option><option>Credit</option><option>Redeemed</option></select><input required type="number" name="amount" step=".01" min=".01" placeholder="₹"/><input required name="note" placeholder="Reason and receipt reference"/></>}
 <button disabled={busy} className="primary">{queue?'Schedule reminder':'Record adjustment'}</button></form>}
 <p role="status">{error}</p>
 {!queue&&data&&<strong>Available patient credit ₹{data.credit}</strong>}
 <div className="desk-scroll"><table><tbody>{(queue?data||[]:data?.lines||[]).map(r=><tr key={r.id}><td>{r.lab_no}</td>
 {queue?<><td>{r.patient_name} · {r.phone}</td><td>{new Date(r.due).toLocaleString('en-IN')}</td><td>{r.body}</td><td>{r.status==='Queued'?<div className="desk-row">{r.changed?'Phone changed':Date.parse(r.due)<=Date.now()&&<><a href={'https://wa.me/'+r.phone+'?text='+encodeURIComponent(r.body)} target="_blank" rel="noreferrer">Open WhatsApp</a><button disabled={busy} onClick={()=>confirm('Confirm you sent this message in WhatsApp?')&&save({status:'Sent manually'},path+'/'+r.id)}>Mark sent</button></>}<button disabled={busy} onClick={()=>save({status:'Cancelled'},path+'/'+r.id)}>Cancel</button></div>:r.status}</td></>:<><td>{r.created}</td><td>{r.kind}</td><td>₹{r.paise/100}</td><td>{r.note}</td></>}<td>{r.staff}</td></tr>)}</tbody></table></div></>
}