import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync,backup} from 'node:sqlite';
import net from 'node:net';
import {once} from 'node:events';
const pending='lab-pending.json',active='lab-current.txt';
const read=name=>fs.readFileSync(name,'utf8').trim();
function fingerprint(version){
 if(!/^lab-[a-f0-9-]{36}$/.test(version))throw Error('Unexpected version name.');
 const dir=path.join('versions',version);
 if(fs.lstatSync(dir).isSymbolicLink())throw Error('Invalid release directory');
 const hash=createHash('sha256');
 function walk(p){
  for(const name of fs.readdirSync(p).sort()){
   const child=path.join(p,name),stat=fs.lstatSync(child);
   if(stat.isSymbolicLink())throw Error('Unexpected link');
   if(stat.isDirectory())walk(child);
   else hash.update(path.relative(dir,child)).update('\0').update(createHash('sha256').update(fs.readFileSync(child)).digest());
  }
 }
 for(const p of ['server/index.js','dist/index.html','package.json'])fs.accessSync(path.join(dir,p));
 walk(dir);return hash.digest('hex');
}
function atomic(name,value){
 const tmp=name+'.new-'+process.pid;fs.writeFileSync(tmp,value,{flag:'wx'});fs.renameSync(tmp,name);
}
if(process.argv[2]==='stage'){
 const version=process.argv[3];
 atomic(pending,JSON.stringify({version,from:read(active),hash:fingerprint(version)}));
 console.log('Queued for next launch',version);
}else if(fs.existsSync(pending)){
 const plan=JSON.parse(read(pending));
 if(plan.from!==read(active)||plan.hash!==fingerprint(plan.version))throw Error('Update mismatch.');
 const lock=net.createServer(s=>s.destroy());lock.listen(43128,'127.0.0.1');await once(lock,'listening');
 try{
  const source='lab-data/laboratory.sqlite';
  const dest='lab-backups/laboratory-pre-update-'+Date.now()+'.sqlite';
  const db=new DatabaseSync(source,{readOnly:true});
  try{await backup(db,dest)}finally{db.close()}
  const copy=new DatabaseSync(dest,{readOnly:true});
  try{
   if(copy.prepare('pragma integrity_check').get().integrity_check!=='ok'||copy.prepare('pragma foreign_key_check').all().length)throw Error('Backup invalid');
   copy.prepare('select id from registrations limit 1').get();
  }finally{copy.close()}
  atomic('lab-previous.txt',plan.from);
  atomic(active,plan.version);
  fs.unlinkSync(pending);
  console.log('Installed',plan.version,dest);
 }finally{lock.close()}
}