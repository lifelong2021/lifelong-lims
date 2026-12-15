const URINE_GRADE_OPTS = 'ABSENT,F. TRACE,TRACE,PRESENT (+),PRESENT (++),PRESENT (+++),PRESENT (++++),SAMPLE NOT RECEIVED';
const URINE_BILE_OPTS = 'ABSENT,F. TRACE,TRACE,PRESENT (+),PRESENT (++),PRESENT (+++),PRESENT (++++)';
const URINE_NIL_PRES_OPTS = 'NIL,PRESENT (+),PRESENT (++),PRESENT (+++),PRESENT (++++)';
const URINE_PH_OPTS = '5.0,5.5,6.0,6.5,7.0,7.5,8.0,8.5,ACIDIC,ALKALINE,NEUTRAL';
const URINE_SPGR_OPTS = '1.005,1.010,1.015,1.020,1.025,1.030,1.035,Q.I.';
const URINE_MICRO_COUNT_OPTS = 'NIL,0-1,1-2,2-3,3-4,6-8,8-10,10-12,PLENTY,MORE THAN 100';
const URINE_CRYSTAL_OPTS = 'NIL,CALCIUM OXALATE,TRIPLE PHOSPHATE,CALCIUM CARBONATE,URIC ACID,CYSTINE,TYROSINE,LEUCINE,AMORPHOUS URATES,AMORPHOUS PHOSPHATE,CHOLESTEROL,PRESENT (+),PRESENT (++),PRESENT (+++),PRESENT (++++)';
const URINE_CAST_OPTS = 'NIL,HYALINE CAST,GRANULAR CAST,PUS CELL CAST,RBC CAST,WAXY CAST,EPITHELIAL CAST,FATTY CAST,BROAD CAST,PRESENT (+),PRESENT (++),PRESENT (+++),PRESENT (++++)';
const BLOOD_GROUP_OPTS = 'A POSITIVE,A NEGATIVE,B POSITIVE,B NEGATIVE,O POSITIVE,O NEGATIVE,AB POSITIVE,AB NEGATIVE';
const POS_NEG_OPTS = 'TEST IS NEGATIVE,TEST IS POSITIVE';
const REACTIVE_OPTS = 'NON REACTIVE,REACTIVE';
const TIME_OPTS = 'Fasting,Post Prandial,Random';

const num = (name, unit, min, max, method = '', section_name = '', extra = {}) => ({
  name,
  unit,
  input_type: 'number',
  options: '',
  male_min: extra.male_min ?? min,
  male_max: extra.male_max ?? max,
  female_min: extra.female_min ?? min,
  female_max: extra.female_max ?? max,
  child_min: extra.child_min ?? min,
  child_max: extra.child_max ?? max,
  normal_text: '',
  method,
  section_name,
  print_if_blank: extra.print_if_blank ?? 1
});

const sel = (name, options, normal_text, section_name = '', print_if_blank = 1, extra = {}) => ({
  name,
  unit: extra.unit || '',
  input_type: 'select',
  options,
  male_min: null,
  male_max: null,
  female_min: null,
  female_max: null,
  child_min: null,
  child_max: null,
  normal_text,
  default_value: extra.default_value ?? '',
  method: '',
  section_name,
  print_if_blank
});

const txt = (name, unit = '', normal_text = '', section_name = '', print_if_blank = 1, extra = {}) => ({
  name,
  unit,
  input_type: 'text',
  options: extra.options || '',
  male_min: null,
  male_max: null,
  female_min: null,
  female_max: null,
  child_min: null,
  child_max: null,
  normal_text,
  default_value: extra.default_value ?? '',
  method: '',
  section_name,
  print_if_blank
});

const combo = (name, options, normal_text, section_name = '', print_if_blank = 1, extra = {}) =>
  txt(name, extra.unit || '', normal_text, section_name, print_if_blank, { options, default_value: extra.default_value ?? '' });

function buildLftParams(includePtRequired) {
  const ptReq = includePtRequired ? 1 : 0;
  return [
    num('Total Bilirubin', 'mg/dL', 0.2, 1.2, 'DPD / Jendrassik', 'S. BILIRUBIN'),
    num('Direct Bilirubin', 'mg/dL', 0.0, 0.3, 'DPD / Jendrassik', 'S. BILIRUBIN'),
    num('Indirect Bilirubin', 'mg/dL', 0.1, 1.0, 'Calculated', 'S. BILIRUBIN'),
    num('S.G.P.T. (ALT)', 'IU/L', 5, 45, 'IFCC', 'S. BILIRUBIN'),
    num('S.G.O.T. (AST)', 'IU/L', 5, 40, 'IFCC', 'S. BILIRUBIN'),
    num('S. Alkaline Phosphates', 'U/L', 40, 130, 'PNPP', 'S. BILIRUBIN'),
    num('G.G.T.P.', 'U/L', 8, 61, 'Szasz', 'S. BILIRUBIN'),
    num('Total Protein', 'g/dL', 6.0, 8.3, 'Biuret', 'TOTAL S. PROTEIN'),
    num('Albumin', 'g/dL', 3.5, 5.2, 'BCG', 'TOTAL S. PROTEIN'),
    num('Globulin', 'g/dL', 2.0, 3.5, 'Calculated', 'TOTAL S. PROTEIN'),
    num('A.G. Ratio', ': 1', 1.0, 2.2, 'Calculated', 'TOTAL S. PROTEIN'),
    sel('S. Australia Antigen', REACTIVE_OPTS, 'NON REACTIVE', 'HEPATITIS & BILE SCREEN', 0),
    txt('Kit Used', '', '', 'HEPATITIS & BILE SCREEN', 0),
    sel('Bile Salts', 'ABSENT,PRESENT', 'ABSENT', 'HEPATITIS & BILE SCREEN', 0),
    sel('Bile Pigments', 'ABSENT,PRESENT', 'ABSENT', 'HEPATITIS & BILE SCREEN', 0),
    num('Patient', 'sec', 11, 15, 'Optical Clotting', 'PROTHROMBIN TIME', { print_if_blank: ptReq }),
    num('Control', 'sec', 11, 14, '', 'PROTHROMBIN TIME', { print_if_blank: ptReq }),
    num('ISI', '', 1.0, 1.2, '', 'PROTHROMBIN TIME', { print_if_blank: ptReq }),
    num('P. Index', '%', 75, 120, '', 'PROTHROMBIN TIME', { print_if_blank: ptReq }),
    num('P. Ratio', '', 0.8, 1.2, '', 'PROTHROMBIN TIME', { print_if_blank: ptReq }),
    num('INR', '', 0.8, 1.2, 'Calculated', 'PROTHROMBIN TIME', { print_if_blank: ptReq }),
    txt('Remarks', '', '', '', 0),
    txt('Advice', '', '', '', 0)
  ];
}

