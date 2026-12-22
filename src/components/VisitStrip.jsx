import React,{useEffect,useState} from 'react';
import {apiFetch} from '../utils/api.js';
import {Expand,Shrink,History,Save} from 'lucide-react';
export default function VisitStrip({reg,tests,full,setFull,selected,setSelected,save,saving,history,setHistory}){
 const [visible,setVisible]=useState(false),[problem,setProblem]=useState('');
 useEffect(()=>{let stop=false;setHistory([]);setProblem('');setVisible(false);setSelected(null);
   apiFetch('/desk/previous/'+reg.id).then(rows=>{if(!stop)setHistory(rows)}).catch(e=>{if(!stop)setProblem(e.message)});
   return ()=>{stop=true}
 },[reg.id]);
 const count=t=>t.results.filter(r=>String(r.result_value??'').trim()).length;
 const done=tests.filter(t=>count(t)>0).length;
 return <div className="visit-strip">
   <div className="quick-strip"><strong>{reg.lab_no}</strong><b>{reg.patient_name}</b><span>{reg.age} {reg.age_unit} · {reg.gender}</span><span>{reg.referred_by_name||'Self'}</span>
   <small>{reg.sample_collected_at}</small><button type="button" className="ml-auto" onClick={()=>setVisible(!visible)}><History size={13}/> History</button>
   <button type="button" disabled={saving} onClick={save}><Save size={13}/> Save draft</button><button type="button" onClick={()=>setFull(!full)}>{full?<Shrink size={14}/>:<Expand size={14}/>} {full?'Queue':'Focus'}</button></div>
   <div className="quick-strip"><button className={!selected?'active':''} onClick={()=>setSelected(null)}>All · {done}/{tests.length} started</button>
    {tests.map(t=><button type="button" key={t.id} className={selected===t.id?'active':''} title={t.test_name} onClick={()=>setSelected(t.id)}>{t.test_code.startsWith('LIST-')?t.test_name:t.test_code} <small>{count(t)} filled</small></button>)}
   </div>
   {visible&&<div className="desk-scroll"><p className="p-2">{problem||(!history.length?'No earlier verified results matching name, phone and gender.':'Possible matches by name, phone and gender. Confirm patient identity before comparing.')}</p>
    <table><tbody>{history.map((v,i)=><tr key={i}><td>{v.reg_date}</td><td>{v.lab_no}</td><td>{v.test_code}</td><td>{v.parameter_name}</td><td>{v.result_value} {v.unit}</td><td>{v.flag}</td></tr>)}</tbody></table></div>}
 </div>
}
export function Previous({row,test,history}){
 const prior=history.find(v=>v.test_id===test.test_id&&v.parameter_name===row.parameter_name&&v.unit===row.unit);
 if(!prior)return null;
 const before=Number(prior.result_value),now=Number(row.result_value);
 const delta=String(row.result_value??'').trim()&&Number.isFinite(now)&&Number.isFinite(before)?Number((now-before).toFixed(3)):null;
 return <small className="block text-sky-800" title={'Confirm matching patient · '+prior.lab_no}>Prior match {prior.reg_date} · {prior.result_value} {row.unit}{delta!==null?' · Δ '+(delta>0?'+':'')+delta:''}</small>
}