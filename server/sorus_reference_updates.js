const GLUCOSE_NOTE = `Note:
An individual may show higher fasting glucose levels in comparison to postprandial glucose levels due to the following reasons:
The glycaemic index and response to food consumed, Changes in body composition, Increased insulin response and sensitivity, Alimentary hypoglycemia, Renal glycosuria, Effect of oral hypoglycaemics & Insulin treatment.`;

const HBA1C_NOTE = `Degree of Glucose Control Normal Range:
* High risk of developing long term complication such as retinopathy, nephropathy, neuropathy, cardiopathy, etc.
* Some danger of hypoglycemic reaction in Type I diabetics.
* Some glucose intolerant individuals and "subclinical" diabetics may demonstrate HbA1c levels in this area.

EXPLANATION:
* Total haemoglobin A1c is continuously synthesised in the red blood cell throughout its 120 days life span. The concentration of HbA1c in the cell reflects the average blood glucose concentration it encounters.
* The level of HbA1c increases proportionately in patients with uncontrolled diabetes. It reflects the average blood glucose concentration over an extended time period and remains unaffected by short-term fluctuations in blood glucose levels.
* The measurement of HbA1c can serve as a convenient test for evaluating the adequacy of diabetic control and in preventing various diabetic complications. Because the average half life of a red blood cell is sixty days, HbA1c has been accepted as a measurement which reflects the mean daily blood glucose concentration, better than fasting blood glucose determination, and the degree of carbohydrate imbalance over the preceding two months.
* It may also provide a better index of control of the diabetic patient without resorting to glucose loading procedures.

Note:
Presence of Hemoglobin variants and/or conditions that affect red cell turnover must be considered, particularly when the HbA1C result does not correlate with the patient's blood glucose levels.
HbA1c assay Interferences:
Hemoglobin variants, elevated fetal hemoglobin (HbF) and chemically modified derivatives of hemoglobin (e.g. carbamylated Hb in patients with renal failure) can affect the accuracy of HbA1c measurements.
FACTORS THAT AFFECT INTERPRETATION OF HBA1C RESULTS:
Any condition that shortens erythrocyte survival or decreases mean erythrocyte age (e.g., recovery from acute blood loss, hemolytic anemia, HbSS, HbCC, and HbSC) will falsely lower HbA1c test results regardless of the assay method used. Iron deficiency anemia is associated with higher HbA1c.`;

const LIPID_NOTE = `• Triglycerides: When triglycerides are very high greater than 1000 mg/dL, there is a risk of developing pancreatitis in children and adults. Triglycerides change dramatically in response to meals, increasing as much as 5 to 10 times higher than fasting levels just a few hours after eating. Even fasting levels vary considerably day to day. Therefore, modest changes in fasting triglycerides measured on different days are not considered to be abnormal.
• HDL-Cholesterol: HDL-C is considered to be beneficial, the so-called "good" cholesterol, because it removes excess cholesterol from tissues and carries it to the liver for disposal. If HDL-C is less than 40 mg/dL for men and less than 50 mg/dL for women, there is an increased risk of heart disease that is independent of other risk factors, including the LDL-C level. The NCEP guidelines suggest that an HDL cholesterol value greater than 60 mg/dL is protective and should be treated as a negative risk factor.
• LDL-Cholesterol: Desired goals for LDL-C levels change based on individual risk factors. For young adults, less than 120 mg/dL is acceptable. Values between 120-159 mg/dL are considered Borderline high. Values greater than 160 mg/dL are considered high. Low levels of LDL cholesterol may be seen in people with an inherited lipoprotein deficiency and in people with hyperthyroidism, infection, inflammation, or cirrhosis.`;

const LFT_NOTE = `Note:
1. In an asymptomatic patient, Non alcoholic fatty liver disease (NAFLD) is the most common cause of increased AST, ALT levels. NAFLD is considered as hepatic manifestation of metabolic syndrome.
2. In most type of liver disease, ALT activity is higher than that of AST; exception may be seen in Alcoholic Hepatitis, Hepatic Cirrhosis, and Liver neoplasia.
3. In known cases of Chronic Liver disease due to Viral Hepatitis B & C, Alcoholic liver disease or NAFLD, Enhanced liver fibrosis (ELF) test may be used to evaluate liver fibrosis.
4. In a patient with Chronic Liver disease, AFP and Des-gamma carboxyprothrombin (DCP)/PIVKA II can be used to assess risk for development of Hepatocellular Carcinoma.`;

const RFT_NOTE = `Interpretation:
A renal function panel could be ordered when a patient has risk factors for kidney dysfunction such as high blood pressure (hypertension), diabetes, cardiovascular disease, obesity, elevated cholesterol, or a family history of kidney disease. A renal function panel may also be ordered when someone has signs and symptoms of kidney disease, though early kidney disease often does not cause any noticeable symptoms. It may be initially detected through routine blood or urine testing. Renal function panel results are not diagnostic but rather indicate that there may be a problem with the kidneys and that further testing is required to make a diagnosis and determine the cause. Results of the panel are usually considered together, rather than separately. Individual test result can be abnormal due to causes other than kidney disease, but taken together with risks and signs and symptoms, they may give an indication of whether kidney disease is present.`;

const ANEMIA_NOTE = `Interpretation:
1. Measurements of serum iron, TIBC, and the percentage of iron saturation of transferrin are useful screening tests for iron deficiency anemia.
2. However, serum iron exhibits significant diurnal variation and may transiently rise or reach reference values after dietary or iron supplements & post blood transfusion.
3. The diagnostic specificity of a low serum iron for iron deficiency is lost in the presence of acute & chronic inflammatory processes as the concentrations of iron and transferrin in the serum are significantly affected, and fall rapidly as part of the acute phase response irrespective of the iron stores status in the body.
4. Hence, concurrent measurement of the markers mentioned in the interpretative table along with serum iron studies improves the diagnostic specificity for iron deficiency anemia & also provides a reliable workup for microcytic hypochromic anemia.`;

