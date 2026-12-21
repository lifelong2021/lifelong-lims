// A directory handle remains local to this tab. Never send it to the API.
export async function archiveReports(root, visit, settings, pdf, prepare) {
  if (!root || !visit?.id || !visit.lab_no || !['VERIFIED', 'APPROVED'].includes(visit.report_status)) {
    throw new Error('A verified visit and a local folder are required.');
  }
  if (!visit.tests?.length || visit.tests.some(t => !['VERIFIED', 'APPROVED'].includes(t.result_status))) {
    throw new Error('Some investigations are still pending.');
  }
  const snapshot = structuredClone(visit);
  await prepare(snapshot);
  const formats = ['plain', 'letterhead'];
  const bytes = formats.map(style => pdf(snapshot, { ...settings, include_conditions_page: 1 }, style, 'arraybuffer'));
  if (bytes.some(b => !(b instanceof ArrayBuffer) || new TextDecoder().decode(b.slice(0,5)) !== '%PDF-')) {
    throw new Error('Unable to build both PDFs.');
  }
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' });
  const dir = await root.getDirectoryHandle(today, { create: true });
  const id = String(visit.lab_no).replace(/[^a-z0-9_-]/gi,'_');
  const prefix = 'Lab_' + id + '_' + crypto.randomUUID();
  for (const [i, style] of formats.entries()) {
    const file = await dir.getFileHandle(prefix + '_' + style + '.pdf', { create: true });
    const stream = await file.createWritable();
    try {
      await stream.write(bytes[i]);
      await stream.close();
    } catch (err) {
      await stream.abort().catch(() => {});
      throw err;
    }
    if ((await file.getFile()).size !== bytes[i].byteLength) throw new Error('Incomplete ' + style + ' PDF.');
  }
  return today;
}
