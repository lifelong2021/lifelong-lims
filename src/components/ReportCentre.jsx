import {audit} from '../utils/reportAudit.js';
import {Layout,Trend,Breakdown} from './ReportDetails.jsx';
import React,{useState,useEffect} from 'react';
import {apiFetch,todayISO} from '../utils/api.js';
import {Grid} from './UtilityTools.jsx';
export const reportNames=['Tests report','Positive results · HIV / MP / HBsAg','Invoices','Yearly referrals','Diabetic ID list','Visit report','Dispatch report','Worksheet','Plate register','Comparative chart','Antibiogram register','Revenue report','Registration ledger','Critical value calls','Datasheet · SPSR','Reports to Excel','Reference range audit'];
export default function ReportCentre({rows,initial,admin}){
 const [type,set]=useState(initial),[from,start]=useState(todayISO().slice(0,4)+'-01-01'),[to,end]=useState(todayISO()),[q,search]=useState(''),[results,load]=useState(null),[logs,events]=useState([]),[err,error]=useState(''),[tick,refresh]=useState(0);
 const index=reportNames.indexOf(type);
 const detail=[0,1,4,7,8,9,10,14,15].includes(index);
 useEffect(()=>{
  let live=true;error('');load(null);
  if(!admin||!from||!to||from>to)return;
  const fetchRows=index===16?apiFetch('/desk/range-audit').then(audit):detail?apiFetch('/desk/results?from='+from+'&to='+to):Promise.resolve([]);
  const fetchLogs=index===13?apiFetch('/desk'):Promise.resolve({});
  Promise.all([fetchRows,fetchLogs]).then(([r,d])=>{if(live){load(r);events(d.records||[])}}).catch(e=>live&&error(e.message));
  return ()=>{live=false}
 },[from,to,type,tick,admin]);
 if(!admin)return <div className="p-4">Administrator access required.</div>;
 const visits=rows.filter(r=>r.reg_date>=from&&r.reg_date<=to);
 const match=r=>q.trim().toLowerCase().split(/\s+/).every(s=>Object.values(r).join(' ').toLowerCase().includes(s));
 const tests=results||[],signed=r=>['VERIFIED','APPROVED'].includes(r.Status);
 const distinct=arr=>[...new Map(arr.map(r=>[JSON.stringify(r),r])).values()];
 const flat=visits.map(r=>({Day:r.reg_date,Lab:r.lab_no,Patient:r.patient_name,Doctor:r.referred_by_name,Tests:r.test_codes,Gross:r.gross_total,Discount:r.discount_amount,Net:r.net_amount,Paid:r.paid_amount,Due:r.due_amount,Status:r.report_status}));
 let data=flat,tip='Amounts reflect current balances grouped by registration date.';
 if(detail){data=tests;tip='Recorded results, including drafts. Review status before using an export.'}
 if(index===0||index===7){data=distinct(tests.map(({Day,Lab,Patient,Test,Sample,Status})=>({Day,Lab,Patient,Test,Sample,Status})));tip='Orders by visit and sample.';if(index===7)data=data.filter(r=>!signed(r))}
 if(index===1){data=tests.filter(r=>signed(r)&&/\bhiv|hbs\s*ag|malar|\bm\.?p\.?\b/i.test(r.Test+' '+r.Parameter)&&/^(positive|reactive|detected|present)$/i.test(r.Result?.trim()));tip='Restricted register. Only verified records with exact positive text labels are listed. Confirm against the original report.'}
 if(index===4){data=tests.filter(r=>/hba1c|glucose|blood sugar|diabet/i.test(r.Test+' '+r.Parameter));tip='Glucose and HbA1c orders by visit ID. This list does not establish a diagnosis.'}
 if(index===3||index===11){
  const map=new Map();
  for(const r of flat){const label=index===3?r.Day.slice(0,4)+' · '+(r.Doctor||'Self'):r.Day;
   const group=map.get(label)||{[index===3?'Year / Doctor':'Day']:label,Visits:0,Gross:0,Discount:0,Net:0,Paid:0,Due:0};
   group.Visits++;for(const k of ['Gross','Discount','Net','Paid','Due'])group[k]=Math.round((group[k]+Number(r[k]||0))*100)/100;map.set(label,group)
  }data=[...map.values()]
 }
 if(index===5){data=visits.map(r=>({Date:r.reg_date,Time:r.reg_time,Lab:r.lab_no,Patient:r.patient_name,Doctor:r.referred_by_name,Visit:r.visit_by,Channel:r.channel,Tests:r.test_codes}));tip='Visit history by registration date.'}
 if(index===6){data=visits.map(r=>({Day:r.reg_date,Lab:r.lab_no,Patient:r.patient_name,Destination:r.dispatch_to,Status:r.dispatch_state||'Awaiting dispatch',Sent:r.report_sent_at}));tip='Latest dispatch status by visit.'}
 if(index===8||index===14)tip='Draft format. Confirm column mapping against the approved layout before use.';
 if(index===9)tip='Select verified visits to graph numeric results in visit order.';
 if(index===10){data=tests.filter(r=>signed(r)&&/antibiogram|susceptibility|sensitivity|culture/i.test(r.Test+' '+r.Parameter));tip='Summary of existing verified categorical records.'}
 if(index===13){data=logs.filter(r=>r.kind==='Critical call'&&r.created.slice(0,10)>=from&&r.created.slice(0,10)<=to).map(r=>({Date:r.created,Item:r.item,Action:r.action,Note:r.note,Staff:r.staff}));tip='Manually logged critical calls by call date.'}
 if(index===16){data=tests;tip=tests.length+' active numeric fields · '+tests.filter(r=>r.Review.includes('No interval')).length+' without intervals. Setup checks only. Confirm with the laboratory SOP in F8. Date filters do not apply.'}
 return <div className="ll-panel"><div className="ll-actions"><h2>Report centre</h2><button onClick={()=>refresh(tick+1)}>Refresh</button></div>
 <div className="ll-form"><label>Report<select value={type} onChange={e=>{set(e.target.value);search("");load(null)}}>{reportNames.map(t=><option key={t}>{t}</option>)}</select></label><label>Search rows<input value={q} onChange={e=>search(e.target.value)}/></label><label>From<input type="date" value={from} onChange={e=>start(e.target.value)}/></label><label>To<input type="date" value={to} onChange={e=>end(e.target.value)}/></label></div>
 <p>{tip}</p>{!from||!to||from>to?'Check the date range.':err||(!results?'Loading…':index===9?<Trend data={data.filter(match)} visits={visits}/>:index===10?<Breakdown data={data.filter(match)}/>:index===8||index===14?<Layout key={type} plate={index===8} data={data.filter(match)}/>:<Grid title={type+' · '+from+' to '+to} data={data.filter(match)}/>)}</div>
}
