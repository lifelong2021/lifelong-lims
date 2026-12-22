import React,{useState,useEffect} from 'react';
import {apiFetch,todayISO} from '../utils/api.js';
import {FlaskConical,Boxes,ClipboardCheck,Activity,Phone,Send,Wallet,History,Download} from 'lucide-react';

export function exportRows(rows,name){
  if(!rows.length)return;
  const cell=v=>{let s=String(v??'');if(/^\s*[=+@-]/.test(s)&&!Number.isFinite(Number(s)))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
  const keys=Object.keys(rows[0]);
  const csv=[keys,...rows.map(r=>keys.map(k=>r[k]))].map(r=>r.map(cell).join(',')).join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download=name+'-'+todayISO()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
const panels=[
 ['Sample',FlaskConical,'Samples'],['Dispatch',Send,'Dispatch'],['Critical call',Phone,'Critical calls'],
 ['Inventory',Boxes,'Inventory'],['Quality',ClipboardCheck,'Quality control'],['Equipment',Activity,'Equipment'],
 ['Cash close',Wallet,'Cash closing'],['Summary',Wallet,'Revenue'],['Reminders',Activity,'Due & expiring'],['Office',Wallet,'Staff & suppliers'],['Finance',Wallet,'Monthly accounts'],['Audit',History,'Audit trail']];
const actions={Dispatch:['Awaiting dispatch','Dispatched','Returned'],Inventory:['Received','Used','Discarded'],Quality:['Pass','Fail','Repeat'],Equipment:['Serviced','Calibration','Breakdown','Repair'], 'Critical call':['Called','Acknowledged','No response','Escalated'],'Cash close':['Counted','Reconciled']};
const labels={Inventory:'Reagent · lot · unit',Equipment:'Instrument',Quality:'Control · level · lot','Cash close':'Date / shift'};
export default function Operations({registrations,user,onReport,onRefresh}){
 const [kind,setKind]=useState('Sample'),[data,setData]=useState({records:[],samples:[],stages:[],audit:[],system:[]});
 const [form,setForm]=useState({}),[q,setQ]=useState(''),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false);
 const [period,setPeriod]=useState({from:todayISO().slice(0,8)+'01',to:todayISO()}),[summary,setSummary]=useState({}),[view,setView]=useState('byDoctor');
 const [stage,setStage]=useState('');
 const load=()=>apiFetch('/desk').then(setData).catch(e=>setMsg(e.message));
 useEffect(()=>{load()},[]);
 useEffect(()=>{if(kind==='Summary'){let stop=false;apiFetch('/desk/summary?'+new URLSearchParams(period)).then(s=>{if(!stop)setSummary(s)}).catch(e=>setMsg(e.message));return ()=>{stop=true}}},[period,kind]);
 const sample=kind==='Sample',patient=['Dispatch','Critical call'].includes(kind),stock=kind==='Inventory',audit=kind==='Audit',report=kind==='Summary';
 const entries=data.records.filter(r=>r.kind===kind);
 const events=new Map();
 for(const r of data.records)if(['Inventory','Equipment'].includes(r.kind)){
  const key=r.kind+' · '+r.item;
  const a=events.get(key)||{kind:r.kind,item:r.item,due:'',remaining:r.kind==='Inventory'?0:'—'};
  if(!a.due&&r.due)a.due=r.due;
  if(r.kind==='Inventory')a.remaining=+(a.remaining+r.amount).toFixed(3);
  events.set(key,a);
 }
 const dueRows=[...events.values()].filter(a=>a.due&&a.remaining!==0).map(a=>({...a,days:(Date.parse(a.due)-Date.parse(todayISO()))/86400000})).filter(a=>a.days<=30&&matchesDue(a)).sort((a,b)=>a.days-b.days);
 function matchesDue(a){return a.item.toLowerCase().includes(q.trim().toLowerCase())}
 const latest=new Map([...entries].reverse().map(r=>[r.item,r]));
 const choices=sample?data.stages:actions[kind]||[];
 const matches=r=>Object.values(r).join(' ').toLowerCase().includes(q.trim().toLowerCase());
 const visits=registrations.filter(r=>!patient||kind!=='Dispatch'||['VERIFIED','APPROVED'].includes(r.report_status));
 const names=new Map((sample?data.samples:visits).map(r=>[String(r.id),[r.lab_no,r.patient_name,r.test_name].filter(Boolean).join(' · ')]));
 const orders=data.samples.map(s=>({order:s.id,lab:s.lab_no,patient:s.patient_name,date:s.reg_date,test:s.test_name,specimen:s.sample_type,priority:s.priority,status:latest.get(String(s.id))?.action||'Unrecorded'})).filter(r=>matches(r)&&(!stage||r.status===stage));
 const balance=[...latest].map(([item])=>{const lines=entries.filter(e=>e.item===item);const due=lines.find(e=>e.due)?.due;return {item,balance:+lines.reduce((n,x)=>n+x.amount,0).toFixed(3),expiry:due,status:due&&due<todayISO()?'Expired':'In date / check lot'}}).filter(matches);
 const logs=kind==='Reminders'?dueRows:(report?(summary[view]||[]):audit?(view==='changes'?data.audit:data.system):entries.map(({created,item,action,amount,due,note,staff})=>({created,item:names.get(item)||item,action,amount,due,note,staff}))).filter(matches);
 const bind=k=>({value:form[k]??'',onChange:e=>setForm({...form,[k]:e.target.value})});
 async function save(e){e.preventDefault();setBusy(true);
 try{await apiFetch('/desk',{method:'POST',body:{...form,kind,action:form.action||choices[0]}});
 setForm({});setMsg('Entry saved');await load();if(kind==='Dispatch')onRefresh()}catch(e){setMsg(e.message)}finally{setBusy(false)}}
 function table(rows,select){
   if(!rows.length)return <div className="desk-empty">No matching records</div>;
   return <div className="desk-scroll"><table><thead><tr>{Object.keys(rows[0]).map(k=><th key={k}>{k.replaceAll('_',' ')}</th>)}</tr></thead>
   <tbody>{rows.map((r,i)=><tr key={i} className={select?'selectable':''} onClick={()=>select?.(r)}>{Object.entries(r).map(([k,v])=><td key={k} className={['Expired','Rejected','Fail','STAT'].includes(v)?'text-rose-700 font-bold':''}>{v??'—'}</td>)}</tr>)}</tbody></table></div>
 }
 return <div className="desk-layout"><aside><h3>Laboratory</h3>{panels.filter(([key])=>user?.role==='ADMIN'||(!['Audit','Office','Finance'].includes(key)&&(!['Cash close','Summary'].includes(key)||user?.permissions?.can_view_accounts))).map(([k,Icon,label])=><button key={k} data-testid={'desk-'+k} className={kind===k?'active':''} onClick={()=>{setKind(k);setForm({});setStage('');setQ('');setView('byDoctor');setMsg('')}}><Icon size={16}/>{label}</button>)}</aside>
 {['Office','Finance'].includes(kind)?<Office key={kind} finance={kind==='Finance'} table={table}/>:<section><div className="desk-row"><h2>{panels.find(x=>x[0]===kind)[2]}</h2><input type="search" placeholder="Find a record" value={q} onChange={e=>setQ(e.target.value)}/>
 {sample&&<select value={stage} onChange={e=>setStage(e.target.value)}><option value="">All stages</option>{['Unrecorded',...choices].map(x=><option key={x}>{x}</option>)}</select>}
 <button onClick={()=>exportRows(sample?orders:logs,kind)}><Download size={14}/> CSV</button></div>
 {msg&&<div role="status" className="p-2 text-sm bg-amber-50">{msg}</div>}
 {report&&<div className="desk-row">{['from','to'].map(k=><label key={k}>{k}<input type="date" value={period[k]} onChange={e=>setPeriod({...period,[k]:e.target.value})}/></label>)}<select value={view} onChange={e=>setView(e.target.value)}><option value="byDoctor">By doctor · net</option><option value="byTest">By test · gross</option></select></div>}
 {audit&&<div className="desk-row"><button onClick={()=>setView('system')}>System activity</button><button onClick={()=>setView('changes')}>Edited results</button><small>Latest 500 events · IST</small></div>}
 {kind==='Reminders'&&<p className="text-sm p-3">Next 30 days · negative days indicate overdue maintenance or expired lots. Record each reagent lot under a distinct item name.</p>}
 {kind==='Quality'&&<ControlChart entries={entries}/>}
 {!audit&&!report&&kind!=='Reminders'&&<form className="desk-row" onSubmit={save}><label>{sample?'Order':patient?'Visit':labels[kind]}
 {sample||patient?<select required {...bind('item')}><option value="">Select {kind==='Dispatch'?'verified visit':'record'}</option>{[...names].filter(([id,s])=>id===form.item||s.toLowerCase().includes(q.toLowerCase())).map(([id,s])=><option key={id} value={id}>{s}</option>)}</select>:<input required list="desk-items" {...bind('item')}/>}</label>
 <datalist id="desk-items">{[...latest.keys()].map(x=><option key={x}>{x}</option>)}</datalist>
 <label>Action<select {...bind('action')}>{choices.map(x=><option key={x}>{x}</option>)}</select></label>
 {['Inventory','Quality','Cash close'].includes(kind)&&<label>{stock?'Quantity':kind==='Quality'?'Control value':'Counted ₹'}<input type="number" step="any" required={kind!=='Quality'} {...bind('amount')}/></label>}
 {['Inventory','Equipment','Quality'].includes(kind)&&<label>{stock?'Lot expiry':'Next due'}<input type="date" {...bind('due')}/></label>}
 <label>{kind==='Critical call'?'Contact and read-back':'Note / reason'}<input {...bind('note')}/></label>
 <button className="primary" disabled={busy}>Save entry</button></form>}
 {sample&&<><h3>Orders · select a row to update</h3>{table(orders,r=>setForm({item:String(r.order)}))}</>}
 {stock&&<><h3>Stock on hand</h3>{table(balance,r=>setForm({item:r.item}))}</>}
 <h3>{report?'Registration totals':audit?'Activity':'History'} · {logs.length}</h3>{table(logs)}
 </section>}</div>
}

function Office({table,finance}){
 const [store,set]=useState({}),[msg,report]=useState(''),[busy,wait]=useState(false),[kind,select]=useState(finance?'Monthly':'Employee');
 const refresh=()=>apiFetch('/desk/office').then(set).catch(e=>report(e.message));
 useEffect(()=>{refresh()},[]);
 const master=['Employee','Supplier'].includes(kind),ledger=kind==='Supplier ledger';
 const contacts=(store.contacts||[]).filter(c=>c.kind===(ledger?'Supplier':'Employee'));
 const annual=Object.values((store.months||[]).reduce((all,m)=>{
  const year=m.month.slice(0,4),r=all[year]??={year};
  for(const k of Object.keys(m))if(k!=='month')r[k]=Math.round(((r[k]||0)+m[k])*100)/100;
  return all;
 },{}));
 const rows=finance?(kind==='Monthly'?store.months:annual):master?store.contacts?.filter(c=>c.kind===kind):ledger?store.ledger:store.days;
 async function save(e){
  e.preventDefault();const form=e.currentTarget;
  const body={kind,...Object.fromEntries(new FormData(form))};wait(true);
  try{await apiFetch('/desk/office',{method:'POST',body});form.reset();report('Saved · '+kind);await refresh()}catch(e){report(e.message)}finally{wait(false)}
 }
 return <section><div className="desk-row">{(finance?['Monthly','Yearly']:['Employee','Attendance','Supplier','Supplier ledger']).map(x=><button key={x} disabled={busy} className={x===kind?'primary':''} onClick={()=>{select(x);report('')}}>{x}</button>)}
 <button onClick={()=>exportRows(rows||[],kind)}>Export CSV</button></div>
 {finance?<p className="text-sm p-3">₹ · Cash surplus includes recorded receipts plus other income less recorded expenses. Supplier ledger and salary slips are tracked separately.</p>:
 <form className="desk-row" key={kind} onSubmit={save}>
 {master?<><label>Code<input required name="code"/></label><label>Name<input required name="name"/></label><label>Phone<input name="phone"/></label></>:
 <><select name="contact" required><option value="">Choose {ledger?'supplier':'employee'}</option>{contacts.map(c=><option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}</select>
 <input type="date" name="day" defaultValue={todayISO()} required/>
 <select name="status" required><option value=""></option>{(ledger?['Invoice','Payment']:['Present','Absent','Leave','Half day','Holiday']).map(x=><option key={x}>{x}</option>)}</select>
 {ledger&&<><input name="reference" required placeholder="Reference number"/><input name="amount" type="number" step="0.01" min="0.01" required placeholder="Amount ₹"/></>}</>}
 <button disabled={busy} className="primary">{kind==='Attendance'?'Save or update day':'Add record'}</button></form>}
 <p role="status" className="p-2 text-sky-800">{msg}</p>
 {ledger&&<><h3>Outstanding by supplier · ₹</h3>{table(store.balances||[])}</>}
 <h3>{kind}</h3>{table(rows||[])}</section>
}
function ControlChart({entries}){
 const [item,set]=useState('');
 const rows=entries.filter(e=>e.item===item&&e.amount!=null).slice(0,30).reverse();
 const values=rows.map(r=>r.amount);
 const min=Math.min(...values),max=Math.max(...values),span=max-min;
 const xy=rows.map((r,i)=>[60+660*i/Math.max(rows.length-1,1),span?135-(r.amount-min)*110:80]);
 return <div className="border bg-white rounded-xl p-3">
 <div className="desk-row"><strong>Control trend</strong><select value={item} onChange={e=>set(e.target.value)}><option value="">Choose a control and lot</option>
 {[...new Set(entries.map(e=>e.item))].map(k=><option key={k}>{k}</option>)}</select><small>Last 30 numeric readings · entry order</small></div>
 {rows.length>0&&<svg viewBox="0 0 780 170" className="w-full max-h-56" role="img" aria-label={'Control trend '+item}>
 <path d="M55 20V140H735" fill="none" stroke="#94a3b8"/><text x="2" y="26" fontSize="11">{max}</text><text x="2" y="135" fontSize="11">{min}</text>
 <polyline points={xy.map(p=>p.join(',')).join(' ')} fill="none" stroke="#0284c7" strokeWidth="2"/>
 {rows.map((r,i)=><circle key={r.id} cx={xy[i][0]} cy={xy[i][1]} r="5" fill={r.action==='Fail'?'#be123c':r.action==='Pass'?'#0f766e':'#ca8a04'}><title>{r.created} · {r.amount} · {r.action}</title></circle>)}
 <text x="60" y="159" fontSize="11">{rows[0].created}</text><text x="720" textAnchor="end" y="159" fontSize="11">{rows.at(-1).created}</text></svg>}</div>
}