const HIV_NOTE = `Additional Information:
1. A NON REACTIVE result implies that no Anti HIV-1 or HIV-2 antibodies have been detected in the sample by this method. This means that either the patient has not been exposed to HIV-1 or HIV-2 infection or the sample has been tested during the "WINDOW PHASE" (before the development of detectable levels of antibodies).
2. A PROVISIONALLY REACTIVE / BORDERLINE REACTIVE result suggests possibility of HIV-1 or/and HIV-2 infection. However these results must be verified by confirmatory WESTERN BLOT/HIV PCR method before declaring the patient positive for HIV-1 or HIV-2 infection.
3. Very high levels of IgM Antibodies or Anti-HLA ABC and DR Antibodies can give false positive reaction. **Pre & Post test counselling for HIV testing is responsibility of referring Physician.`;

const THYROID_NOTE = `1. Triiodothyronine (T3) is produced by the thyroid gland and along with thyroxine (T4) help control the rate at which the body uses energy. Elevated T3 denote hyperthyroidism while low levels indicate hypothyroidism.
2. The most common causes of thyroid dysfunction are related to autoimmune disorders. Graves disease causes hyperthyroidism, but it can also be caused by thyroiditis, thyroid cancer, and excessive production of TSH. Total T3 is used to assess thyroid function.
3. Elevated T4 levels may indicate hyperthyroidism. They may also indicate other thyroid problems, such as thyroiditis or toxic multinodular goiter. Abnormally low levels of T4 may indicate: dietary issues, such as fasting, malnutrition, or an iodine deficiency, medications that affect protein levels, hypothyroidism, illness, excessive production of TSH.
4. Thyroid-stimulating hormone (TSH) stimulates the production and release of T4 (primarily) and T3. They help control the rate at which the body uses energy and are regulated by a feedback system. Most of the T4 circulates in the blood bound to protein, while a small percentage is free (not bound).

Pregnant Populations Reference interval :
TSH:  1st Trimester: 0.09 to 2.83 mIU/mL  |  2nd Trimester: 0.20 to 2.79 mIU/mL  |  3rd Trimester: 0.31 to 2.90 mIU/mL
T3:   1st Trimester: 0.96 to 1.94 ng/mL   |  2nd Trimester: 1.18 to 2.79 ng/mL   |  3rd Trimester: 1.18 to 3.05 ng/mL
T4:   1st Trimester: 6.08 to 15.72 ug/dL  |  2nd Trimester: 8.20 to 17.46 ug/dL  |  3rd Trimester: 9.24 to 23.02 ug/dL`;

const VITB12_NOTE = `1. Interpretation of the result should be considered in relation to clinical circumstances.
2. It is recommended to consider supplementary testing with plasma Methylmalonic acid (MMA) or plasma homocysteine levels to determine biochemical cobalamin deficiency in presence of clinical suspicion of deficiency but indeterminate levels. Homocysteine levels are more sensitive but MMA is more specific.
3. False increase in Vitamin B12 levels may be observed in patients with intrinsic factor blocking antibodies, MMA measurement should be considered in such patients.
4. The concentration of Vitamin B12 obtained with different assay methods cannot be used interchangeably due to differences in assay methods and reagent specificity.`;

const VITD_NOTE = `Note:
· The assay measures both D2 (Ergocalciferol) and D3 (Cholecalciferol) metabolites of vitamin D.
· 25 (OH)D is influenced by sunlight, latitude, skin pigmentation, sunscreen use and hepatic function.
· It shows seasonal variation, with values being 40-50% lower in winter than in summer.
· Levels vary with age and are increased in pregnancy.
Comments:
Vitamin D promotes absorption of calcium and phosphorus and mineralization of bones and teeth. Deficiency in children causes Rickets and in adults leads to Osteomalacia. It can also lead to Hypocalcemia and Tetany. Vitamin D status is best determined by measurement of 25 hydroxy vitamin D, as it is the major circulating form and has longer half life (2-3 weeks) than 1,25 Dihydroxy vitamin D (5-8 hrs).
Decreased Levels:
· Inadequate exposure to sunlight · Dietary deficiency · Vitamin D malabsorption · Severe Hepatocellular disease · Drugs like Anticonvulsants · Nephrotic syndrome
Increased levels:
Vitamin D intoxication`;

const PT_NOTE = `Note
1. INR is the parameter of choice in monitoring adequacy of oral anticoagulant therapy. Appropriate therapeutic range varies with the disease and treatment intensity
2. Prolonged INR suggests potential bleeding disorder / bleeding complications
3. Results should be clinically correlated
4. Test conducted on Citrated plasma

Recommended Therapeutic range for Oral Anticoagulant therapy
INR 2.0-3.0 :
• Treatment of Venous thrombosis & Pulmonary embolism
• Prophylaxis of Venous thrombosis (High risk surgery)
• Prevention of systemic embolism in tissue heart valves, AMI, Valvular heart disease & Atrial fibrillation
• Bileaflet mechanical valve in aortic position
INR 2.5-3.5:
• Mechanical prosthetic valves
• Systemic recurrent emboli

Comments
Prothrombin time measures the extrinsic coagulation pathway which consists of activated Factor VII (VIIa), Tissue factor and Proteins of the common pathway (Factors X, V, II & Fibrinogen). This assay is used to control long term oral anticoagulant therapy, evaluation of liver function & to evaluate coagulation disorders specially factors involved in the extrinsic pathway like Factors V, VII, X, Prothrombin & Fibrinogen.`;

const UNIT_GROUPS = [
  ['g/dl', 'gm%', 'gm/dl', '%'],
  ['mg/dl', 'mg%'],
  ['ug/dl', 'µg/dl', 'mcg/dl'],
  ['u/l', 'iu/l'],
  ['/cmm', 'cells/cmm', 'cells/cu.mm', '/ul', '/µl'],
  ['million/cmm', 'mill/cmm', 'million/ul', 'million/µl'],
  ['%', '% of total hb'],
  ['miu/l', 'uiu/ml', 'µiu/ml'],
  ['ratio', ': 1', '']
];

