import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import net from 'node:net';
process.env.LIMS_PRACTICE='1';process.env.LIMS_SMOKE='1';process.env.LIMS_LOCAL_LAB='0';
const {db,initSchema}=await import('../server/db.js');
const {receiver,sendNext}=await import('../server/connections.js');
const {parseHl7Message,buildSampleMindrayHl7}=await import('../server/hl7_listener.js');
initSchema();
test('MLLP receives one copy and never invents separate MID or GRAN counts',async()=>{
 const raw=buildSampleMindrayHl7('FIXTURE'),parsed=parseHl7Message(raw);
 for(const k of ['Monocytes','Neutrophils','Basophils','Eosinophils'])assert.equal(parsed.parameters[k],undefined);
 const host='127.0.0.1',listener=receiver(db,host,host);
 listener.listen(0,host);await once(listener,'listening');
 const socket=net.connect(listener.address().port,host);
 try{
  await once(socket,'connect');
  for(let i=0;i<2;i++){
   socket.write('\x0b'+raw.slice(0,20));socket.write(raw.slice(20)+'\x1c\r');
   const [ack]=await once(socket,'data');assert.ok(ack.toString().includes('MSA|AA|'));
  }
  assert.equal(db.prepare('select count(*) n from analyzer_inbox').get().n,1);
  assert.equal(db.prepare('select count(*) n from report_results').get().n,0);
 }finally{socket.destroy();listener.close()}
});
test('approved template queue sends once to fake provider, skips changed numbers',async()=>{
 const {DatabaseSync}=await import('node:sqlite');const d=new DatabaseSync(':memory:');
 d.exec(`create table registrations(id,phone);insert into registrations values(1,'9000000000');
 create table lab_queue(id,visit,phone,body,automatic,status,due,updated,provider_id);
 insert into lab_queue values(1,1,'919000000000','ready',1,'Queued','2020-01-01',null,null),(2,1,'919000000001','ready',1,'Queued','2020-01-02',null,null);`);
 const options={LIMS_WA_TEMPLATE:'ready'};
 let sent=0;
 const post=async(url,body)=>{sent++;assert.equal(JSON.parse(body.body).template.name,'ready');return {ok:true,json:async()=>({messages:[{id:'test'}]})}};
 for(let i=0;i<3;i++)await sendNext(d,options,post);
 assert.equal(sent,1);assert.deepEqual(d.prepare('select status from lab_queue order by id').all().map(r=>r.status),['Provider accepted','Review required']);d.close();
});