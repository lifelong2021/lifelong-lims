import React,{useState} from 'react';
import MasterDialog from './MasterDialog.jsx';
import {apiFetch,todayISO} from '../utils/api.js';
export default function ChangeNumber({rows,selected,close,done}){
 const [data,set]=useState({oldDate:selected?.reg_date||todayISO(),oldId:selected?.lab_no||'',newDate:selected?.reg_date||todayISO(),newId:''});
 const [busy,wait]=useState(false),[review,ask]=useState(false);
 const r=rows.find(x=>x.reg_date===data.oldDate&&x.lab_no.toUpperCase()===data.oldId.trim().toUpperCase());
 const field=(k,title,type='text')=><label>{title}<input type={type} disabled={review||busy} value={data[k]} onChange={e=>set({...data,[k]:e.target.value})}/></label>;
 async function submit(){
   if(!r)return alert('Old date and Lab ID do not match a visit.');
   if(!data.newDate||!data.newId.trim())return alert('Enter the new date and Lab ID.');
   if(rows.some(x=>x.id!==r.id&&[x.lab_no,x.barcode].some(v=>v?.toUpperCase()===data.newId.trim().toUpperCase())))return alert('Lab ID or barcode already exists.');
   if(!review)return ask(true);
   wait(true);
   try{done(await apiFetch('/registrations/change-number',{method:'POST',body:{...data,oldId:r.lab_no,id:r.id,confirmed:true}}))}
   catch(e){alert(e.message);ask(false);wait(false)}
 }
 return <MasterDialog label="Change Lab ID" small close={()=>!busy&&close()}><div className="ll-panel">
 <h2>Change Lab ID / Date</h2>
 <div className="ll-form">{field('oldDate','Old date','date')}{field('oldId','Old Lab ID')}</div>
 <p>{r?r.patient_name+' · '+r.test_codes:'Enter the original registration date and ID'}</p>
 <div className="ll-form">{field('newDate','New date','date')}{field('newId','New Lab ID')}</div>
 <p>Existing barcode, sample times, payments and results stay linked. Reprint any affected documents.</p>
 {review&&<strong>Confirm {data.oldId} → {data.newId} for {r?.patient_name}?</strong>}
 <div className="ll-actions"><button type="button" disabled={busy} onClick={()=>review?ask(false):close()}>{review?'No':'Cancel'}</button>
 <button type="button" disabled={busy} className="primary" onClick={submit}>{review?'Yes, change ID':'Review change'}</button></div></div></MasterDialog>
}
