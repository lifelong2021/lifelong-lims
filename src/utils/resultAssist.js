function number(raw) {
  const s = String(raw ?? '').trim();
  return /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s) && Number.isFinite(Number(s.replaceAll(',','')))
    ? Number(s.replaceAll(',','')) : null;
}
const norm = r => r.parameter_name.trim().toLowerCase().replace(/^s\.\s*/, '').replace(/^serum\s+/, '');
const mg = r => String(r.unit || '').toLowerCase().replace(/\s/g,'') === 'mg/dl';

export function lipidEstimate(rows, edited) {
  const tc = /^(?:total )?cholesterol(?: \(total\))?$/;
  const tg = /^triglycerides?$/;
  const key = norm(rows[edited]);
  if (!tc.test(key) && !tg.test(key)) return;
  const section = rows[edited].section_name || '';
  const relevant = rows.filter(r => (r.section_name || '') === section);
  const match = re => relevant.filter(r => re.test(norm(r)));
  const output = match(/^total lipids?$/);
  if (output.length !== 1 || !mg(output[0]) || /direct|measured/i.test(output[0].method || '')) return;
  function source(re) {
    const found = match(re);
    return found.length === 1 && mg(found[0]) ? number(found[0].result_value) : null;
  }
  const cholesterol = source(tc), triglycerides = source(tg);
  // Phillips serum total lipid estimate, mg/dL. CDC NHANES DOXPOL_E_met, 8.8.3.
  const value = cholesterol > 0 && triglycerides > 0 ? (2.27 * cholesterol + triglycerides + 62.3).toFixed(2) : '';
  return {index: rows.indexOf(output[0]), value};
}

export function plateletSuggestion(row, sex, age, ageUnit) {
  if (!row || age === '' || age == null || !ageUnit || !row.unit) return '';
  const value = number(row.result_value);
  const prefix = ageUnit !== 'Years' || Number(age) < 12 ? 'child' : sex === 'Female' ? 'female' : sex === 'Male' ? 'male' : '';
  const min = number(row[prefix+'_min']), max = number(row[prefix+'_max']);
  if (!prefix || value == null || min == null || max == null || min >= max) return '';
  return value < min ? 'DIMINISHED' : value > max ? 'INCREASED' : 'ADEQUATE';
}
