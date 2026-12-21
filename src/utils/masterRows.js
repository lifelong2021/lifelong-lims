// Reconstruct rows from PDF text coordinates, tolerating small baseline differences.
export function rowsFromItems(items) {
  const lines = [];
  for (const item of items.filter(t => t.str?.trim()).sort((a,b)=>b.transform[5]-a.transform[5])) {
    const y = item.transform[5];
    let line = lines.at(-1);
    if (!line || Math.abs(line.y-y)>2) {
      line = { y, words: [] };
      lines.push(line);
    }
    line.words.push({x:item.transform[4], str:item.str.trim()});
  }
  return lines.map(l => l.words.sort((a,b)=>a.x-b.x));
}
const clean = s => s.trim().replace(/\s+/g,' ');
export function readMasters(pages, kind) {
  const records = [];
  let dept = 'Unclassified';
  for (const page of pages) {
    let sampleX;
    for (const words of page) {
      const line = clean(words.map(w=>w.str).join(' '));
      if (kind === 'doctors') {
        if (!/^Dr\.\s/i.test(line)) continue;
        for (const name of line.split(/(?=Dr\.\s)/).filter(Boolean)) records.push({name:clean(name)});
        continue;
      }
      if (/SAMPLE TYPE/i.test(line) && /RATE/i.test(line)) {
        sampleX = words.find(w=>/^sample/i.test(w.str))?.x;
        continue;
      }
      if (/^[A-Z][A-Z -]+$/.test(line) && !line.includes('LIFELONG') && !line.includes('PRICE')) dept=line;
      const match=line.match(/^(\d+)\s+(.+?)\s+(\d+(?:\.\d{1,2})?)$/);
      if (!match) continue;
      const before = sampleX == null ? '' : clean(words.filter(w=>w.x<sampleX-3).map(w=>w.str).join(' ')).replace(/^\d+\s*/, '');
      const name = before && match[2].startsWith(before) ? before : match[2];
      records.push({serial:Number(match[1]), name, sample:match[2].slice(name.length).trim(), price:Number(match[3]), department:dept});
    }
  }
  if (!records.length) throw new Error('No readable entries. Select the matching text-based PDF.');
  if (kind === 'tests' && records.some((r,i)=>r.serial!==i+1)) throw new Error('Missing or repeated serial. Review the PDF before importing.');
  return records;
}
