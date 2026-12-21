import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

Object.assign(process.env,{LIMS_PRACTICE:'1',LIMS_SMOKE:'1',LIMS_OPEN:'0',PORT:'0'});
const {server} = await import('../server/index.js');
const {db,hashSecret} = await import('../server/db.js');
if (!server.listening) await once(server,'listening');
const password = randomUUID();
const user=db.prepare("SELECT * FROM staff_users WHERE role='ADMIN' LIMIT 1").get();
db.prepare('UPDATE staff_users SET password_hash=? WHERE id=?').run(hashSecret(password),user.id);
let browser;
try {
  browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1600,height:960}});
  const errors=[];
  page.on('pageerror',err=>{errors.push(err.message); console.error(err.message);});
  const id=s=>page.getByTestId(s);
  page.setDefaultTimeout(12000);
  await page.goto('http://127.0.0.1:'+server.address().port);
  await id('signin-username-input').fill(user.username);
  await id('signin-password-input').fill(password);
  await id('signin-submit-btn').click();
  await id('dashboard-search-input').waitFor();
  console.log('Dashboard ready');
  await page.keyboard.press('F1');
  await id('reg-patient-name-input').fill('TRAINING VISIT');
  await id('reg-age-input').fill('34');
  await id('reg-lab-no-input').fill('84597');
  await id('reg-priority').selectOption('STAT');
  for(const code of ['CBC','FBS']){
    await id('reg-test-search-input').fill(code);
    await id('reg-test-search-input').press('Enter');
  }
  const posted=page.waitForResponse(r=>r.url().endsWith('/api/registrations')&&r.request().method()==='POST');
  await id('reg-save-bill-btn').click();
  const resp=await posted;
  assert.ok(resp.ok());
  const visit=await resp.json();
  assert.equal(visit.priority,'STAT');
  assert.equal(visit.tests.length,2);
  console.log('Registration saved');
  await id('dashboard-search-input').waitFor();
  await page.keyboard.press('F2');
  const search=page.getByPlaceholder('Lab ID / name / barcode ↵');
  await search.fill(visit.lab_no);
  await search.press('Enter');
  await id('cbc-parasite-combo').waitFor();
  console.log('CBC entry ready');
  await page.keyboard.press('F6');
  await id('barcode-pick-slot-btn').click();
  await page.getByText('Pick individual labels',{exact:true}).click();
  for(const n of [1,7,24]) await id('barcode-slot-'+n).click();
  await page.getByText(/3 selected · overrides/).waitFor();
  console.log('Scattered labels selected');
  const download = async () => {
    const pending = page.waitForEvent('download');
    await page.getByRole('button',{name:'Download PDF',exact:true}).click();
    const file = await pending;
    const bytes = await readFile(await file.path());
    assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
    return (bytes.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length;
  };
  assert.equal(await download(),1);
  await page.getByRole('button',{name:'Report (Plain)',exact:true}).click();
  const plain = await download();
  await page.getByRole('button',{name:'Report (Letterhead)',exact:true}).click();
  const branded = await download();
  assert.ok(plain>0 && branded===plain+1, 'Expected one final letterhead attachment. Plain '+plain+' branded '+branded);
  console.log('Barcode PDF, plain PDF and letterhead appendix checked');
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  server.close();
}