function buildRftParams() {
  return [
    num('Blood Urea', 'mg/dl', 15, 45, 'Urease-GLDH', 'RENAL FUNCTION'),
    num('Blood Urea Nitrogen', 'mg/dl', 7, 21, 'Calculated', 'RENAL FUNCTION'),
    num('Serum Creatinine', 'mg/dl', 0.7, 1.3, 'Jaffe Kinetic', 'RENAL FUNCTION', { female_min: 0.6, female_max: 1.1, child_min: 0.3, child_max: 0.8 }),
    num('eGFR (CKD-EPI 2021)', 'mL/min/1.73m²', 60, 140, 'CKD-EPI 2021 (Calculated)', 'RENAL FUNCTION', { print_if_blank: 0 }),
    num('Total Protein', 'g/dl', 6.0, 8.3, 'Biuret', 'RENAL FUNCTION'),
    num('Albumin', 'g/dl', 3.5, 5.2, 'BCG', 'RENAL FUNCTION'),
    num('Globulin', 'g/dl', 2.0, 3.5, 'Calculated', 'RENAL FUNCTION'),
    num('A/G Ratio', ': 1', 1.0, 2.2, 'Calculated', 'RENAL FUNCTION'),
    num('Serum Sodium', 'mmol/L', 135, 145, 'ISE', 'ELECTROLYTES & MINERALS'),
    num('Serum Potassium', 'mmol/L', 3.5, 5.1, 'ISE', 'ELECTROLYTES & MINERALS'),
    num('Serum Chloride', 'mmol/L', 98, 107, 'ISE', 'ELECTROLYTES & MINERALS'),
    num('Bicarbonate', 'mmol/L', 22, 29, '', 'ELECTROLYTES & MINERALS', { print_if_blank: 0 }),
    num('Serum Uric Acid', 'mg/dl', 3.5, 7.2, 'Uricase', 'ELECTROLYTES & MINERALS', { female_min: 2.6, female_max: 6.0 }),
    num('Serum Calcium', 'mg/dl', 8.5, 10.5, 'Arsenazo III', 'ELECTROLYTES & MINERALS'),
    num('Ionized Free Calcium', 'mmol/L', 1.12, 1.32, '', 'ELECTROLYTES & MINERALS', { print_if_blank: 0 }),
    num('Serum Phosphorus', 'mg/dl', 2.5, 4.5, 'Molybdate UV', 'ELECTROLYTES & MINERALS', { print_if_blank: 0 }),
    num('S. Acid Phosphotase', 'IU/L', 0, 5.5, '', 'SPECIAL ENZYMES', { print_if_blank: 0 }),
    num('Prostatic Fraction', 'IU/L', 0, 1.5, '', 'SPECIAL ENZYMES', { print_if_blank: 0 }),
    num('Serum Amylase', 'U/L', 28, 100, '', 'SPECIAL ENZYMES', { print_if_blank: 0 }),
    txt('Remark', '', '', '', 0)
  ];
}

function buildLipidParams(includeApoRequired) {
  const apoReq = includeApoRequired ? 1 : 0;
  return [
    num('Cholesterol', 'mg/dL', 125, 200, 'CHOD-PAP', 'LIPID PROFILE'),
    num('S. Triglycerides', 'mg/dL', 50, 150, 'GPO-PAP', 'LIPID PROFILE'),
    num('Total Lipid', 'mg/dL', 400, 800, 'Calculated', 'LIPID PROFILE', { print_if_blank: 0 }),
    num('HDL Cholesterol', 'mg/dL', 40, 60, 'Direct Enzymatic', 'LIPID PROFILE'),
    num('LDL Cholesterol (Calc.)', 'mg/dL', 0, 100, 'Friedewald', 'LIPID PROFILE'),
    num('LDL Cholesterol (Direct)', 'mg/dL', 0, 100, 'Direct Enzymatic', 'LIPID PROFILE', { print_if_blank: 0 }),
    num('Cholesterol : HDL ratio', ': 1', 0, 4.5, 'Calculated', 'LIPID PROFILE'),
    num('LDL chol/HDL chol ratio', ': 1', 0, 3.5, 'Calculated', 'LIPID PROFILE'),
    num('VLDL', 'mg/dL', 10, 30, 'Calculated', 'LIPID PROFILE'),
    num('Non HDL Cholesterol', 'mg/dL', 0, 130, 'Calculated', 'LIPID PROFILE'),
    num('APO-A1', 'mg/dL', 105, 205, 'Immunoturbidimetric', 'APOLIPOPROTEINS', { print_if_blank: apoReq }),
    num('APO-B', 'mg/dL', 55, 135, 'Immunoturbidimetric', 'APOLIPOPROTEINS', { print_if_blank: apoReq }),
    num('APO-A1 : B', '', 0.8, 2.0, 'Calculated', 'APOLIPOPROTEINS', { print_if_blank: apoReq }),
    num('Blood Glucose', 'mg/dL', 70, 140, 'GOD-POD', 'SUGAR SCREEN (OPTIONAL)', { print_if_blank: 0 }),
    sel('Collected at', TIME_OPTS, '', 'SUGAR SCREEN (OPTIONAL)', 0),
    sel('Urine Sugar', URINE_GRADE_OPTS, 'ABSENT', 'SUGAR SCREEN (OPTIONAL)', 0),
    sel('Urine Acetone', URINE_GRADE_OPTS, 'ABSENT', 'SUGAR SCREEN (OPTIONAL)', 0),
    txt('Remarks', '', '', '', 0)
  ];
}

