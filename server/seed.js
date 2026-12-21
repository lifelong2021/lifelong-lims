import { db } from './db.js';
import { applyClinicalProfileTemplates } from './profiles.js';
import { applySorusReferenceUpdates } from './sorus_reference_updates.js';

function parseNumericOrRange(rawStr) {
  const s = String(rawStr ?? '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'nil' || s === 'absent' || s === 'negative') return { low: 0, high: 0 };
  if (s.includes('more than 100') || s.includes('> 100') || s.includes('>100')) return { low: 100, high: Infinity };
  if (s.includes('plenty') || s.includes('packed')) return { low: 50, high: Infinity };
  const ltMatch = s.match(/^<\s*=?\s*(\d+(?:\.\d+)?)/);
  if (ltMatch) return { low: 0, high: Number(ltMatch[1]) };
  const rangeMatch = s.match(/(\d+(?:\.\d+)?)\s*[-–to]+\s*(\d+(?:\.\d+)?)/);
  if (rangeMatch) return { low: Number(rangeMatch[1]), high: Number(rangeMatch[2]) };
  const singleMatch = s.match(/^(\d+(?:\.\d+)?)(?:\s|$|\/|%)/);
  if (singleMatch) {
    const n = Number(singleMatch[1]);
    return { low: n, high: n };
  }
  return null;
}

export function computeRefRangeText(param, gender, age, ageUnit = 'Years') {
  if ((param.section_name || '').toUpperCase() === 'SMEAR STUDY') {
    return '';
  }
  if (ageUnit === 'Days' && param.neonate_ranges) {
    try {
      const stages = typeof param.neonate_ranges === 'string' ? JSON.parse(param.neonate_ranges) : param.neonate_ranges;
      const d = Number(age);
      const match = (stages || []).find(st => Number(st.max_days) > 0 && d <= Number(st.max_days));
      if (match) {
        if (match.text) return match.text;
        if (match.min !== '' && match.max !== '' && match.min !== null && match.max !== null) {
          return `${match.min} - ${match.max}`;
        }
      }
    } catch {
      // ignore invalid JSON
    }
  }
  if (gender === 'Female' && param.female_range_text && param.female_range_text.trim()) {
    return param.female_range_text.trim();
  }
  if (gender !== 'Female' && param.male_range_text && param.male_range_text.trim()) {
    return param.male_range_text.trim();
  }
  const isChild = ageUnit !== 'Years' || Number(age) < 12;
  let min = null;
  let max = null;
  if (isChild && (param.child_min !== null || param.child_max !== null)) {
    min = param.child_min;
    max = param.child_max;
  } else if (gender === 'Female' && (param.female_min !== null || param.female_max !== null)) {
    min = param.female_min;
    max = param.female_max;
  } else if (param.male_min !== null || param.male_max !== null) {
    min = param.male_min;
    max = param.male_max;
  }
  if (min !== null && max !== null) return `${min} - ${max}`;
  if (min !== null) return `>= ${min}`;
  if (max !== null) return `<= ${max}`;
  return (param.normal_text || '').trim();
}

export function evaluateFlag(value, param, gender, age, ageUnit = 'Years') {
  if (value === undefined || value === null || String(value).trim() === '') return '';
  const pLowEarly = (param.name || '').toLowerCase().trim();
  const secUpEarly = String(param.section_name || '').toUpperCase().trim();
  const isMorphologyParam =
    pLowEarly.includes('morphology') ||
    (secUpEarly === 'SMEAR STUDY' && (pLowEarly === 'rbc' || pLowEarly.includes('wbc') || pLowEarly.includes('platelet') || pLowEarly === 'remarks' || pLowEarly === 'advice'));
  if (isMorphologyParam) {
    return '';
  }
  if (param.input_type === 'number') {
    let num = parseFloat(String(value).replace(/,/g, ''));
    if (Number.isNaN(num)) return '';
    const pLow = (param.name || '').toLowerCase().trim();
    const uLow = (param.unit || '').toLowerCase();
    const isWbc = (pLow.includes('wbc') || pLow.includes('w.b.c') || pLow === 'tlc') && !pLow.includes('diff');
    const isPlt = (pLow.includes('platelet count') || pLow.includes('platelet cnt') || pLow === 'platelet') && !pLow.includes('smear');
    if (isWbc && num > 0 && num < 500) {
      num = Math.round(num * 100);
    } else if (isPlt && !uLow.includes('lac') && !uLow.includes('lakh') && ((param.male_max || 0) === 0 || (param.male_max || 0) > 1000)) {
      if (num > 0 && num < 20) num = Math.round(num * 100000);
      else if (num >= 20 && num < 1000) num = Math.round(num * 1000);
    }
    const isChild = ageUnit !== 'Years' || Number(age) < 12;
    let min = null;
    let max = null;
    if (isChild && (param.child_min !== null || param.child_max !== null)) {
      min = param.child_min;
      max = param.child_max;
    } else if (gender === 'Female' && (param.female_min !== null || param.female_max !== null)) {
      min = param.female_min;
      max = param.female_max;
    } else {
      min = param.male_min;
      max = param.male_max;
    }
    if (min == null && max == null) return '';
    if (min !== null && num < min) return 'LOW';
    if (max !== null && num > max) return 'HIGH';
    return 'NORMAL';
  }
  const pLow = (param.name || '').toLowerCase();
  if (pLow.includes('blood group') || pLow.includes('rh typing') || pLow === 'bl.grp') {
    return 'NORMAL';
  }
  const valStr = String(value).trim();
  const valLower = valStr.toLowerCase();
  if (valLower === 'sample not received') return '';

  // Evaluate gender-specific numeric/range thresholds configured on non-number fields (e.g. Urine Epithelial / Pus / RBC)
  const valBounds = parseNumericOrRange(valStr);
  if (valBounds) {
    const isChild = ageUnit !== 'Years' || Number(age) < 12;
    let refBounds = null;
    if (isChild && (param.child_min !== null || param.child_max !== null)) {
      refBounds = { low: param.child_min ?? 0, high: param.child_max ?? Infinity };
    } else if (gender === 'Female' && param.female_range_text && param.female_range_text.trim()) {
      refBounds = parseNumericOrRange(param.female_range_text);
    } else if (gender !== 'Female' && param.male_range_text && param.male_range_text.trim()) {
      refBounds = parseNumericOrRange(param.male_range_text);
    } else if (gender === 'Female' && (param.female_min !== null || param.female_max !== null)) {
      refBounds = { low: param.female_min ?? 0, high: param.female_max ?? Infinity };
    } else if (param.male_min !== null || param.male_max !== null) {
      refBounds = { low: param.male_min ?? 0, high: param.male_max ?? Infinity };
    } else if (param.normal_text && param.normal_text.trim()) {
      refBounds = parseNumericOrRange(param.normal_text);
    }
    if (refBounds) {
      if (valBounds.high > refBounds.high) return 'HIGH';
      // For microscopy / HPF parameters, 0 or NIL below refLow is clinically normal
      const isMicro = pLow.includes('pus') || pLow.includes('r.b.c') || pLow.includes('epithelial') || (param.section_name || '').toUpperCase().includes('MICROSCOPIC');
      if (!isMicro && valBounds.high < refBounds.low) return 'LOW';
      return 'NORMAL';
    }
  }

  const normal = (param.normal_text || '').trim().toLowerCase();
  if (!normal) return '';
  if (normal.includes(valLower) || valLower === normal) return 'NORMAL';
  if (
    ['positive', 'reactive', 'present', 'detected', 'f. trace', 'trace', 's. turbid', 'turbid', 'cloudy', 'smoky', 'reddish', 'heavy', 'alkaline', 'high', 'diminished', 'reduced', 'increased', 'hypo', 'micro', 'macro', 'aniso', 'poikilo', 'tear', 'target', 'sphero', 'sickle', 'vivax', 'falciparum', 'rings', 'tropho', 'schizont', 'gameto', 'microfilariae are seen', 'megaloblastic', 'iron deficiency', 'dimorphic', 'leuko erythroblastic', 'nutritional anemia', '(occ)', 'scanty', 'mild', 'few', '3-4', '4-6', '6-8', '8-10', '10-12', '12-15', '15-20', '20-25', '25-30', 'plenty', 'more than 100', 'packed', '+'].some(k => valLower.includes(k)) &&
    !valLower.includes('not detected') &&
    !valLower.includes('non reactive') &&
    !valLower.includes('non-reactive') &&
    !valLower.includes('negative')
  ) {
    return 'ABNORMAL';
  }
  return 'NORMAL';
}

export function applyClinicalDropdownAndSmearRules() {
  // 1. Smear Study must never carry a reference range in saved report results, and morphology rows never carry HIGH/LOW/ABNORMAL flags
  db.prepare(`UPDATE report_results SET ref_range = '' WHERE upper(section_name) = 'SMEAR STUDY' AND ref_range != ''`).run();
  db.prepare(`
    UPDATE report_results
    SET flag = ''
    WHERE flag != '' AND (
      lower(parameter_name) LIKE '%morphology%'
      OR (upper(section_name) = 'SMEAR STUDY' AND upper(parameter_name) IN ('RBC', 'WBC', 'WBC MORPHOLOGY', 'PLATELET IN SMEAR', 'REMARKS', 'ADVICE'))
    )
  `).run();

  // Remove legacy medico-legal default footer note
  db.prepare(`UPDATE lab_settings SET report_footer_note = '' WHERE id = 1 AND lower(report_footer_note) LIKE '%not valid for medico-legal purpose%'`).run();

  // 2. Rapid tests -> dropdown with TEST IS NEGATIVE, TEST IS POSITIVE
  const rapidCodes = new Set([
    'TYPHIDOTIG', 'TYPHIDOT2', 'TYPHIDOT3', 'TYPHIDOTEL', 'SALMONELLA',
    'DENGUE', 'DENGUENS1', 'DENGUEELIS',
    'CHIKUNGUNI', 'HAVRAPIDIG', 'HEVRAPIDIG', 'HEVELISAIG',
    'LEPTOIGM', 'LEPTOIGMRA', 'MALARIAANT', 'MALARIALAN',
    'BRUCELLOSI', 'CRYPTOCOCC', 'COVID19RAP', 'UPT', 'URINEPREGN',
    'TROPONINEI', 'TROPONINET', 'MT', 'SLIDEWIDAL',
    'STOOLFOROC', 'STOOLHANGI', 'STOOLRMRED', 'STOOLFORCL'
  ]);

  // 3. Serology / Viral markers -> dropdown with NON REACTIVE, REACTIVE
  const serologyCodes = new Set([
    'HIVELISA', 'HIVRAPID', 'HIVSCREEN', 'HIVSCREE2',
    'HBSAG', 'HBSAGRAPID', 'HBSAGELISA', 'HBSANTIGEN',
    'HCVRAPID', 'HCVELISA', 'ANTIHCVELI', 'HCVANTIBOD',
    'VDRLTEST', 'CSFVDRL', 'TPHA'
  ]);

  const params = db.prepare(`
    SELECT p.id, p.input_type, p.options, p.normal_text, t.code
    FROM test_parameters p
    JOIN tests t ON p.test_id = t.id
  `).all();

  const updParam = db.prepare(`UPDATE test_parameters SET input_type = 'select', options = ?, normal_text = ? WHERE id = ?`);
  const updResRef = db.prepare(`UPDATE report_results SET ref_range = ? WHERE parameter_id = ? AND (ref_range = '' OR ref_range = '-')`);

  for (const p of params) {
    if (serologyCodes.has(p.code)) {
      if (p.input_type !== 'select' || p.options !== 'NON REACTIVE,REACTIVE' || p.normal_text !== 'NON REACTIVE') {
        updParam.run('NON REACTIVE,REACTIVE', 'NON REACTIVE', p.id);
      }
      updResRef.run('NON REACTIVE', p.id);
    } else if (rapidCodes.has(p.code)) {
      if (p.input_type !== 'select' || p.options !== 'TEST IS NEGATIVE,TEST IS POSITIVE' || p.normal_text !== 'TEST IS NEGATIVE') {
        updParam.run('TEST IS NEGATIVE,TEST IS POSITIVE', 'TEST IS NEGATIVE', p.id);
      }
      updResRef.run('TEST IS NEGATIVE', p.id);
    }
  }

  // 4. Sugar panels (FBS, PPBS/PP2BS, RBS, FBS+PPBS/PP2BS, GLUCOSE, URINESUGAR, URINESUG2)
  const urineGradeOpts = 'ABSENT,TRACE,+,++,+++,++++,SAMPLE NOT RECEIVED';
  const insParam = db.prepare(`
    INSERT INTO test_parameters (
      test_id, sort_order, name, unit, input_type, options,
      male_min, male_max, female_min, female_max, child_min, child_max,
      normal_text, method, section_name, print_if_blank
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updSugarParam = db.prepare(`
    UPDATE test_parameters
    SET sort_order = ?, name = ?, unit = ?, input_type = ?, options = ?,
        male_min = ?, male_max = ?, female_min = ?, female_max = ?, child_min = ?, child_max = ?,
        normal_text = ?, method = ?, section_name = ?, print_if_blank = ?
    WHERE id = ?
  `);

  const sugarConfigs = {
    FBS: [
      { name: 'Fasting Blood Glucose', unit: 'mg/dL', input_type: 'number', min: 70, max: 100, method: 'GOD-POD Enzymatic', print_if_blank: 1 },
      { name: 'Urine Sugar (Fasting)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', print_if_blank: 0 },
      { name: 'Urine Acetone (Fasting)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', print_if_blank: 0 }
    ],
    PPBS: [
      { name: 'Post Prandial Glucose (2 Hr)', unit: 'mg/dL', input_type: 'number', min: 70, max: 140, method: 'GOD-POD Enzymatic', print_if_blank: 1 },
      { name: 'Urine Sugar (PP2BS)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', print_if_blank: 0 },
      { name: 'Urine Acetone (PP2BS)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', print_if_blank: 0 }
    ],
    RBS: [
      { name: 'Random Blood Sugar (RBS)', unit: 'mg/dL', input_type: 'number', min: 70, max: 140, method: 'GOD-POD Enzymatic', print_if_blank: 1 },
      { name: 'Urine Sugar (RBS)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', print_if_blank: 0 },
      { name: 'Urine Acetone (RBS)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', print_if_blank: 0 }
    ],
    SIMULTENEO: [
      { name: 'Simultaneous Random Blood Sugar (RBS)', unit: 'mg/dL', input_type: 'number', min: 70, max: 140, method: 'GOD-POD Enzymatic', print_if_blank: 1 },
      { name: 'Urine Sugar (RBS)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', print_if_blank: 0 },
      { name: 'Urine Acetone (RBS)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', print_if_blank: 0 }
    ],
    FBSPPBS: [
      { name: 'Fasting Blood Glucose (FBS)', unit: 'mg/dL', input_type: 'number', min: 70, max: 100, method: 'GOD-POD Enzymatic', section_name: 'FASTING BLOOD SUGAR (FBS)', print_if_blank: 1 },
      { name: 'Urine Sugar (Fasting)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', section_name: 'FASTING BLOOD SUGAR (FBS)', print_if_blank: 0 },
      { name: 'Urine Acetone (Fasting)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', section_name: 'FASTING BLOOD SUGAR (FBS)', print_if_blank: 0 },
      { name: 'Post Prandial Glucose (PP2BS)', unit: 'mg/dL', input_type: 'number', min: 70, max: 140, method: 'GOD-POD Enzymatic', section_name: 'POST PRANDIAL BLOOD SUGAR (PP2BS)', print_if_blank: 1 },
      { name: 'Urine Sugar (PP2BS)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', section_name: 'POST PRANDIAL BLOOD SUGAR (PP2BS)', print_if_blank: 0 },
      { name: 'Urine Acetone (PP2BS)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', section_name: 'POST PRANDIAL BLOOD SUGAR (PP2BS)', print_if_blank: 0 }
    ],
    FBSPP2BS: [
      { name: 'Fasting Blood Glucose (FBS)', unit: 'mg/dL', input_type: 'number', min: 70, max: 100, method: 'GOD-POD Enzymatic', section_name: 'FASTING BLOOD SUGAR (FBS)', print_if_blank: 1 },
      { name: 'Urine Sugar (Fasting)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', section_name: 'FASTING BLOOD SUGAR (FBS)', print_if_blank: 0 },
      { name: 'Urine Acetone (Fasting)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', section_name: 'FASTING BLOOD SUGAR (FBS)', print_if_blank: 0 },
      { name: 'Post Prandial Glucose (PP2BS)', unit: 'mg/dL', input_type: 'number', min: 70, max: 140, method: 'GOD-POD Enzymatic', section_name: 'POST PRANDIAL BLOOD SUGAR (PP2BS)', print_if_blank: 1 },
      { name: 'Urine Sugar (PP2BS)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', section_name: 'POST PRANDIAL BLOOD SUGAR (PP2BS)', print_if_blank: 0 },
      { name: 'Urine Acetone (PP2BS)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', section_name: 'POST PRANDIAL BLOOD SUGAR (PP2BS)', print_if_blank: 0 }
    ],
    GLUCOSEFBS: [
      { name: 'Fasting Blood Glucose (FBS)', unit: 'mg/dL', input_type: 'number', min: 70, max: 100, method: 'GOD-POD Enzymatic', section_name: 'FASTING BLOOD SUGAR (FBS)', print_if_blank: 1 },
      { name: 'Urine Sugar (Fasting)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', section_name: 'FASTING BLOOD SUGAR (FBS)', print_if_blank: 0 },
      { name: 'Urine Acetone (Fasting)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', section_name: 'FASTING BLOOD SUGAR (FBS)', print_if_blank: 0 },
      { name: 'Post Prandial Glucose (PP2BS)', unit: 'mg/dL', input_type: 'number', min: 70, max: 140, method: 'GOD-POD Enzymatic', section_name: 'POST PRANDIAL BLOOD SUGAR (PP2BS)', print_if_blank: 1 },
      { name: 'Urine Sugar (PP2BS)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', section_name: 'POST PRANDIAL BLOOD SUGAR (PP2BS)', print_if_blank: 0 },
      { name: 'Urine Acetone (PP2BS)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', section_name: 'POST PRANDIAL BLOOD SUGAR (PP2BS)', print_if_blank: 0 },
      { name: 'Random Blood Sugar (RBS)', unit: 'mg/dL', input_type: 'number', min: 70, max: 140, method: 'GOD-POD Enzymatic', section_name: 'RANDOM BLOOD SUGAR (RBS)', print_if_blank: 1 },
      { name: 'Urine Sugar (RBS)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', section_name: 'RANDOM BLOOD SUGAR (RBS)', print_if_blank: 0 },
      { name: 'Urine Acetone (RBS)', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', section_name: 'RANDOM BLOOD SUGAR (RBS)', print_if_blank: 0 }
    ],
    URINESUGAR: [
      { name: 'Urine Sugar', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', print_if_blank: 1 }
    ],
    URINESUG2: [
      { name: 'Urine Sugar', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', print_if_blank: 1 },
      { name: 'Urine Acetone', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', print_if_blank: 1 }
    ],
    URINEACETO: [
      { name: 'Urine Acetone', input_type: 'select', options: urineGradeOpts, normal_text: 'ABSENT', print_if_blank: 1 }
    ]
  };

  for (const [code, specs] of Object.entries(sugarConfigs)) {
    const testRow = db.prepare('SELECT id FROM tests WHERE code = ?').get(code);
    if (!testRow) continue;
    const existingParams = db.prepare('SELECT * FROM test_parameters WHERE test_id = ? ORDER BY sort_order ASC, id ASC').all(testRow.id);
    if (existingParams.length === specs.length && specs.every((sp, i) => existingParams[i]?.name === sp.name && existingParams[i]?.options === (sp.options || ''))) {
      continue;
    }

    specs.forEach((sp, idx) => {
      const sort = idx + 1;
      const min = sp.min ?? null;
      const max = sp.max ?? null;
      const existingByName = existingParams.find(ep => ep.name === sp.name) || (idx === 0 ? existingParams[0] : null);
      if (existingByName) {
        updSugarParam.run(
          sort, sp.name, sp.unit || '', sp.input_type, sp.options || '',
          min, max, min, max, min, max,
          sp.normal_text || '', sp.method || '', sp.section_name || '', sp.print_if_blank ?? 1,
          existingByName.id
        );
      } else {
        insParam.run(
          testRow.id, sort, sp.name, sp.unit || '', sp.input_type, sp.options || '',
          min, max, min, max, min, max,
          sp.normal_text || '', sp.method || '', sp.section_name || '', sp.print_if_blank ?? 1
        );
      }
    });

    // Append missing Urine Sugar / Urine Acetone rows to existing registrations using this sugar test
    const updatedParams = db.prepare('SELECT * FROM test_parameters WHERE test_id = ? ORDER BY sort_order ASC, id ASC').all(testRow.id);
    const rts = db.prepare(`
      SELECT rt.id, r.gender, r.age, r.age_unit
      FROM registration_tests rt
      JOIN registrations r ON rt.registration_id = r.id
      WHERE rt.test_id = ?
    `).all(testRow.id);
    const insMissingRR = db.prepare(`
      INSERT INTO report_results (
        registration_test_id, parameter_id, section_name, parameter_name, sort_order, result_value, unit, ref_range, flag, method
      ) VALUES (?, ?, ?, ?, ?, '', ?, ?, '', ?)
    `);
    for (const rt of rts) {
      const rrList = db.prepare('SELECT * FROM report_results WHERE registration_test_id = ?').all(rt.id);
      for (const p of updatedParams) {
        if (!rrList.some(rr => rr.parameter_id === p.id || rr.parameter_name.toLowerCase() === p.name.toLowerCase())) {
          const refRange = computeRefRangeText(p, rt.gender, rt.age, rt.age_unit);
          insMissingRR.run(rt.id, p.id, p.section_name || '', p.name, p.sort_order, p.unit || '', refRange, p.method || '');
        }
      }
    }
  }

  // Also ensure URINE test's Urine Sugar / Glucose includes ++++ and SAMPLE NOT RECEIVED
  const urineTest = db.prepare(`SELECT id FROM tests WHERE code = 'URINE'`).get();
  if (urineTest) {
    db.prepare(`
      UPDATE test_parameters
      SET options = 'Nil,Trace,+,++,+++,++++,SAMPLE NOT RECEIVED'
      WHERE test_id = ? AND name = 'Urine Sugar / Glucose'
    `).run(urineTest.id);
  }

  applyClinicalProfileTemplates(db, computeRefRangeText, evaluateFlag);
  applySorusReferenceUpdates(db, computeRefRangeText, evaluateFlag);
}

export function seedDatabase() {
  const settingsCount = db.prepare('SELECT COUNT(*) as c FROM lab_settings').get().c;
  if (settingsCount === 0) {
    db.prepare(`INSERT INTO lab_settings (id) VALUES (1)`).run();
  }

  const testCount = db.prepare('SELECT COUNT(*) as c FROM tests').get().c;
  if (testCount > 0) {
    applyClinicalDropdownAndSmearRules();
    return;
  }

  // 1. Outsource Labs
  const insertOutsource = db.prepare(`
    INSERT INTO outsource_labs (name, contact_person, phone, email, address, default_tat, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const os1 = insertOutsource.run('Dr. Lal Reference Central Lab', 'Mr. Sanjay Mehta', '+91 98102 33411', 'b2b@lalref.in', 'Okhla Industrial Phase II, New Delhi', '24 Hours', 'Daily 4 PM courier pickup').lastInsertRowid;
  const os2 = insertOutsource.run('Metropolis Molecular Diagnostics', 'Ms. Priya Nair', '+91 98200 77812', 'partner@metropolis.in', 'Sector 18, Gurugram', '48 Hours', 'Specializes in Oncology & Genetics').lastInsertRowid;
  const os3 = insertOutsource.run('Thyrocare Partner Hub', 'Mr. Rakesh Singh', '+91 99114 88201', 'hub@thyrocarepartner.in', 'Noida Sector 62', '24 Hours', 'Hormones & Vitamin Panels').lastInsertRowid;

  // 2. Doctors
  const insertDoc = db.prepare(`
    INSERT INTO doctors (name, qualification, specialization, clinic_hospital, phone, email, commission_pct)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const doc1 = insertDoc.run('Dr. Rajiv Malhotra', 'MD (Medicine)', 'Internal Medicine', 'Malhotra Clinic, Sector 14', '+91 98111 22334', 'dr.malhotra@clinic.in', 15).lastInsertRowid;
  const doc2 = insertDoc.run('Dr. Sunita Gupta', 'MS (Obs & Gynae)', 'Gynaecology', 'Care & Cure Nursing Home', '+91 98115 66778', 'sunitagupta@carecure.in', 20).lastInsertRowid;
  const doc3 = insertDoc.run('Dr. Vikram Deshmukh', 'MD (Pediatrics)', 'Pediatrics', 'Little Steps Child Care', '+91 98990 11223', 'vikram.peds@gmail.com', 10).lastInsertRowid;
  const doc4 = insertDoc.run('Dr. Meera Iyer', 'DM (Endocrinology)', 'Endocrinology & Diabetes', 'Metro Diabetes Centre', '+91 98712 44556', 'meera.endo@metro.in', 15).lastInsertRowid;

  // 3. Tests & Parameters
  const insertTest = db.prepare(`
    INSERT INTO tests (code, name, department, sample_type, price, tat, is_outsource_default, default_outsource_lab_id, outsource_cost, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertParam = db.prepare(`
    INSERT INTO test_parameters (test_id, sort_order, name, unit, input_type, options, male_min, male_max, female_min, female_max, child_min, child_max, normal_text, method)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const testsCatalog = [
    {
      code: 'CBC', name: 'Complete Blood Count (CBC)', department: 'Hematology', sample_type: 'EDTA Whole Blood', price: 350, tat: '2 Hours',
      params: [
        { name: 'Hemoglobin (Hb)', unit: 'g/dL', type: 'number', m: [13.0, 17.0], f: [12.0, 15.5], c: [11.5, 14.5], method: 'Cyanmethemoglobin / Photometric' },
        { name: 'Total RBC Count', unit: 'million/µL', type: 'number', m: [4.5, 5.9], f: [4.0, 5.2], c: [4.0, 5.2], method: 'Electrical Impedance' },
        { name: 'PCV / Hematocrit', unit: '%', type: 'number', m: [40, 50], f: [36, 46], c: [34, 42], method: 'Calculated' },
        { name: 'MCV', unit: 'fL', type: 'number', m: [80, 100], f: [80, 100], c: [76, 94], method: 'Calculated' },
        { name: 'MCH', unit: 'pg', type: 'number', m: [27, 32], f: [27, 32], c: [25, 31], method: 'Calculated' },
        { name: 'MCHC', unit: 'g/dL', type: 'number', m: [32, 36], f: [32, 36], c: [32, 36], method: 'Calculated' },
        { name: 'Total WBC Count (TLC)', unit: '/µL', type: 'number', m: [4000, 11000], f: [4000, 11000], c: [5000, 13000], method: 'Electrical Impedance' },
        { name: 'Neutrophils', unit: '%', type: 'number', m: [40, 75], f: [40, 75], c: [35, 70], method: 'Flow Cytometry / Microscopy' },
        { name: 'Lymphocytes', unit: '%', type: 'number', m: [20, 45], f: [20, 45], c: [25, 55], method: 'Flow Cytometry / Microscopy' },
        { name: 'Eosinophils', unit: '%', type: 'number', m: [1, 6], f: [1, 6], c: [1, 6], method: 'Flow Cytometry / Microscopy' },
        { name: 'Monocytes', unit: '%', type: 'number', m: [2, 10], f: [2, 10], c: [2, 10], method: 'Flow Cytometry / Microscopy' },
        { name: 'Basophils', unit: '%', type: 'number', m: [0, 2], f: [0, 2], c: [0, 2], method: 'Flow Cytometry / Microscopy' },
        { name: 'Platelet Count', unit: 'lakhs/µL', type: 'number', m: [1.5, 4.5], f: [1.5, 4.5], c: [1.5, 4.5], method: 'Electrical Impedance' }
      ]
    },
    {
      code: 'FBS', name: 'Blood Glucose Fasting (FBS)', department: 'Biochemistry', sample_type: 'Fluoride Plasma', price: 100, tat: '1 Hour',
      params: [
        { name: 'Fasting Blood Glucose', unit: 'mg/dL', type: 'number', m: [70, 100], f: [70, 100], c: [70, 100], method: 'GOD-POD Enzymatic' }
      ]
    },
    {
      code: 'PPBS', name: 'Blood Glucose Post Prandial (PPBS)', department: 'Biochemistry', sample_type: 'Fluoride Plasma', price: 100, tat: '1 Hour',
      params: [
        { name: 'Post Prandial Glucose (2 Hr)', unit: 'mg/dL', type: 'number', m: [70, 140], f: [70, 140], c: [70, 140], method: 'GOD-POD Enzymatic' }
      ]
    },
    {
      code: 'HBA1C', name: 'Glycosylated Hemoglobin (HbA1c)', department: 'Biochemistry', sample_type: 'EDTA Whole Blood', price: 550, tat: '4 Hours',
      params: [
        { name: 'HbA1c', unit: '%', type: 'number', m: [4.0, 5.6], f: [4.0, 5.6], c: [4.0, 5.6], method: 'HPLC' },
        { name: 'Estimated Average Glucose (eAG)', unit: 'mg/dL', type: 'number', m: [70, 117], f: [70, 117], c: [70, 117], method: 'Calculated' }
      ]
    },
    {
      code: 'LFT', name: 'Liver Function Test (LFT)', department: 'Biochemistry', sample_type: 'Serum', price: 650, tat: '4 Hours',
      params: [
        { name: 'Total Bilirubin', unit: 'mg/dL', type: 'number', m: [0.2, 1.2], f: [0.2, 1.2], c: [0.2, 1.2], method: 'Diazo Method' },
        { name: 'Direct (Conjugated) Bilirubin', unit: 'mg/dL', type: 'number', m: [0.0, 0.3], f: [0.0, 0.3], c: [0.0, 0.3], method: 'Diazo Method' },
        { name: 'Indirect Bilirubin', unit: 'mg/dL', type: 'number', m: [0.1, 0.9], f: [0.1, 0.9], c: [0.1, 0.9], method: 'Calculated' },
        { name: 'SGOT (AST)', unit: 'U/L', type: 'number', m: [5, 40], f: [5, 35], c: [10, 45], method: 'IFCC Kinetic' },
        { name: 'SGPT (ALT)', unit: 'U/L', type: 'number', m: [5, 45], f: [5, 35], c: [5, 40], method: 'IFCC Kinetic' },
        { name: 'Alkaline Phosphatase (ALP)', unit: 'U/L', type: 'number', m: [40, 130], f: [35, 115], c: [100, 350], method: 'p-NPP Kinetic' },
        { name: 'Total Protein', unit: 'g/dL', type: 'number', m: [6.4, 8.3], f: [6.4, 8.3], c: [6.0, 8.0], method: 'Biuret' },
        { name: 'Albumin', unit: 'g/dL', type: 'number', m: [3.5, 5.2], f: [3.5, 5.2], c: [3.5, 5.0], method: 'BCG Dye' },
        { name: 'Globulin', unit: 'g/dL', type: 'number', m: [2.0, 3.5], f: [2.0, 3.5], c: [2.0, 3.5], method: 'Calculated' },
        { name: 'A/G Ratio', unit: 'Ratio', type: 'number', m: [1.0, 2.2], f: [1.0, 2.2], c: [1.0, 2.2], method: 'Calculated' }
      ]
    },
    {
      code: 'KFT', name: 'Kidney Function Test (KFT / RFT)', department: 'Biochemistry', sample_type: 'Serum', price: 600, tat: '4 Hours',
      params: [
        { name: 'Blood Urea', unit: 'mg/dL', type: 'number', m: [15, 45], f: [15, 45], c: [10, 40], method: 'Urease GLDH' },
        { name: 'BUN (Blood Urea Nitrogen)', unit: 'mg/dL', type: 'number', m: [7, 21], f: [7, 21], c: [5, 18], method: 'Calculated' },
        { name: 'Serum Creatinine', unit: 'mg/dL', type: 'number', m: [0.7, 1.3], f: [0.6, 1.1], c: [0.3, 0.8], method: 'Modified Jaffe' },
        { name: 'Serum Uric Acid', unit: 'mg/dL', type: 'number', m: [3.5, 7.2], f: [2.6, 6.0], c: [2.0, 5.5], method: 'Uricase PAP' },
        { name: 'Serum Sodium (Na+)', unit: 'mmol/L', type: 'number', m: [136, 146], f: [136, 146], c: [135, 145], method: 'ISE' },
        { name: 'Serum Potassium (K+)', unit: 'mmol/L', type: 'number', m: [3.5, 5.1], f: [3.5, 5.1], c: [3.5, 5.2], method: 'ISE' },
        { name: 'Serum Chloride (Cl-)', unit: 'mmol/L', type: 'number', m: [98, 107], f: [98, 107], c: [98, 107], method: 'ISE' }
      ]
    },
    {
      code: 'LIPID', name: 'Lipid Profile', department: 'Biochemistry', sample_type: 'Serum (Fasting)', price: 700, tat: '4 Hours',
      params: [
        { name: 'Total Cholesterol', unit: 'mg/dL', type: 'number', m: [0, 200], f: [0, 200], c: [0, 170], method: 'CHOD-PAP' },
        { name: 'Triglycerides', unit: 'mg/dL', type: 'number', m: [0, 150], f: [0, 150], c: [0, 130], method: 'GPO-PAP' },
        { name: 'HDL Cholesterol', unit: 'mg/dL', type: 'number', m: [40, 60], f: [45, 65], c: [40, 65], method: 'Direct Enzymatic' },
        { name: 'LDL Cholesterol', unit: 'mg/dL', type: 'number', m: [0, 100], f: [0, 100], c: [0, 100], method: 'Calculated / Direct' },
        { name: 'VLDL Cholesterol', unit: 'mg/dL', type: 'number', m: [5, 30], f: [5, 30], c: [5, 30], method: 'Calculated' },
        { name: 'Total Cholesterol / HDL Ratio', unit: 'Ratio', type: 'number', m: [0, 4.5], f: [0, 4.0], c: [0, 4.0], method: 'Calculated' }
      ]
    },
    {
      code: 'TFT', name: 'Thyroid Profile (T3, T4, TSH)', department: 'Immunoassay', sample_type: 'Serum', price: 550, tat: '6 Hours',
      params: [
        { name: 'Total T3 (Triiodothyronine)', unit: 'ng/dL', type: 'number', m: [80, 200], f: [80, 200], c: [90, 220], method: 'CLIA' },
        { name: 'Total T4 (Thyroxine)', unit: 'µg/dL', type: 'number', m: [4.5, 12.5], f: [4.5, 12.5], c: [5.0, 13.5], method: 'CLIA' },
        { name: 'TSH (Thyroid Stimulating Hormone)', unit: 'µIU/mL', type: 'number', m: [0.35, 4.94], f: [0.35, 4.94], c: [0.5, 5.5], method: 'Ultrasensitive CLIA' }
      ]
    },
    {
      code: 'URINE', name: 'Urine Routine & Microscopy (R/M)', department: 'Clinical Pathology', sample_type: 'Urine', price: 150, tat: '2 Hours',
      params: [
        { name: 'Colour', unit: '', type: 'select', options: 'Pale Yellow,Straw,Yellow,Dark Yellow,Reddish', normal_text: 'Pale Yellow', method: 'Physical' },
        { name: 'Appearance', unit: '', type: 'select', options: 'Clear,Slightly Turbid,Turbid', normal_text: 'Clear', method: 'Physical' },
        { name: 'pH', unit: '', type: 'number', m: [5.0, 8.0], f: [5.0, 8.0], c: [5.0, 8.0], method: 'Dipstick' },
        { name: 'Specific Gravity', unit: '', type: 'number', m: [1.005, 1.030], f: [1.005, 1.030], c: [1.005, 1.030], method: 'Dipstick' },
        { name: 'Urine Protein / Albumin', unit: '', type: 'select', options: 'Nil,Trace,+,++,+++', normal_text: 'Nil', method: 'Dipstick' },
        { name: 'Urine Sugar / Glucose', unit: '', type: 'select', options: 'Nil,Trace,+,++,+++', normal_text: 'Nil', method: 'Dipstick' },
        { name: 'Pus Cells', unit: '/HPF', type: 'text', normal_text: '0 - 5 /HPF', method: 'Microscopy' },
        { name: 'RBCs', unit: '/HPF', type: 'text', normal_text: 'Nil / 0 - 2', method: 'Microscopy' },
        { name: 'Epithelial Cells', unit: '/HPF', type: 'text', normal_text: '0 - 5 /HPF', method: 'Microscopy' }
      ]
    },
    {
      code: 'CRP', name: 'C-Reactive Protein (CRP Quantitative)', department: 'Serology', sample_type: 'Serum', price: 400, tat: '3 Hours',
      params: [
        { name: 'CRP (Quantitative)', unit: 'mg/L', type: 'number', m: [0, 6.0], f: [0, 6.0], c: [0, 6.0], method: 'Turbidimetric Immunoassay' }
      ]
    },
    {
      code: 'WIDAL', name: 'Widal Test (Slide / Tube)', department: 'Serology', sample_type: 'Serum', price: 250, tat: '2 Hours',
      params: [
        { name: 'Salmonella Typhi O', unit: 'Titre', type: 'select', options: 'Negative (<1:20),1:40,1:80,1:160,1:320', normal_text: 'Negative (<1:20)', method: 'Agglutination' },
        { name: 'Salmonella Typhi H', unit: 'Titre', type: 'select', options: 'Negative (<1:20),1:40,1:80,1:160,1:320', normal_text: 'Negative (<1:20)', method: 'Agglutination' },
        { name: 'Salmonella Paratyphi AH', unit: 'Titre', type: 'select', options: 'Negative (<1:20),1:40,1:80,1:160', normal_text: 'Negative (<1:20)', method: 'Agglutination' },
        { name: 'Salmonella Paratyphi BH', unit: 'Titre', type: 'select', options: 'Negative (<1:20),1:40,1:80,1:160', normal_text: 'Negative (<1:20)', method: 'Agglutination' }
      ]
    },
    {
      code: 'DENGUE', name: 'Dengue NS1 Antigen & IgM/IgG', department: 'Serology', sample_type: 'Serum', price: 900, tat: '3 Hours',
      params: [
        { name: 'Dengue NS1 Antigen', unit: '', type: 'select', options: 'Negative,Positive', normal_text: 'Negative', method: 'Immunochromatography' },
        { name: 'Dengue IgM Antibody', unit: '', type: 'select', options: 'Negative,Positive', normal_text: 'Negative', method: 'Immunochromatography' },
        { name: 'Dengue IgG Antibody', unit: '', type: 'select', options: 'Negative,Positive', normal_text: 'Negative', method: 'Immunochromatography' }
      ]
    },
    {
      code: 'VITD', name: 'Vitamin D (25-Hydroxy)', department: 'Special Chemistry', sample_type: 'Serum', price: 1200, tat: '24 Hours',
      outsource: true, outsourceLabId: os3, outsourceCost: 450,
      params: [
        { name: '25-OH Vitamin D Total', unit: 'ng/mL', type: 'number', m: [30, 100], f: [30, 100], c: [30, 100], method: 'CLIA' }
      ]
    },
    {
      code: 'VITB12', name: 'Vitamin B12 (Cyanocobalamin)', department: 'Special Chemistry', sample_type: 'Serum', price: 950, tat: '24 Hours',
      outsource: true, outsourceLabId: os1, outsourceCost: 350,
      params: [
        { name: 'Vitamin B12', unit: 'pg/mL', type: 'number', m: [211, 911], f: [211, 911], c: [211, 911], method: 'CLIA' }
      ]
    },
    {
      code: 'ESR', name: 'Erythrocyte Sedimentation Rate (ESR)', department: 'Hematology', sample_type: 'EDTA Whole Blood', price: 120, tat: '1 Hour',
      params: [
        { name: 'ESR (1st Hour)', unit: 'mm/1st hr', type: 'number', m: [0, 15], f: [0, 20], c: [0, 15], method: 'Westergren' }
      ]
    }
  ];

  const testMap = {};
  for (const t of testsCatalog) {
    const tid = insertTest.run(
      t.code, t.name, t.department, t.sample_type, t.price, t.tat,
      t.outsource ? 1 : 0, t.outsourceLabId || null, t.outsourceCost || 0, ''
    ).lastInsertRowid;
    testMap[t.code] = { id: tid, ...t };
    t.params.forEach((p, idx) => {
      insertParam.run(
        tid, idx + 1, p.name, p.unit || '', p.type || 'number', p.options || '',
        p.m ? p.m[0] : null, p.m ? p.m[1] : null,
        p.f ? p.f[0] : null, p.f ? p.f[1] : null,
        p.c ? p.c[0] : null, p.c ? p.c[1] : null,
        p.normal_text || '', p.method || ''
      );
    });
  }

  // 4. Seed Sample Patient Registrations & Bills for Today (and Yesterday)
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const yesterdayDate = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);

  const insertReg = db.prepare(`
    INSERT INTO registrations (
      lab_no, barcode, reg_date, reg_time, title, patient_name, age, age_unit, gender,
      phone, email, address, doctor_id, referred_by_name, sample_collected_at,
      gross_total, discount_amount, discount_pct, less_by, discount_reason,
      net_amount, paid_amount, cash_paid, online_paid, payment_mode, payment_ref,
      due_amount, payment_status, report_status, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertRegTest = db.prepare(`
    INSERT INTO registration_tests (
      registration_id, test_id, test_name, test_code, department, sample_type, price,
      is_outsourced, outsource_lab_id, outsource_cost, outsource_status, result_status, interpretation, verified_by, verified_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertResult = db.prepare(`
    INSERT INTO report_results (
      registration_test_id, parameter_id, parameter_name, sort_order, result_value, unit, ref_range, flag, method
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertPayment = db.prepare(`
    INSERT INTO payments (
      registration_id, payment_date, payment_time, payment_type, payment_mode,
      cash_amount, online_amount, total_amount, reference_no, received_by, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const getTestParams = db.prepare('SELECT * FROM test_parameters WHERE test_id = ? ORDER BY sort_order');

  // Helper to create registration
  function createSeedReg(cfg) {
    const regId = insertReg.run(
      cfg.lab_no, cfg.barcode, cfg.reg_date, cfg.reg_time, cfg.title, cfg.patient_name, cfg.age, 'Years', cfg.gender,
      cfg.phone, '', cfg.address, cfg.doctor_id, cfg.referred_by_name, `${cfg.reg_date} ${cfg.reg_time}`,
      cfg.gross_total, cfg.discount_amount, cfg.discount_pct, cfg.less_by, cfg.discount_reason,
      cfg.net_amount, cfg.paid_amount, cfg.cash_paid, cfg.online_paid, cfg.payment_mode, cfg.payment_ref,
      cfg.due_amount, cfg.payment_status, cfg.report_status, ''
    ).lastInsertRowid;

    if (cfg.paid_amount > 0) {
      insertPayment.run(
        regId, cfg.reg_date, cfg.reg_time, 'INITIAL', cfg.payment_mode,
        cfg.cash_paid, cfg.online_paid, cfg.paid_amount, cfg.payment_ref, 'Front Desk', 'Initial Registration Payment'
      );
    }

    for (const tc of cfg.tests) {
      const t = testMap[tc.code];
      const rtId = insertRegTest.run(
        regId, t.id, t.name, t.code, t.department, t.sample_type, t.price,
        t.outsource ? 1 : 0, t.outsourceLabId || null, t.outsourceCost || 0,
        t.outsource ? 'Sent' : 'In-House',
        tc.status || 'PENDING', tc.interpretation || '', tc.verified_by || '', tc.verified_at || ''
      ).lastInsertRowid;

      const params = getTestParams.all(t.id);
      params.forEach((p, idx) => {
        const val = tc.values ? (tc.values[p.name] ?? '') : '';
        const refText = computeRefRangeText(p, cfg.gender, cfg.age, 'Years');
        const flag = evaluateFlag(val, p, cfg.gender, cfg.age, 'Years');
        insertResult.run(rtId, p.id, p.name, p.sort_order || idx + 1, val, p.unit, refText, flag, p.method);
      });
    }
  }

  // Patient 1: Verified CBC + FBS, Paid Cash
  createSeedReg({
    lab_no: 'LAB-2026-0001', barcode: 'BC260001', reg_date: today, reg_time: '08:35',
    title: 'Mr.', patient_name: 'Arvind Kumar Tiwari', age: 42, gender: 'Male',
    phone: '9810455612', address: 'Sector 15, New Delhi', doctor_id: doc1, referred_by_name: 'Dr. Rajiv Malhotra',
    gross_total: 450, discount_amount: 50, discount_pct: 11.11, less_by: 'Dr. Ananya Sharma (Director)', discount_reason: 'Senior citizen / known patient',
    net_amount: 400, paid_amount: 400, cash_paid: 400, online_paid: 0, payment_mode: 'Cash', payment_ref: '',
    due_amount: 0, payment_status: 'PAID', report_status: 'VERIFIED',
    tests: [
      {
        code: 'CBC', status: 'VERIFIED', verified_by: 'Dr. Ananya Sharma, MD (Pathology)', verified_at: `${today} 10:10`,
        interpretation: 'Mild neutrophilic leukocytosis noted. Correlate clinically.',
        values: {
          'Hemoglobin (Hb)': '14.2', 'Total RBC Count': '4.9', 'PCV / Hematocrit': '43', 'MCV': '88', 'MCH': '29', 'MCHC': '33',
          'Total WBC Count (TLC)': '12400', 'Neutrophils': '76', 'Lymphocytes': '18', 'Eosinophils': '2', 'Monocytes': '3', 'Basophils': '1', 'Platelet Count': '2.4'
        }
      },
      {
        code: 'FBS', status: 'VERIFIED', verified_by: 'Dr. Ananya Sharma, MD (Pathology)', verified_at: `${today} 10:10`,
        values: { 'Fasting Blood Glucose': '118' }
      }
    ]
  });

  // Patient 2: Thyroid + Vitamin D (Outsourced), Online UPI, Partial Due
  createSeedReg({
    lab_no: 'LAB-2026-0002', barcode: 'BC260002', reg_date: today, reg_time: '09:15',
    title: 'Mrs.', patient_name: 'Priya Verma', age: 34, gender: 'Female',
    phone: '9871234098', address: 'Model Town, Phase II', doctor_id: doc2, referred_by_name: 'Dr. Sunita Gupta',
    gross_total: 1750, discount_amount: 150, discount_pct: 8.57, less_by: 'Lab Manager', discount_reason: 'Package discount',
    net_amount: 1600, paid_amount: 1000, cash_paid: 0, online_paid: 1000, payment_mode: 'Online', payment_ref: 'UPI-63481920411',
    due_amount: 600, payment_status: 'PARTIAL', report_status: 'PARTIAL',
    tests: [
      {
        code: 'TFT', status: 'ENTERED',
        values: { 'Total T3 (Triiodothyronine)': '112', 'Total T4 (Thyroxine)': '7.8', 'TSH (Thyroid Stimulating Hormone)': '6.42' }
      },
      { code: 'VITD', status: 'PENDING' }
    ]
  });

  // Patient 3: LFT + KFT + Lipid, Split payment (Cash + Online), Pending Entry
  createSeedReg({
    lab_no: 'LAB-2026-0003', barcode: 'BC260003', reg_date: today, reg_time: '09:50',
    title: 'Mr.', patient_name: 'Harpreet Singh Gill', age: 56, gender: 'Male',
    phone: '9911089231', address: 'Rajouri Garden', doctor_id: doc4, referred_by_name: 'Dr. Meera Iyer',
    gross_total: 1950, discount_amount: 200, discount_pct: 10.26, less_by: 'Referring Doctor', discount_reason: 'Doctor courtesy',
    net_amount: 1750, paid_amount: 1750, cash_paid: 750, online_paid: 1000, payment_mode: 'Split', payment_ref: 'GPAY-9920182',
    due_amount: 0, payment_status: 'PAID', report_status: 'PENDING',
    tests: [
      { code: 'LFT', status: 'PENDING' },
      { code: 'KFT', status: 'PENDING' },
      { code: 'LIPID', status: 'PENDING' }
    ]
  });

  // Patient 4: Yesterday verified Urine + HbA1c, Due full
  createSeedReg({
    lab_no: 'LAB-2026-0004', barcode: 'BC260004', reg_date: yesterdayDate, reg_time: '16:20',
    title: 'Ms.', patient_name: 'Neha Sharma', age: 27, gender: 'Female',
    phone: '9818234510', address: 'Green Park', doctor_id: doc1, referred_by_name: 'Dr. Rajiv Malhotra',
    gross_total: 700, discount_amount: 0, discount_pct: 0, less_by: '', discount_reason: '',
    net_amount: 700, paid_amount: 200, cash_paid: 200, online_paid: 0, payment_mode: 'Cash', payment_ref: '',
    due_amount: 500, payment_status: 'PARTIAL', report_status: 'VERIFIED',
    tests: [
      {
        code: 'HBA1C', status: 'VERIFIED', verified_by: 'Dr. Ananya Sharma, MD (Pathology)', verified_at: `${yesterdayDate} 19:00`,
        values: { 'HbA1c': '6.1', 'Estimated Average Glucose (eAG)': '128' }
      },
      {
        code: 'URINE', status: 'VERIFIED', verified_by: 'Dr. Ananya Sharma, MD (Pathology)', verified_at: `${yesterdayDate} 19:00`,
        values: {
          'Colour': 'Pale Yellow', 'Appearance': 'Clear', 'pH': '6.0', 'Specific Gravity': '1.015',
          'Urine Protein / Albumin': 'Nil', 'Urine Sugar / Glucose': 'Nil', 'Pus Cells': '1-2', 'RBCs': 'Nil', 'Epithelial Cells': '2-3'
        }
      }
    ]
  });

  // 5. Income & Expenses
  const insertIE = db.prepare(`
    INSERT INTO income_expenses (entry_date, entry_type, category, description, party_name, amount, payment_mode, reference_no)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertIE.run(today, 'EXPENSE', 'Reagents & Kits', 'CBC Diluent & Lyse Solution (5L)', 'Sysmex Distributor', 3200, 'Online', 'NEFT-882910');
  insertIE.run(today, 'EXPENSE', 'Consumables', 'EDTA & SST Vacutainers (200 pcs) + Cotton', 'MedSupply Co.', 850, 'Cash', '');
  insertIE.run(today, 'EXPENSE', 'Tea / Staff Pantry', 'Morning tea & snacks for phlebotomy team', 'Local Vendor', 180, 'Cash', '');
  insertIE.run(today, 'INCOME', 'Home Collection Charge', 'Home sample visit fee - Sector 14', 'Patient Visit', 200, 'Cash', '');
  insertIE.run(yesterdayDate, 'EXPENSE', 'Outsource Lab Settlement', 'Weekly reference test settlement', 'Dr. Lal Reference Central Lab', 2400, 'Online', 'IMPS-44291');
  applyClinicalDropdownAndSmearRules();
}
