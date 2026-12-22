import net from 'node:net';
import https from 'node:https';
import fs from 'node:fs';
import {parseHl7Message,buildSampleMindrayHl7} from './hl7_listener.js';
import {mobile} from '../src/utils/mobile.js';
const internal=ip=>net.isIPv4(ip)&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
export function receiver(db,host,peer,port){
 const service=net.createServer(socket=>{
  if(socket.remoteAddress!==peer)return socket.destroy();
  socket.setTimeout(30000,()=>socket.destroy());socket.on('error',()=>socket.destroy());
  let buf='';
  socket.on('data',chunk=>{
   buf+=chunk.toString('latin1');
   if(buf.length>2000000)return socket.destroy();
   while(buf.includes('\x1c\r')){
    const end=buf.indexOf('\x1c\r'),packet=buf.slice(0,end);buf=buf.slice(end+2);
    if(!packet.startsWith('\x0bMSH|'))return socket.destroy();
    const raw=packet.slice(1);
    let ack='AE',control='';
    try{
     const p=parseHl7Message(raw);
     if(!/^ORU\^R01/.test(p.messageType)||!p.obxList.length||!p.sampleId||!/^[-.a-zA-Z0-9_]{1,100}$/.test(p.controlId))throw Error();
     control=p.controlId;
     const prior=db.prepare('select id from analyzer_inbox where control_id=? and raw_hl7=?').get(control,raw);
     if(!prior)db.prepare("insert into analyzer_inbox(sample_id,control_id,parsed_results,raw_hl7,status) values(?,?,?,?,'PENDING')").run(p.sampleId,control,JSON.stringify({obxList:p.obxList,parameters:{}}),raw);
     ack='AA';
    }catch{}
    socket.write('\x0bMSH|^~\\&|LIMS|LAB|Mindray|BC20s|'+new Date().toISOString().replace(/\D/g,'').slice(0,14)+'||ACK^R01|'+Date.now()+'|P|2.3.1\rMSA|'+ack+'|'+control+'\r\x1c\r');
   }
  });
 });
 return service;
}
export function connections(app,db,admin,verify){
 const e=process.env;
 const state={};
 const bind=(name,server,host,port)=>{
  state[name]='Starting';
  server.on('error',()=>{state[name]='Connection failed · check address and port'});
  server.listen(port,host,()=>state[name]='Listening on '+host+':'+server.address().port);
 };
 const host=e.LIMS_LAN_IP,peer=e.LIMS_BC20_IP;
 if(internal(host)&&internal(peer)&&e.LIMS_BC20_ENABLE==='1')bind('Mindray BC-20s',receiver(db,host,peer),host,Number(e.LIMS_BC20_PORT||5100));
 if(internal(host)&&e.LIMS_LAN_ENABLE==='1'){
  const clients=(e.LIMS_LAN_CLIENTS||'').split(',').filter(internal);
  const permitted=()=>!db.prepare('select password_hash from staff_users where is_active=1').all().some(u=>verify('admin123',u.password_hash));
  if(!permitted())state['LAN']='Blocked · replace default passwords first';
  else if(clients.length)try{
   const server=https.createServer({key:fs.readFileSync(e.LIMS_TLS_KEY),cert:fs.readFileSync(e.LIMS_TLS_CERT),minVersion:'TLSv1.2'},(req,res)=>{
    if(!clients.includes(req.socket.remoteAddress)||req.headers.host!==host+':43129'||!permitted()){res.writeHead(403);res.end();return}
    app(req,res);
   });
   bind('LAN',server,host,43129);
  }catch{state['LAN']='Check TLS certificate and key'}
 }
 const cloud=!!(e.LIMS_WA_ENABLE==='1'&&e.LIMS_WA_TOKEN&&/^\d+$/.test(e.LIMS_WA_NUMBER)&&/^v\d+\.\d+$/.test(e.LIMS_WA_VERSION)&&e.LIMS_WA_TEMPLATE);
 if(!db.prepare('pragma table_info(lab_queue)').all().some(c=>c.name==='automatic'))db.exec("alter table lab_queue add column automatic integer default 0;alter table lab_queue add column provider_id text");
 app.get('/api/local/connections',admin,(_,res)=>res.json([
 {title:'Mindray BC-20s',state:state['Mindray BC-20s']||'Offline · receive-only inbox requires PC and analyzer IP settings'},
 {title:'LAN',state:state.LAN||'This PC only · configure HTTPS, allowed PCs and unique passwords'},
 {title:'WhatsApp',state:cloud?'Template worker enabled · provider acceptance tracked':'Manual · business account and approved template required',cloud},
 {title:'Test approvals',state:db.prepare('select count(distinct test_id) n from lab_review').get().n+' tests with review records. Changes require reapproval.'}
 ]));
 app.get('/api/local/instrument',admin,(_,res)=>res.json(db.prepare('select id,sample_id,received_at from analyzer_inbox order by id desc limit 100').all()));
 app.post('/api/local/instrument',admin,(req,res)=>{
  const raw=req.body.simulate?buildSampleMindrayHl7('EXAMPLE'):req.body.id?db.prepare('select raw_hl7 from analyzer_inbox where id=?').get(req.body.id)?.raw_hl7:req.body.raw;
  if(!raw||typeof raw!=='string'||raw.length>2000000)return res.status(400).json({error:'Choose a valid HL7 file.'});
  const p=parseHl7Message(raw);
  if(!p.obxList.length)return res.status(400).json({error:'No observations in file.'});
  res.json({sample:p.sampleId,items:p.obxList.map(o=>({label:o.label,code:o.code,raw:o.rawValue,unit:o.unit,flag:o.flag}))});
 });
 app.post('/api/local/automatic',admin,(req,res)=>{
  const r=db.prepare('select phone from registrations where id=?').get(req.body.visit),phone=mobile(r?.phone);
  if(!cloud||!phone||req.body.consent!==true||!Number.isFinite(Date.parse(req.body.due)))return res.status(400).json({error:'Check provider setup, consent, time and mobile.'});
  db.prepare("insert into lab_queue(visit,phone,body,due,status,staff,automatic) values(?,?,?,?,'Queued',?,1)").run(req.body.visit,phone,e.LIMS_WA_TEMPLATE,new Date(req.body.due).toISOString(),req.staffSession.username);
  res.json({ok:true});
 });
 if(cloud){
  db.exec("update lab_queue set status='Check provider' where status='Submitting'");
  setInterval(()=>sendNext(db,e).catch(()=>{}),15000).unref();
 }
}
export async function sendNext(db,e,post=fetch){
 const r=db.prepare("select q.*,r.phone current_phone from lab_queue q join registrations r on q.visit=r.id where automatic=1 and status='Queued' and q.due<=? order by q.due limit 1").get(new Date().toISOString());
 if(!r||!db.prepare("update lab_queue set status='Submitting' where id=? and status='Queued'").run(r.id).changes)return;
 let status='Review required',id='';
 if(r.body===e.LIMS_WA_TEMPLATE&&mobile(r.current_phone)===r.phone){
  try{
   const result=await post('https://graph.facebook.com/'+e.LIMS_WA_VERSION+'/'+e.LIMS_WA_NUMBER+'/messages',{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+e.LIMS_WA_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',to:r.phone,type:'template',template:{name:r.body,language:{code:e.LIMS_WA_LANG||'en_US'}}})});
   id=(await result.json()).messages?.[0]?.id||'';
   status=result.ok&&id?'Provider accepted':'Check provider';
  }catch{status='Check provider'}
 }
 db.prepare("update lab_queue set status=?,provider_id=?,updated=datetime('now','+05:30') where id=?").run(status,id,r.id);
}