function buildPregnancyParams() {
  return [
    sel('Pregnancy', POS_NEG_OPTS, 'TEST IS NEGATIVE', 'PREGNANCY TEST & HAEMATOLOGY'),
    txt('Method', '', '', 'PREGNANCY TEST & HAEMATOLOGY', 0),
    num('Sensitivity', 'mIU/mL', 0, 25, '', 'PREGNANCY TEST & HAEMATOLOGY', { print_if_blank: 0 }),
    num('Haemoglobin', 'gm%', 12.0, 16.0, 'Cyanmethemoglobin', 'PREGNANCY TEST & HAEMATOLOGY'),
    num('Total R.B.C.', 'mill/cmm', 3.8, 4.8, 'Electrical Impedance', 'PREGNANCY TEST & HAEMATOLOGY'),
    num('W.B.C.', '/cmm', 4000, 10000, 'Electrical Impedance', 'PREGNANCY TEST & HAEMATOLOGY'),
    num('Platelet Cnt', '/cmm', 150000, 400000, 'Electrical Impedance', 'PREGNANCY TEST & HAEMATOLOGY'),
    sel('Blood Group', BLOOD_GROUP_OPTS, '', 'PREGNANCY TEST & HAEMATOLOGY'),
    num('B.T.', 'min', 1, 5, "Duke's", 'PREGNANCY TEST & HAEMATOLOGY'),
    num('C.T.', 'min', 3, 8, 'Capillary Tube', 'PREGNANCY TEST & HAEMATOLOGY'),
    sel('HIV Result', REACTIVE_OPTS, 'NON REACTIVE', 'H.I.V. / V.D.R.L. / HBsAg'),
    txt('HIV Kit', '', '', 'H.I.V. / V.D.R.L. / HBsAg', 0),
    sel('In-Direct Coomb', POS_NEG_OPTS, 'TEST IS NEGATIVE', 'H.I.V. / V.D.R.L. / HBsAg'),
    sel('Direct Coomb', POS_NEG_OPTS, 'TEST IS NEGATIVE', 'H.I.V. / V.D.R.L. / HBsAg'),
    txt('Other', '', '', 'H.I.V. / V.D.R.L. / HBsAg', 0),
    sel('V.D.R.L. Result', REACTIVE_OPTS, 'NON REACTIVE', 'H.I.V. / V.D.R.L. / HBsAg'),
    txt('V.D.R.L. Titre', '', '', 'H.I.V. / V.D.R.L. / HBsAg', 0),
    txt('V.D.R.L. Method', '', '', 'H.I.V. / V.D.R.L. / HBsAg', 0),
    sel('S. Australia Antigen Result', REACTIVE_OPTS, 'NON REACTIVE', 'H.I.V. / V.D.R.L. / HBsAg'),
    txt('Kit Used', '', '', 'H.I.V. / V.D.R.L. / HBsAg', 0),
    num('APTT P', 'sec', 24, 36, '', 'COAGULATION, SUGAR & ORGAN PANEL', { print_if_blank: 0 }),
    num('APTT C', 'sec', 24, 34, '', 'COAGULATION, SUGAR & ORGAN PANEL', { print_if_blank: 0 }),
    sel('Collected at', TIME_OPTS, '', 'COAGULATION, SUGAR & ORGAN PANEL', 0),
    num('B. Glucose', 'mg/dL', 70, 140, 'GOD-POD', 'COAGULATION, SUGAR & ORGAN PANEL'),
    sel('Urine Sugar', URINE_GRADE_OPTS, 'ABSENT', 'COAGULATION, SUGAR & ORGAN PANEL', 0),
    sel('U. Acetone', URINE_GRADE_OPTS, 'ABSENT', 'COAGULATION, SUGAR & ORGAN PANEL', 0),
    sel('U. Albumin', URINE_GRADE_OPTS, 'ABSENT', 'COAGULATION, SUGAR & ORGAN PANEL', 0),
    num('Blood Urea', 'mg/dL', 15, 45, '', 'COAGULATION, SUGAR & ORGAN PANEL', { print_if_blank: 0 }),
    num('S. Creatinine', 'mg/dL', 0.6, 1.1, '', 'COAGULATION, SUGAR & ORGAN PANEL', { print_if_blank: 0 }),
    num('Sodium', 'mEq/L', 135, 145, '', 'COAGULATION, SUGAR & ORGAN PANEL', { print_if_blank: 0 }),
    num('Potassium', 'mEq/L', 3.5, 5.1, '', 'COAGULATION, SUGAR & ORGAN PANEL', { print_if_blank: 0 }),
    num('Chloride', 'mEq/L', 98, 107, '', 'COAGULATION, SUGAR & ORGAN PANEL', { print_if_blank: 0 }),
    num('Phosphorous', 'mg/dL', 2.5, 4.5, '', 'COAGULATION, SUGAR & ORGAN PANEL', { print_if_blank: 0 }),
    num('S.G.P.T.', 'IU/L', 5, 45, '', 'COAGULATION, SUGAR & ORGAN PANEL', { print_if_blank: 0 }),
    num('PT Patient', 'sec', 11, 15, '', 'COAGULATION, SUGAR & ORGAN PANEL', { print_if_blank: 0 }),
    num('PT Control', 'sec', 11, 14, '', 'COAGULATION, SUGAR & ORGAN PANEL', { print_if_blank: 0 }),
    num('I.N.R.', '', 0.8, 1.2, 'Calculated', 'COAGULATION, SUGAR & ORGAN PANEL', { print_if_blank: 0 }),
    num('P. Index', '%', 75, 120, '', 'COAGULATION, SUGAR & ORGAN PANEL', { print_if_blank: 0 }),
    num('P. Ratio', '', 0.8, 1.2, '', 'COAGULATION, SUGAR & ORGAN PANEL', { print_if_blank: 0 }),
    num('I.S.I.', '', 1.0, 1.2, '', 'COAGULATION, SUGAR & ORGAN PANEL', { print_if_blank: 0 }),
    txt('Remark', '', '', '', 0)
  ];
}

function buildAnaemiaParams(ironOnly = false) {
  const ironBlock = [
    num('Serum Iron', 'ug/dl', 60, 170, 'Ferrozine', 'TESTS OF USE IN ANAEMIA', { female_min: 50, female_max: 170 }),
    num('U.I.B.C.', 'ug/dl', 110, 370, 'Ferrozine', 'TESTS OF USE IN ANAEMIA'),
    num('T.I.B.C.', 'ug/dl', 250, 450, 'Calculated', 'TESTS OF USE IN ANAEMIA'),
    num('Transferrin Saturation', '%', 15, 50, 'Calculated', 'TESTS OF USE IN ANAEMIA'),
    num('Ferritin', 'ng/mL', 30, 400, 'CLIA', 'TESTS OF USE IN ANAEMIA', { female_min: 13, female_max: 150 })
  ];
  if (ironOnly) return ironBlock;

  return [
    num('Haemoglobin', 'gm%', 13.5, 17.0, '', 'HAEMOGLOBIN & R.B.C. INDICES', { female_min: 12.0, female_max: 16.0 }),
    num('Red Blood Cells', 'mill/cmm', 4.5, 5.5, '', 'HAEMOGLOBIN & R.B.C. INDICES', { female_min: 3.8, female_max: 4.8 }),
    num('P.C.V. (HCT)', '%', 40, 50, '', 'HAEMOGLOBIN & R.B.C. INDICES', { female_min: 36, female_max: 46 }),
    num('M.C.V.', 'fL', 83, 101, '', 'HAEMOGLOBIN & R.B.C. INDICES'),
    num('M.C.H.', 'pg', 27, 32, '', 'HAEMOGLOBIN & R.B.C. INDICES'),
    num('M.C.H.C.', '%', 31.5, 34.5, '', 'HAEMOGLOBIN & R.B.C. INDICES'),
    num('R.D.W.', '%', 11.5, 14.5, '', 'HAEMOGLOBIN & R.B.C. INDICES'),
    ...ironBlock,
    num('VITAMIN B - 12', 'pg/mL', 197, 771, 'CLIA', 'TESTS OF USE IN ANAEMIA'),
    num('Folic Acid', 'ng/mL', 3.8, 26.8, 'CLIA', 'TESTS OF USE IN ANAEMIA'),
    num('Reticulocytes Counts', '%', 0.5, 2.5, 'Supravital Stain', 'ABNORMAL HAEMOGLOBIN & R.B.C.'),
    sel('Sickling Phenomenon', POS_NEG_OPTS, 'TEST IS NEGATIVE', 'ABNORMAL HAEMOGLOBIN & R.B.C.'),
    num('Foetal Haemoglobin', '%', 0, 2.0, 'HPLC', 'ABNORMAL HAEMOGLOBIN & R.B.C.'),
    txt('HB. Electrophoresis', '', '', 'ABNORMAL HAEMOGLOBIN & R.B.C.', 0),
    txt('Comments', '', '', '', 0)
  ];
}

