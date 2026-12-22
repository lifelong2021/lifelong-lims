import React,{useState,useEffect} from 'react';
import {apiFetch} from '../utils/api.js';
export function DesktopSettings({unlocked,practice}){
 const [data,setData]=useState({files:[]}),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false);
 const load=()=>apiFetch('/desk/backups').then(setData).catch(e=>setMsg(e.message));
 useEffect(()=>{if(unlocked)load()},[unlocked]);
 const run=async(fn)=>{setBusy(true);setMsg('');try{await fn()}catch(e){setMsg(e.message)}finally{setBusy(false)}};
 return <div className="desk-settings">
 <h3>Local database</h3>
 <p>Practice mode creates a snapshot on first use each UTC day. Copies include reports and credentials. Keep this folder private and maintain a separate off-device backup.</p>
 <button type="button" className="primary" disabled={!unlocked||busy} onClick={()=>run(async()=>{const x=await apiFetch('/desk/backups',{method:'POST'});setMsg('Verified '+x.file);await load()})}>Back up and verify now</button>
 <p className="break-all">{data.folder}</p>
 <div className="max-h-32 overflow-auto">{data.files.map(f=><div className="flex items-center gap-2 justify-between" key={f}>{f}<button type="button" disabled={busy} onClick={()=>run(async()=>setMsg((await apiFetch('/desk/recovery-test',{method:'POST',body:{file:f}})).message))}>Test restore to copy</button></div>)}</div>
 {practice&&<><h3>Keep my administrator password</h3><p>Set the primary login and Control Centre password together. The new password will persist after a restart. You can change the Control Centre password separately afterwards.</p>
 <form onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const body=Object.fromEntries(new FormData(form));run(async()=>{
 if(body.next!==body.confirm)throw Error('The new passwords differ.');
 await apiFetch('/desk/password',{method:'POST',body});form.reset();setMsg('Password saved. Close and reopen Control Centre to unlock with it.');
 })}}><fieldset disabled={!unlocked||busy} className="grid gap-2">
 <input name="current" type="password" placeholder="Current login password" autoComplete="current-password" required/>
 <input name="next" type="password" placeholder="New login · at least 12 characters" autoComplete="new-password" minLength={12} required/>
 <input name="confirm" type="password" placeholder="Repeat new password" autoComplete="new-password" required/>
 <button className="primary">Save permanent password</button></fieldset></form></>}
 {msg&&<p role="status" className="bg-amber-50 p-2">{msg}</p>}</div>
}
export function FontSettings({cfg,unlocked,setField}){
 const body=Number(cfg.report_font_size)||8.9;
 const fields=[['patient_pt','Patient name',10.2,8,12],['heading_pt','Heading',body+2,9,13],['parameter_pt','Parameter',body-.5,7,11],['result_pt','Result',body,7.5,12],['unit_pt','Unit',body,7,11],['interval_pt','Reference interval',body,7,11],['method_pt','Method',7.4,6.5,8],['row_gap','Row padding (mm)',1.65,1,3]];
 return <div className="desk-settings"><h3>Report typography</h3><p>Sizes are in points. Leave a field empty to follow the report preset.</p>
 <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{fields.map(([key,label,d,min,max])=>
 <label key={key}>{label}<input type="number" className="block w-full mt-1" min={min} max={max} step="0.1" disabled={!unlocked} placeholder={d.toFixed(1)} value={cfg[key]??''} onChange={e=>setField(key,e.target.value)} onBlur={e=>{if(e.target.value)setField(key,Math.min(max,Math.max(min,Number(e.target.value))))}}/></label>)}</div>
 <div className="border p-4 rounded bg-white text-black">
 <p style={{fontSize:(cfg.patient_pt||10.2)+'pt'}}>Example patient</p>
 <div className="text-center font-bold" style={{fontSize:(cfg.heading_pt||body+2)+'pt'}}>Example panel</div>
 <div className="grid grid-cols-4 border-y" style={{paddingBlock:(cfg.row_gap||1.65)+'mm'}}>{['Parameter','Result','Unit','Reference'].map((x,i)=><span key={x} style={{fontSize:(cfg[fields[i+2][0]]||fields[i+2][2])+'pt'}}>{x}</span>)}</div>
 <small style={{fontSize:(cfg.method_pt||7.4)+'pt'}}>Method</small></div>
 <p>Type sample only. Use Report Entry for a full PDF preview.</p></div>
}
