import {spawn} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

import {createInterface} from 'node:readline';
const tmp=mkdtempSync(join(tmpdir(),'ll-fixture-'));
const proc=spawn(process.execPath,['server/index.js'],{cwd:process.argv[2]||process.cwd(),env:{...process.env,LIMS_LOCAL_LAB:'1',LIMS_MASTER_SOURCE:join(process.cwd(),'server','practice.sqlite'),LIMS_DATA_DIR:tmp,LIMS_BACKUP_DIR:tmp,LIMS_SMOKE:'0',LIMS_PRACTICE:'0',LIMS_OPEN:'0',PORT:'0'},stdio:['ignore','pipe','inherit']});
let base,pass,user;
const timer=setTimeout(()=>proc.kill(),60000);
try{
 for await(const line of createInterface({input:proc.stdout})){
  if(line.startsWith('Local lab. Login:')){pass=line.split(' ').at(-1);user=line.split(' ')[3]}
  if(line.startsWith('Local lab workspace:')){base=line.split(' ').at(-1);break}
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
   await page.getByText('Lab setup',{exact:true}).click();
   await page.getByLabel('Review test').locator('option').nth(1).waitFor({state:'attached'});
   await page.getByLabel('Review test').selectOption({index:1});
   await page.getByText('Awaiting laboratory review').waitFor();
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
 assert.deepEqual(await request('registrations',cookie).then(r=>r.json()),[]);
 const tests=await request('tests',cookie).then(r=>r.json());
 assert.ok(tests.length);
 const target=tests.find(t=>t.parameters.length);
 assert.equal((await request('local/rates',cookie,{company:'Sample',test_id:target.id,price:'150'})).status,200);
 assert.ok((await request('local/review/'+target.id,cookie).then(r=>r.json())).rows.length);
 const visitResponse=await request('registrations',cookie,{lab_no:'LOCAL-TEST-1',patient_name:'Test Example',phone:'9000000000',gender:'Female',age:33,payment_mode:'Cash',paid_amount:150,cash_paid:150,tests:[{test_id:target.id,price:150}]});
 assert.ok(visitResponse.ok);
 const visit=await visitResponse.json();
 const ledger='local/ledger/'+visit.id;
 assert.equal((await request(ledger,cookie,{kind:'Credit',amount:'50',note:'Example'})).status,200);
 assert.equal((await request(ledger,cookie,{kind:'Refund',amount:'110',note:'Above receipt'})).status,400);
 assert.equal((await request(ledger,cookie,{kind:'Redeemed',amount:'20',note:'Example'})).status,200);
 assert.equal((await request(ledger,cookie).then(r=>r.json())).credit,30);
 const queue={visit:visit.id,body:'Test',due:new Date().toISOString()};
 assert.equal((await request('local/queue',cookie,queue)).status,400);
 assert.equal((await request('local/queue',cookie,{...queue,consent:true})).status,200);
 assert.equal((await request('local/queue',cookie).then(r=>r.json()))[0].status,'Queued');
 const refused=await fetch(base+'/api/registrations/'+visit.id+'/reports',{method:'PUT',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify({tests:[],verify_all:true})});
 assert.equal(refused.status,409);
 console.log('Credit, refund ceiling, messaging consent and sign-off guard passed');
 const {jsPDF}=await import('jspdf');
 const doc=new jsPDF();doc.text('Fixture',20,20);
 const protectedPdf=await request('local/protect',cookie,{pdf:Buffer.from(doc.output('arraybuffer')).toString('base64'),password:'Isolated PDF test'});
 assert.equal(protectedPdf.status,200);
 assert.ok(Buffer.from(await protectedPdf.arrayBuffer()).includes('/Encrypt'));
 const file=(await request('desk/backups',cookie,{}).then(r=>r.json())).file;
 assert.ok(file);
 assert.equal((await request('desk/recovery-test',cookie,{file})).status,200);
 assert.equal((await request('auth/logout',cookie,{})).status,200);
 assert.equal((await request('registrations',cookie)).status,401);
 console.log('Isolated sign-in, access and sign-out passed');
}finally{clearTimeout(timer);proc.kill()}