function buildPreOpMajorParams() {
  return [
    num('Haemoglobin', 'gm%', 13.5, 17.0, '', 'BLOOD COUNT & COAGULATION', { female_min: 12.0, female_max: 16.0 }),
    num('Total W.B.C.', '/cmm', 4000, 10000, '', 'BLOOD COUNT & COAGULATION'),
    num('Platelet Count', '/cmm', 150000, 400000, '', 'BLOOD COUNT & COAGULATION'),
    sel('Blood Group & Rh', BLOOD_GROUP_OPTS, '', 'BLOOD COUNT & COAGULATION'),
    num('Bleeding Time (BT)', 'min', 1, 5, "Duke's", 'BLOOD COUNT & COAGULATION'),
    num('Clotting Time (CT)', 'min', 3, 8, 'Capillary Tube', 'BLOOD COUNT & COAGULATION'),
    num('PT Patient', 'sec', 11, 15, '', 'BLOOD COUNT & COAGULATION'),
    num('PT Control', 'sec', 11, 14, '', 'BLOOD COUNT & COAGULATION'),
    num('INR', '', 0.8, 1.2, 'Calculated', 'BLOOD COUNT & COAGULATION'),
    num('APTT', 'sec', 24, 36, '', 'BLOOD COUNT & COAGULATION'),
    num('Random Blood Sugar (RBS)', 'mg/dL', 70, 140, 'GOD-POD', 'BLOOD SUGAR & URINE'),
    sel('Urine Sugar', URINE_GRADE_OPTS, 'ABSENT', 'BLOOD SUGAR & URINE', 0),
    sel('Urine Acetone', URINE_GRADE_OPTS, 'ABSENT', 'BLOOD SUGAR & URINE', 0),
    sel('Urine Albumin', URINE_GRADE_OPTS, 'ABSENT', 'BLOOD SUGAR & URINE', 0),
    num('Blood Urea', 'mg/dL', 15, 45, '', 'RENAL & LIVER SCREEN'),
    num('Serum Creatinine', 'mg/dL', 0.7, 1.3, '', 'RENAL & LIVER SCREEN', { female_min: 0.6, female_max: 1.1 }),
    num('Serum Sodium', 'mmol/L', 135, 145, '', 'RENAL & LIVER SCREEN'),
    num('Serum Potassium', 'mmol/L', 3.5, 5.1, '', 'RENAL & LIVER SCREEN'),
    num('Total Bilirubin', 'mg/dL', 0.2, 1.2, '', 'RENAL & LIVER SCREEN'),
    num('S.G.P.T. (ALT)', 'IU/L', 5, 45, '', 'RENAL & LIVER SCREEN'),
    sel('HIV I & II Antibody', REACTIVE_OPTS, 'NON REACTIVE', 'SEROLOGY / VIRAL SCREENING'),
    sel('HBsAg (Australia Antigen)', REACTIVE_OPTS, 'NON REACTIVE', 'SEROLOGY / VIRAL SCREENING'),
    sel('Anti-HCV', REACTIVE_OPTS, 'NON REACTIVE', 'SEROLOGY / VIRAL SCREENING'),
    sel('VDRL', REACTIVE_OPTS, 'NON REACTIVE', 'SEROLOGY / VIRAL SCREENING', 0),
    txt('Remarks', '', '', '', 0)
  ];
}

function buildPreOpMinorParams() {
  return [
    num('Haemoglobin', 'gm%', 13.5, 17.0, '', 'BLOOD COUNT & COAGULATION', { female_min: 12.0, female_max: 16.0 }),
    num('Total W.B.C.', '/cmm', 4000, 10000, '', 'BLOOD COUNT & COAGULATION'),
    num('Platelet Count', '/cmm', 150000, 400000, '', 'BLOOD COUNT & COAGULATION'),
    sel('Blood Group & Rh', BLOOD_GROUP_OPTS, '', 'BLOOD COUNT & COAGULATION'),
    num('Bleeding Time (BT)', 'min', 1, 5, "Duke's", 'BLOOD COUNT & COAGULATION'),
    num('Clotting Time (CT)', 'min', 3, 8, 'Capillary Tube', 'BLOOD COUNT & COAGULATION'),
    num('Random Blood Sugar (RBS)', 'mg/dL', 70, 140, 'GOD-POD', 'BLOOD SUGAR & RENAL'),
    sel('Urine Sugar', URINE_GRADE_OPTS, 'ABSENT', 'BLOOD SUGAR & RENAL', 0),
    sel('Urine Acetone', URINE_GRADE_OPTS, 'ABSENT', 'BLOOD SUGAR & RENAL', 0),
    num('Serum Creatinine', 'mg/dL', 0.7, 1.3, '', 'BLOOD SUGAR & RENAL', { female_min: 0.6, female_max: 1.1 }),
    sel('HIV I & II Antibody', REACTIVE_OPTS, 'NON REACTIVE', 'SEROLOGY / VIRAL SCREENING'),
    sel('HBsAg (Australia Antigen)', REACTIVE_OPTS, 'NON REACTIVE', 'SEROLOGY / VIRAL SCREENING'),
    sel('Anti-HCV', REACTIVE_OPTS, 'NON REACTIVE', 'SEROLOGY / VIRAL SCREENING', 0),
    txt('Remarks', '', '', '', 0)
  ];
}

