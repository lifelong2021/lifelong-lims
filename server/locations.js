import {randomBytes,createHash} from 'node:crypto';
const digest=s=>createHash('sha256').update(s).digest('hex');
export function portal(app,db){
 db.exec(`create table if not exists locations(id integer primary key,name text not null unique collate nocase);
 insert or ignore into locations values(1,'Main laboratory');
 create table if not exists portal_passes(id integer primary key,visit integer references registrations(id) on delete cascade,audience text,issued_by text,token text unique,expires integer,used integer,revoked integer,revision integer,doctor integer);`);
 if(!db.prepare('pragma table_info(registrations)').all().some(c=>c.name==='branch_id'))db.exec('alter table registrations add column branch_id integer not null default 1');
 const visit=id=>db.prepare(`select r.*,(select count(*) from report_versions where visit=r.id) revision from registrations r where id=?`).get(id);
 const final=r=>r&&['APPROVED','VERIFIED'].includes(r.report_status)&&!db.prepare("select 1 from registration_tests where registration_id=? and result_status<>'VERIFIED'").get(r.id);
 app.post('/view/redeem',(req,res)=>{
  res.set('Cache-Control','no-store');
  const pass=db.prepare('select * from portal_passes where token=? and used is null and revoked is null and expires>?').get(digest(String(req.body.code||'').trim()),Date.now());
  const r=pass&&visit(pass.visit);
  if(!pass||!final(r)||r.revision!==pass.revision||req.body.audience!==pass.audience||(pass.audience==='Doctor'&&pass.doctor!==r.doctor_id))return res.status(403).json({error:'Invalid, expired or withdrawn access. Request a fresh code.'});
  const rows=db.prepare(`select t.test_name,p.parameter_name,p.result_value,p.unit,p.ref_range,p.flag from registration_tests t join report_results p on p.registration_test_id=t.id
    join test_parameters m on m.id=p.parameter_id where t.registration_id=? and t.result_status='VERIFIED' and trim(p.result_value)<>'' and coalesce(m.hide_from_print,0)=0 order by t.id,p.sort_order,p.id`).all(r.id);
  if(!rows.length)return res.status(409).json({error:'No released values available.'});
  db.prepare('update portal_passes set used=? where id=?').run(Date.now(),pass.id);
  res.json({name:r.patient_name,date:r.reg_date,lab:r.lab_no,rows});
 });
 return function staff(admin){
  app.get('/api/local/branches',(_,res)=>res.json(db.prepare('select id,name from locations order by id').all()));
  app.get('/api/local/branches/summary',admin,(_,res)=>res.json(db.prepare(`select l.*,count(r.id) visits,round(coalesce(sum(r.net_amount),0),2) billed,round(coalesce(sum(r.due_amount),0),2) due from locations l left join registrations r on r.branch_id=l.id group by l.id`).all()));
  app.post('/api/local/branches',admin,(req,res)=>{
   const name=String(req.body.name||'').trim();
   if(!name||name.length>80||!db.prepare('insert or ignore into locations(name) values(?)').run(name).changes)return res.status(400).json({error:'Enter a unique branch name.'});
   res.json({ok:true});
  });
  app.get('/api/local/passes',admin,(_,res)=>res.json(db.prepare('select p.id,r.lab_no,p.audience,p.expires,p.used,p.revoked,p.issued_by from portal_passes p join registrations r on r.id=p.visit order by p.id desc limit 100').all()));
  app.post('/api/local/passes',admin,(req,res)=>{
   const r=visit(req.body.visit),audience=req.body.audience;
   if(!final(r)||!['Patient','Doctor'].includes(audience)||(audience==='Doctor'&&!r.doctor_id))return res.status(400).json({error:'Choose a fully verified visit. Doctor access requires a linked referring doctor.'});
   const code=randomBytes(18).toString('base64url');
   db.prepare('insert into portal_passes(visit,audience,issued_by,token,expires,revision,doctor) values(?,?,?,?,?,?,?)').run(r.id,audience,req.staffSession.username,digest(code),Date.now()+900000,r.revision,r.doctor_id);
   res.json({code});
  });
  app.post('/api/local/passes/:id/revoke',admin,(req,res)=>{db.prepare('update portal_passes set revoked=? where id=? and used is null').run(Date.now(),req.params.id);res.json({ok:true})});
 };
}