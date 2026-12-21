import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveReports } from '../src/utils/archiveReports.js';

const visit = { id: 1, lab_no: 'A/7', report_status: 'VERIFIED', tests: [{result_status:'VERIFIED'}] };
const prepare = async () => {};
const pdf = (_, settings, style) => new TextEncoder().encode('%PDF-' + style).buffer;

test('two distinct PDFs per verification and unique names on repeat', async () => {
  const files = new Map();
  const root = { getDirectoryHandle: async () => ({
    getFileHandle: async name => ({
      createWritable: async () => ({ write: async b => files.set(name, b), close: async () => {} }),
      getFile: async () => ({size: files.get(name).byteLength})
    })
  }) };
  for (let i=0; i<2; i++) await archiveReports(root, visit, {}, pdf, prepare);
  assert.equal(files.size, 4);
  for (const [name, data] of files) {
    assert.match(name, /^Lab_A_7_/);
    assert.ok(name.endsWith(new TextDecoder().decode(data).slice(5) + '.pdf'));
  }
});

test('pending visits and invalid PDFs are rejected before writing', async () => {
  await assert.rejects(archiveReports({}, {...visit, report_status:'PARTIAL'}, {}, pdf, prepare), /verified visit/);
  await assert.rejects(archiveReports({}, visit, {}, () => new ArrayBuffer(0), prepare), /both PDFs/);
});