function buildUrineAnalysisParams(sectionPrefix = '') {
  const sec = name => (sectionPrefix ? `${sectionPrefix} — ${name}` : name);
  return [
    sel('Sample', 'RANDOM,MORNING,24 HOURS,MIDSTREAM,CLEAN CATCH', 'RANDOM', '', 1, { default_value: 'RANDOM' }),

    // PHYSICAL EXAMINATION (Quantity is writable+presets; rest pure Dropdowns)
    combo('Quantity', '5,10,15,20,25,30,40,50,Q.I.,RANDOM', '20', sec('PHYSICAL EXAMINATION'), 1, { unit: 'ml', default_value: '20' }),
    sel('Colour', 'PALE YELLOW,STRAW,YELLOW,DARK YELLOW,AMBER,REDDISH,SMOKY,CLEAR COLOURLESS', 'PALE YELLOW', sec('PHYSICAL EXAMINATION'), 1, { default_value: 'PALE YELLOW' }),
    sel('Transperancy', 'CLEAR,S. TURBID,TURBID,HAZY,CLOUDY', 'CLEAR', sec('PHYSICAL EXAMINATION'), 1, { default_value: 'CLEAR' }),
    sel('Specific Gravity', URINE_SPGR_OPTS, '1.015', sec('PHYSICAL EXAMINATION'), 1, { default_value: '1.015' }),
    sel('pH', URINE_PH_OPTS, '6.0', sec('PHYSICAL EXAMINATION'), 1, { default_value: '6.0' }),
    sel('Deposits', 'NIL,ABSENT,SLIGHT,MODERATE,HEAVY,PRESENT (+),PRESENT (++),PRESENT (+++),PRESENT (++++)', 'NIL', sec('PHYSICAL EXAMINATION'), 0),

    // CHEMICAL EXAMINATION (All Dropdowns)
    sel('Albumin', URINE_GRADE_OPTS, 'ABSENT', sec('CHEMICAL EXAMINATION'), 1, { default_value: 'ABSENT' }),
    sel('Sugar', URINE_GRADE_OPTS, 'ABSENT', sec('CHEMICAL EXAMINATION'), 1, { default_value: 'ABSENT' }),
    sel('Acetone', URINE_GRADE_OPTS, 'ABSENT', sec('CHEMICAL EXAMINATION'), 1, { default_value: 'ABSENT' }),
    sel('Bile Salts', URINE_BILE_OPTS, 'ABSENT', sec('CHEMICAL EXAMINATION'), 1, { default_value: 'ABSENT' }),
    sel('Bile Pigments', URINE_BILE_OPTS, 'ABSENT', sec('CHEMICAL EXAMINATION'), 1, { default_value: 'ABSENT' }),
    sel('Urobilinogen', 'NORMAL,INCREASED (+),INCREASED (++),INCREASED (+++),INCREASED (++++)', 'NORMAL', sec('CHEMICAL EXAMINATION'), 0),
    sel('Occult Blood', URINE_NIL_PRES_OPTS, 'NIL', sec('CHEMICAL EXAMINATION'), 0),

    // MICROSCOPIC EXAMINATION (Pus, RBC, Epithelial, Crystals, Cast are Dropdown + Writable; rest pure Dropdowns)
    combo('Pus Cells / h.p.f.', URINE_MICRO_COUNT_OPTS, '0-1', sec('MICROSCOPIC EXAMINATION'), 1, { default_value: '0-1' }),
    combo('R.B.C. / h.p.f.', URINE_MICRO_COUNT_OPTS, 'NIL', sec('MICROSCOPIC EXAMINATION'), 1, { default_value: 'NIL' }),
    combo('Epithelial / h.p.f.', URINE_MICRO_COUNT_OPTS, '1-2', sec('MICROSCOPIC EXAMINATION'), 1, { default_value: '1-2' }),
    combo('Crystals / h.p.f.', URINE_CRYSTAL_OPTS, 'NIL', sec('MICROSCOPIC EXAMINATION'), 1, { default_value: 'NIL' }),
    sel('Amorphous Material', URINE_NIL_PRES_OPTS, 'NIL', sec('MICROSCOPIC EXAMINATION'), 1, { default_value: 'NIL' }),
    combo('Cast', URINE_CAST_OPTS, 'NIL', sec('MICROSCOPIC EXAMINATION'), 1, { default_value: 'NIL' }),
    sel('Bacteria', URINE_NIL_PRES_OPTS, 'NIL', sec('MICROSCOPIC EXAMINATION'), 1, { default_value: 'NIL' }),
    sel('Mucus', URINE_NIL_PRES_OPTS, 'NIL', sec('MICROSCOPIC EXAMINATION'), 1, { default_value: 'NIL' }),
    sel('Yeast', URINE_NIL_PRES_OPTS, 'NIL', sec('MICROSCOPIC EXAMINATION'), 1, { default_value: 'NIL' }),
    sel('Trichomonas', URINE_NIL_PRES_OPTS, 'NIL', sec('MICROSCOPIC EXAMINATION'), 1, { default_value: 'NIL' }),
    sel('Spermatozoa', URINE_NIL_PRES_OPTS, 'NIL', sec('MICROSCOPIC EXAMINATION'), 1, { default_value: 'NIL' }),
    sel('Fungus', URINE_NIL_PRES_OPTS, 'NIL', sec('MICROSCOPIC EXAMINATION'), 1, { default_value: 'NIL' }),

    // SPECIAL TESTS (All Dropdowns, Optional unless entered)
    sel('Porphobilinogen', URINE_NIL_PRES_OPTS, 'NIL', sec('SPECIAL TESTS'), 0),
    sel('B. J. Proteins', URINE_NIL_PRES_OPTS, 'NIL', sec('SPECIAL TESTS'), 0),
    sel('Chyluria', URINE_NIL_PRES_OPTS, 'NIL', sec('SPECIAL TESTS'), 0),
    sel('Cylindroids', URINE_NIL_PRES_OPTS, 'NIL', sec('SPECIAL TESTS'), 0),

    sel('Remarks', 'NORMAL URINE STUDY,URINARY TRACT INFECTION SUSPECTED,CORRELATE WITH URINE CULTURE,GLYCOSURIA NOTED,PROTEINURIA NOTED,MICROSCOPIC HEMATURIA,ACETONURIA PRESENT,REPEAT URINE EXAM ADVISED', '', '', 0),
    sel('Advice', 'CORRELATE CLINICALLY,URINE CULTURE & SENSITIVITY ADVISED,REPEAT URINE R/M ON FRESH MORNING SAMPLE,CHECK BLOOD SUGAR (FBS/PPBS)', '', '', 0)
  ];
}

