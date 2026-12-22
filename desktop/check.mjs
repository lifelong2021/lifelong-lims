import {spawn} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

import {createInterface} from 'node:readline';
const tmp=mkdtempSync(join(tmpdir(),'ll-fixture-'));
const proc=spawn(process.execPath,['server/index.js'],{cwd:process.argv[2]||process.cwd(),env:{...process.env,LIMS_DATA_DIR:tmp,LIMS_BACKUP_DIR:tmp,LIMS_SMOKE:'0',LIMS_PRACTICE:'1',LIMS_OPEN:'0',PORT:'0'},stdio:['ignore','pipe','inherit']});
let base,pass,user;
const timer=setTimeout(()=>proc.kill(),30000);
try{
 for await(const line of createInterface({input:proc.stdout})){
  if(line.startsWith('Practice only. Login:')){pass=line.split(' ').at(-1);user=line.split(' ')[3]}
  if(line.startsWith('Practice workspace:')){base=line.split(' ').at(-1);break}
 }
 assert.ok(base&&pass);
 if(process.env.DESK_BROWSER==='1'){
  const {createRequire}=await import('node:module');
  const {chromium}=createRequire(import.meta.url)('playwright-core');
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
   const page=await browser.newPage();page.setDefaultTimeout(12000);
   const id=s=>page.getByTestId(s);
   await page.goto(base);
   await id('signin-username-input').fill(user);
   await id('signin-password-input').fill(pass);
   await id('signin-submit-btn').click();
   await id('dashboard-search-input').waitFor();
   await page.reload();
   await id('dashboard-search-input').waitFor();
   console.log('Authenticated desktop dashboard and reload passed');
  }finally{await browser.close()}
 }
 const request=(path,cookie='',body)=>fetch(base+'/api/'+path,{method:body?'POST':'GET',headers:{cookie,'x-lims-user-id':'1','Content-Type':'application/json'},body:body&&JSON.stringify(body)});
 assert.equal((await request('registrations')).status,401);
 const response=await request('auth/login','',{username:user,password:pass});
 assert.equal(response.status,200);
 const cookie=response.headers.get('set-cookie').split(';')[0];
 assert.equal((await request('registrations',cookie)).status,200);
 assert.equal((await request('auth/me',cookie).then(r=>r.json())).user.username,user);
 const file=(await request('desk/backups',cookie,{}).then(r=>r.json())).file;
 assert.ok(file);
 assert.equal((await request('desk/recovery-test',cookie,{file})).status,200);
 assert.equal((await request('auth/logout',cookie,{})).status,200);
 assert.equal((await request('registrations',cookie)).status,401);
 console.log('Isolated sign-in, access and sign-out passed');
}finally{clearTimeout(timer);proc.kill()}