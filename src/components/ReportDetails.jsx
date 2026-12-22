import React,{useState} from 'react';
import {Grid} from './UtilityTools.jsx';
import {numericVisits,summary} from '../utils/reportAudit.js';
const columns=['Day','Lab','Patient','Test','Sample','Status','Parameter','Result','Unit','Flag','Reference'];
export function Layout({data,plate}){
 const key=plate?'ll.layout.plate':'ll.layout.spsr';
 const defaults=(plate?['Day','Lab','Sample','Test','Parameter','Result','Status']:columns).map(k=>[k,k]);
 const [fields,change]=useState(()=>{try{return JSON.parse(localStorage.getItem(key))||defaults}catch{return defaults}});
 const [all,toggle]=useState(false);
 const edit=(i,v)=>change(fields.map((f,j)=>j===i?v:f));
 const valid=fields.length>0&&fields.every(([,h])=>h.trim())&&new Set(fields.map(([,h])=>h.trim())).size===fields.length;
 const filtered=data.filter(r=>!plate||all||/\bplate\b/i.test(r.Test+' '+r.Parameter));
 const result=filtered.map(r=>Object.fromEntries(fields.map(([k,h])=>[h.trim(),r[k]])));
 return <><details><summary className="cursor-pointer font-bold">Configure columns and print order</summary>
 {fields.map(([k,h],i)=><div key={i} className="flex gap-2 my-1"><select value={k} onChange={e=>edit(i,[e.target.value,h])}>{columns.map(c=><option key={c}>{c}</option>)}</select>
 <input aria-label={'Column heading '+(i+1)} value={h} onChange={e=>edit(i,[k,e.target.value])}/><button disabled={!i} onClick={()=>{const n=[...fields];n.splice(i-1,0,...n.splice(i,1));change(n)}}>Move up</button><button onClick={()=>change(fields.filter((_,j)=>j!==i))}>Remove</button></div>)}
 <div className="ll-actions"><button onClick={()=>change([...fields,['Lab','']])}>Add column</button><button onClick={()=>{localStorage.removeItem(key);change(defaults)}}>Reset</button><button disabled={!valid} onClick={()=>{localStorage.setItem(key,JSON.stringify(fields));alert('Layout saved on this PC.')}}>Save layout</button></div></details>
 {plate&&<label><input type="checkbox" checked={all} onChange={e=>toggle(e.target.checked)}/> Include other results for layout review</label>}
 {valid?<Grid data={result} title={(plate?'Plate register':'SPSR')+' · draft layout'}/>:<p>Use distinct, non-empty column headings.</p>}</>
}
export function Breakdown({data}){
 const [month,set]=useState(false);
 const stats=summary(data,month);
 return <><label><input type="checkbox" checked={month} onChange={e=>set(e.target.checked)}/> Group by month</label>
 <p>{stats.reduce((n,s)=>n+s.N,0)} verified categorical entries counted. Only explicit S, I and R codes in eligible records are counted. Counts are per result, not unique patients or isolates. No clinical interpretation.</p>
 <Grid title="Recorded S / I / R distribution" data={stats}/><details><summary>Source register</summary><Grid title="Verified register" data={data}/></details></>
}
export function Trend({data,visits}){
 const [lab,select]=useState(''),[metric,choose]=useState(''),[include,link]=useState([]);
 const readings=numericVisits(data);
 const map=new Map(visits.map(v=>[v.lab_no,v]));
 const first=map.get(lab);
 const key=r=>JSON.stringify([r.Test,r.Parameter,r.Unit,r.Sample]);
 const candidates=readings.filter(r=>r.Lab===lab);
 const series=readings.filter(r=>key(r)===metric&&map.has(r.Lab)&&first&&map.get(r.Lab).patient_name.trim().toLowerCase()===first.patient_name.trim().toLowerCase()&&map.get(r.Lab).gender===first.gender);
 const points=series.filter(r=>r.Lab===lab||include.includes(r.Lab));
 const nums=points.map(r=>Number(r.Result)),lo=Math.min(...nums),hi=Math.max(...nums);
 const x=i=>points.length===1?370:65+i*620/(points.length-1), y=v=>hi===lo?122:201-155*(v-lo)/(hi-lo);
 return <><div className="ll-form"><label>Verified visit<select value={lab} onChange={e=>{select(e.target.value);choose('');link([])}}><option value="">Select a visit</option>{[...new Set(readings.map(r=>r.Lab))].map(id=><option key={id} value={id}>{id} · {map.get(id)?.patient_name}</option>)}</select></label>
 <label>Test, parameter and unit<select value={metric} onChange={e=>{choose(e.target.value);link([])}}><option value="">Select a measurement</option>{[...new Set(candidates.map(key))].map(k=><option key={k} value={k}>{JSON.parse(k).join(' · ')}</option>)}</select></label></div>
 {metric&&<p>Confirm each additional visit belongs to the same person before selecting it. Only matching names, gender, test, specimen, parameter and unit are offered.</p>}
 {[...new Set(series.map(r=>r.Lab))].filter(id=>id!==lab).map(id=><label key={id}><input type="checkbox" checked={include.includes(id)} onChange={e=>link(e.target.checked?[...include,id]:include.filter(v=>v!==id))}/> {id} · {map.get(id)?.reg_date} · {map.get(id)?.age} {map.get(id)?.age_unit} · mobile ending {map.get(id)?.phone?.slice(-4)||'unknown'}</label>)}
 {!!points.length&&<><svg role="img" aria-label="Verified measurements in visit order" viewBox="0 0 750 260" style={{maxWidth:950,width:'100%',margin:'auto'}}>
 <rect width="750" height="260" rx="12" fill="#f3f8fb"/><text x="20" y="21" fill="#16334a">{points[0].Parameter} · {points[0].Unit} · visit order</text>
 {[46,123,201].map(v=><path key={v} d={'M45 '+v+'H705'} stroke="#ccdae4"/>)}
 <polyline points={nums.map((n,i)=>x(i)+','+y(n)).join(' ')} stroke="#078777" strokeWidth="3" fill="none"/>
 {points.map((p,i)=><g key={i}><circle cx={x(i)} cy={y(+p.Result)} r="5" fill="#00796b"><title>{p.Lab+' · '+p.Day+' · '+p.Result}</title></circle>{(points.length<=7||i===0||i===points.length-1)&&<><text x={x(i)} y={y(+p.Result)-10} textAnchor="middle">{p.Result}</text><text x={x(i)} y="234" fontSize="12" textAnchor="middle">{p.Day}</text></>}</g>)}</svg>
 <Grid title="Verified measurements" data={points}/></>}
 {!readings.length&&<p>No verified numeric results for these filters.</p>}</>
}
