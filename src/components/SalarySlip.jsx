import React,{useEffect,useRef,useState} from 'react';
import {jsPDF} from 'jspdf';
import {apiFetch,todayISO} from '../utils/api.js';
import {calculate,drawPayslip,money} from '../utils/payroll.js';
import MasterDialog from './MasterDialog.jsx';

const logoKey='ll.payslip.logo.v1';
function image(src){
 return new Promise((ok,bad)=>{const img=new Image();img.onload=()=>ok(img);img.onerror=()=>bad(Error('Select a readable PNG or JPEG logo.'));img.src=src});
}
export default function SalarySlip({settings,close}){
 const canvas=useRef(null);
 const [d,set]=useState(()=>({lab:settings?.lab_name||'Lifelong Clinical Laboratory',address:settings?.address||'',employee:'',code:'',date:todayISO(),month:todayISO().slice(0,7),paid:'',lop:'0',account:'',upi:'',ifsc:'',mode:'Bank Transfer',basic:'',allowance:'',tax:'',pf:''}));
 const [logo,show]=useState(null),[busy,wait]=useState(false),[message,notify]=useState('');
 const [office,load]=useState(null),[contact,select]=useState('');
 const refresh=()=>apiFetch('/desk/office').then(load).catch(()=>load(null));
 useEffect(()=>{refresh()},[]);
 async function archive(){
  wait(true);
  try{await apiFetch('/desk/office',{method:'POST',body:{kind:'Payslip',contact,data:d}});notify('Salary slip archived.');await refresh()}catch(e){notify(e.message)}finally{wait(false)}
 }
  const p=calculate(d);
 useEffect(()=>{const saved=localStorage.getItem(logoKey);if(saved)image(saved).then(show).catch(()=>notify('Upload the logo again.'))},[]);
 useEffect(()=>{if(!p.error)drawPayslip(canvas.current,d,logo)},[d,logo]);
 async function upload(file){
  if(!file)return;
  if(!['image/jpeg','image/png'].includes(file.type)||file.size>5242880)return notify('Choose a PNG or JPG up to 5 MB.');
  const url=URL.createObjectURL(file);wait(true);notify('');
  try{
   const img=await image(url),a=document.createElement('canvas');
   const ratio=Math.min(1,480/Math.max(img.width,img.height));
   a.width=Math.max(1,Math.round(img.width*ratio));a.height=Math.max(1,Math.round(img.height*ratio));
   a.getContext('2d').drawImage(img,0,0,a.width,a.height);
   const src=a.toDataURL();show(await image(src));localStorage.setItem(logoKey,src);
  }catch(e){notify(e.message)}finally{URL.revokeObjectURL(url);wait(false)}
 }
 function field(k,label,type='text'){
  return <label key={k}>{label}<input type={type} autoComplete="off" value={d[k]} placeholder={type==='number'?'0.00':''} min={type==='number'?0:undefined} step={type==='number'?0.01:undefined} onChange={e=>set({...d,[k]:k==='ifsc'?e.target.value.toUpperCase():e.target.value})}/></label>
 }
 function output(print){
  if(!d.employee.trim()||!d.code.trim()||!d.lab.trim()||!d.date||!d.month||!d.basic||!d.paid||!d.lop)return notify('Enter lab name, employee name and ID, pay period, pay date, days and basic pay.');
  if([d.paid,d.lop].some(x=>Number(x)<0||Number(x)>31)||Number(d.paid)+Number(d.lop)>31)return notify('Check paid days and loss-of-pay days. Their total cannot exceed 31.');
  notify('');
  const pdf=new jsPDF({unit:'pt',format:'letter',compress:true});
  drawPayslip(canvas.current,d,logo);
  pdf.addImage(canvas.current,'PNG',0,0,612,792,undefined,'FAST');
  const name='Payslip_'+d.code.replace(/[^a-zA-Z0-9_-]/g,'_')+'_'+d.month+'.pdf';
  if(!print)return pdf.save(name);
  const url=URL.createObjectURL(pdf.output('blob'));
  if(!window.open(url,'_blank'))notify('Allow pop-ups or download the PDF instead.');
  setTimeout(()=>URL.revokeObjectURL(url),120000);
 }
 return <MasterDialog label="Salary slip" close={close}>
 <div className="flex justify-between items-center gap-2 p-4 bg-slate-900 text-white sticky top-0 z-10 flex-wrap">
 <strong className="mr-auto">Salary slip · {p.error?'Check amounts':money(p.net)}</strong>
 <button disabled={busy||!!p.error} onClick={()=>output(true)}>Print preview</button>
 <button className="bg-teal-600 rounded px-4 py-2 disabled:opacity-50" disabled={busy||!!p.error} onClick={()=>output(false)}>Download payslip</button>
 <button onClick={close}>Close</button></div>
 <div className="grid md:grid-cols-[42%_58%] bg-slate-100">
 <div className="ll-panel">
 <h3>Laboratory</h3>
 <div className="ll-form">{field('lab','Lab name')}{field('address','Address')}</div>
 <label>Upload logo · PNG or JPG<input type="file" accept="image/png,image/jpeg" className="block w-full mt-1" onChange={e=>{upload(e.target.files[0]);e.target.value=''}}/></label>
 {logo&&<button onClick={()=>{localStorage.removeItem(logoKey);show(null)}}>Remove logo</button>}
 <p>The logo stays in this browser. Archived slips use the current logo when reprinted.</p>
 {office&&<><h3>Employee Master &amp; saved slips</h3><div className="ll-form">
 <select value={contact} onChange={e=>{select(e.target.value);const c=office.contacts.find(c=>c.id===+e.target.value);if(c)set({...d,employee:c.name,code:c.code})}}><option value="">Select employee</option>
 {office.contacts.filter(c=>c.kind==='Employee').map(c=><option value={c.id} key={c.id}>{c.code} · {c.name}</option>)}</select>
 <button disabled={!contact||busy||!!p.error} onClick={archive}>Archive this slip</button>
 <select value="" onChange={e=>{const slip=office.slips.find(s=>s.id===+e.target.value);if(slip){set(slip.data);select('');notify('Archived slip loaded for reprinting.')}}}><option value="">Reopen saved slip</option>
 {office.slips.map(s=><option key={s.id} value={s.id}>{s.month} · {s.data.employee} · #{s.id}</option>)}</select></div>
 <small>Add employees in Lab operations → Staff &amp; suppliers.</small></>}
 <h3>Employee summary</h3><div className="ll-form">
 {field('employee','Employee name')}{field('code','Employee ID')}{field('month','Pay period','month')}{field('date','Pay date','date')}{field('paid','Paid days','number')}{field('lop','LOP days','number')}</div>
 <h3>Payment details</h3><div className="ll-form">
 {field('account','Bank account number')}{field('ifsc','Bank IFSC code')}{field('upi','UPI reference number')}{field('mode','Mode of payment')}</div>
 <h3>Earnings and deductions · ₹</h3><div className="ll-form">
 {field('basic','Basic pay','number')}{field('tax','Income tax','number')}{field('allowance','Allowance','number')}{field('pf','Provident fund','number')}</div>
 <p>Enter earnings after any leave adjustment. LOP days are shown for reference.</p>
 </div>
 <div className="p-4"><div className="sticky top-20">
 {(message||p.error)&&<div role="alert" className="bg-amber-100 p-3 mb-2 text-sm">{p.error||message}</div>}
 <canvas aria-label="Payslip preview" width="2448" height="3168" className="bg-white shadow-md w-full" hidden={!!p.error} ref={canvas}/>
 </div></div></div></MasterDialog>
}
