let faces = [];
export async function enableReportFaces() {
  if (!window.queryLocalFonts) throw new Error('Use Chrome or Edge on localhost for installed fonts.');
  const names = ['Calibri','Calibri-Bold','ArialMT','Arial-BoldMT','Cambria','Cambria-Bold'];
  const available = await window.queryLocalFonts({postscriptNames:names});
  const prepared = [];
  for (const item of available) {
    if (!names.includes(item.postscriptName)) continue;
    const bytes = new Uint8Array(await (await item.blob()).arrayBuffer());
    if (bytes[0] !== 0 || bytes[1] !== 1) continue;
    let raw = '';
    for (let i=0; i<bytes.length; i+=8192) raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
    prepared.push({ family:item.family, style:item.postscriptName.includes('Bold')?'bold':'normal',
      file:item.postscriptName+'.ttf', data:btoa(raw) });
  }
  if (!prepared.length) throw new Error('No compatible installed report fonts found. Using fallback fonts.');
  faces = prepared;
  return [...new Set(faces.map(f=>f.family))].join(', ');
}
export function reportFaces(doc) {
  const fonts={heading:'helvetica',body:'helvetica',parameter:'helvetica',columns:'helvetica'};
  for (const f of faces) {
    try {
      doc.addFileToVFS(f.file,f.data);
      doc.addFont(f.file,f.family,f.style);
      const actual=doc.getFont(f.family,f.style);
      if (!actual.metadata?.Unicode || actual.fontName!==f.family) continue;
      if (f.family==='Calibri') fonts[f.style==='bold'?'heading':'body']=f.family;
      if (f.family==='Arial' && f.style==='bold') fonts.columns=f.family;
      if (f.family==='Cambria' && f.style==='bold') fonts.parameter=f.family;
    } catch { /* retain bundled fallback */ }
  }
  return fonts;
}
