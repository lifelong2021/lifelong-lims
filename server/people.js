import {randomUUID} from 'node:crypto';
import {ageAt} from '../src/utils/age.js';
export function people(db){
 const columns=db.prepare('pragma table_info(registrations)').all();
 for(const c of ['patient_uid','dob','local_name','other_doctors','home_at','organisation','identity_source']){
  if(!columns.some(x=>x.name===c))db.exec("ALTER TABLE registrations ADD COLUMN "+c+" TEXT NOT NULL DEFAULT ''");
 }
 db.exec("UPDATE registrations SET patient_uid=printf('P-%08d',id),identity_source='legacy' WHERE patient_uid=''; CREATE INDEX IF NOT EXISTS patient_idx ON registrations(patient_uid)");
 const read=db.prepare('SELECT * FROM registrations WHERE id=?');
 const norm=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
 return (id,b,edit=false)=>{
  const r=read.get(id),prior=!edit&&b.source_visit?read.get(+b.source_visit):null;
  if(!edit&&b.source_visit&&!prior)throw Error('Select a valid previous visit.');
  const uid=prior?.patient_uid||r.patient_uid||'P-'+randomUUID().replaceAll('-','').slice(0,16).toUpperCase();
  const dob=b.dob??r.dob;
  const config=JSON.parse(db.prepare('select control_center_config from lab_settings where id=1').get()?.control_center_config||'{}');
  for(const field of ['phone','address','dob'])if(config['require_'+field]&&!norm(field==='dob'?dob:r[field]))throw Error('Required field missing · '+field);
  if(dob){
   const age=ageAt(dob,r.reg_date);
   if(!age)throw Error('Check date of birth and registration date.');
   db.prepare('update registrations set age=?,age_unit=? where id=?').run(age.age,age.age_unit,id);
  }
  for(const other of db.prepare('select patient_name,gender,dob from registrations where patient_uid=? and id<>?').all(uid,id)){
   if(norm(r.patient_name)!==norm(other.patient_name)||norm(r.gender)!==norm(other.gender)||(dob&&other.dob&&dob!==other.dob))throw Error('Identity mismatch. Check name, gender and DOB or choose a separate patient.');
  }
  db.prepare('update registrations set patient_uid=?,identity_source=?,dob=?,local_name=?,other_doctors=?,home_at=?,organisation=? where id=?').run(uid,edit?r.identity_source:prior?'linked':'new',dob,...['local_name','other_doctors','home_at','organisation'].map(k=>String(b[k]??r[k]).trim()),id);
 };
}