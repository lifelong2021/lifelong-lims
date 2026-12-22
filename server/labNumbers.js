export const validDate=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const dailyPrefix=d=>d.replaceAll('-','')+'-';
function increment(id){
 const m=String(id).match(/^(.*?)(\d+)$/);
 return m?m[1]+String(BigInt(m[2])+1n).padStart(m[2].length,'0'):'1';
}
export function numbering(db,app,actor,today){
 db.exec('CREATE TABLE IF NOT EXISTS lab_counters(series TEXT PRIMARY KEY,next_id TEXT NOT NULL)');
 const config=()=>JSON.parse(db.prepare('select control_center_config from lab_settings where id=1').get().control_center_config||'{}');
 const key=(cfg,date)=>cfg.lab_mode==='daily'?'day:'+date:'continuous';
 const store=db.prepare('insert or replace into lab_counters(series,next_id) values(?,?)');
 const taken=db.prepare('select id from registrations where id<>? and (lab_no=? collate nocase or barcode=? collate nocase)');
 function next(date=today()){
   if(!validDate(date))throw Error('Choose a valid registration date.');
   const cfg=config(),day=cfg.lab_mode==='daily',prefix=day?dailyPrefix(date):'';
   let value=db.prepare('select next_id from lab_counters where series=?').get(key(cfg,date))?.next_id;
   if(!value){
     const last=day?db.prepare('select lab_no from registrations where reg_date=? and lab_no like ? order by id desc limit 1').get(date,prefix+'%'):db.prepare('select lab_no from registrations order by id desc limit 1').get();
     value=last?increment(last.lab_no):prefix+(day?cfg.day_first||'0001':'1');
   }
   while(taken.get(0,value,value))value=increment(value);
   return {lab_no:value,barcode:value};
 }
 function advance(date,id,correction=false){
   const cfg=config(),day=cfg.lab_mode==='daily';
   if(day&&!id.startsWith(dailyPrefix(date)))return;
   if(!/\d$/.test(id))return;
   if(correction){
     const current=next(date).lab_no;
     if(current.replace(/\d+$/,'')!==id.replace(/\d+$/,'')||BigInt(current.match(/\d+$/)[0])>BigInt(id.match(/\d+$/)[0]))return;
   }
   store.run(key(cfg,date),increment(id));
 }
 function configure(cfg,override){
   if(!['daily','continuous'].includes(cfg.lab_mode||'continuous'))throw Error('Invalid numbering mode.');
   if(!/^\d{1,12}$/.test(cfg.day_first||'0001'))throw Error('Use a numeric daily starting ID.');
   if(override){
     if(!/^[a-zA-Z0-9._-]{0,29}\d$/.test(override))throw Error('Next ID must end in a number. Use letters, digits, dots, hyphens or underscores.');
     if(taken.get(0,override,override))throw Error('Lab ID or barcode already exists.');
   }
 }
 app.get('/api/registrations/next-numbers',(req,res)=>{
   try{res.json(next(req.query.date||today()))}catch(e){res.status(400).json({error:e.message})}
 });
 app.post('/api/registrations/change-number',(req,res)=>{
   const user=actor(req);
   if(!user||!(user.role==='ADMIN'||user.permissions?.can_edit_billing))return res.status(403).json({error:'Billing permission required.'});
   const {id,oldDate,oldId,newDate,newId,confirmed}=req.body;
   const lab=String(newId||'').trim();
   if(confirmed!==true||!validDate(oldDate)||!validDate(newDate)||!lab||lab.length>60)return res.status(400).json({error:'Check both dates, Lab IDs and confirmation.'});
   db.exec('BEGIN IMMEDIATE');
   try{
     const r=db.prepare('select * from registrations where id=? and reg_date=? and lab_no=? collate nocase').get(id,oldDate,oldId);
     if(!r)throw Error('Old date or Lab ID does not match. Refresh and try again.');
     if(taken.get(id,lab,lab))throw Error('Lab ID or barcode already exists.');
     if(r.lab_no===lab&&oldDate===newDate)throw Error('Enter a different date or Lab ID.');
     db.prepare('update registrations set lab_no=?,reg_date=?,updated_at=CURRENT_TIMESTAMP where id=?').run(lab,newDate,id);
     db.prepare('update analyzer_inbox set matched_lab_no=? where matched_registration_id=?').run(lab,id);
     db.prepare("insert into desk_log(kind,item,action,note,staff) values('System',?,'Lab ID correction',?,?)").run(String(id),JSON.stringify({oldDate,oldId,newDate,newId:lab}),user.username);
     advance(newDate,lab,true);
     db.exec('COMMIT');res.json({id,lab_no:lab,reg_date:newDate,barcode:r.barcode});
   }catch(e){db.exec('ROLLBACK');res.status(409).json({error:e.message})}
 });
 return {next,advance,configure,override:value=>store.run('continuous',value),taken};
}
