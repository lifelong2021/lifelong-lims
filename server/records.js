import {scan} from './scanner.js';
import {validDate} from './labNumbers.js';
export function records(app,db,actor){
 db.exec(`CREATE TABLE IF NOT EXISTS visit_files(id INTEGER PRIMARY KEY,visit INTEGER REFERENCES registrations(id) ON DELETE RESTRICT,kind TEXT,title TEXT,mime TEXT,body BLOB,staff TEXT,created TEXT DEFAULT(datetime('now','+05:30')));
 CREATE TABLE IF NOT EXISTS camp_visits(id INTEGER PRIMARY KEY,visit INTEGER REFERENCES registrations(id) ON DELETE RESTRICT,camp TEXT,site TEXT,day TEXT,notes TEXT,staff TEXT,UNIQUE(visit,camp,day));`);
 const admin=(req,res,next)=>{const a=actor(req);if(a?.role!=='ADMIN')return res.status(403).json({error:'Administrator access required.'});req.operator=a.username;res.set('Cache-Control','no-store');next()};
 app.post('/api/desk/scan',admin,async(req,res)=>{
  if(req.body?.confirm!==true||process.env.LIMS_SMOKE==='1')return res.status(400).json({error:'Physical scan disabled.'});
  try{res.json({image:await scan()})}catch(e){res.status(503).json({error:e.message})}
 });
 const visit=id=>db.prepare('select id from registrations where id=?').get(Number(id));
 app.get('/api/desk/files/:visit',admin,(req,res)=>res.json(db.prepare('select id,kind,title,mime,staff,created,length(body) bytes from visit_files where visit=? order by id desc').all(req.params.visit)));
 app.get('/api/desk/file/:id',admin,(req,res)=>{
  const file=db.prepare('select mime,body from visit_files where id=?').get(req.params.id);
  if(!file)return res.status(404).json({error:'File missing'});
  res.json({mime:file.mime,base64:Buffer.from(file.body).toString('base64')});
 });
 app.post('/api/desk/files',admin,(req,res)=>{
  const {id,title,kind,base64}=req.body;
  if(!visit(id)||!['Prescription','Report','Document'].includes(kind)||typeof base64!=='string')return res.status(400).json({error:'Select a visit and file type.'});
  const bytes=Buffer.from(base64,'base64'),header=bytes.subarray(0,8).toString('hex');
  const mime=header.startsWith('255044462d')?'application/pdf':header.startsWith('ffd8ff')?'image/jpeg':header==='89504e470d0a1a0a'?'image/png':'';
  if(!mime||bytes.length>10485760)return res.status(400).json({error:'Choose a PDF, JPG or PNG up to 10 MB.'});
  const result=db.prepare('insert into visit_files(visit,kind,title,mime,body,staff) values(?,?,?,?,?,?)').run(id,kind,String(title||kind).slice(0,150),mime,bytes,req.operator);
  res.json({id:result.lastInsertRowid});
 });
 app.get('/api/desk/camps',admin,(_req,res)=>res.json(db.prepare('select c.day,c.camp,c.site,r.lab_no,r.patient_name,r.phone,c.notes from camp_visits c join registrations r on r.id=c.visit order by c.day desc,c.id desc').all()));
 app.post('/api/desk/camps',admin,(req,res)=>{
  const {id,camp,day,site,notes}=req.body;
  if(!visit(id)||!validDate(day)||!String(camp||'').trim())return res.status(400).json({error:'Select visit, camp and date.'});
  const result=db.prepare('insert or ignore into camp_visits(visit,camp,site,day,notes,staff) values(?,?,?,?,?,?)').run(id,camp.trim(),site||'',day,notes||'',req.operator);
  if(!result.changes)return res.status(409).json({error:'Already registered for this camp.'});
  res.json({ok:true});
 });
 app.get('/api/desk/range-audit',admin,(_req,res)=>res.json(db.prepare("select p.*, t.name test_name,t.code test_code from test_parameters p join tests t on p.test_id=t.id where t.is_active=1 and p.input_type='number' order by t.name,p.sort_order").all()));
 app.get('/api/desk/results',admin,(req,res)=>{
   const {from,to,id}=req.query;
   if(!validDate(from)||!validDate(to)||from>to)return res.status(400).json({error:'Check the dates.'});
   const rows=db.prepare(`select r.reg_date Day,r.lab_no Lab,r.patient_name Patient,t.test_name Test,t.sample_type Sample,t.result_status Status,x.parameter_name Parameter,x.result_value Result,x.unit Unit,x.flag Flag,x.ref_range Reference
   from registrations r join registration_tests t on t.registration_id=r.id left join report_results x on x.registration_test_id=t.id
   where r.reg_date between ? and ? and (?=0 or r.id=?) order by r.id desc,t.id,x.sort_order`).all(from,to,Number(id||0),Number(id||0));
   res.json(rows);
 });
}
