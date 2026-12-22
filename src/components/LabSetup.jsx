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
 <div className="bg-teal-900 text-white px-4 py-1 text-xs flex items-center gap-4"><strong>LOCAL LAB</strong><span>Manual entry · This PC only</span><span className="ml-auto">See Connections for device status</span>{admin&&<button className="rounded bg-white text-teal-900 px-3 py-1 font-bold" onClick={()=>show(true)}>Lab setup</button>}</div>
 {open&&<MasterDialog label="Lab setup" close={close}><div className="ll-panel">
 <div className="desk-row"><h2>Test approval &amp; corporate rates</h2><button onClick={close}>Close</button></div>
 <div className="desk-row">{['Test approval','Refunds & credit','WhatsApp schedule','Branches','Report access','Connections'].map(p=><button key={p} onClick={()=>tab(p)} className={page===p?'primary':''}>{p}</button>)}</div>
 {page==='Branches'||page==='Report access'||page==='Connections'?<Management key={page} page={page} rows={rows}/>:page!=='Test approval'?<VisitActions key={page} rows={rows} queue={page==='WhatsApp schedule'}/>:<>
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
 const [cloud,setCloud]=useState(false),[automatic,auto]=useState(false);
 useEffect(()=>{if(queue)apiFetch('/local/connections').then(x=>setCloud(x.find(r=>r.cloud))).catch(e=>notice(e.message))},[queue]);
 const path=queue?'/local/queue':'/local/ledger/'+visit;
 useEffect(()=>{let alive=true;const refresh=()=>{if(queue||visit)apiFetch(path).then(d=>{if(alive)set(d)}).catch(e=>notice(e.message))};
 refresh();const timer=setInterval(refresh,30000);return ()=>{alive=false;clearInterval(timer)}},[path,tick]);
 async function save(body,url=path,form){
  wait(true);notice('');
  try{await apiFetch(url,{method:'POST',body});form?.reset();update(x=>x+1);notice('Saved.');window.dispatchEvent(new Event('ledger-posted'))}catch(e){notice(e.message)}finally{wait(false)}
 }
 return <>
 <p>{queue?'Service messages only. Open each due draft manually, verify the recipient and send in WhatsApp. Automatic delivery requires a configured business template and separate opt-in.':'Refunds reduce net charges and receipts. Credits reduce charges without moving cash. Redeem against another unpaid visit with the same patient ID. Posting locks invoice edits.'}</p>
 <select className="border rounded p-2" value={visit} onChange={e=>{select(e.target.value);if(!queue)set(null);notice('')}}><option value="">Select visit</option>{rows.map(r=><option key={r.id} value={r.id}>{r.lab_no} · {r.patient_name} · {r.patient_uid}</option>)}</select>
 {visit&&<form key={visit} className="desk-row" onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const body=Object.fromEntries(new FormData(form));if(queue)body.due=new Date(body.due).toISOString();if(queue&&automatic){if(confirm('Schedule automatic WhatsApp template delivery to this recipient?'))save({visit,due:body.due,consent:!!body.consent},'/local/automatic',form);return}if(queue||confirm('Record '+body.kind+' ₹'+body.amount+'?'))save({...body,visit},path,form)}}>
 {queue?<><input required name="due" type="datetime-local"/>{cloud&&<label><input type="checkbox" checked={automatic} onChange={e=>auto(e.target.checked)}/> Auto-send approved template</label>}{!automatic&&<textarea required name="body" placeholder="Service message · English / ગુજરાતી / हिंदी" maxLength={1500}/>}<label><input type="checkbox" name="consent" required/> Recipient agreed</label></>:<>
 <select required name="kind"><option value=""></option><option>Refund</option><option>Credit</option><option>Redeemed</option></select><select name="mode" aria-label="Refund channel"><option value="Cash">Cash refund</option><option value="Online">Online refund</option></select><input required type="number" name="amount" step=".01" min=".01" placeholder="₹"/><input required name="note" placeholder="Reason and receipt reference"/></>}
 <button disabled={busy} className="primary">{queue?(automatic?'Schedule delivery':'Schedule reminder'):'Record adjustment'}</button></form>}
 <p role="status">{error}</p>
 {!queue&&data&&<strong>Net ₹{data.net} · Paid ₹{data.paid} · Due ₹{data.due} · Credit ₹{data.credit}</strong>}
 <div className="desk-scroll"><table><tbody>{(queue?data||[]:data?.lines||[]).map(r=><tr key={r.id}><td>{r.lab_no}</td>
 {queue?<><td>{r.patient_name} · {r.phone}</td><td>{new Date(r.due).toLocaleString('en-IN')}</td><td>{r.body}</td><td>{r.status==='Queued'?<div className="desk-row">{r.automatic?'Automatic':r.changed?'Phone changed':Date.parse(r.due)<=Date.now()&&<><a href={'https://wa.me/'+r.phone+'?text='+encodeURIComponent(r.body)} target="_blank" rel="noreferrer">Open WhatsApp</a><button disabled={busy} onClick={()=>confirm('Confirm you sent this message in WhatsApp?')&&save({status:'Sent manually'},path+'/'+r.id)}>Mark sent</button></>}<button disabled={busy} onClick={()=>save({status:'Cancelled'},path+'/'+r.id)}>Cancel</button></div>:r.status}</td></>:<><td>{r.created}</td><td>{r.kind}</td><td>₹{r.paise/100}</td><td>{r.note}</td></>}<td>{r.staff}</td></tr>)}</tbody></table></div></>
}
function Management({page,rows}){
 const [data,set]=useState([]),[message,note]=useState(''),[code,pass]=useState(''),[busy,wait]=useState(false);
 const branch=page==='Branches',connections=page==='Connections';
 const url=connections?'/local/connections':branch?'/local/branches':'/local/passes';
 const load=()=>apiFetch(url+(branch?'/summary':'')).then(set).catch(e=>note(e.message));
 useEffect(()=>{load()},[]);
 async function send(path,body){
  wait(true);note('');pass('');
  try{const r=await apiFetch(path,{method:'POST',body});pass(r.code||'');if(branch)window.dispatchEvent(new Event('branches-changed'));await load()}catch(e){note(e.message)}finally{wait(false)}
 }
 if(connections)return <><Instrument/><p>{message}</p>{data.map(d=><div className="desk-row" key={d.title}><strong>{d.title}</strong> {d.state}</div>)}</>;
 return <>
 <p>{branch?'Branches share the same patient directory and Lab ID series. Totals cover all dates.':'Verify the recipient before sharing a code. Each code opens one verified result summary once for 15 minutes. Use a separate browser profile on this PC.'}</p>
 <form className="desk-row" onSubmit={e=>{e.preventDefault();send(url,Object.fromEntries(new FormData(e.currentTarget)))}}>
 {branch?<input required maxLength={80} name="name" placeholder="Branch name"/>:<><select name="visit" required><option value="">Choose verified report</option>{rows.filter(r=>['APPROVED','VERIFIED'].includes(r.report_status)).map(r=><option key={r.id} value={r.id}>{r.lab_no} · {r.patient_name} · {r.referred_by_name}</option>)}</select>
 <select name="audience"><option>Patient</option><option>Doctor</option></select></>}
 <button className="primary" disabled={busy}>{branch?'Add branch':'Issue one-time code'}</button></form>
 <p role="status">{message}</p>
 {!branch&&<div className="desk-row"><a href="/patient" target="_blank" rel="noreferrer">Patient portal</a><a href="/doctor" target="_blank" rel="noreferrer">Doctor portal</a>{code&&<code className="font-bold select-all">{code}</code>}</div>}
 <div className="desk-scroll"><table><thead><tr>{(branch?['Branch','Visits','Billed ₹','Due ₹']:['Lab ID','Access','Issued by','Status']).map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>{data.map(d=><tr key={d.id}>{branch?<><td>{d.name}</td><td>{d.visits}</td><td>{d.billed}</td><td>{d.due}</td></>:<><td>{d.lab_no}</td><td>{d.audience}</td><td>{d.issued_by}</td><td>{d.used?'Used':d.revoked?'Withdrawn':d.expires<Date.now()?'Expired':<button disabled={busy} onClick={()=>{pass('');send(url+'/'+d.id+'/revoke',{})}}>Revoke</button>}</td></>}</tr>)}</tbody></table></div>
 </>
}
export function Viewer({audience}){
 const [report,set]=useState(null),[error,note]=useState('');
 useEffect(()=>{if(!report)return;const timer=setTimeout(()=>set(null),180000);const clear=()=>set(null);window.addEventListener('pagehide',clear);return ()=>{clearTimeout(timer);window.removeEventListener('pagehide',clear)}},[report]);
 async function open(e){
  e.preventDefault();const form=e.currentTarget;note('');
  try{const response=await fetch('/view/redeem',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:form.elements.code.value,audience})});const data=await response.json();form.reset();if(!response.ok)throw Error(data.error);set(data)}catch(e){note(e.message)}
 }
 return <main className="min-h-screen bg-slate-100 p-5"><section className="mx-auto max-w-4xl bg-white shadow rounded-xl overflow-hidden"><header className="bg-slate-900 text-white p-5">Lifelong Clinical Laboratory · {audience} portal</header>
 {!report?<form className="desk-row p-6" onSubmit={open}><label>One-time access code <input type="password" name="code" required autoComplete="off"/></label><button className="primary">View results</button><p>{error}</p></form>:<div className="p-5"><div className="desk-row"><b>{report.name} · {report.lab} · {report.date}</b><button onClick={()=>set(null)}>Close results</button></div><p>Verified result summary · Consult the signed report for interpretation. Closes in three minutes.</p>
 <div className="desk-scroll"><table><thead><tr>{['Test','Parameter','Result','Unit','Range','Flag'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{report.rows.map((r,i)=><tr key={i}>{Object.values(r).map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div></div>}
 </section></main>
}
function Instrument(){
 const [items,set]=useState([]),[view,result]=useState(null),[message,note]=useState('');
 const refresh=()=>apiFetch('/local/instrument').then(set).catch(e=>note(e.message));
 useEffect(()=>{refresh()},[]);
 async function preview(body){
  note('');result(null);
  try{result(await apiFetch('/local/instrument',{method:'POST',body}))}catch(e){note(e.message)}
 }
 return <><h3>Mindray BC-20s · received results</h3>
 <p>Review only. Raw values stay separate from patient reports. Compare the sample ID, units and values against the analyzer printout.</p>
 <div className="desk-row"><button onClick={()=>preview({simulate:true})}>View example message</button>
 <input type="file" accept=".txt,.hl7,.oru" onChange={async e=>{const file=e.target.files[0];if(file&&file.size<=2000000)preview({raw:await file.text()});else note('Select a file up to 2 MB.')}}/>
 <button onClick={refresh}>Refresh inbox</button><select value="" onChange={e=>preview({id:e.target.value})}><option value="">Received ({items.length})</option>{items.map(i=><option key={i.id} value={i.id}>{i.sample_id} · {i.received_at}</option>)}</select></div>
 {message}{view&&<><strong>Sample {view.sample}</strong><div className="desk-scroll"><table><thead><tr>{['Label','Code','Raw value','Unit','Flag'].map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>{view.items.map((r,i)=><tr key={i}>{Object.values(r).map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div></>}</>
}