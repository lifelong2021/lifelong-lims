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
 ['Cash close',Wallet,'Cash closing'],['Summary',Wallet,'Revenue'],['Audit',History,'Audit trail']];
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
 const latest=new Map([...entries].reverse().map(r=>[r.item,r]));
 const choices=sample?data.stages:actions[kind]||[];
 const matches=r=>Object.values(r).join(' ').toLowerCase().includes(q.trim().toLowerCase());
 const visits=registrations.filter(r=>!patient||kind!=='Dispatch'||['VERIFIED','APPROVED'].includes(r.report_status));
 const names=new Map((sample?data.samples:visits).map(r=>[String(r.id),[r.lab_no,r.patient_name,r.test_name].filter(Boolean).join(' · ')]));
 const orders=data.samples.map(s=>({order:s.id,lab:s.lab_no,patient:s.patient_name,date:s.reg_date,test:s.test_name,specimen:s.sample_type,priority:s.priority,status:latest.get(String(s.id))?.action||'Unrecorded'})).filter(r=>matches(r)&&(!stage||r.status===stage));
 const balance=[...latest].map(([item])=>{const lines=entries.filter(e=>e.item===item);const due=lines.find(e=>e.due)?.due;return {item,balance:+lines.reduce((n,x)=>n+x.amount,0).toFixed(3),expiry:due,status:due&&due<todayISO()?'Expired':'In date / check lot'}}).filter(matches);
 const logs=(report?(summary[view]||[]):audit?(view==='changes'?data.audit:data.system):entries.map(({created,item,action,amount,due,note,staff})=>({created,item:names.get(item)||item,action,amount,due,note,staff}))).filter(matches);
 const bind=k=>({value:form[k]??'',onChange:e=>setForm({...form,[k]:e.target.value})});
 async function save(e){e.preventDefault();setBusy(true);
 try{await apiFetch('/desk',{method:'POST',body:{...form,kind,action:form.action||choices[0]}});
 setForm({});setMsg('Entry saved');await load();if(kind==='Dispatch')onRefresh()}catch(e){setMsg(e.message)}finally{setBusy(false)}}
 function table(rows,select){
   if(!rows.length)return <div className="desk-empty">No matching records</div>;
   return <div className="desk-scroll"><table><thead><tr>{Object.keys(rows[0]).map(k=><th key={k}>{k.replaceAll('_',' ')}</th>)}</tr></thead>
   <tbody>{rows.map((r,i)=><tr key={i} className={select?'selectable':''} onClick={()=>select?.(r)}>{Object.entries(r).map(([k,v])=><td key={k} className={['Expired','Rejected','Fail','STAT'].includes(v)?'text-rose-700 font-bold':''}>{v??'—'}</td>)}</tr>)}</tbody></table></div>
 }
 return <div className="desk-layout"><aside><h3>Laboratory</h3>{panels.filter(([key])=>user?.role==='ADMIN'||(key!=='Audit'&&(!['Cash close','Summary'].includes(key)||user?.permissions?.can_view_accounts))).map(([k,Icon,label])=><button key={k} data-testid={'desk-'+k} className={kind===k?'active':''} onClick={()=>{setKind(k);setForm({});setStage('');setQ('');setView('byDoctor');setMsg('')}}><Icon size={16}/>{label}</button>)}</aside>
 <section><div className="desk-row"><h2>{panels.find(x=>x[0]===kind)[2]}</h2><input type="search" placeholder="Find a record" value={q} onChange={e=>setQ(e.target.value)}/>
 {sample&&<select value={stage} onChange={e=>setStage(e.target.value)}><option value="">All stages</option>{['Unrecorded',...choices].map(x=><option key={x}>{x}</option>)}</select>}
 <button onClick={()=>exportRows(sample?orders:logs,kind)}><Download size={14}/> CSV</button></div>
 {msg&&<div role="status" className="p-2 text-sm bg-amber-50">{msg}</div>}
 {report&&<div className="desk-row">{['from','to'].map(k=><label key={k}>{k}<input type="date" value={period[k]} onChange={e=>setPeriod({...period,[k]:e.target.value})}/></label>)}<select value={view} onChange={e=>setView(e.target.value)}><option value="byDoctor">By doctor · net</option><option value="byTest">By test · gross</option></select></div>}
 {audit&&<div className="desk-row"><button onClick={()=>setView('system')}>System activity</button><button onClick={()=>setView('changes')}>Edited results</button><small>Latest 500 events · IST</small></div>}
 {!audit&&!report&&<form className="desk-row" onSubmit={save}><label>{sample?'Order':patient?'Visit':labels[kind]}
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
 </section></div>
}
