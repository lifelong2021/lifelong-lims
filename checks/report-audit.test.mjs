import test from 'node:test';
import assert from 'node:assert/strict';
import {audit,numericVisits,summary} from '../src/utils/reportAudit.js';
test('Comparisons use verified numeric rows only, leaving inequalities unchanged',()=>{
 const r={Day:'2026-12-01',Lab:'1',Parameter:'Example',Result:'0',Status:'VERIFIED'};
 assert.deepEqual(numericVisits([r,{...r,Result:'<12'},{...r,Result:''},{...r,Status:'PENDING'}]),[r]);
});
test('Aggregate only explicit categories, separate specimen and month',()=>{
 const r={Test:'Antibiogram',Day:'2026-10-01',Sample:'A',Parameter:'Field',Result:'S',Status:'VERIFIED'};
 const rows=[r,{...r,Result:'I'},{...r,Result:'R',Day:'2026-11-01'},{...r,Result:'n/a'},{...r,Status:'PENDING'},{...r,Sample:'B'}];
 assert.equal(summary(rows).length,2);assert.equal(summary(rows,true).length,3);
 assert.equal(summary(rows)[0].N,3);assert.equal(summary(rows)[0]['S %'],'33.3');
});
test('Review missing, conflicting and reversed ranges without altering them',()=>{
 const p={input_type:'number',name:'Field',unit:'X',test_id:1};
 const list=audit([p,{...p,test_id:2,male_min:4,male_max:2},{...p,test_id:3,normal_text:'Example'}]);
 assert.match(list[0].Review,/No interval/);assert.match(list[1].Review,/reversed/);assert.match(list[2].Review,/Compare/);
});