function unitsCompatible(oldUnit, newUnit, paramName = '') {
  const a = String(oldUnit || '').trim().toLowerCase();
  const b = String(newUnit || '').trim().toLowerCase();
  if (!a || a === b) return true;
  // Ratio / blank unit normalization
  if (b === '' && (a === ': 1' || a === 'ratio')) return true;
  // MCHC is reported in % or g/dL on identical 31.5 - 34.5 numerical scale
  if (a === '%' && b === 'g/dl') return String(paramName).toLowerCase().includes('mchc');
  for (const grp of UNIT_GROUPS) {
    if (grp.includes(a) && grp.includes(b)) {
      if (grp.includes('%') && grp.includes('g/dl') && a !== b) {
        return String(paramName).toLowerCase().includes('mchc');
      }
      return true;
    }
  }
  return false;
}

export function applySorusReferenceUpdates(db, computeRefRangeText, evaluateFlag) {
  db.exec(`CREATE TABLE IF NOT EXISTS app_migrations (key TEXT PRIMARY KEY, applied_at TEXT DEFAULT CURRENT_TIMESTAMP)`);
  const migKey = 'sorus_pdf_notes_ranges_methods_v4';
  const already = db.prepare('SELECT key FROM app_migrations WHERE key = ?').get(migKey);
  if (!already) {

  // 1. Update test-level clinical notes
  const testNotesByCodes = [
    { codes: ['FBS', 'PPBS', 'RBS', 'FBSPPBS', 'FBSPP2BS', 'SIMULTENEO', 'GLUCOSEFBS'], notes: GLUCOSE_NOTE },
    { codes: ['HBA1C'], notes: HBA1C_NOTE },
    { codes: ['LIPID', 'LIPIDPROFI', 'LIPIDPRO2'], notes: LIPID_NOTE },
    { codes: ['LFT', 'LFTBILISGO'], notes: LFT_NOTE },
    { codes: ['KFT', 'RFTURCRTPR'], notes: RFT_NOTE },
    { codes: ['ANEMIAPROF', 'IRONDEFICI', 'IRONPROFIL'], notes: ANEMIA_NOTE },
    { codes: ['HIVRAPID', 'HIVSCREEN', 'HIVSCREE2', 'HIVELISA'], notes: HIV_NOTE },
    { codes: ['TFT', 'T3TSH', 'T4TSH', 'TSH', 'TSHBO'], notes: THYROID_NOTE },
    { codes: ['VITB12'], notes: VITB12_NOTE },
    { codes: ['VITD'], notes: VITD_NOTE }
  ];

  const updTestNote = db.prepare('UPDATE tests SET notes = ? WHERE code = ?');
  for (const entry of testNotesByCodes) {
    for (const c of entry.codes) updTestNote.run(entry.notes, c);
  }

  // 2. Parameter-level specs matching the 15-page reference PDF
  const paramSpecs = [
    // --- CBC & Variants ---
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n.includes('haemoglobin') || n.includes('hemoglobin'), unit: 'g/dL', m: [13.0, 17.0], f: [12.0, 15.5], c: [11.5, 14.5], method: 'SLS-hemoglobin method', clearNormalText: true },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: (n, p) => (p.section_name || '').toUpperCase() !== 'SMEAR STUDY' && (n.includes('total rbc') || n === 'rbc count' || (n === 'rbc' && p.input_type === 'number')), unit: 'million/cmm', m: [4.5, 5.5], f: [4.0, 5.2], c: [4.0, 5.2], method: 'Direct Current Detection', clearNormalText: true },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: (n, p) => (p.section_name || '').toUpperCase() === 'SMEAR STUDY' && n === 'rbc', unit: '', m: [null, null], f: [null, null], c: [null, null], normal_text: 'NORMOCYTIC, NORMOCHROMIC', method: '' },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n === 'pcv' || n.includes('pcv /') || n.includes('pcv('), unit: '%', m: [40, 50], f: [36, 46], c: [34, 42], method: 'Calculated', clearNormalText: true },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n === 'mcv' || n === 'm.c.v.', unit: 'fL', m: [83, 101], f: [83, 101], c: [76, 94], method: 'Calculated', clearNormalText: true },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n === 'mch' || n === 'm.c.h.', unit: 'pg', m: [27, 32], f: [27, 32], c: [25, 31], method: 'Calculated', clearNormalText: true },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n === 'mchc' || n === 'm.c.h.c.', unit: 'g/dL', m: [31.5, 34.5], f: [31.5, 34.5], c: [31.5, 34.5], method: 'Calculated', clearNormalText: true },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n === 'rdw' || n === 'rdw-cv' || n === 'r.d.w.', unit: '%', m: [11.5, 14.5], f: [11.5, 14.5], c: [11.5, 14.5], method: 'Calculated', clearNormalText: true },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n === 'pdw', unit: 'fL', m: [9, 17], f: [9, 17], c: [9, 17], method: 'Calculated', clearNormalText: true },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n.includes('platelet count'), unit: '/cmm', m: [150000, 410000], f: [150000, 410000], c: [150000, 410000], method: 'Direct Current Detection', normal_text: '' },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n === 'mpv', unit: 'fL', m: [7.5, 11.5], f: [7.5, 11.5], c: [7.5, 11.5], method: 'Calculated', clearNormalText: true },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n.includes('total wbc'), unit: 'cells/cu.mm', m: [4000, 10000], f: [4000, 10000], c: [5000, 13000], method: 'Flowcytometry', clearNormalText: true },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n === 'neutrophils', unit: '%', m: [38, 70], f: [38, 70], c: [35, 70], method: 'Flowcytometry' },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n === 'lymphocytes', unit: '%', m: [20, 45], f: [20, 45], c: [25, 55], method: 'Flowcytometry' },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n === 'eosinophils', unit: '%', m: [0, 6], f: [0, 6], c: [0, 6], method: 'Flowcytometry' },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n === 'monocytes', unit: '%', m: [2, 8], f: [2, 8], c: [2, 8], method: 'Flowcytometry' },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n === 'basophils', unit: '%', m: [0, 1], f: [0, 1], c: [0, 1], method: 'Flowcytometry' },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n.includes('absolute neutrophils'), unit: '/cmm', m: [2000, 7000], f: [2000, 7000], c: [2000, 7000], method: 'Calculated' },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n.includes('absolute lymphocytes'), unit: '/cmm', m: [1000, 3000], f: [1000, 3000], c: [1000, 3000], method: 'Calculated' },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n.includes('absolute eosinophils'), unit: '/cmm', m: [20, 500], f: [20, 500], c: [20, 500], method: 'Calculated' },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n.includes('absolute monocytes'), unit: '/cmm', m: [200, 1000], f: [200, 1000], c: [200, 1000], method: 'Calculated' },
    { codes: ['CBC', 'CBCMPPLT', 'CBCMPPLTES', 'CBCPLAIN', 'CBCRUN', 'CBCESR'], match: n => n.includes('absolute basophils'), unit: '/cmm', m: [0, 100], f: [0, 100], c: [0, 100], method: 'Calculated' },
    { codes: ['AEC'], match: n => n.includes('aec') || n.includes('eosinophil'), unit: '/cmm', m: [20, 500], f: [20, 500], c: [20, 500], method: 'Calculated / Flowcytometry' },

    // --- Blood Glucose (strictly exclude Urine Sugar / Urine Acetone!) ---
    {
      codes: ['FBS', 'FBSPPBS', 'FBSPP2BS', 'GLUCOSEFBS'],
      match: n => !n.includes('urine') && n.includes('fasting'),
      unit: 'mg/dL', m: [70, 100], f: [70, 100], c: [70, 100],
      rangeText: 'Fasting: <100 mg/dL\nImpaired tolerance: 100-125 mg/dL\nDiabetes Mellitus: >126 mg/dL',
      method: 'Hexokinase'
    },
    {
      codes: ['PPBS', 'FBSPPBS', 'FBSPP2BS', 'GLUCOSEFBS'],
      match: n => !n.includes('urine') && (n.includes('post prandial') || n.includes('pp2bs')),
      unit: 'mg/dL', m: [70, 140], f: [70, 140], c: [70, 140],
      rangeText: 'PP2BS : <140 mg/dL\nImpaired tolerance: 140-199 mg/dL\nDiabetes Mellitus: >200 mg/dL',
      method: 'Hexokinase'
    },
    {
      codes: ['RBS', 'SIMULTENEO', 'GLUCOSEFBS'],
      match: n => !n.includes('urine') && (n.includes('random blood sugar') || n.includes('simultaneous')),
      unit: 'mg/dL', m: [70, 140], f: [70, 140], c: [70, 140],
      rangeText: 'RBS : < 200 mg/dL\nDiabetes >= 200 mg/dL',
      method: 'Hexokinase'
    },
    {
      codes: ['FBS', 'PPBS', 'RBS', 'FBSPPBS', 'FBSPP2BS', 'SIMULTENEO', 'GLUCOSEFBS'],
      match: n => n.includes('urine'),
      unit: '', m: [null, null], f: [null, null], c: [null, null],
      normal_text: 'ABSENT', rangeText: '', method: ''
    },

    // --- HbA1c ---
    {
      codes: ['HBA1C'],
      match: n => n === 'hba1c' || n.includes('hb a1c'),
      unit: '% of Total Hb', m: [4.0, 5.6], f: [4.0, 5.6], c: [4.0, 5.6],
      rangeText: 'Normal : < 5.7 %\nPre Diabetes : 5.7 to 6.4 %\nDiabetes: >=6.5 %',
      method: 'HPLC'
    },
    {
      codes: ['HBA1C'],
      match: n => n.includes('estimated average glucose') || n.includes('mean blood glucose'),
      unit: 'mg/dL', m: [70, 117], f: [70, 117], c: [70, 117],
      method: 'Calculated'
    },

    // --- Lipid Profile ---
    {
      codes: ['LIPID', 'LIPIDPROFI', 'LIPIDPRO2'],
      match: n => (n === 'cholesterol' || n === 'total cholesterol'),
      unit: 'mg/dL', m: [0, 200], f: [0, 200], c: [0, 170],
      rangeText: 'Desirable : < 200.0\nBorderline High : 200-239\nHigh : > 240.0',
      method: 'Enzymatic (CHOD-POD)'
    },
    {
      codes: ['LIPID', 'LIPIDPROFI', 'LIPIDPRO2'],
      match: n => n.includes('triglyceride'),
      unit: 'mg/dL', m: [0, 150], f: [0, 150], c: [0, 130],
      rangeText: 'Normal : < 150.0\nBorderline : 150-199\nHigh : 200-499\nVery High : > 500.0',
      method: 'Enzymatic (GPO-Peroxidase)'
    },
    {
      codes: ['LIPID', 'LIPIDPROFI', 'LIPIDPRO2'],
      match: n => n === 'vldl' || n.includes('vldl cholesterol'),
      unit: 'mg/dL', m: [15, 35], f: [15, 35], c: [15, 35],
      method: 'Calculated'
    },
    {
      codes: ['LIPID', 'LIPIDPROFI', 'LIPIDPRO2'],
      match: n => n.includes('ldl cholesterol (direct)'),
      unit: 'mg/dL', m: [0, 100], f: [0, 100], c: [0, 100],
      rangeText: 'Optimal : < 100.0\nNear / above optimal : 100-129\nBorderline High : 130-159\nHigh : 160-189\nVery High : >190.0',
      method: 'ENZYMATIC'
    },
    {
      codes: ['LIPID', 'LIPIDPROFI', 'LIPIDPRO2'],
      match: n => n.includes('ldl cholesterol (calc'),
      unit: 'mg/dL', m: [0, 100], f: [0, 100], c: [0, 100],
      rangeText: 'Optimal : < 100.0\nNear / above optimal : 100-129\nBorderline High : 130-159\nHigh : 160-189\nVery High : >190.0',
      method: 'Calculated'
    },
    {
      codes: ['LIPID', 'LIPIDPROFI', 'LIPIDPRO2'],
      match: n => n.includes('hdl cholesterol') && !n.includes('ratio') && !n.includes('non'),
      unit: 'mg/dL', m: [40, 60], f: [50, 60], c: [40, 60],
      rangeText: 'Low : < 40\nHigh : > 60',
      method: 'Homogeneous enzymatic (CHER-CHOD)'
    },
    {
      codes: ['LIPID', 'LIPIDPROFI', 'LIPIDPRO2'],
      match: n => n.includes('cholesterol : hdl') || n.includes('cholesterol / hdl'),
      unit: '', m: [0, 5.0], f: [0, 5.0], c: [0, 5.0],
      method: 'Calculated'
    },
    {
      codes: ['LIPID', 'LIPIDPROFI', 'LIPIDPRO2'],
      match: n => n.includes('ldl chol/hdl') || n.includes('ldl / hdl'),
      unit: '', m: [0, 3.5], f: [0, 3.5], c: [0, 3.5],
      method: 'Calculated'
    },

    // --- LFT ---
    { codes: ['LFT', 'LFTBILISGO'], match: n => n.includes('s.g.p.t') || n.includes('sgpt'), unit: 'U/L', m: [0, 50], f: [0, 35], c: [0, 40], method: 'IFCC with pyridoxal phosphate' },
    { codes: ['LFT', 'LFTBILISGO'], match: n => n.includes('s.g.o.t') || n.includes('sgot'), unit: 'U/L', m: [0, 50], f: [0, 35], c: [0, 45], method: 'IFCC with pyridoxal phosphate' },
    { codes: ['LFT', 'LFTBILISGO'], match: n => n.includes('total protein'), unit: 'g/dL', m: [6.3, 8.2], f: [6.3, 8.2], c: [6.0, 8.0], method: 'Colorimetric - Biuret Method' },
    { codes: ['LFT', 'LFTBILISGO'], match: n => n === 'albumin', unit: 'g/dL', m: [3.97, 4.94], f: [3.97, 4.94], c: [3.5, 5.0], method: 'Bromocresol Green dye binding' },
    { codes: ['LFT', 'LFTBILISGO'], match: n => n === 'globulin', unit: 'g/dL', m: [2.3, 3.5], f: [2.3, 3.5], c: [2.0, 3.5], method: 'Calculated' },
    { codes: ['LFT', 'LFTBILISGO'], match: n => n.includes('a.g. ratio') || n.includes('a/g ratio'), unit: '', m: [0.8, 2.0], f: [0.8, 2.0], c: [0.8, 2.0], method: 'Calculated' },
    { codes: ['LFT', 'LFTBILISGO'], match: n => n.includes('total bilirubin'), unit: 'mg/dL', m: [0.0, 1.2], f: [0.0, 1.2], c: [0.0, 1.2], method: 'Diazo Gen.2 Jendrassik-Grof' },
    { codes: ['LFT', 'LFTBILISGO'], match: n => n.includes('direct') && n.includes('bilirubin'), unit: 'mg/dL', m: [0.0, 0.3], f: [0.0, 0.3], c: [0.0, 0.3], method: 'Diazo Gen.2 Jendrassik-Grof' },
    { codes: ['LFT', 'LFTBILISGO'], match: n => n.includes('indirect') && n.includes('bilirubin'), unit: 'mg/dL', m: [0.0, 0.9], f: [0.0, 0.9], c: [0.0, 0.9], method: 'Diazo Gen.2 Jendrassik-Grof' },

    // --- KFT / RFT & Standalone Renal ---
    { codes: ['KFT', 'RFTURCRTPR'], match: n => n.includes('creatinine'), unit: 'mg/dL', m: [0.70, 1.20], f: [0.60, 1.10], c: [0.3, 0.8], method: "Jaffe's method" },
    { codes: ['KFT', 'RFTURCRTPR'], match: n => n === 'blood urea', unit: 'mg/dL', m: [16.6, 48.5], f: [16.6, 48.5], c: [10, 40], method: 'Urease' },
    { codes: ['KFT', 'RFTURCRTPR'], match: n => n.includes('total protein'), unit: 'g/dL', m: [6.3, 8.2], f: [6.3, 8.2], c: [6.0, 8.0], method: 'Colorimetric - Biuret Method' },
    { codes: ['KFT', 'RFTURCRTPR'], match: n => n === 'albumin', unit: 'g/dL', m: [3.97, 4.94], f: [3.97, 4.94], c: [3.5, 5.0], method: 'Bromocresol Green dye binding' },
    { codes: ['KFT', 'RFTURCRTPR'], match: n => n === 'globulin', unit: 'g/dL', m: [2.3, 3.5], f: [2.3, 3.5], c: [2.0, 3.5], method: 'Calculated' },
    { codes: ['KFT', 'RFTURCRTPR'], match: n => n.includes('a/g ratio') || n.includes('a.g. ratio'), unit: '', m: [0.8, 2.0], f: [0.8, 2.0], c: [0.8, 2.0], method: 'Calculated' },
    { codes: ['KFT', 'RFTURCRTPR', 'URICACID', 'URICACIDUA'], match: n => n.includes('uric acid'), unit: 'mg/dL', m: [3.4, 7.0], f: [2.6, 6.0], c: [2.0, 5.5], method: 'Uricase' },
    { codes: ['KFT', 'RFTURCRTPR'], match: n => n.includes('serum calcium'), unit: 'mg/dL', m: [8.6, 10.0], f: [8.6, 10.0], c: [8.6, 10.2], method: 'BAPTA Method' },

    // --- Anemia / Iron Deficiency Profile ---
    { codes: ['ANEMIAPROF', 'IRONDEFICI', 'IRONPROFIL', 'IRON'], match: n => n === 'serum iron' || n === 'iron', unit: 'µg/dL', m: [59, 158], f: [37, 145], c: [40, 120], method: 'Ferene colorimetric' },
    { codes: ['ANEMIAPROF', 'IRONDEFICI', 'IRONPROFIL'], match: n => n.includes('t.i.b.c'), unit: 'µg/dL', m: [261, 462], f: [261, 462], c: [250, 420], method: 'Twopoint Rate- Fe+3/Appotransferrin' },
    { codes: ['ANEMIAPROF', 'IRONDEFICI', 'IRONPROFIL'], match: n => n.includes('transferrin saturation'), unit: '%', m: [20, 50], f: [15, 50], c: [15, 45], method: 'Calculated method' },
    { codes: ['ANEMIAPROF', 'IRONDEFICI', 'IRONPROFIL'], match: n => n.includes('u.i.b.c'), unit: 'µg/dL', m: [125, 345], f: [125, 345], c: [110, 345], method: 'Ferrozine' },

    // --- RA Factor ---
    { codes: ['RARFQUANTA'], match: n => n.includes('ra'), unit: 'IU/mL', m: [0, 14], f: [0, 14], c: [0, 14], rangeText: '< 14', method: 'Immunoturbidimetric method' },

    // --- Infectious Profile (HIV & HBsAg) ---
    { codes: ['HIVRAPID', 'HIVSCREEN', 'HIVSCREE2'], match: () => true, method: 'TRI-DOT', normal_text: 'NON REACTIVE' },
    { codes: ['HIVELISA'], match: () => true, method: 'ELISA', normal_text: 'NON REACTIVE' },
    { codes: ['HBSAG', 'HBSAGRAPID'], match: () => true, method: 'Immunochromatography', normal_text: 'NON REACTIVE' },
    { codes: ['HBSAGELISA'], match: () => true, method: 'ELISA', normal_text: 'NON REACTIVE' },

    // --- Thyroid Function Test ---
    { codes: ['TFT', 'T3TSH'], match: n => n.includes('t3') && !n.includes('ft3'), unit: 'ng/mL', m: [0.80, 2.00], f: [0.80, 2.00], c: [0.80, 2.20], method: 'eCLIA' },
    { codes: ['TFT', 'T4TSH'], match: n => n.includes('t4') && !n.includes('ft4'), unit: 'µg/dL', m: [5.10, 14.10], f: [5.10, 14.10], c: [5.50, 14.50], method: 'eCLIA' },
    { codes: ['TFT', 'T3TSH', 'T4TSH', 'TSH', 'TSHBO'], match: n => n.includes('tsh'), unit: 'mIU/L', m: [0.270, 4.20], f: [0.270, 4.20], c: [0.50, 5.50], method: 'eCLIA' },

    // --- Vitamin B12 ---
    { codes: ['VITB12'], match: () => true, unit: 'pg/mL', m: [232, 1245], f: [232, 1245], c: [232, 1245], method: 'eCLIA' },

    // --- Vitamin D3 ---
    {
      codes: ['VITD'],
      match: () => true,
      unit: 'ng/mL', m: [30, 100], f: [30, 100], c: [30, 100],
      rangeText: 'Deficiency <20 ng/mL\nInsufficiency 20-29\nOptimal level >= 30 ng/ml\nPotential toxicity >100ng/ml',
      method: 'CMIA'
    }
  ];

  const getTestByCode = db.prepare('SELECT id FROM tests WHERE code = ?');
  const getParamsByTest = db.prepare('SELECT * FROM test_parameters WHERE test_id = ?');
  const updParam = db.prepare(`
    UPDATE test_parameters
    SET unit = ?, male_min = ?, male_max = ?, female_min = ?, female_max = ?, child_min = ?, child_max = ?,
        normal_text = ?, male_range_text = ?, female_range_text = ?, method = ?
    WHERE id = ?
  `);

  const selectResultRows = db.prepare(`
    SELECT rr.id, rr.result_value, rr.unit, r.gender, r.age, r.age_unit
    FROM report_results rr
    JOIN registration_tests rt ON rr.registration_test_id = rt.id
    JOIN registrations r ON rt.registration_id = r.id
    WHERE rr.parameter_id = ?
  `);
  const updRRMethodOnly = db.prepare('UPDATE report_results SET method = ? WHERE id = ?');
  const updRRFull = db.prepare('UPDATE report_results SET unit = ?, ref_range = ?, flag = ?, method = ? WHERE id = ?');

  for (const spec of paramSpecs) {
    for (const code of spec.codes) {
      const tRow = getTestByCode.get(code);
      if (!tRow) continue;
      const params = getParamsByTest.all(tRow.id);
      for (const p of params) {
        const pLow = String(p.name || '').toLowerCase().trim();
        if (!spec.match(pLow, p)) continue;

        const nextUnit = spec.unit !== undefined ? spec.unit : p.unit;
        const nextMMin = spec.m ? spec.m[0] : p.male_min;
        const nextMMax = spec.m ? spec.m[1] : p.male_max;
        const nextFMin = spec.f ? spec.f[0] : p.female_min;
        const nextFMax = spec.f ? spec.f[1] : p.female_max;
        const nextCMin = spec.c ? spec.c[0] : p.child_min;
        const nextCMax = spec.c ? spec.c[1] : p.child_max;
        const nextNormal = spec.normal_text !== undefined ? spec.normal_text : (spec.clearNormalText ? '' : p.normal_text);
        const nextMaleTxt = spec.rangeText !== undefined ? spec.rangeText : (p.male_range_text || '');
        const nextFemaleTxt = spec.rangeText !== undefined ? spec.rangeText : (p.female_range_text || '');
        const nextMethod = spec.method !== undefined ? spec.method : p.method;

        updParam.run(
          nextUnit, nextMMin, nextMMax, nextFMin, nextFMax, nextCMin, nextCMax,
          nextNormal, nextMaleTxt, nextFemaleTxt, nextMethod,
          p.id
        );

        const refreshedParam = {
          ...p,
          unit: nextUnit,
          male_min: nextMMin, male_max: nextMMax,
          female_min: nextFMin, female_max: nextFMax,
          child_min: nextCMin, child_max: nextCMax,
          normal_text: nextNormal,
          male_range_text: nextMaleTxt,
          female_range_text: nextFemaleTxt,
          method: nextMethod
        };

        const rrList = selectResultRows.all(p.id);
        for (const rr of rrList) {
          const valTrim = String(rr.result_value ?? '').trim();
          const isSmearRow = (p.section_name || '').toUpperCase() === 'SMEAR STUDY';
          const isSmearOrUrineReset = pLow.includes('urine') || isSmearRow;
          const canUpdateRangeAndUnit = isSmearOrUrineReset || valTrim === '' || unitsCompatible(rr.unit, nextUnit, p.name);
          if (canUpdateRangeAndUnit) {
            const newRef = isSmearRow ? '' : computeRefRangeText(refreshedParam, rr.gender, rr.age, rr.age_unit);
            const newFlag = valTrim ? evaluateFlag(valTrim, refreshedParam, rr.gender, rr.age, rr.age_unit) : '';
            updRRFull.run(nextUnit, newRef, newFlag, nextMethod, rr.id);
          } else {
            // Preserve existing saved value scale (e.g., T3 ng/dL) while adding exact method
            updRRMethodOnly.run(nextMethod, rr.id);
          }
        }
      }
    }
  }

  db.prepare('INSERT INTO app_migrations (key) VALUES (?)').run(migKey);
  }

  ensureEgfrAndAutoCalcParameters(db, computeRefRangeText);
  ensureProthrombinTimeUpdates(db, computeRefRangeText, evaluateFlag);
}

