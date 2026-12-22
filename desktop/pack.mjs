import fs from 'node:fs';
import path from 'node:path';

const stage=process.argv[2];
fs.mkdirSync(stage);
const file=(p,s)=>{const f=path.join(stage,p);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,s)};
file('package.json','{"type":"module"}');
file('src/utils/mobile.js',fs.readFileSync('src/utils/mobile.js'));
file('src/utils/age.js',fs.readFileSync('src/utils/age.js'));
fs.cpSync('dist',path.join(stage,'dist'),{recursive:true});
for(const p of fs.readdirSync('server')){
 if(!/\.(js|ps1|py)$/.test(p)||p==='whatsapp_service.js')continue;
 let code=fs.readFileSync('server/'+p,'utf8');
 file('server/'+p,code);
}
file('server/whatsapp_service.js',`export const getWhatsAppState=()=>({connected:false,status:'OFFLINE'}),hasSavedWhatsAppAuth=()=>false;
const disabled=()=>{throw Error('Disabled in practice mode')};
export const connectWhatsApp=disabled,logoutWhatsApp=disabled,sendDirectWhatsAppPdf=disabled,savePdfExportFile=disabled,copyFileToWindowsClipboard=disabled;`);
const seen=new Set();
function include(name,parent=''){
 let p=parent;
 while(!fs.existsSync(path.join(p,'node_modules',name,'package.json'))){
  if(!p)throw Error('Missing '+name);
  p=path.dirname(p);if(p==='.')p='';
 }
 const dir=path.join(p,'node_modules',name);
 if(seen.has(dir))return;
 seen.add(dir);
 fs.cpSync(dir,path.join(stage,dir),{recursive:true,filter:f=>path.basename(f)!=='node_modules'});
 const meta=JSON.parse(fs.readFileSync(path.join(dir,'package.json')));
 for(const dep of Object.keys(meta.dependencies||{}))include(dep,dir);
}
include('express');include('cors');
file('snapshot.mjs',`import {DatabaseSync,backup} from 'node:sqlite';
import fs from 'node:fs';
const source='../..'+'/server/practice.sqlite';
if(fs.existsSync(source)){
 const db=new DatabaseSync(source,{readOnly:true});
 const dest='../../local-backups/practice-pre-install-'+Date.now()+'.sqlite';
 await backup(db,dest);
 const copy=new DatabaseSync(dest,{readOnly:true});
 if(copy.prepare('pragma integrity_check').get().integrity_check!=='ok')throw Error('Failed integrity check');
 for(const table of ['registrations','report_results','test_parameters'])copy.prepare('select 1 from '+table+' limit 1').get();
}`);
