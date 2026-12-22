import {test} from 'node:test';
import assert from 'node:assert/strict';
import {words,calculate,money} from '../src/utils/payroll.js';
test('Payslip amounts use integer paise and Indian grouping',()=>{
 const p=calculate({basic:'123456.70',allowance:'45.3',tax:'1.50',pf:'1000'});
 assert.equal(p.net,12250050);
 assert.equal(money(p.net),'₹1,22,500.50');
 assert.equal(words(p.net),'Indian Rupee One Lakh Twenty Two Thousand Five Hundred and Fifty Paise Only');
 assert.equal(words(0),'Indian Rupee Zero Only');
 assert.ok(calculate({basic:'50',tax:'51'}).error);
 assert.ok(calculate({basic:'12.999'}).error);
});