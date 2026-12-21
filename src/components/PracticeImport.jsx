import React, { useState } from 'react';
import * as pdf from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { readMasters, rowsFromItems } from '../utils/masterRows.js';
import { apiFetch } from '../utils/api.js';
pdf.GlobalWorkerOptions.workerSrc = worker;

export default function PracticeImport({kind, refresh}) {
  const [rows,setRows] = useState([]);
  const [info,setInfo] = useState('');
  const [busy,setBusy] = useState(false);
  const [password,setPassword] = useState('');
  const doctor = kind === 'doctors';
  const expected = doctor ? 78 : 429;
  const keys = doctor ? ['name'] : ['name','sample','department','price'];
  async function inspect(file) {
    if (!file) return;
    setRows([]); setBusy(true); setInfo('Reading PDF locally…');
    let doc;
    try {
      doc = await pdf.getDocument({data:await file.arrayBuffer()}).promise;
      const pages = [];
      for (let n=1; n<=doc.numPages; n++) {
        const page = await doc.getPage(n);
        pages.push(rowsFromItems((await page.getTextContent()).items));
      }
      const parsed = readMasters(pages,kind);
      if (parsed.length !== expected) throw new Error('Read '+parsed.length+' rows. Expected '+expected+'. Import stopped.');
      setRows(parsed);
      setInfo(parsed.length+' entries. Check names, sample types and rates before importing. Exact duplicates will be skipped.');
    } catch (err) { setInfo(err.message); }
    finally {setBusy(false); await doc?.destroy();}
  }
  async function save() {
    setBusy(true);
    try {
      const result = await apiFetch('/practice/masters', {method:'POST',body:{kind,rows,password}});
      setInfo('Added '+result.added+' · Skipped '+result.skipped+'. Existing records were preserved.');
      setRows([]); await refresh();
    } catch(err) {setInfo(err.message);}
    finally {setBusy(false);setPassword('');}
  }
  return <details className="rounded-lg bg-white border border-sky-200 p-3 text-xs">
    <summary className="cursor-pointer font-bold text-sky-800">Practice database · Import {doctor?'DOCTORS LIST.PDF':'PRICE LIST.PDF'}</summary>
    <p className="my-2">Only names and catalogue fields are imported. New tests need parameter setup before reporting. The PDF stays on this computer.</p>
    <input type="file" accept="application/pdf" disabled={busy} onChange={e=>{inspect(e.target.files[0]); e.target.value='';}}/>
    <p role="status" className="font-semibold py-2">{info}</p>
    {!!rows.length && <>
      <div className="max-h-64 overflow-auto"><table className="w-full text-left"><thead className="sticky top-0 bg-slate-100"><tr><th>#</th>{keys.map(k=><th key={k}>{k}</th>)}</tr></thead>
        <tbody>{rows.map((r,i)=><tr key={i}><td>{i+1}</td>{keys.map(k=><td key={k}><input disabled={busy} className="w-full min-w-24 border p-1" value={r[k]} onChange={e=>{
          const val=e.target.value;
          setRows(prev=>prev.map((x,j)=>j===i?{...x,[k]:val}:x));
        }}/></td>)}</tr>)}</tbody></table></div>
      <input className="border rounded p-2 my-2" type="password" autoComplete="off" placeholder="Practice admin password" value={password} onChange={e=>setPassword(e.target.value)} />
      <button type="button" disabled={busy||!password} className="bg-sky-700 disabled:opacity-50 text-white p-2 rounded mx-2" onClick={save}>Import reviewed entries</button>
    </>}
  </details>;
}
