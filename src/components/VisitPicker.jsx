import React,{useState,useRef,useEffect} from 'react';

const norm=x=>String(x??'').trim().toLowerCase();
export default function VisitPicker({mode,rows,initial,onPick,onClose}){
 const [by,setBy]=useState('id'),[query,setQuery]=useState(initial||''),[index,setIndex]=useState(0);
 const input=useRef(null),list=useRef(null);
 const q=norm(query);
 const exact=q?rows.filter(r=>norm(r.barcode)===q||norm(r.lab_no)===q):[];
 const matches=!q?[]:exact.length?exact:rows.filter(r=>by==='name'?norm(r.patient_name).includes(q):norm(r.lab_no).includes(q)||norm(r.barcode).includes(q));
 const title=({editor:'Reports Editor',barcode:'Print Barcode',bill:'Print Bill',plain:'Plain PDF',letterhead:'Letterhead PDF'})[mode]||'Print report';
 useEffect(()=>{list.current?.children[index]?.scrollIntoView({block:'nearest'})},[index]);
 function choose(method){setBy(method);setQuery('');setIndex(0);input.current.focus()}
 return <div data-modal="true" className="fixed inset-0 z-[150] bg-slate-950/50 flex items-center justify-center p-4" onKeyDown={e=>{
  e.stopPropagation();
  if(e.key==='Escape')onClose();
  if(e.target!==input.current)return;
  if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();setIndex(Math.max(0,Math.min(matches.length-1,index+(e.key==='ArrowDown'?1:-1))))}
  if(e.key==='Enter'){e.preventDefault();if(matches[index] && (matches.length===1||!exact.length))onPick(matches[index])}
 }}>
 <section role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-xl bg-white shadow-xl rounded-xl overflow-hidden text-slate-800">
 <header className="bg-slate-900 text-white flex justify-between px-5 py-3"><strong>{title} · Select patient</strong><button onClick={onClose}>Close (Esc)</button></header>
 <div className="p-4">
 <div className="flex gap-2 mb-3">{[['id','Lab ID / Barcode'],['name','Patient name']].map(([key,label])=><button key={key} aria-pressed={by===key} onClick={()=>choose(key)} className={'rounded px-3 py-2 font-semibold text-sm '+(by===key?'bg-teal-700 text-white':'bg-slate-100')}>{label}</button>)}</div>
 <input data-testid="visit-search" autoFocus autoComplete="off" ref={input} value={query} onChange={e=>{setQuery(e.target.value);setIndex(0)}} placeholder={by==='name'?'Type patient name':'Enter Lab ID or scan barcode'} className="border rounded w-full px-3 py-2"/>
 <p className="text-xs my-3 text-slate-600" aria-live="polite">{!q?'Scan a barcode and press Enter to open the visit.':!matches.length?'No matching visit':exact.length>1?'Multiple matches. Click the correct visit.':matches.length+' visit(s) · ↑ ↓ to select · Enter to open'}</p>
 <div ref={list} className="overflow-y-auto max-h-[45vh]">{matches.map((r,i)=><button key={r.id} type="button" onClick={()=>onPick(r)} className={'block text-left w-full border-t p-3 text-sm hover:bg-sky-50 '+(i===index?'bg-teal-50':'')}>
 <strong>{r.lab_no} · {r.patient_name}</strong> <span className="float-right">{r.reg_date}</span>
 <div className="text-xs text-slate-600 mt-1">{r.age} {r.age_unit} · {r.gender} · {r.barcode} · {r.test_codes}</div></button>)}</div>
 </div></section></div>
}
