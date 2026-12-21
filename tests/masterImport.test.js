import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {importMasters} from '../server/practiceMasters.js';
import {readMasters} from '../src/utils/masterRows.js';

test('practice imports are idempotent and roll back invalid rows', () => {
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE doctors(name TEXT); CREATE TABLE tests(code TEXT UNIQUE,name TEXT,sample_type TEXT,department TEXT,price REAL,notes TEXT)');
  const doctors=Array.from({length:78},(_,i)=>({name:'Demo '+i}));
  const tests=Array.from({length:429},(_,i)=>({serial:i+1,name:'Test '+i,sample:'',department:'Other',price:20}));
  assert.equal(importMasters(db,'doctors',doctors).added,78);
  assert.equal(importMasters(db,'doctors',doctors).skipped,78);
  tests[428].price=-10;
  assert.throws(()=>importMasters(db,'tests',tests));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM tests').get().n,0);
  tests[428].price=10;
  assert.equal(importMasters(db,'tests',tests).added,429);
  assert.equal(importMasters(db,'tests',tests).skipped,429);
  db.close();
});
test('two referral columns and separated samples',()=>{
  const lines=[[{x:10,str:'Dr. First'},{x:200,str:'Dr. Second'}]];
  assert.equal(readMasters([lines],'doctors').length,2);
  const header=[{x:100,str:'SAMPLE TYPE'},{x:220,str:'RATES'}];
  const row=[{x:1,str:'1 Demo'},{x:100,str:'Serum'},{x:220,str:'22.00'}];
  assert.equal(readMasters([[header,row]],'tests')[0].sample,'Serum');
});