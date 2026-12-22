import {mobile} from '../src/utils/mobile.js';

const final=s=>['VERIFIED','APPROVED','FINAL','RELEASED','SENT','DISPATCHED'].includes(s);
const norm=s=>String(s??'').trim().toLowerCase().replace(/\s+/g,' ');
const canSign=a=>a&&(a.role==='ADMIN'||a.permissions?.can_verify_reports);
export function installVersions(app,db,actor,hydrate){
 db.exec(`CREATE TABLE IF NOT EXISTS report_versions(
  id INTEGER PRIMARY KEY, visit INTEGER NOT NULL REFERENCES registrations(id) ON DELETE RESTRICT,
  version INTEGER NOT NULL, reason TEXT NOT NULL, staff TEXT NOT NULL, created TEXT DEFAULT(datetime('now','+05:30')),
  dispatched INTEGER NOT NULL, snapshot TEXT NOT NULL, UNIQUE(visit,version));`);
 const reg=db.prepare('SELECT * FROM registrations WHERE id=?');
 const last=db.prepare('SELECT version,dispatched FROM report_versions WHERE visit=? ORDER BY version DESC LIMIT 1');
 const dispatch=db.prepare("SELECT action FROM desk_log WHERE kind='Dispatch' AND item=? ORDER BY id DESC LIMIT 1");
 const log=db.prepare('INSERT INTO desk_log(kind,item,action,note,staff) VALUES(?,?,?,?,?)');
 function meta(r){
  const prior=last.get(r.id),state=dispatch.get(String(r.id))?.action;
  const sent=!!r.report_sent_at||state==='Dispatched'||['DISPATCHED','SENT'].includes(r.report_status);
  return {revision:prior?.version||0,dispatch_state:state||'',was_sent:sent,revision_pending:!!prior&&!final(r.report_status)};
 }
 const member=(req,res,next)=>{
  req.staff=actor(req);res.set('Cache-Control','no-store');
  if(!req.staff)return res.status(403).json({error:'Sign in to review results.'});
  next();
 };
 app.get('/api/desk/previous/:id',member,(req,res)=>{
  const r=reg.get(req.params.id),lab=norm(req.query.lab);
  if(!r)return res.status(404).json({error:'Visit not found.'});
  const phone=mobile(r.phone);
  if(!phone&&!lab)return res.json([]);
  const candidates=db.prepare(`SELECT a.id,a.reg_date,a.lab_no,a.phone,a.age,a.age_unit,a.patient_name,a.gender
    FROM registrations a WHERE (a.reg_date<? OR (a.reg_date=? AND a.id<?))
    AND lower(trim(a.gender))=lower(trim(?)) ORDER BY a.reg_date DESC,a.id DESC`).all(r.reg_date,r.reg_date,r.id,r.gender)
    .filter(a=>norm(a.patient_name)===norm(r.patient_name)&&(lab?norm(a.lab_no)===lab:mobile(a.phone)===phone));
  const current=db.prepare(`SELECT t.test_id,t.sample_type,p.id,p.parameter_name,p.unit,p.method,p.section_name FROM registration_tests t
   JOIN report_results p ON p.registration_test_id=t.id WHERE t.registration_id=?`).all(r.id);
  const get=db.prepare(`SELECT t.test_id,t.test_name,t.test_code,t.sample_type,t.result_status,p.parameter_name,p.section_name,p.result_value,p.unit,p.flag,p.ref_range,p.method
   FROM registration_tests t JOIN report_results p ON p.registration_test_id=t.id WHERE t.registration_id=?
   AND trim(p.result_value)<>'' AND t.result_status<>'PENDING' ORDER BY t.id,p.sort_order,p.id`);
  const rows=[];
  for(const a of candidates){
   for(const v of get.all(a.id)){
    const same=current.filter(c=>norm(c.parameter_name)===norm(v.parameter_name)&&
     (c.test_id===v.test_id||(!/^(patient|control|result|remarks?|other|interpretation|advice|notes?|findings)$/i.test(norm(v.parameter_name))&&
     (!norm(c.sample_type)||!norm(v.sample_type)||norm(c.sample_type)===norm(v.sample_type)))));
    if(!same.length)continue;
    const rowIds=same.map(c=>c.id);
    const comparable=same.filter(c=>final(v.result_status)&&String(c.unit||'').trim()===String(v.unit||'').trim()&&
      norm(c.method)===norm(v.method)&&norm(c.sample_type)===norm(v.sample_type)&&
      (c.test_id===v.test_id||!!norm(c.sample_type))).map(c=>c.id);
    rows.push({...v,visit_id:a.id,lab_no:a.lab_no,reg_date:a.reg_date,age:a.age,age_unit:a.age_unit,rowIds,comparable,verified:final(v.result_status)});
   }
  }
  if(req.query.summary==='1')return res.json({visits:[...new Set(rows.map(v=>v.lab_no))].length,results:rows.length});
  res.json(rows);
 });
 app.get('/api/desk/versions/:id',member,(req,res)=>{
   const versions=db.prepare('SELECT version,reason,staff,created,dispatched,snapshot FROM report_versions WHERE visit=? ORDER BY version DESC').all(req.params.id);
   res.json(versions.map(({snapshot,...v})=>({...v,report:JSON.parse(snapshot)})));
 });
 app.post('/api/desk/amend/:id',member,(req,res)=>{
  if(!canSign(req.staff))return res.status(403).json({error:'Report verification permission required.'});
  const reason=String(req.body.reason||'').trim();
  if(!reason||reason.length>500)return res.status(400).json({error:'Enter a correction reason (up to 500 characters).'});
  const id=Number(req.params.id);
  db.exec('BEGIN IMMEDIATE');
  try{
   const r=reg.get(id);if(!r)throw Error('Visit not found.');
   const m=meta(r),tests=db.prepare('SELECT * FROM registration_tests WHERE registration_id=? ORDER BY id').all(id);
   if(req.body.revision!==m.revision||m.revision_pending||!(m.was_sent||final(r.report_status)||tests.some(t=>final(t.result_status)||t.verified_at)))throw Error('Report status changed. Reopen this visit.');
   const get=db.prepare('SELECT * FROM report_results WHERE registration_test_id=? ORDER BY sort_order,id');
   const snapshot={...r,...m,tests:tests.map(t=>({...t,results:get.all(t.id)}))};
   const version=m.revision+1;
   db.prepare('INSERT INTO report_versions(visit,version,reason,staff,dispatched,snapshot) VALUES(?,?,?,?,?,?)').run(id,version,reason,req.staff.username,Number(m.was_sent),JSON.stringify(snapshot));
   db.prepare(`UPDATE registration_tests SET result_status=CASE WHEN EXISTS(SELECT 1 FROM report_results p WHERE p.registration_test_id=registration_tests.id AND trim(p.result_value)<>'') THEN 'ENTERED' ELSE 'PENDING' END,
     verified_at='',verified_by='' WHERE registration_id=?`).run(id);
   db.prepare("UPDATE registrations SET report_status='PARTIAL',report_sent_at='',reported_at='',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(id);
   log.run('System',String(id),'Report amendment '+version,reason,req.staff.username);
   log.run('Dispatch',String(id),m.was_sent?'Reissue required':'Awaiting verification','Correction '+version,req.staff.username);
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');return res.status(409).json({error:e.message})}
  res.json(hydrate(reg.get(id)));
 });
 function checkSave(req,r){
  const m=meta(r);
  if((req.body.revision??0)!==m.revision)throw Error('This version is outdated. Reopen the visit.');
  if(m.was_sent||final(r.report_status))throw Error('Open a correction before editing a released report.');
  if(m.revision&&req.body.verify_all&&!db.prepare('SELECT 1 FROM registration_tests WHERE registration_id=?').get(r.id))throw Error('No orders to verify.');
  if(m.revision&&!canSign(actor(req)))throw Error('Report verification permission required to amend.');
 }
 function afterSave(req,id,status){
  const m=meta(reg.get(id));
  if(m.revision&&final(status)){
    const sent=last.get(id).dispatched;
    log.run('Dispatch',String(id),sent?'Reissue required':'Awaiting dispatch','Correction '+m.revision+' verified',actor(req)?.username||'');
  }
 }
 return {meta,checkSave,afterSave};
}