function ensureProthrombinTimeUpdates(db, computeRefRangeText, evaluateFlag) {
  const migKey = 'pt_sorus_note_params_v1';
  if (db.prepare('SELECT key FROM app_migrations WHERE key = ?').get(migKey)) return;

  const ptTests = db.prepare(`SELECT * FROM tests WHERE upper(code) IN ('PT', 'PTINR', 'PINR')`).all();
  const getParams = db.prepare('SELECT * FROM test_parameters WHERE test_id = ? ORDER BY sort_order ASC, id ASC');
  const updTest = db.prepare(`
    UPDATE tests
    SET department = ?, sample_type = 'CITRATE PLASMA', notes = ?
    WHERE id = ?
  `);
  const updParam = db.prepare(`
    UPDATE test_parameters
    SET sort_order = ?, section_name = '', name = ?, unit = ?, input_type = 'number',
        male_min = ?, male_max = ?, female_min = ?, female_max = ?, child_min = ?, child_max = ?,
        normal_text = ?, male_range_text = ?, female_range_text = ?, method = ?, print_if_blank = 1
    WHERE id = ?
  `);
  const insParam = db.prepare(`
    INSERT INTO test_parameters (
      test_id, sort_order, section_name, name, unit, input_type, options,
      male_min, male_max, female_min, female_max, child_min, child_max,
      normal_text, male_range_text, female_range_text, method, print_if_blank
    ) VALUES (?, ?, '', ?, ?, 'number', '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const targetParams = [
    {
      sort_order: 1,
      name: 'Prothrombin Time (Test)',
      unit: 'Seconds',
      min: 9.0,
      max: 14.0,
      rangeText: '9.00 - 14.00',
      method: 'Clot based'
    },
    {
      sort_order: 2,
      name: 'CONTROL (MNPT)',
      unit: 'Seconds',
      min: null,
      max: null,
      rangeText: '',
      method: ''
    },
    {
      sort_order: 3,
      name: 'INR',
      unit: '',
      min: null,
      max: null,
      rangeText: '',
      method: ''
    }
  ];

  for (const t of ptTests) {
    const nextDept = /^(OUTSOURCE|GENERAL PATHOLOGY)$/i.test(String(t.department || '')) ? 'Hematology' : (t.department || 'Hematology');
    updTest.run(nextDept, PT_NOTE, t.id);

    const existing = getParams.all(t.id);
    const paramIds = {};

    targetParams.forEach((tp, idx) => {
      const matchExisting = existing.find(ep => ep.name.toLowerCase() === tp.name.toLowerCase()) || (existing.length <= 3 ? existing[idx] : null);
      if (matchExisting) {
        updParam.run(
          tp.sort_order, tp.name, tp.unit,
          tp.min, tp.max, tp.min, tp.max, tp.min, tp.max,
          tp.rangeText, tp.rangeText, tp.rangeText, tp.method,
          matchExisting.id
        );
        paramIds[tp.name] = matchExisting.id;
      } else {
        const info = insParam.run(
          t.id, tp.sort_order, tp.name, tp.unit,
          tp.min, tp.max, tp.min, tp.max, tp.min, tp.max,
          tp.rangeText, tp.rangeText, tp.rangeText, tp.method
        );
        paramIds[tp.name] = Number(info.lastInsertRowid);
      }
    });

    // Update any existing unverified registration_tests for this PT test cleanly
    const freshParams = getParams.all(t.id);
    const regTests = db.prepare(`
      SELECT rt.id, rt.result_status, r.gender, r.age, r.age_unit
      FROM registration_tests rt
      JOIN registrations r ON rt.registration_id = r.id
      WHERE rt.test_id = ? AND rt.result_status != 'VERIFIED'
    `).all(t.id);

    for (const rt of regTests) {
      db.prepare(`UPDATE registration_tests SET department = ?, sample_type = 'CITRATE PLASMA' WHERE id = ?`).run(nextDept, rt.id);
      for (const fp of freshParams) {
        const existingRR = db.prepare(`SELECT * FROM report_results WHERE registration_test_id = ? AND parameter_id = ?`).get(rt.id, fp.id);
        const refRange = computeRefRangeText(fp, rt.gender, rt.age, rt.age_unit);
        if (existingRR) {
          const valTrim = String(existingRR.result_value ?? '').trim();
          const newFlag = valTrim ? evaluateFlag(valTrim, fp, rt.gender, rt.age, rt.age_unit) : '';
          db.prepare(`
            UPDATE report_results
            SET parameter_name = ?, sort_order = ?, unit = ?, ref_range = ?, flag = ?, method = ?
            WHERE id = ?
          `).run(fp.name, fp.sort_order, fp.unit || '', refRange, newFlag, fp.method || '', existingRR.id);
        } else {
          db.prepare(`
            INSERT INTO report_results (
              registration_test_id, parameter_id, section_name, parameter_name, sort_order,
              result_value, unit, ref_range, flag, method
            ) VALUES (?, ?, '', ?, ?, '', ?, ?, '', ?)
          `).run(rt.id, fp.id, fp.name, fp.sort_order, fp.unit || '', refRange, fp.method || '');
        }
      }
    }
  }

  db.prepare('INSERT INTO app_migrations (key) VALUES (?)').run(migKey);
}

function ensureEgfrAndAutoCalcParameters(db, computeRefRangeText) {
  const migKey = 'egfr_and_calc_params_v1';
  if (db.prepare('SELECT key FROM app_migrations WHERE key = ?').get(migKey)) return;

  const getTest = db.prepare('SELECT id FROM tests WHERE code = ?');
  const getParams = db.prepare('SELECT * FROM test_parameters WHERE test_id = ? ORDER BY sort_order ASC, id ASC');
  const insParam = db.prepare(`
    INSERT INTO test_parameters (
      test_id, sort_order, section_name, name, unit, input_type, options,
      male_min, male_max, female_min, female_max, child_min, child_max,
      normal_text, method, print_if_blank
    ) VALUES (?, ?, '', ?, ?, 'number', '', ?, ?, ?, ?, ?, ?, '', ?, ?)
  `);

  // 1. Add eGFR (CKD-EPI 2021) right after Serum Creatinine on KFT and RFTURCRTPR
  for (const code of ['KFT', 'RFTURCRTPR']) {
    const tRow = getTest.get(code);
    if (!tRow) continue;
    const params = getParams.all(tRow.id);
    if (!params.some(p => p.name.toLowerCase().includes('egfr'))) {
      const creatIdx = params.findIndex(p => p.name.toLowerCase().includes('creatinine'));
      const insertOrder = creatIdx >= 0 ? Number(params[creatIdx].sort_order || creatIdx + 1) + 1 : 4;
      db.prepare('UPDATE test_parameters SET sort_order = sort_order + 1 WHERE test_id = ? AND sort_order >= ?').run(tRow.id, insertOrder);
      insParam.run(tRow.id, insertOrder, 'eGFR (CKD-EPI 2021)', 'mL/min/1.73m²', 60, 140, 60, 140, 60, 140, 'CKD-EPI 2021 (Calculated)', 0);
    }
  }

  // 2. Configure standalone GFR and GFRCREAT tests cleanly for numeric eGFR auto-calculation
  const gfrTest = getTest.get('GFR');
  if (gfrTest) {
    const gParams = getParams.all(gfrTest.id);
    if (gParams.length > 0) {
      db.prepare(`
        UPDATE test_parameters
        SET name = 'eGFR (CKD-EPI 2021)', unit = 'mL/min/1.73m²', input_type = 'number',
            male_min = 60, male_max = 140, female_min = 60, female_max = 140, child_min = 60, child_max = 140,
            method = 'CKD-EPI 2021 (Calculated)'
        WHERE id = ?
      `).run(gParams[0].id);
    }
  }

  const gfrCreatTest = getTest.get('GFRCREAT');
  if (gfrCreatTest) {
    const gcParams = getParams.all(gfrCreatTest.id);
    if (gcParams.length > 0 && !gcParams.some(p => p.name.toLowerCase().includes('creatinine'))) {
      db.prepare(`
        UPDATE test_parameters
        SET sort_order = 1, name = 'Serum Creatinine', unit = 'mg/dL', input_type = 'number',
            male_min = 0.70, male_max = 1.20, female_min = 0.60, female_max = 1.10, child_min = 0.30, child_max = 0.80,
            method = ?
        WHERE id = ?
      `).run("Jaffe's method", gcParams[0].id);
      insParam.run(gfrCreatTest.id, 2, 'eGFR (CKD-EPI 2021)', 'mL/min/1.73m²', 60, 140, 60, 140, 60, 140, 'CKD-EPI 2021 (Calculated)', 0);
    }
  }

  // 3. Sync empty eGFR rows into existing registrations using KFT/RFTURCRTPR/GFRCREAT
  const insMissingRR = db.prepare(`
    INSERT INTO report_results (
      registration_test_id, parameter_id, section_name, parameter_name, sort_order, result_value, unit, ref_range, flag, method
    ) VALUES (?, ?, '', ?, ?, '', ?, ?, '', ?)
  `);
  for (const code of ['KFT', 'RFTURCRTPR', 'GFRCREAT']) {
    const tRow = getTest.get(code);
    if (!tRow) continue;
    const egfrParam = getParams.all(tRow.id).find(p => p.name.toLowerCase().includes('egfr'));
    if (!egfrParam) continue;
    const rts = db.prepare(`
      SELECT rt.id, r.gender, r.age, r.age_unit
      FROM registration_tests rt
      JOIN registrations r ON rt.registration_id = r.id
      WHERE rt.test_id = ?
    `).all(tRow.id);
    for (const rt of rts) {
      const hasRow = db.prepare(`SELECT id FROM report_results WHERE registration_test_id = ? AND lower(parameter_name) LIKE '%egfr%'`).get(rt.id);
      if (!hasRow) {
        const refRange = computeRefRangeText(egfrParam, rt.gender, rt.age, rt.age_unit);
        insMissingRR.run(rt.id, egfrParam.id, egfrParam.name, egfrParam.sort_order, egfrParam.unit || '', refRange, egfrParam.method || '');
      }
    }
  }

  db.prepare('INSERT INTO app_migrations (key) VALUES (?)').run(migKey);
}
