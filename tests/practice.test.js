import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';

test('isolated practice registration, billing and result entry', async t => {
  Object.assign(process.env, { LIMS_PRACTICE: '1', LIMS_SMOKE: '1', LIMS_OPEN:'0', PORT:'0' });
  const {server} = await import('../server/index.js');
  t.after(() => server.close());
  if (!server.listening) await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const get = async path => (await fetch(base + path)).json();
  const settings = await get('/settings');
  assert.equal(settings.practice, true);
  assert.equal(settings.signatory_signature_data, '');
  for (const endpoint of ['/analyzer/settings', '/whatsapp/connect']) {
    const response = await fetch(base + endpoint, {method:endpoint.includes('analyzer')?'PUT':'POST'});
    assert.equal(response.status, 403);
  }
  const tests = await get('/tests');
  const selected = ['CBC','FBS','URINE'].map(code => tests.find(row => row.code === code));
  assert.ok(selected.every(Boolean));
  const response = await fetch(base + '/registrations', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({lab_no:'PRACTICE-001', patient_name:'Training Example',age:34,gender:'Female',
      fasting:'Yes', priority:'STAT', phlebotomist:'Trainer', payment_mode:'Cash', paid_amount:50,
      tests:selected.map(r => ({test_id:r.id, price:100}))})
  });
  const visit = await response.json();
  assert.ok(response.ok, visit.error);
  assert.equal(visit.due_amount, 250);
  const saved = await get('/registrations/' + visit.id);
  assert.equal(saved.priority, 'STAT');
  assert.equal(saved.fasting, 'Yes');
  assert.equal(saved.phlebotomist, 'Trainer');
  assert.ok(saved.tests.length >= 3);
  assert.ok(saved.tests.flatMap(r => r.results).some(r => /urine acetone/i.test(r.parameter_name || r.name)));
});
