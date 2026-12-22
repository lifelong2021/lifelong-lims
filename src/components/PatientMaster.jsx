import React,{useEffect,useState} from 'react';
import {apiFetch,formatCurrency} from '../utils/api.js';
import {mobile} from '../utils/mobile.js';
import MasterDialog from './MasterDialog.jsx';
import {exportRows} from './Operations.jsx';

export default function PatientMaster({rows,admin,refresh,edit,report}){
 const [q,search]=useState(''),[from,start]=useState(''),[to,end]=useState(''),[prefs,setPrefs]=useState([]),[view,select]=useState(null),[only,filter]=useState(false),[page,go]=useState(0);
 useEffect(()=>{refresh();if(admin)apiFetch('/desk/preferences').then(setPrefs).catch(e=>alert(e.message))},[]);
 const status=new Map(prefs.map(p=>[p.phone,p]));
 const terms=q.trim().toLowerCase().split(/\s+/);
 const hits=rows.filter(r=>{
  if((from&&r.reg_date<from)||(to&&r.reg_date>to)||(only&&!status.get(mobile(r.phone))?.allowed))return false;
  const text=[...Object.values(r),mobile(r.phone)].join(' ').toLowerCase();
  return terms.every(word=>text.includes(word));
 });
 const unique=new Set(hits.map(r=>mobile(r.phone)).filter(Boolean));
 const approved=[...unique].filter(n=>status.get(n)?.allowed).length;
 const number=mobile(view?.phone),pref=status.get(number);
 async function change(){
   if(!confirm(pref?.allowed?'Stop WhatsApp offers for this number across all visits?':'Confirm the owner of this number explicitly agreed to receive WhatsApp offers from Lifelong. This applies to all visits sharing this number.'))return;
   try{setPrefs(await apiFetch('/desk/preferences',{method:'POST',body:{phone:number,allowed:!pref?.allowed}}))}catch(e){alert(e.message)}
 }
 async function download(offers){
   if(!confirm(offers?'Export opted-in numbers from these results?':'Export the filtered contact directory? It includes numbers without offer consent. Use only the offers file for promotions.'))return;
   try{
    const data=await apiFetch('/desk/mobiles',{method:'POST',body:{ids:hits.map(r=>r.id),offers}});
    if(!data.length)return alert('No eligible numbers.');
    exportRows(data.map(Mobile=>({Mobile})),offers?'Offer-opt-ins':'Directory-no-marketing');
   }catch(e){alert(e.message)}
 }
 const pages=Math.max(1,Math.ceil(hits.length/50)),index=Math.min(page,pages-1);
 const fields=view?[['Lab ID',view.lab_no],['Barcode',view.barcode],['Visit',view.reg_date+' '+view.reg_time],['Age',view.age+' '+view.age_unit],['Gender',view.gender],['Mobile',view.phone],['Email',view.email],['Address',view.address],['Referred by',view.referred_by_name],['Tests',view.test_codes],['Report',view.report_status],['Payment',view.payment_status],['Net',formatCurrency(view.net_amount)],['Due',formatCurrency(view.due_amount)],['Notes',view.notes]]:[];
 return <section className="patients p-4 space-y-3 text-sm text-slate-800">
 <div className="flex items-center flex-wrap gap-2"><div className="mr-auto"><h1 className="text-lg font-bold">Patient Master</h1>
 <p className="text-xs text-slate-600">{hits.length} visits · {unique.size} unique Indian mobiles {admin&&' · '+approved+' opted in'}</p></div>
 <button onClick={refresh}>Refresh</button>
 {admin&&<><button disabled={!unique.size} onClick={()=>download(false)}>Mobile directory CSV</button><button disabled={!approved} className="action" onClick={()=>download(true)}>WhatsApp offers CSV</button></>}</div>
 <div className="flex gap-2 flex-wrap items-center" onChange={()=>go(0)}>
 <input type="search" className="flex-1 min-w-52" placeholder="Search name, mobile, Lab ID, barcode, doctor, test, area…" value={q} onChange={e=>search(e.target.value)}/>
 From <input type="date" value={from} onChange={e=>start(e.target.value)}/> To <input type="date" value={to} onChange={e=>end(e.target.value)}/>
 {admin&&<label><input type="checkbox" checked={only} onChange={e=>filter(e.target.checked)}/> Offers opt-in only</label>}
 <button onClick={()=>{search('');start('');end('');filter(false);go(0)}}>Clear</button></div>
 <div className="overflow-auto bg-white border border-slate-200 rounded-xl"><table className="w-full text-left text-xs"><thead className="bg-slate-100"><tr>{['Visit','Patient','Mobile','Doctor','Tests','Report','Due',''].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{hits.slice(index*50,index*50+50).map(r=><tr key={r.id} onDoubleClick={()=>select(r)}><td>{r.patient_uid}<br/>{r.lab_no}<br/>{r.reg_date}</td><td><b>{r.patient_name}</b><br/>{r.age} {r.age_unit} · {r.gender}</td><td>{r.phone||'—'}{status.get(mobile(r.phone))?.allowed?<div className="text-teal-700">Opted in</div>:null}</td><td>{r.referred_by_name}</td><td className="max-w-56">{r.test_codes}</td><td>{r.report_status}</td><td>{formatCurrency(r.due_amount)}</td><td><button onClick={()=>select(r)}>Details</button></td></tr>)}</tbody></table>
 {!hits.length&&<p className="p-6 text-center">No matching visits</p>}</div>
 <div className="flex gap-3 items-center"><button disabled={!index} onClick={()=>go(index-1)}>Previous</button>{index+1} / {pages}<button disabled={index+1>=pages} onClick={()=>go(index+1)}>Next</button></div>
 {view&&<MasterDialog small label="Patient details" close={()=>select(null)}><div className="p-5 space-y-4">
 <div className="flex justify-between items-center"><h2 className="font-bold text-lg">{view.patient_name} · {view.patient_uid} {view.local_name}</h2><button onClick={()=>select(null)}>Close</button></div>
 <dl className="grid grid-cols-2 gap-3">{fields.map(([label,value])=><div key={label} className="break-words"><dt className="text-xs text-slate-500">{label}</dt><dd>{value||'—'}</dd></div>)}</dl>
 {admin&&<div className="bg-slate-50 rounded-lg p-3"><b>WhatsApp offers</b><p className="text-xs my-2">{!number?'No valid Indian mobile':pref?(pref.allowed?'Opted in':'Opted out')+' · '+pref.created+' · '+pref.staff:'Consent not recorded'}</p>
 {number&&<button onClick={change}>{pref?.allowed?'Record opt-out':'Record opt-in'}</button>}</div>}
 <div className="flex gap-2"><button onClick={()=>edit(view.id)}>Edit registration</button><button className="action" onClick={()=>report(view.id)}>Open reports</button></div>
 </div></MasterDialog>}
 </section>
}