function buildBodyProfileParams() {
  return [
    // 1. CBC + ESR + AEC + Blood Group
    num('Haemoglobin', 'gm%', 13.5, 17.0, 'Photometric', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP', { female_min: 12.0, female_max: 16.0 }),
    num('Total R.B.C.', 'mill/cmm', 4.5, 5.5, 'Impedance', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP', { female_min: 3.8, female_max: 4.8 }),
    num('Total W.B.C.', '/cmm', 4000, 10000, 'Impedance', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP'),
    num('Band Cells', '%', 0, 6, '', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP', { print_if_blank: 0 }),
    num('Neutrophils', '%', 50, 70, '', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP'),
    num('Lymphocytes', '%', 20, 40, '', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP'),
    num('Eosinophils', '%', 1, 6, '', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP'),
    num('Monocytes', '%', 2, 8, '', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP'),
    num('Basophils', '%', 0, 1, '', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP', { print_if_blank: 0 }),
    num('Absolute Neutrophils', '/cmm', 2000, 7000, 'Calculated', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP', { print_if_blank: 0 }),
    num('Absolute Lymphocytes', '/cmm', 1000, 3000, 'Calculated', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP', { print_if_blank: 0 }),
    num('Absolute Eosinophils (AEC)', '/cmm', 40, 440, 'Calculated', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP'),
    num('Absolute Monocytes', '/cmm', 200, 800, 'Calculated', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP', { print_if_blank: 0 }),
    num('Absolute Basophils', '/cmm', 0, 100, 'Calculated', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP', { print_if_blank: 0 }),
    num('PCV (HCT)', '%', 40, 50, '', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP', { female_min: 36, female_max: 46 }),
    num('MCV', 'fL', 83, 101, '', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP'),
    num('MCH', 'pg', 27, 32, '', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP'),
    num('MCHC', '%', 31.5, 34.5, '', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP'),
    num('RDW-CV', '%', 11.5, 14.5, '', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP'),
    num('Platelet Count', '/cmm', 150000, 400000, 'Impedance', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP'),
    num('MPV', 'fL', 6.5, 12.0, '', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP', { print_if_blank: 0 }),
    num('PDW', 'fL', 9.5, 12.5, '', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP', { print_if_blank: 0 }),
    num('ESR (1st Hour)', 'mm/1st hr', 0, 15, 'Westergren', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP', { female_min: 0, female_max: 20 }),
    sel('Blood Group & Rh', BLOOD_GROUP_OPTS, '', 'COMPLETE BLOOD COUNT (CBC), ESR & BLOOD GROUP'),

    // 2. Diabetes Profile (FBS + HbA1c)
    num('Fasting Blood Glucose (FBS)', 'mg/dL', 70, 100, 'GOD-POD Enzymatic', 'DIABETES PROFILE (FBS & HBA1C)'),
    sel('Urine Sugar (Fasting)', URINE_GRADE_OPTS, 'ABSENT', 'DIABETES PROFILE (FBS & HBA1C)', 0),
    sel('Urine Acetone (Fasting)', URINE_GRADE_OPTS, 'ABSENT', 'DIABETES PROFILE (FBS & HBA1C)', 0),
    num('HbA1c', '%', 4.0, 5.6, 'HPLC', 'DIABETES PROFILE (FBS & HBA1C)'),
    num('Estimated Average Glucose (eAG)', 'mg/dL', 70, 115, 'Calculated', 'DIABETES PROFILE (FBS & HBA1C)'),

    // 3. Vitamins & Thyroid (B12, D3, TFT)
    num('Vitamin B12', 'pg/mL', 197, 771, 'CLIA', 'VITAMINS (B12, D3) & THYROID PROFILE (TFT)'),
    num('25-OH Vitamin D3 (Total)', 'ng/mL', 30, 100, 'CLIA', 'VITAMINS (B12, D3) & THYROID PROFILE (TFT)'),
    num('T3 (Triiodothyronine)', 'ng/mL', 0.8, 2.0, 'CLIA', 'VITAMINS (B12, D3) & THYROID PROFILE (TFT)'),
    num('T4 (Thyroxine)', 'ug/dL', 5.1, 14.1, 'CLIA', 'VITAMINS (B12, D3) & THYROID PROFILE (TFT)'),
    num('TSH (Thyroid Stimulating Hormone)', 'uIU/mL', 0.27, 4.2, 'CLIA', 'VITAMINS (B12, D3) & THYROID PROFILE (TFT)'),

    // 4. Serology, Arthritis & Inflammation (HIV, HBsAg, RA, CRP, hs-CRP)
    sel('HIV I & II Antibody', REACTIVE_OPTS, 'NON REACTIVE', 'SEROLOGY & INFLAMMATION MARKERS'),
    sel('HBsAg (Australia Antigen)', REACTIVE_OPTS, 'NON REACTIVE', 'SEROLOGY & INFLAMMATION MARKERS'),
    num('Rheumatoid Factor (RA)', 'IU/mL', 0, 14, 'Turbidimetric', 'SEROLOGY & INFLAMMATION MARKERS'),
    num('CRP (Quantitative)', 'mg/L', 0, 6, 'Turbidimetric', 'SEROLOGY & INFLAMMATION MARKERS'),
    num('hs-CRP (High Sensitivity)', 'mg/L', 0, 3, 'Turbidimetric', 'SEROLOGY & INFLAMMATION MARKERS'),

    // 5. Whole Liver Function Test (LFT)
    num('Total Bilirubin', 'mg/dL', 0.2, 1.2, 'DPD / Jendrassik', 'LIVER FUNCTION TEST (WHOLE LFT)'),
    num('Direct Bilirubin', 'mg/dL', 0.0, 0.3, 'DPD / Jendrassik', 'LIVER FUNCTION TEST (WHOLE LFT)'),
    num('Indirect Bilirubin', 'mg/dL', 0.1, 1.0, 'Calculated', 'LIVER FUNCTION TEST (WHOLE LFT)'),
    num('S.G.P.T. (ALT)', 'IU/L', 5, 45, 'IFCC', 'LIVER FUNCTION TEST (WHOLE LFT)'),
    num('S.G.O.T. (AST)', 'IU/L', 5, 40, 'IFCC', 'LIVER FUNCTION TEST (WHOLE LFT)'),
    num('S. Alkaline Phosphates', 'U/L', 40, 130, 'PNPP', 'LIVER FUNCTION TEST (WHOLE LFT)'),
    num('G.G.T.P.', 'U/L', 8, 61, 'Szasz', 'LIVER FUNCTION TEST (WHOLE LFT)'),
    num('Total Protein', 'g/dL', 6.0, 8.3, 'Biuret', 'LIVER FUNCTION TEST (WHOLE LFT)'),
    num('Albumin', 'g/dL', 3.5, 5.2, 'BCG', 'LIVER FUNCTION TEST (WHOLE LFT)'),
    num('Globulin', 'g/dL', 2.0, 3.5, 'Calculated', 'LIVER FUNCTION TEST (WHOLE LFT)'),
    num('A.G. Ratio', ': 1', 1.0, 2.2, 'Calculated', 'LIVER FUNCTION TEST (WHOLE LFT)'),
    num('PT Patient', 'sec', 11, 15, 'Optical Clotting', 'LIVER FUNCTION TEST (WHOLE LFT)', { print_if_blank: 0 }),
    num('PT Control', 'sec', 11, 14, '', 'LIVER FUNCTION TEST (WHOLE LFT)', { print_if_blank: 0 }),
    num('INR', '', 0.8, 1.2, 'Calculated', 'LIVER FUNCTION TEST (WHOLE LFT)', { print_if_blank: 0 }),

    // 6. Whole Renal Function Test with Electrolytes & eGFR
    num('Blood Urea', 'mg/dl', 15, 45, 'Urease-GLDH', 'RENAL FUNCTION TEST WITH ELECTROLYTES & EGFR'),
    num('Blood Urea Nitrogen', 'mg/dl', 7, 21, 'Calculated', 'RENAL FUNCTION TEST WITH ELECTROLYTES & EGFR'),
    num('Serum Creatinine', 'mg/dl', 0.7, 1.3, 'Jaffe Kinetic', 'RENAL FUNCTION TEST WITH ELECTROLYTES & EGFR', { female_min: 0.6, female_max: 1.1 }),
    num('eGFR (CKD-EPI)', 'mL/min/1.73m2', 60, 130, 'CKD-EPI 2021', 'RENAL FUNCTION TEST WITH ELECTROLYTES & EGFR'),
    num('Serum Sodium', 'mmol/L', 135, 145, 'ISE', 'RENAL FUNCTION TEST WITH ELECTROLYTES & EGFR'),
    num('Serum Potassium', 'mmol/L', 3.5, 5.1, 'ISE', 'RENAL FUNCTION TEST WITH ELECTROLYTES & EGFR'),
    num('Serum Chloride', 'mmol/L', 98, 107, 'ISE', 'RENAL FUNCTION TEST WITH ELECTROLYTES & EGFR'),
    num('Bicarbonate', 'mmol/L', 22, 29, '', 'RENAL FUNCTION TEST WITH ELECTROLYTES & EGFR', { print_if_blank: 0 }),
    num('Serum Uric Acid', 'mg/dl', 3.5, 7.2, 'Uricase', 'RENAL FUNCTION TEST WITH ELECTROLYTES & EGFR', { female_min: 2.6, female_max: 6.0 }),
    num('Serum Calcium', 'mg/dl', 8.5, 10.5, 'Arsenazo III', 'RENAL FUNCTION TEST WITH ELECTROLYTES & EGFR'),
    num('Ionized Free Calcium', 'mmol/L', 1.12, 1.32, '', 'RENAL FUNCTION TEST WITH ELECTROLYTES & EGFR', { print_if_blank: 0 }),
    num('Serum Phosphorus', 'mg/dl', 2.5, 4.5, 'Molybdate UV', 'RENAL FUNCTION TEST WITH ELECTROLYTES & EGFR', { print_if_blank: 0 }),
    num('S. Acid Phosphotase', 'IU/L', 0, 5.5, '', 'RENAL FUNCTION TEST WITH ELECTROLYTES & EGFR', { print_if_blank: 0 }),
    num('Prostatic Fraction', 'IU/L', 0, 1.5, '', 'RENAL FUNCTION TEST WITH ELECTROLYTES & EGFR', { print_if_blank: 0 }),
    num('Serum Amylase', 'U/L', 28, 100, '', 'RENAL FUNCTION TEST WITH ELECTROLYTES & EGFR', { print_if_blank: 0 }),

    // 7. Lipid Profile
    num('Cholesterol', 'mg/dL', 125, 200, 'CHOD-PAP', 'LIPID PROFILE'),
    num('S. Triglycerides', 'mg/dL', 50, 150, 'GPO-PAP', 'LIPID PROFILE'),
    num('Total Lipid', 'mg/dL', 400, 800, 'Calculated', 'LIPID PROFILE', { print_if_blank: 0 }),
    num('HDL Cholesterol', 'mg/dL', 40, 60, 'Direct Enzymatic', 'LIPID PROFILE'),
    num('LDL Cholesterol (Calc.)', 'mg/dL', 0, 100, 'Friedewald', 'LIPID PROFILE'),
    num('LDL Cholesterol (Direct)', 'mg/dL', 0, 100, 'Direct Enzymatic', 'LIPID PROFILE', { print_if_blank: 0 }),
    num('Cholesterol : HDL ratio', ': 1', 0, 4.5, 'Calculated', 'LIPID PROFILE'),
    num('LDL chol/HDL chol ratio', ': 1', 0, 3.5, 'Calculated', 'LIPID PROFILE'),
    num('VLDL', 'mg/dL', 10, 30, 'Calculated', 'LIPID PROFILE'),
    num('Non HDL Cholesterol', 'mg/dL', 0, 130, 'Calculated', 'LIPID PROFILE'),
    num('APO-A1', 'mg/dL', 105, 205, 'Immunoturbidimetric', 'LIPID PROFILE', { print_if_blank: 0 }),
    num('APO-B', 'mg/dL', 55, 135, 'Immunoturbidimetric', 'LIPID PROFILE', { print_if_blank: 0 }),
    num('APO-A1 : B', '', 0.8, 2.0, 'Calculated', 'LIPID PROFILE', { print_if_blank: 0 }),

    // 8. Anemia & Iron Profile
    num('Serum Iron', 'ug/dl', 60, 170, 'Ferrozine', 'ANEMIA & IRON PROFILE', { female_min: 50, female_max: 170 }),
    num('U.I.B.C.', 'ug/dl', 110, 370, 'Ferrozine', 'ANEMIA & IRON PROFILE'),
    num('T.I.B.C.', 'ug/dl', 250, 450, 'Calculated', 'ANEMIA & IRON PROFILE'),
    num('Transferrin Saturation', '%', 15, 50, 'Calculated', 'ANEMIA & IRON PROFILE'),
    num('Ferritin', 'ng/mL', 30, 400, 'CLIA', 'ANEMIA & IRON PROFILE', { female_min: 13, female_max: 150 }),
    num('Folic Acid', 'ng/mL', 3.8, 26.8, 'CLIA', 'ANEMIA & IRON PROFILE'),
    num('Reticulocytes Counts', '%', 0.5, 2.5, 'Supravital Stain', 'ANEMIA & IRON PROFILE', { print_if_blank: 0 }),
    sel('Sickling Phenomenon', POS_NEG_OPTS, 'TEST IS NEGATIVE', 'ANEMIA & IRON PROFILE', 0),
    num('Foetal Haemoglobin', '%', 0, 2.0, 'HPLC', 'ANEMIA & IRON PROFILE', { print_if_blank: 0 }),

    // 9. Urine Routine & Microscopy (URINE R/M — Full Dropdowns)
    ...buildUrineAnalysisParams('URINE R/M')
  ];
}

export function applyClinicalProfileTemplates(db, computeRefRangeText, evaluateFlag) {
  // Ensure PREGNANCY PROFILE also exists as an in-house selectable profile test
  const hasPregProf = db.prepare(`SELECT id FROM tests WHERE code = 'PREGNANCYP'`).get();
  if (!hasPregProf) {
    db.prepare(`
      INSERT INTO tests (code, name, department, sample_type, price, tat, notes, is_active)
      VALUES ('PREGNANCYP', 'PREGNANCY PROFILE', 'Clinical Pathology', 'MULTIPLE', 1200, 'Same Day', 'ANC / Pregnancy Panel', 1)
    `).run();
  }

  // Keep BODY PROFILE selectable as a Comprehensive Health Profile and remove hardcoded standalone parameters so user links tests from Test Master
  db.prepare(`UPDATE tests SET department = 'Health Profile', sample_type = 'MULTIPLE', is_outsource_default = 0 WHERE code IN ('BODYPROFIL','BODYPROFILE','BODYPROF2','BODYPROF3','BODYPROF4','BODYPROF5','HEALTHPROF')`).run();

  const clearBodyCodes = ['BODYPROFIL', 'BODYPROFILE', 'BODYPROF2', 'BODYPROF3', 'BODYPROF4', 'BODYPROF5', 'HEALTHPROF'];
  for (const code of clearBodyCodes) {
    const bt = db.prepare('SELECT id FROM tests WHERE code = ?').get(code);
    if (!bt) continue;
    // Remove hardcoded multi-param body dumps (user links existing tests cleanly via Test Master)
    const pCount = db.prepare('SELECT COUNT(*) as c FROM test_parameters WHERE test_id = ?').get(bt.id).c;
    if (pCount > 0) {
      db.prepare('DELETE FROM test_parameters WHERE test_id = ?').run(bt.id);
      // Clear any empty PENDING results on pending registrations of this unlinked profile
      const pendingRTs = db.prepare(`SELECT id FROM registration_tests WHERE test_id = ? AND result_status = 'PENDING'`).all(bt.id);
      for (const rt of pendingRTs) {
        const hasVal = db.prepare(`SELECT COUNT(*) as c FROM report_results WHERE registration_test_id = ? AND TRIM(result_value) != ''`).get(rt.id).c;
        if (hasVal === 0) {
          db.prepare('DELETE FROM report_results WHERE registration_test_id = ?').run(rt.id);
        }
      }
    }
  }

  const profileMap = {
    LFT: buildLftParams(false),
    LFTBILISGO: buildLftParams(true),
    KFT: buildRftParams(),
    RFTURCRTPR: buildRftParams(),
    LIPID: buildLipidParams(false),
    LIPIDPROFI: buildLipidParams(false),
    LIPIDPRO2: buildLipidParams(true),
    ANCPROFILE: buildPregnancyParams(),
    PREGNANCYP: buildPregnancyParams(),
    ANEMIAPROF: buildAnaemiaParams(false),
    IRONDEFICI: buildAnaemiaParams(false),
    IRONPROFIL: buildAnaemiaParams(true),
    PREOPERATI: buildPreOpMajorParams(),
    PREOPERA2: buildPreOpMinorParams(),
    URINE: buildUrineAnalysisParams(''),
    BLOODGROUP: [sel('Blood Group & Rh', BLOOD_GROUP_OPTS, '', '')],
    URINEBSBP: [
      sel('Bile Salts', URINE_BILE_OPTS, 'ABSENT', 'CHEMICAL EXAMINATION'),
      sel('Bile Pigments', URINE_BILE_OPTS, 'ABSENT', 'CHEMICAL EXAMINATION')
    ],
    URINEPH: [sel('pH', URINE_PH_OPTS, '6.0', 'PHYSICAL EXAMINATION')],
    SPCIFICGRA: [sel('Specific Gravity', URINE_SPGR_OPTS, '1.015', 'PHYSICAL EXAMINATION')],
    URINEFORRB: [combo('R.B.C. / h.p.f.', URINE_MICRO_COUNT_OPTS, 'NIL', 'MICROSCOPIC EXAMINATION')],
    URINEBENCE: [sel('B. J. Proteins', URINE_NIL_PRES_OPTS, 'NIL', 'SPECIAL TESTS')],
    URINEALBUM: [sel('Albumin', URINE_GRADE_OPTS, 'ABSENT', 'CHEMICAL EXAMINATION')],
    URINEPORBH: [sel('Porphobilinogen', URINE_NIL_PRES_OPTS, 'NIL', 'SPECIAL TESTS')]
  };

  // Rename ANCPROFILE & ANEMIAPROF test names cleanly if still abbreviated, keeping codes intact
  db.prepare(`UPDATE tests SET name = 'PREGNANCY PROFILE (ANC)' WHERE code = 'ANCPROFILE' AND name = 'ANC PROFILE'`).run();
  db.prepare(`UPDATE tests SET name = 'ANAEMIA DIAGNOSTIC PROFILE' WHERE code = 'ANEMIAPROF' AND name LIKE 'ANEMIA PROFILE%'`).run();

  const insParam = db.prepare(`
    INSERT INTO test_parameters (
      test_id, sort_order, name, unit, input_type, options,
      male_min, male_max, female_min, female_max, child_min, child_max,
      normal_text, default_value, method, section_name, print_if_blank
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const updParam = db.prepare(`
    UPDATE test_parameters SET
      sort_order = ?, name = ?, unit = ?, input_type = ?, options = ?,
      male_min = ?, male_max = ?, female_min = ?, female_max = ?, child_min = ?, child_max = ?,
      normal_text = ?, default_value = ?, method = ?, section_name = ?, print_if_blank = ?
    WHERE id = ?
  `);

  for (const [code, specs] of Object.entries(profileMap)) {
    const tRow = db.prepare('SELECT id FROM tests WHERE code = ?').get(code);
    if (!tRow) continue;
    const existing = db.prepare('SELECT * FROM test_parameters WHERE test_id = ? ORDER BY sort_order ASC, id ASC').all(tRow.id);

    const alreadySynced =
      existing.length === specs.length &&
      specs.every((sp, i) => existing[i]?.name === sp.name && existing[i]?.input_type === sp.input_type && existing[i]?.options === (sp.options || '') && existing[i]?.section_name === (sp.section_name || '') && (existing[i]?.default_value || '') === (sp.default_value || ''));
    if (alreadySynced) continue;

    specs.forEach((sp, idx) => {
      const sort = idx + 1;
      const match = existing.find(ep => ep.name.toLowerCase() === sp.name.toLowerCase()) || (existing.length === 1 && idx === 0 ? existing[0] : null);
      if (match) {
        updParam.run(
          sort, sp.name, sp.unit || '', sp.input_type, sp.options || '',
          sp.male_min, sp.male_max, sp.female_min, sp.female_max, sp.child_min, sp.child_max,
          sp.normal_text || '', sp.default_value || '', sp.method || '', sp.section_name || '', sp.print_if_blank ?? 1,
          match.id
        );
      } else {
        insParam.run(
          tRow.id, sort, sp.name, sp.unit || '', sp.input_type, sp.options || '',
          sp.male_min, sp.male_max, sp.female_min, sp.female_max, sp.child_min, sp.child_max,
          sp.normal_text || '', sp.default_value || '', sp.method || '', sp.section_name || '', sp.print_if_blank ?? 1
        );
      }
    });

    // Remove obsolete placeholder/legacy parameters no longer in specs (except if already referenced with values)
    const specNames = new Set(specs.map(s => s.name.toLowerCase()));
    const freshParams = db.prepare('SELECT * FROM test_parameters WHERE test_id = ?').all(tRow.id);
    for (const fp of freshParams) {
      if (!specNames.has(fp.name.toLowerCase())) {
        db.prepare('DELETE FROM test_parameters WHERE id = ?').run(fp.id);
      }
    }

    // Sync existing pending/active registration_tests for this profile while preserving any entered values
    const finalParams = db.prepare('SELECT * FROM test_parameters WHERE test_id = ? ORDER BY sort_order ASC, id ASC').all(tRow.id);
    const rts = db.prepare(`
      SELECT rt.id, r.gender, r.age, r.age_unit
      FROM registration_tests rt
      JOIN registrations r ON rt.registration_id = r.id
      WHERE rt.test_id = ?
    `).all(tRow.id);

    const insRR = db.prepare(`
      INSERT INTO report_results (
        registration_test_id, parameter_id, section_name, parameter_name, sort_order, result_value, unit, ref_range, flag, method
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const rt of rts) {
      const oldRows = db.prepare('SELECT * FROM report_results WHERE registration_test_id = ?').all(rt.id);
      const valByName = new Map();
      for (const o of oldRows) {
        const v = String(o.result_value || '').trim();
        if (!v) continue;
        const lowName = o.parameter_name.toLowerCase();
        valByName.set(lowName, v);
        // Preserve legacy Urine R/M parameter values cleanly after upgrading to full dropdowns
        if (lowName === 'colour') valByName.set('colour', v.toUpperCase());
        if (lowName === 'appearance' || lowName === 'transparency') valByName.set('transperancy', v.toUpperCase());
        if (lowName === 'urine protein / albumin') valByName.set('albumin', v === 'Nil' ? 'ABSENT' : v.toUpperCase());
        if (lowName === 'urine sugar / glucose') valByName.set('sugar', v === 'Nil' ? 'ABSENT' : v.toUpperCase());
        if (lowName === 'rbcs' || lowName === 'r.b.c.') valByName.set('r.b.c. / h.p.f.', v.toUpperCase() === 'NIL' ? 'NIL' : v);
        if (lowName === 'pus cells') valByName.set('pus cells / h.p.f.', v);
        if (lowName === 'epithelial cells' || lowName === 'epithelial') valByName.set('epithelial / h.p.f.', v);
        if (lowName === 'crystals') valByName.set('crystals / h.p.f.', v);
        if (lowName === 'amorphous') valByName.set('amorphous material', v);
      }
      db.prepare('DELETE FROM report_results WHERE registration_test_id = ?').run(rt.id);
      for (const p of finalParams) {
        const val = valByName.get(p.name.toLowerCase()) ?? (p.default_value || '');
        const refRange = computeRefRangeText(p, rt.gender, rt.age, rt.age_unit);
        const flag = val ? evaluateFlag(val, p, rt.gender, rt.age, rt.age_unit) : '';
        insRR.run(rt.id, p.id, p.section_name || '', p.name, p.sort_order, val, p.unit || '', refRange, flag, p.method || '');
      }
    }
  }
}
