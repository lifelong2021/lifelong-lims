import {office} from './office.js';
import {mobile} from '../src/utils/mobile.js';
import {backup,DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const folder=process.env.LIMS_BACKUP_DIR||fileURLToPath(new URL('../local-backups/',import.meta.url));
export const stages=['Awaiting collection','Collected','Received','Rejected','Recollection requested','Processing','Sent out','Returned','Completed'];
export function operations(app,db,actor,practice,verify,hash){
  db.exec(`
    CREATE TABLE IF NOT EXISTS desk_log(
      id INTEGER PRIMARY KEY, kind TEXT NOT NULL, item TEXT NOT NULL, action TEXT NOT NULL, amount REAL,
      due TEXT, note TEXT, staff TEXT, created TEXT DEFAULT (datetime('now','+05:30')));
    CREATE INDEX IF NOT EXISTS desk_items ON desk_log(kind,item,id);
    CREATE TABLE IF NOT EXISTS result_history(
      id INTEGER PRIMARY KEY, registration_id INTEGER, lab_no TEXT, test TEXT, parameter TEXT,
      previous TEXT, revised TEXT, created TEXT DEFAULT (datetime('now','+05:30')));
    CREATE TRIGGER IF NOT EXISTS desk_revision AFTER UPDATE OF result_value ON report_results
      WHEN COALESCE(old.result_value,'')<>'' AND old.result_value IS NOT new.result_value
      BEGIN INSERT INTO result_history(registration_id,lab_no,test,parameter,previous,revised)
        SELECT r.id,r.lab_no,t.test_code,old.parameter_name,old.result_value,new.result_value FROM registration_tests t
        JOIN registrations r ON r.id=t.registration_id WHERE t.id=old.registration_test_id; END;
  `);
  const insert=db.prepare('INSERT INTO desk_log(kind,item,action,amount,due,note,staff) VALUES(?,?,?,?,?,?,?)');
  const events=['Sample','Inventory','Quality','Equipment','Critical call','Dispatch','Cash close'];
  const member=(req,res,next)=>{const a=actor(req);if(!a)return res.status(403).json({error:'Sign in first.'});req.staff=a;next()};
  const admin=(req,res,next)=>req.staff.role==='ADMIN'?next():res.status(403).json({error:'Administrator required.'});
  office(app,db,member,admin);
  db.exec("CREATE TABLE IF NOT EXISTS offer_preferences(id INTEGER PRIMARY KEY,phone TEXT NOT NULL,allowed INTEGER NOT NULL,staff TEXT NOT NULL,created TEXT DEFAULT(datetime('now','+05:30')));CREATE INDEX IF NOT EXISTS phone_pref ON offer_preferences(phone,id)");
  const preferences=()=>db.prepare('select phone,allowed,staff,created from offer_preferences where id in(select max(id) from offer_preferences group by phone)').all();
  app.get('/api/desk/preferences',member,admin,(_req,res)=>res.json(preferences()));
  app.post('/api/desk/preferences',member,admin,(req,res)=>{
    const phone=mobile(req.body.phone);
    if(!phone||typeof req.body.allowed!=='boolean'||!db.prepare('select phone from registrations').all().some(r=>mobile(r.phone)===phone))return res.status(400).json({error:'Select a registered Indian mobile number.'});
    db.prepare('insert into offer_preferences(phone,allowed,staff) values(?,?,?)').run(phone,Number(req.body.allowed),req.staff.username);
    res.json(preferences());
  });
  app.post('/api/desk/mobiles',member,admin,(req,res)=>{
    const {ids,offers}=req.body;
    if(typeof offers!=='boolean'||!Array.isArray(ids))return res.status(400).json({error:'Choose patients first.'});
    const wanted=new Set(ids), approved=new Set(preferences().filter(r=>r.allowed).map(r=>r.phone));
    const numbers=[...new Set(db.prepare('select id,phone from registrations').all().filter(r=>wanted.has(r.id)).map(r=>mobile(r.phone)).filter(n=>n&&(!offers||approved.has(n))))];
    insert.run('System','Mobile export',offers?'Offers':'Directory',numbers.length,'','Numbers only',req.staff.username);
    res.json(numbers);
  });
  app.get('/api/desk',member,(req,res)=>{
    const records=db.prepare("select * from desk_log where kind<>'System' order by id desc").all();
    const samples=db.prepare(`select t.id,t.test_name,t.test_code,t.sample_type,t.result_status,r.lab_no,r.patient_name,r.reg_date,r.priority
      from registration_tests t join registrations r on r.id=t.registration_id order by r.id desc,t.id`).all();
    const audit=req.staff.role==='ADMIN'?db.prepare('select * from result_history order by id desc limit 500').all():[];
    const system=req.staff.role==='ADMIN'?db.prepare("select * from desk_log where kind='System' order by id desc limit 500").all():[];
    res.json({records,samples,stages,audit,system});
  });
  app.post('/api/desk',member,(req,res)=>{
    const {kind,item,action,amount,due,note}=req.body;
    const clean=v=>String(v??'').trim().slice(0,800);
    if(!events.includes(kind)||!clean(item)||!clean(action))return res.status(400).json({error:'Select an item and action.'});
    let qty=amount==null||amount===''?null:Number(amount);
    if(qty!=null&&!Number.isFinite(qty))return res.status(400).json({error:'Check amount.'});
    if(kind==='Sample'&&(!stages.includes(action)||!db.prepare('select id from registration_tests where id=?').get(item)))
      return res.status(400).json({error:'Select a valid order.'});
    if(['Rejected','Recollection requested','Fail','Critical call'].includes(kind==='Critical call'?kind:action)&&!clean(note))
      return res.status(400).json({error:'Record the reason or contact details.'});
    if(kind==='Inventory'){
      if(!(qty>0)||!['Received','Used','Discarded'].includes(action))return res.status(400).json({error:'Enter a positive quantity.'});
      if(action!=='Received')qty=-qty;
      const stock=db.prepare("select coalesce(sum(amount),0) n from desk_log where kind='Inventory' and item=?").get(clean(item)).n;
      if(stock+qty<0)return res.status(400).json({error:'Quantity exceeds stock on hand.'});
    }
    if(kind==='Dispatch'&&action==='Dispatched'&&!['VERIFIED','APPROVED'].includes(db.prepare('SELECT report_status FROM registrations WHERE id=?').get(item)?.report_status))return res.status(409).json({error:'Verify the current report before dispatch.'});
    const staff=req.staff.username;
    const result=insert.run(kind,clean(item),clean(action),qty,clean(due),clean(note),staff);
    res.json({id:result.lastInsertRowid});
  });
  app.get('/api/desk/summary',member,(req,res)=>{
    if(req.staff.role!=='ADMIN'&&!req.staff.permissions?.can_view_accounts)return res.sendStatus(403);
    const args=[req.query.from||'0000',req.query.to||'9999'];
    const byDoctor=db.prepare(`select coalesce(nullif(referred_by_name,''),'Self') name,count(*) visits,round(sum(net_amount),2) net,
       round(sum(paid_amount),2) paid,round(sum(due_amount),2) due from registrations where reg_date between ? and ? group by 1 order by net desc`).all(...args);
    const byTest=db.prepare(`select b.test_name name,b.test_code code,count(*) orders,round(sum(b.price),2) gross
      from registration_bill_items b join registrations r on b.registration_id=r.id where r.reg_date between ? and ? group by b.test_id,b.test_name,b.test_code order by gross desc`).all(...args);
    res.json({byDoctor,byTest});
  });
  if(practice)app.post('/api/desk/password',member,admin,(req,res)=>{
    const u=db.prepare("SELECT * FROM staff_users WHERE role='ADMIN' AND is_active=1 ORDER BY id LIMIT 1").get();
    const {current,next}=req.body;
    if(!u||u.id!==req.staff.id||!verify(current||'',u.password_hash))return res.status(403).json({error:'Check the primary administrator password.'});
    if(typeof next!=='string'||next.trim().length<12)return res.status(400).json({error:'Use at least 12 characters.'});
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE staff_users SET password_hash=? WHERE id=?').run(hash(next),u.id);
      db.prepare('UPDATE lab_settings SET control_center_password_hash=? WHERE id=1').run(hash(next));
      db.prepare("INSERT OR REPLACE INTO desktop_preferences(key,value) VALUES('persistent_user',?)").run(String(u.id));
      db.exec('COMMIT');req.refreshSession?.();res.json({ok:true});
    }catch(err){db.exec('ROLLBACK');res.status(400).json({error:err.message})}
  });
  const smoke=process.env.LIMS_SMOKE==='1';
  const prefix=process.env.LIMS_LOCAL_LAB==='1'?'laboratory-':practice?'practice-':'lab-';
  function files(){return !smoke&&fs.existsSync(folder)?fs.readdirSync(folder).filter(f=>f.startsWith(prefix)&&f.endsWith('.sqlite')).sort().reverse():[]}
  let running=false;
  async function snapshot(){
    if(smoke||running)throw Error('Backup unavailable or running.');
    running=true;
    try{
      fs.mkdirSync(folder,{recursive:true});
      const file=prefix+new Date().toISOString().replace(/[:.]/g,'-')+'.sqlite';
      const target=path.join(folder,file);
      await backup(db,target+'.partial');
      const copy=new DatabaseSync(target+'.partial',{readOnly:true});
      try{if(copy.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Backup failed verification.')}finally{copy.close()}
      fs.renameSync(target+'.partial',target);return file;
    }finally{running=false}
  }
  app.get('/api/desk/backups',member,admin,(_req,res)=>res.json({files:files(),folder}));
  app.post('/api/desk/backups',member,admin,async(_req,res)=>{try{res.json({file:await snapshot()})}catch(e){res.status(400).json({error:e.message})}});
  app.post('/api/desk/recovery-test',member,admin,async(req,res)=>{
    const file=req.body.file;
    if(!files().includes(file))return res.status(400).json({error:'Select an existing local snapshot.'});
    const trial=path.join(folder,'Recovery-'+Date.now()+'.sqlite');
    let source,copy;
    try{
      source=new DatabaseSync(path.join(folder,file),{readOnly:true});
      await backup(source,trial);
      copy=new DatabaseSync(trial,{readOnly:true});
      if(copy.prepare('pragma integrity_check').get().integrity_check!=='ok'||copy.prepare('pragma foreign_key_check').all().length)throw Error('Recovery integrity check failed.');
      const totals=['registrations','registration_tests','report_results','staff_users','tests'].map(t=>t+' '+copy.prepare('SELECT COUNT(*) n FROM '+t).get().n);
      res.json({message:'Restored and checked a separate copy. '+totals.join(' · ')+' · '+trial})
    }catch(e){res.status(400).json({error:e.message})}finally{copy?.close();source?.close()}
  });
  if(practice&&!smoke){
    const daily=()=>{if(!files().some(f=>f.startsWith(prefix+new Date().toISOString().slice(0,10))))snapshot().catch(e=>console.warn('Backup failed',e.message))};
    daily();setInterval(daily,3600000).unref();
  }
  app.use('/api',(req,res,next)=>{
    if(['PUT','DELETE','POST'].includes(req.method)&&!req.path.startsWith('/desk/')&&!req.path.startsWith('/auth/verify')){
      const staff=actor(req)?.username||'Local';
      res.once('finish',()=>{if(res.statusCode<300)try{insert.run('System',req.path,req.method,null,'','',staff)}catch(e){console.error('Audit log unavailable',e.message)}});
    }
    next();
  });
}
