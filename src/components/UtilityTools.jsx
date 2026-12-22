import SalarySlip from './SalarySlip.jsx';
import React,{useState,useEffect,useRef} from 'react';
import MasterDialog from './MasterDialog.jsx';
import {apiFetch,formatCurrency,todayISO} from '../utils/api.js';
import {exportRows} from './Operations.jsx';
export const utilities=['Scan / attach documents','Camp data','Blood group card','Experience certificate','Salary slip','Alarm timer','About us'];
const printable=['Blood group card','Experience certificate','Salary slip'];
function Timer({close}){
 const [mins,set]=useState('5'),[end,until]=useState(()=>Number(localStorage.getItem('ll.alarm'))||0),[now,tick]=useState(Date.now());
 const audio=useRef(null);
 useEffect(()=>{
   if(!end)return;
   const id=setInterval(()=>{
    const n=Date.now();tick(n);
    if(n>=end){
     clearInterval(id);until(0);localStorage.removeItem('ll.alarm');
     try{const a=audio.current||new AudioContext();const o=a.createOscillator();o.connect(a.destination);o.start();o.stop(a.currentTime+1)}catch{}
     setTimeout(()=>alert('Lifelong LIMS · Timer finished'),50);
    }
   },500);
   return ()=>clearInterval(id);
 },[end]);
 const remaining=Math.max(0,Math.ceil((end-now)/1000));
 return <div className="ll-form"><label>Minutes<input type="number" min="0.1" step="0.1" value={mins} onChange={e=>set(e.target.value)}/></label>
 <button disabled={!end&&!(Number(mins)>0)} onClick={()=>{
  if(end){localStorage.removeItem('ll.alarm');until(0);return}
  try{audio.current??=new AudioContext();audio.current.resume()}catch{}
  const n=Date.now();tick(n);until(n+Number(mins)*60000);localStorage.setItem('ll.alarm',String(n+Number(mins)*60000))
 }}>{end?'Stop · '+Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0'):'Start timer'}</button><p>Keep LIMS signed in and this tab open. Browser sleep may delay the alert.</p></div>
}
function createPrint(title,content){
 const win=window.open('','_blank');
 if(!win)return alert('Allow pop-ups for print preview.');
 win.document.title=title;
 const style=win.document.createElement('style');
 style.textContent='body{font:14px/1.6 Arial;color:#102338;margin:12mm}h1{font-size:20px;color:#075e60}table{border-collapse:collapse;width:100%;font-size:10px}td,th{border:1px solid #cbd5e1;padding:5px;text-align:left}article{white-space:pre-wrap}article.card{border:2px solid #116b74;padding:4mm;width:85mm;font-size:12px}article.card h1{font-size:14px}article.card h2{margin:0}';
 win.document.head.append(style);
 win.document.body.append(content.cloneNode(true));win.focus();win.print();
}
export function Grid({data,title}){
 const ref=useRef(null);
 if(!data.length)return <p>No matching records.</p>;
 return <><div className="ll-actions"><span>{data.length} rows</span><button onClick={()=>exportRows(data,title)}>Excel CSV</button><button onClick={()=>createPrint(title,ref.current)}>Print / PDF</button></div>
 <div className="overflow-auto max-h-[48vh]"><div ref={ref}><h3>{title}</h3><table><thead><tr>{Object.keys(data[0]).map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>{data.map((row,i)=><tr key={i}>{Object.values(row).map((v,j)=><td key={j}>{String(v??'')}</td>)}</tr>)}</tbody></table></div></div></>
}
function Capture({onImage}){
 const video=useRef(null);
 const [active,start]=useState(false),[ready,setReady]=useState(false);
 useEffect(()=>{
  if(!active)return;
  let ended=false,stream;
  const stop=s=>s?.getTracks().forEach(t=>t.stop());
  async function open(){
   try{
    if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera unavailable. Attach a scanned file instead.');
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920}},audio:false});
    if(ended)return stop(stream);
    video.current.srcObject=stream;
   }catch(e){if(!ended){alert(e.message);start(false)}}
  }
  open();
  return ()=>{ended=true;stop(stream)};
 },[active]);
 if(!active)return <button onClick={()=>{setReady(false);start(true)}}>Scan with camera</button>;
 return <><video ref={video} className="max-h-64" autoPlay muted playsInline onLoadedData={()=>setReady(true)}/>
 <div className="ll-actions"><button onClick={()=>start(false)}>Stop camera</button><button disabled={!ready} onClick={()=>{
 const v=video.current,c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;c.getContext('2d').drawImage(v,0,0);
 c.toBlob(blob=>{if(blob)onImage(new File([blob],'Scan-'+Date.now()+'.jpg',{type:'image/jpeg'}))},'image/jpeg',0.94);start(false);
 }}>Capture page</button></div></>;
}
function Tool({name,rows,settings,close}){
 const [q,search]=useState(''),[id,pick]=useState(''),[data,update]=useState({day:todayISO(),month:todayISO().slice(0,7),kind:'Prescription'}),[files,list]=useState([]),[file,choose]=useState(null),[busy,wait]=useState(false),[filter,find]=useState('');
 const [preview,showPreview]=useState('');
 useEffect(()=>{if(!file?.type?.startsWith('image/')){showPreview('');return}
  const url=URL.createObjectURL(file);showPreview(url);return ()=>URL.revokeObjectURL(url)
 },[file]);
 const directScan=async()=>{
  if(!visit||!confirm('Scan one page for '+visit.lab_no+' · '+visit.patient_name+'? Review before attaching.'))return;
  wait(true);choose(null);upload.current.value='';
  try{
   const {image}=await apiFetch('/desk/scan',{method:'POST',body:{confirm:true}});
   choose(new File([Uint8Array.from(atob(image),c=>c.charCodeAt(0))],'Scanner-'+Date.now()+'.jpg',{type:'image/jpeg'}));
  }catch(e){alert(e.message)}finally{wait(false)}
 };
 const ref=useRef(null),upload=useRef(null),visit=rows.find(r=>String(r.id)===id);
 const matches=rows.filter(r=>[r.patient_name,r.lab_no,r.barcode,r.phone].join(' ').toLowerCase().includes(q.trim().toLowerCase()));
 const [docs,camp,card,experience,salary]=utilities.map(v=>v===name);
 const get=()=>apiFetch(camp?'/desk/camps':'/desk/files/'+id);
 useEffect(()=>{let live=true;list([]);if(camp||(docs&&id))get().then(x=>live&&list(x)).catch(e=>alert(e.message));return ()=>{live=false}},[id]);
 const field=(key,label,type='text')=><label>{label}<input type={type} value={data[key]||''} onChange={e=>update({...data,[key]:e.target.value})}/></label>;
 const save=async()=>{
  if(!visit||!confirm('Save to '+visit.lab_no+' · '+visit.patient_name+'?'))return;
  wait(true);
  try{
   if(docs){
    if(!file||file.size>10485760)throw Error('Select a PDF, JPG or PNG up to 10 MB.');
    const base64=await new Promise((ok,bad)=>{const r=new FileReader();r.onerror=()=>bad(Error('Cannot read file'));r.onload=()=>ok(r.result.split(',')[1]);r.readAsDataURL(file)});
    await apiFetch('/desk/files',{method:'POST',body:{id,title:data.title||file.name,kind:data.kind,base64}});
    upload.current.value='';choose(null);update({...data,title:''});
   }else await apiFetch('/desk/camps',{method:'POST',body:{...data,id}});
   list(await get());
  }catch(e){alert(e.message)}finally{wait(false)}
 };
 const download=async f=>{
  try{
   const x=await apiFetch('/desk/file/'+f.id),bytes=Uint8Array.from(atob(x.base64),c=>c.charCodeAt(0)),a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([bytes],{type:x.mime}));a.download='Visit-'+id+'-'+f.kind+'-'+f.id+'.'+x.mime.split('/')[1];a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6000)
  }catch(e){alert(e.message)}
 };
 const pay=Number(data.basic||0)+Number(data.allowances||0),net=pay-Number(data.deductions||0);
 const valid=card?visit&&data.group&&data.checked:!!(data.employee?.trim()&&data.role?.trim()&&data.day&&(experience?data.start&&data.finish&&data.start<=data.finish:data.month&&data.basic&&Number(data.basic)>=0&&Number(data.allowances||0)>=0&&Number(data.deductions||0)>=0&&net>=0));
 return <MasterDialog label={name} small={!camp} close={()=>!busy&&close()}><div className="ll-panel">
 <div className="ll-actions"><h2>{name}</h2><button disabled={busy} onClick={close}>Close</button></div>
 {(docs||camp||card)&&<fieldset className="ll-form" disabled={busy}><label>Search visit<input value={q} placeholder="Lab ID, barcode, mobile or name" onChange={e=>{search(e.target.value);pick('');if(docs){choose(null);upload.current.value=''};update({...data,checked:false,group:''})}} onKeyDown={e=>{if(e.key==='Enter'&&matches.length===1)pick(String(matches[0].id))}}/></label>
 <label>Confirm patient<select value={id} onChange={e=>{pick(e.target.value);if(docs){choose(null);upload.current.value=''};update({...data,checked:false,group:''})}}><option value="">Select visit</option>{matches.map(r=><option key={r.id} value={r.id}>{r.lab_no} · {r.patient_name} · {r.reg_date}</option>)}</select></label></fieldset>}
 {docs&&<><div className="ll-form"><label>File type<select value={data.kind} onChange={e=>update({...data,kind:e.target.value})}>{['Prescription','Report','Document'].map(k=><option key={k}>{k}</option>)}</select></label>{field('title','Description')}</div>
 <button className="primary" disabled={!visit||busy} onClick={directScan}>{busy?'Working…':'Scan from USB scanner'}</button>
 <p>Place a page on the scanner or choose a PDF, JPG or PNG up to 10 MB. Review before attaching.</p>
 {preview&&<img src={preview} className="max-h-72 object-contain" alt="Review scanned page"/>}
 <fieldset disabled={busy} className="space-y-2"><Capture onImage={image=>{upload.current.value='';choose(image)}}/>
 <input ref={upload} type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={e=>choose(e.target.files[0])}/></fieldset>
 {file&&<p>Ready · {file.name} · {Math.ceil(file.size/1024)} KB</p>}
 <button className="primary" disabled={busy||!visit||!file} onClick={save}>Attach to visit</button>
 {files.map(f=><button key={f.id} onClick={()=>download(f)}>Download · {f.kind} · {f.title} · {f.created}</button>)}</>}
 {camp&&<><div className="ll-form">{field('camp','Camp name')}{field('day','Date','date')}{field('site','Location')}{field('notes','Notes')}</div><button disabled={!visit||busy} onClick={save}>Add visit to camp</button><input placeholder="Filter camp records" value={filter} onChange={e=>find(e.target.value)}/><Grid title="Camp register" data={files.filter(f=>Object.values(f).join(' ').toLowerCase().includes(filter.toLowerCase()))}/></>}
 {card&&<><div className="ll-form"><label>Recorded blood group<select value={data.group||''} onChange={e=>update({...data,group:e.target.value,checked:false})}>{['','A+','A−','B+','B−','AB+','AB−','O+','O−'].map(x=><option key={x}>{x}</option>)}</select></label>{field('day','Issue date','date')}</div><label><input type="checkbox" checked={!!data.checked} onChange={e=>update({...data,checked:e.target.checked})}/> I checked the patient and group against the verified report</label></>}
 {(experience||salary)&&<div className="ll-form">{field('employee','Employee name')}{field('role','Designation')}{field('code','Employee ID')}{field('day','Issue date','date')}
 {experience?<>{field('start','Joining date','date')}{field('finish','Last working date','date')}{field('notes','Additional statement')}</>:<>{field('month','Pay month','month')}{field('basic','Basic pay ₹','number')}{field('allowances','Allowances ₹','number')}{field('deductions','Deductions ₹','number')}</>}{field('sign','Authorised signatory')}</div>}
 {printable.includes(name)&&<><article className={card?'card':'preview'} ref={ref}>
 <h1>{settings?.lab_name||'Lifelong Clinical Laboratory'}</h1><p>{settings?.address}</p><h2>{name}</h2>
 <p>Issued {data.day} · Practice copy</p>
 {card?<><strong>{visit?.patient_name} · {visit?.lab_no}</strong><h2>{data.group}</h2></>:<><strong>{data.employee} · {data.role} {data.code}</strong>
 {experience?<><p>This is to certify that {data.employee} worked with us as {data.role} from {data.start} to {data.finish}.</p><p>{data.notes}</p></>:<><p>Month {data.month}</p><p>Basic {formatCurrency(data.basic)} · Allowances {formatCurrency(data.allowances)}</p><p>Gross {formatCurrency(pay)} · Deductions {formatCurrency(data.deductions)}</p><strong>Net pay {formatCurrency(net)}</strong></>}</>}
 <br/><br/>Authorised signature {data.sign}</article><button className="primary" disabled={!valid||!data.day} onClick={()=>createPrint(name,ref.current)}>Print / Save PDF</button></>}
 {name==='About us'&&<><h3>Lifelong LIMS · Practice edition</h3><p>{settings?.lab_name} · {settings?.address}</p><p>{settings?.phone} {settings?.email}</p><p>Local workspace · Registration, billing, sample tracking and reports. Use fictional records only.</p></>}
 </div></MasterDialog>
}
export default function UtilityTools({name,close,admin,...props}){
 return <><div style={{display:name==='Alarm timer'?'block':'none'}}>{name==='Alarm timer'&&<div className="fixed inset-0 bg-slate-900/60 z-50" data-modal="true" onClick={close}/>}<div className="ll-panel fixed top-24 left-1/2 -translate-x-1/2 z-[60] w-96 rounded-xl" data-modal={name==='Alarm timer'?'true':undefined}><div className="ll-actions"><h2>Alarm timer</h2><button onClick={close}>Hide</button></div><Timer/></div></div>
 {name&&name!=='Alarm timer'&&(admin||name==='About us'?name==='Salary slip'?<SalarySlip settings={props.settings} close={close}/>:<Tool key={name} name={name} close={close} {...props}/>:<MasterDialog label="Access" small close={close}><div className="ll-panel">Administrator access required.<button onClick={close}>Close</button></div></MasterDialog>)}</>
}
