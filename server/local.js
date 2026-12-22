import {mobile} from '../src/utils/mobile.js';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
export const local=process.env.LIMS_LOCAL_LAB==='1';
export function initLocal(db,hash,defaults){
 db.exec("CREATE TABLE IF NOT EXISTS desktop_preferences(key TEXT PRIMARY KEY,value TEXT)");
 if(!db.prepare("select 1 from desktop_preferences where key='local_lab'").get()){
  if(db.prepare('select 1 from registrations limit 1').get()||db.prepare('select 1 from staff_users limit 1').get())throw Error('Unknown database. Local initialization stopped.');
  const source=process.env.LIMS_MASTER_SOURCE;
  if(!source||!fs.existsSync(source))throw Error('Master catalogue missing');
  db.prepare('ATTACH DATABASE ? AS catalogue').run(source);
  db.exec('BEGIN');
  try{
   for(const t of ['doctors','outsource_labs','tests','test_parameters','profile_links']){
    const names=db.prepare('pragma main.table_info('+t+')').all().map(c=>c.name);
    const from=db.prepare('pragma catalogue.table_info('+t+')').all().map(c=>c.name);
    const cols=names.filter(n=>from.includes(n)).join(',');
    db.exec('insert into main.'+t+'('+cols+') select '+cols+' from catalogue.'+t);
   }
   const cols='id,lab_name,address,phone,email,website,letterhead_color,accent_color,plain_top_margin_mm,plain_bottom_margin_mm,custom_letterhead_data,custom_letterhead_page2_data';
   db.exec('insert into main.lab_settings('+cols+') select '+cols+' from catalogue.lab_settings where id=1');
   db.exec("update main.lab_settings set hl7_enabled=0,reg_no='',pathologist_name='',pathologist_qual='',signatory_designation='',technician_name='',technician_qual='',less_by_options='[]',signatory_signature_data=''");
   db.prepare('update main.lab_settings set control_center_config=?,control_center_password_hash=?').run(JSON.stringify({require_verification_to_print:true,auto_logoff_minutes:15}),hash(randomBytes(32).toString('hex')));
   db.prepare("insert into main.staff_users(username,full_name,role,password_hash,permissions,is_active) values('ANKIT','Ankit Tank','ADMIN',?,?,1)").run(hash(randomBytes(32).toString('hex')),JSON.stringify(defaults('ADMIN')));
   if(db.prepare('pragma main.foreign_key_check').all().length||!db.prepare('select 1 from main.tests limit 1').get())throw Error('Catalogue check failed');
   db.exec("insert into desktop_preferences values('local_lab','1');COMMIT");
  }catch(e){db.exec('ROLLBACK');throw e}finally{db.exec('DETACH DATABASE catalogue')}
 }
}
export function installLocal(app,db){
 db.exec(`CREATE TABLE IF NOT EXISTS lab_review(id INTEGER PRIMARY KEY,test_id INTEGER,revision TEXT,reviewer TEXT,reference TEXT,created TEXT DEFAULT(datetime('now','+05:30')));
 CREATE TABLE IF NOT EXISTS lab_rates(company TEXT COLLATE NOCASE,test_id INTEGER REFERENCES tests(id),price INTEGER NOT NULL,PRIMARY KEY(company,test_id));`);
 app.post('/api/local/protect',(req,res)=>{
  const {password,pdf}=req.body;
  if(typeof password!=='string'||password.length<12||Buffer.byteLength(password)>100||/[\r\n]/.test(password)||typeof pdf!=='string'||!pdf.startsWith('JVBER'))return res.status(400).json({error:'Check PDF and password (12–100 bytes).'});
  const exe=process.env.LIMS_PYTHON||path.join(process.env.USERPROFILE||'','.cache','codex-runtimes','codex-primary-runtime','dependencies','python','python.exe');
  if(!fs.existsSync(exe))return res.status(503).json({error:'PDF encryption runtime unavailable.'});
  const p=spawn(exe,['-I',fileURLToPath(new URL('./protect.py',import.meta.url))],{windowsHide:true,timeout:30000,stdio:['pipe','pipe','ignore']});
  const parts=[];
  const fail=()=>{if(!res.headersSent)res.status(500).json({error:'PDF encryption failed. No file downloaded.'})};
  p.on('error',fail);p.stdin.on('error',fail);
  p.stdout.on('data',chunk=>parts.push(chunk));
  p.on('close',code=>{if(code||!parts.length)return fail();if(!res.headersSent)res.type('application/pdf').send(Buffer.concat(parts))});
  p.stdin.write(password+'\n');p.stdin.end(Buffer.from(pdf,'base64'));
 });
 const admin=(req,res,next)=>req.staffSession?.role==='ADMIN'?next():res.status(403).json({error:'Administrator access required.'});
 const current=id=>{
  const rows=db.prepare('select * from test_parameters where test_id=? order by id').all(id);
  const revision=createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  const reviewed=db.prepare('select reviewer,reference,created from lab_review where test_id=? and revision=? order by id desc limit 1').get(id,revision);
  const issues=[];
  for(const r of rows){
   for(const group of ['male','female','child']){
    const low=r[group+'_min'],high=r[group+'_max'];
    if(low!=null&&high!=null&&low>high)issues.push(r.name+' · reversed '+group+' limits');
   }
  }
  return {revision,rows,reviewed,issues};
 };
 db.exec(`create table if not exists lab_adjustments(id integer primary key,visit integer references registrations(id) on delete restrict,kind text,paise integer,note text,staff text,created text default(datetime('now','+05:30')));
 create table if not exists lab_queue(id integer primary key,visit integer references registrations(id) on delete restrict,phone text,body text,due text,status text,staff text,updated text default(datetime('now','+05:30')));`);
 const patient=db.prepare('select * from registrations where id=?');
 const balance=uid=>db.prepare("select coalesce(sum(case when kind='Credit' then paise when kind='Redeemed' then -paise else 0 end),0) n from lab_adjustments a join registrations r on a.visit=r.id where patient_uid=?").get(uid).n;
 app.get('/api/local/ledger/:id',admin,(req,res)=>{
  const r=patient.get(req.params.id);if(!r)return res.sendStatus(404);
  res.json({credit:balance(r.patient_uid)/100,lines:db.prepare('select a.*,r.lab_no from lab_adjustments a join registrations r on a.visit=r.id where patient_uid=? order by a.id desc').all(r.patient_uid)});
 });
 app.post('/api/local/ledger/:id',admin,(req,res)=>{
  const {kind,amount,note}=req.body,r=patient.get(req.params.id),n=Math.round(Number(amount)*100);
  if(!r||!['Credit','Refund','Redeemed'].includes(kind)||!/^\d{1,7}(\.\d{1,2})?$/.test(amount)||!n||!note?.trim())return res.status(400).json({error:'Enter valid amount and reason.'});
  const used=db.prepare("select coalesce(sum(paise),0) n from lab_adjustments where visit=? and kind in ('Refund','Credit')").get(r.id).n;
  if(kind==='Redeemed'?n>balance(r.patient_uid):n+used>Math.round(100*r.paid_amount))return res.status(400).json({error:'Amount exceeds the available credit or original receipt.'});
  db.prepare('insert into lab_adjustments(visit,kind,paise,note,staff) values(?,?,?,?,?)').run(r.id,kind,n,note.trim(),req.staffSession.username);
  res.json({ok:true});
 });
 app.get('/api/local/queue',admin,(_,res)=>res.json(db.prepare("select q.*,r.lab_no,r.patient_name,r.phone current_phone from lab_queue q join registrations r on r.id=q.visit order by q.status='Queued' desc,q.due").all().map(r=>({...r,changed:mobile(r.current_phone)!==r.phone}))));
 app.post('/api/local/queue',admin,(req,res)=>{
  const {visit,body,due,consent}=req.body,r=patient.get(visit),phone=mobile(r?.phone);
  if(!phone||!(consent===true||consent==='on')||!body?.trim()||body.length>1500||!Number.isFinite(Date.parse(due)))return res.status(400).json({error:'Confirm recipient consent, phone, message and time.'});
  db.prepare("insert into lab_queue(visit,phone,body,due,status,staff) values(?,?,?,?,'Queued',?)").run(visit,phone,body.trim(),new Date(due).toISOString(),req.staffSession.username);res.json({ok:true});
 });
 app.post('/api/local/queue/:id',admin,(req,res)=>{
  if(!['Cancelled','Sent manually'].includes(req.body.status))return res.sendStatus(400);
  const result=db.prepare("update lab_queue set status=?,staff=?,updated=datetime('now','+05:30') where id=? and status='Queued'").run(req.body.status,req.staffSession.username,req.params.id);
  res.json({ok:!!result.changes});
 });
 app.get('/api/local/review/:id',admin,(req,res)=>res.json(current(req.params.id)));
 app.post('/api/local/review/:id',admin,(req,res)=>{
  const {revision,rows,issues}=current(req.params.id);
  const ref=String(req.body.reference||'').trim();
  if(!rows.length||issues.length||revision!==req.body.revision||ref.length<6||!req.body.confirm)return res.status(400).json({error:'Refresh the test, resolve range errors and enter the lab approval reference.'});
  db.prepare('insert into lab_review(test_id,revision,reviewer,reference) values(?,?,?,?)').run(req.params.id,revision,req.staffSession.username,ref);
  res.json(current(req.params.id));
 });
 app.get('/api/local/rates',(_,res)=>res.json(db.prepare('select company,test_id,price/100.0 price from lab_rates order by company,test_id').all()));
 app.post('/api/local/rates',admin,(req,res)=>{
  const {company,test_id,price}=req.body;
  if(!company?.trim()||!db.prepare('select id from tests where id=?').get(test_id)||!/^\d{1,7}(\.\d{1,2})?$/.test(price))return res.status(400).json({error:'Check organisation, test and price.'});
  db.prepare('insert or replace into lab_rates values(?,?,?)').run(company.trim(),test_id,Math.round(+price*100));res.json({ok:true});
 });
 app.put('/api/registrations/:id/reports',(req,res,next)=>{
  const sign=req.body.verify_all||req.body.tests?.some(t=>t.verify);
  if(!sign)return next();
  if(!db.prepare("select 1 from lab_settings where trim(pathologist_name)<>''").get())return res.status(409).json({error:'Set the authorised signatory in Control Centre first.'});
  for(const order of db.prepare('select id,test_id,test_name,result_status from registration_tests where registration_id=?').all(req.params.id)){
   if(order.result_status==='VERIFIED'||(!req.body.verify_all&&!req.body.tests.some(t=>t.id===order.id&&t.verify)))continue;
   if(!current(order.test_id).reviewed)return res.status(409).json({error:order.test_name+' requires documented lab review under Lab setup.'});
  }
  next();
 });
}
