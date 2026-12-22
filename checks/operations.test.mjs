import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
test('practice operations, stock, rejection guard, audit, credentials and reports',async t=>{
 Object.assign(process.env,{LIMS_PRACTICE:'1',LIMS_SMOKE:'1',LIMS_OPEN:'0',PORT:'0'});
 const {server}=await import('../server/index.js');
 t.after(()=>server.close());if(!server.listening)await once(server,'listening');
 const {db,hashSecret}=await import('../server/db.js');
 const admin=db.prepare("select * from staff_users where role='ADMIN' order by id limit 1").get();
 const url='http://127.0.0.1:'+server.address().port+'/api/';
 async function request(p,body,method=body?'POST':'GET',status=200){
  const res=await fetch(url+p,{method,headers:{'Content-Type':'application/json','x-lims-user-id':String(admin.id)},body:body?JSON.stringify(body):undefined});
  const d=await res.json();assert.equal(res.status,status,JSON.stringify(d).slice(0,100));return d;
 }
 const current=randomUUID(),next=randomUUID();
 db.prepare('update staff_users set password_hash=? where id=?').run(hashSecret(current),admin.id);
 await request('desk/password',{current,next});
 assert.equal((await request('auth/login',{username:admin.username,password:next})).user.id,admin.id);
 await request('desk',{kind:'Inventory',item:'TEST A',amount:3,action:'Received'});
 await request('desk',{kind:'Inventory',item:'TEST A',amount:4,action:'Used'},'POST',400);
 await request('desk',{kind:'Inventory',item:'TEST A',amount:2,action:'Used'});
 const test=db.prepare("select id from tests where code='ESR'").get();
 const visit=await request('registrations',{lab_no:'DESK-123',patient_name:'Example',age:21,gender:'Female',tests:[{test_id:test.id,price:70}]});
 const order=visit.tests[0];
 const stage=action=>request('desk',{kind:'Sample',item:String(order.id),action,note:'fixture'});
 await stage('Rejected');
 const save=(val,verify=false,status=200)=>request('registrations/'+visit.id+'/reports',{tests:[{id:order.id,results:[{...order.results[0],result_value:val}]}],verify_all:verify},'PUT',status);
 await save('12');await save('13',true,400);
 await stage('Received');await save('13',true);
 const log=await request('desk');assert.equal(log.audit[0].previous,'12');assert.equal(log.audit[0].revised,'13');
 assert.ok((await request('desk/summary')).byDoctor.length);
 assert.equal((await request('registrations')).find(r=>r.id===visit.id).report_status,'VERIFIED');
});