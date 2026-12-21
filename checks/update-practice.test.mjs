import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {copyPractice} from './update-practice.mjs';

test('Update copies committed WAL data and refuses an existing destination',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'lifelong-update-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const src=join(dir,'before.sqlite'),dest=join(dir,'after.sqlite');
  const original=new DatabaseSync(src);
  try {
    original.exec('PRAGMA journal_mode=WAL; CREATE TABLE registrations(id); CREATE TABLE lab_settings(id); CREATE TABLE test_parameters(id); CREATE TABLE report_results(id); INSERT INTO registrations VALUES (73)');
    await copyPractice(src,dest);
    await assert.rejects(copyPractice(src,dest),/already contains/);
    const next=new DatabaseSync(dest);
    try {
      assert.equal(next.prepare('SELECT id FROM registrations').get().id,73);
      next.exec('UPDATE registrations SET id=88');
      assert.equal(original.prepare('SELECT id FROM registrations').get().id,73);
    } finally {next.close();}
  } finally {original.close();}
});
