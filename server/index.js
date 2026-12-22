import {portal} from './locations.js';
import {local,initLocal,installLocal} from './local.js';
import {people} from './people.js';
import {setupSessions} from './sessions.js';
import {installVersions} from './reportVersions.js';
import {records} from './records.js';
import {numbering} from './labNumbers.js';
import {operations} from './operations.js';
import { practicePanels } from './practicePanels.js';
import { importMasters } from './practiceMasters.js';
import { randomBytes } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import net from 'node:net';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  db,
  initSchema,
  ensureAuthAndControlDefaults,
  hashSecret,
  verifySecret,
  DEFAULT_CONTROL_CENTER_CONFIG,
  defaultPermissionsForRole
} from './db.js';
import { seedDatabase, computeRefRangeText, evaluateFlag } from './seed.js';
import { startHl7Listener, getHl7ServerState, buildSampleMindrayHl7, findRegistrationForSampleId, parseHl7Message } from './hl7_listener.js';
import {
  getWhatsAppState,
  connectWhatsApp,
  logoutWhatsApp,
  hasSavedWhatsAppAuth,
  sendDirectWhatsAppPdf,
  savePdfExportFile,
  copyFileToWindowsClipboard
} from './whatsapp_service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const practice = !local && process.env.LIMS_PRACTICE === '1';
initSchema();
if(local)initLocal(db,hashSecret,defaultPermissionsForRole);
// Reapplying starter templates on launch replaces custom parameters and visit snapshots.
const existingPractice = (local||practice) && !!db.prepare('SELECT 1 FROM tests LIMIT 1').get() && !!db.prepare('SELECT 1 FROM lab_settings LIMIT 1').get();
if (!existingPractice) seedDatabase();
ensureAuthAndControlDefaults();
function initializePracticeLogin() {
  const pin = randomBytes(8).toString('hex');
  const account = db.prepare("SELECT id, username FROM staff_users WHERE role='ADMIN' AND is_active=1 ORDER BY id LIMIT 1").get();
  if (!account) throw new Error('No practice administrator available.');
  db.exec('CREATE TABLE IF NOT EXISTS desktop_preferences(key TEXT PRIMARY KEY,value TEXT)');
  const permanent=db.prepare("SELECT value FROM desktop_preferences WHERE key='persistent_user'").get()?.value===String(account.id);
  if(permanent){
    if(!local)db.exec("UPDATE lab_settings SET hl7_enabled=0, signatory_signature_data='' WHERE id=1");
    console.log('Use your saved administrator password.');
  }else{
  db.prepare('UPDATE staff_users SET password_hash=? WHERE id=?').run(hashSecret(pin), account.id);
  db.prepare("UPDATE lab_settings SET hl7_enabled=0, control_center_password_hash=? WHERE id=1").run(hashSecret(pin));
  if (process.env.LIMS_SMOKE !== '1') console.log(local?'Local lab. Login:':'Practice only. Login:', account.username, ' / session password and Control Centre:', pin);
  }
}

if (practice && process.env.LIMS_SMOKE === '1') initializePracticeLogin();
if (!existingPractice) {
// Ensure URINE R&M parameters stay blank (no pre-filled defaults)
db.exec(`
  UPDATE test_parameters
  SET default_value = ''
  WHERE test_id IN (SELECT id FROM tests WHERE upper(code) = 'URINE' OR upper(name) LIKE '%URINE R&M%' OR upper(name) LIKE '%URINE ROUTINE%')
    AND COALESCE(default_value, '') != ''
`);

// Ensure CBC Band Cells & Basophils default to '00' and abnormal/immature Diff cells exist for non-100% cases
(() => {
  const cbcRow = db.prepare(`SELECT id FROM tests WHERE upper(code) = 'CBC' LIMIT 1`).get();
  if (cbcRow) {
    db.prepare(`
      UPDATE test_parameters
      SET default_value = '00'
      WHERE test_id = ? AND lower(name) IN ('band cells', 'basophils')
    `).run(cbcRow.id);

    const existingNames = new Set(
      db.prepare(`SELECT lower(name) as n FROM test_parameters WHERE test_id = ?`).all(cbcRow.id).map(r => r.n)
    );
    const immature = ['Blast Cells', 'Promyelocytes', 'Myelocytes', 'Metamyelocytes', 'Lymphoblast', 'Monoblast', 'ALY', 'LIC'];
    const insImm = db.prepare(`
      INSERT INTO test_parameters (
        test_id, section_name, name, sort_order, unit, input_type, default_value, normal_text, method
      ) VALUES (?, 'DIFFERENTIAL LEUCOCYTES COUNT', ?, ?, '%', 'number', '', '0 - 0', '')
    `);
    let order = 18;
    for (const nm of immature) {
      if (!existingNames.has(nm.toLowerCase())) {
        insImm.run(cbcRow.id, nm, order++);
      }
    }
  }
})();

if (practice) practicePanels(db);
}
const saveIdentity=people(db);
const app = express();
if (!practice&&!local) app.use(cors());
else {
  app.use((req, res, next) => {
    const trusted=local&&req.socket.encrypted&&req.headers.host===process.env.LIMS_LAN_IP+':43129';
    if ((!trusted&&req.hostname!=='127.0.0.1') || (req.headers.origin && req.headers.origin !== (trusted?'https://':'http://') + req.headers.host))
      return res.sendStatus(403);
    if (/^\/api\/(whatsapp|analyzer)(\/|$)/i.test(req.path) && req.method !== 'GET')
      return res.status(403).json({error: 'External services are disabled in practice mode.'});
    next();
  });
  app.get('/api/practice', (_req,res) => res.json(local?{local:true}:{practice:true}));
}
app.use(express.json({ limit: '25mb' }));
const locations=local?portal(app,db):null;
const auth=process.env.LIMS_SMOKE==='1'&&practice?null:setupSessions(app,db,sanitizeStaffUser);
if(local)installLocal(app,db,locations,verifySecret);
operations(app,db,resolveActor,practice||local,verifySecret,hashSecret);
if (practice) app.post('/api/practice/masters', (req,res) => {
  const actor = resolveActor(req);
  const {kind, rows, password} = req.body || {};
  if (actor?.role !== 'ADMIN' || !password ||
      !verifySecret(password, db.prepare('SELECT password_hash FROM staff_users WHERE id=?').get(actor.id).password_hash))
    return res.status(403).json({error:'Practice administrator password required.'});
  try { res.json(importMasters(db, kind, rows)); }
  catch (err) {res.status(400).json({error:err.message});}
});

function defaultParamValue(p, testRow = null) {
  if (practice||local) return '';
  const tCode = String(testRow?.code || testRow?.test_code || '').trim();
  const tName = String(testRow?.name || testRow?.test_name || '').trim();
  if (/^URINE$/i.test(tCode) || /urine.*r&?m|urine.*routine|urine.*analysis/i.test(tName)) {
    return '';
  }
  const pLow = String(p.name || '').toLowerCase().trim();
  if (p.section_name === 'DIFFERENTIAL LEUCOCYTES COUNT' && (pLow === 'band cells' || pLow === 'basophils')) {
    return (p.default_value && String(p.default_value).trim() !== '') ? String(p.default_value) : '00';
  }
  if (p.default_value && String(p.default_value).trim() !== '') {
    return String(p.default_value);
  }
  if (p.section_name === 'SMEAR STUDY') {
    const low = (p.name || '').toLowerCase();
    if (low === 'rbc' || low === 'platelet in smear' || low === 'parasites') {
      return p.normal_text || '';
    }
  }
  return '';
}
function nowDate() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const versions=installVersions(app,db,resolveActor,hydrateRegistration);
records(app,db,resolveActor);
const sequence=numbering(db,app,resolveActor,nowDate);


function getLinkedChildTests(profileTestId) {
  return db.prepare(`
    SELECT t.id, t.code, t.name, t.department, t.sample_type, t.price, pl.sort_order,
           (SELECT COUNT(*) FROM test_parameters tp WHERE tp.test_id = t.id) as param_count
    FROM profile_links pl
    JOIN tests t ON pl.child_test_id = t.id
    WHERE pl.profile_test_id = ?
    ORDER BY pl.sort_order ASC, pl.id ASC
  `).all(profileTestId);
}

function attachMetaToTest(testRow) {
  if (!testRow) return null;
  testRow.parameters = db.prepare('SELECT * FROM test_parameters WHERE test_id = ? ORDER BY sort_order ASC, id ASC').all(testRow.id);
  testRow.linked_tests = getLinkedChildTests(testRow.id);
  testRow.linked_count = testRow.linked_tests.length;
  return testRow;
}

function expandProfileItems(rawItems) {
  const getTest = db.prepare('SELECT * FROM tests WHERE id = ?');
  const getChildIds = db.prepare('SELECT child_test_id FROM profile_links WHERE profile_test_id = ? ORDER BY sort_order ASC, id ASC');
  const billItems = [];
  const reportItems = [];
  const seenReportTestIds = new Set();

  const walkChild = (childId, sourceProfile, visited) => {
    if (visited.has(childId)) return;
    visited.add(childId);
    const childRow = getTest.get(childId);
    if (!childRow) return;
    const subLinks = getChildIds.all(childId);
    if (subLinks.length > 0) {
      for (const s of subLinks) {
        walkChild(s.child_test_id, sourceProfile, visited);
      }
      return;
    }
    if (!seenReportTestIds.has(childRow.id)) {
      seenReportTestIds.add(childRow.id);
      reportItems.push({
        test_row: childRow,
        price: 0,
        is_outsourced: childRow.is_outsource_default,
        outsource_lab_id: childRow.default_outsource_lab_id || null,
        outsource_cost: Number(childRow.outsource_cost || 0),
        source_profile_id: sourceProfile.id,
        source_profile_name: sourceProfile.name
      });
    }
  };

  for (const item of rawItems) {
    const t = getTest.get(Number(item.test_id));
    if (!t) continue;
    const billedPrice = Number(item.price ?? t.price);
    billItems.push({
      test_id: t.id,
      test_code: t.code,
      test_name: t.name,
      sample_type: t.sample_type,
      price: billedPrice
    });

    const links = getChildIds.all(t.id);
    if (links.length > 0) {
      const visited = new Set([t.id]);
      for (const ln of links) {
        walkChild(ln.child_test_id, t, visited);
      }
    } else if (!seenReportTestIds.has(t.id)) {
      seenReportTestIds.add(t.id);
      const isOut = item.is_outsourced !== undefined ? (item.is_outsourced ? 1 : 0) : t.is_outsource_default;
      reportItems.push({
        test_row: t,
        price: billedPrice,
        is_outsourced: isOut,
        outsource_lab_id: item.outsource_lab_id || t.default_outsource_lab_id || null,
        outsource_cost: item.outsource_cost !== undefined ? Number(item.outsource_cost) : Number(t.outsource_cost || 0),
        source_profile_id: null,
        source_profile_name: ''
      });
    }
  }
  return { billItems, reportItems };
}

function cbcLocked(test,patient) {
  return [test.result_status,patient.report_status].some(s=>['VERIFIED','APPROVED','FINAL','RELEASED','SENT'].includes(s))
    || Boolean(test.verified_at || patient.report_sent_at);
}

function cbcLayout(test, results, patient) {
  const master = db.prepare('SELECT * FROM test_parameters WHERE test_id=? ORDER BY sort_order,id').all(test.test_id);
  const key = name => name.trim().toLowerCase();
  const sections = {};
  const missing = [];
  for (const p of master) {
    const row = results.find(r => r.parameter_id === p.id) || results.find(r => key(r.parameter_name) === key(p.name));
    if (row) {
      sections[row.id] = p.section_name || row.section_name;
      continue;
    }
    missing.push({parameter_id:p.id, parameter_name:p.name, section_name:p.section_name || '',
      sort_order:p.sort_order, unit:p.unit || '', method:p.method || '',
      ref_range:computeRefRangeText(p,patient.gender,patient.age,patient.age_unit) || '', result_value:'', flag:''});
  }
  return {sections, missing, total:master.length,
    locked: cbcLocked(test,patient)};
}

function hydrateRegistration(reg) {
  if (!reg) return null;

  // Auto-expand any legacy/unexpanded PENDING profile row whose linked tests were later configured in Test Master
  const rawRTs = db.prepare('SELECT * FROM registration_tests WHERE registration_id = ? ORDER BY id ASC').all(reg.id);
  const existingBillCount = db.prepare('SELECT COUNT(*) as c FROM registration_bill_items WHERE registration_id = ?').get(reg.id).c;
  const linksCheck = db.prepare('SELECT COUNT(*) as c FROM profile_links WHERE profile_test_id = ?');
  const needsAutoExpand = rawRTs.some(rt => !rt.source_profile_id && rt.result_status === 'PENDING' && linksCheck.get(rt.test_id).c > 0);
  if (needsAutoExpand && !versions.meta(reg).revision) {
    db.exec('BEGIN');
    try {
      if (existingBillCount === 0 && rawRTs.length > 0) {
        const insBill = db.prepare('INSERT INTO registration_bill_items (registration_id, test_id, test_code, test_name, sample_type, price) VALUES (?, ?, ?, ?, ?, ?)');
        for (const rt of rawRTs) {
          insBill.run(reg.id, rt.test_id, rt.test_code, rt.test_name, rt.sample_type, rt.price);
        }
      }
      const getParams = db.prepare('SELECT * FROM test_parameters WHERE test_id = ? ORDER BY sort_order ASC, id ASC');
      const insertRT = db.prepare(`
        INSERT INTO registration_tests (
          registration_id, test_id, test_name, test_code, department, sample_type, price,
          is_outsourced, outsource_lab_id, outsource_cost, outsource_status, result_status,
          source_profile_id, source_profile_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)
      `);
      const insertRR = db.prepare(`
        INSERT INTO report_results (
          registration_test_id, parameter_id, section_name, parameter_name, sort_order, result_value, unit, ref_range, flag, method
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const expanded = expandProfileItems(rawRTs.map(r => ({
        test_id: r.test_id, price: r.price, is_outsourced: r.is_outsourced,
        outsource_lab_id: r.outsource_lab_id, outsource_cost: r.outsource_cost
      })));
      for (const rt of rawRTs) {
        if (!rt.source_profile_id && rt.result_status === 'PENDING' && linksCheck.get(rt.test_id).c > 0) {
          db.prepare('DELETE FROM registration_tests WHERE id = ?').run(rt.id);
        }
      }
      const keptTestIds = new Set(
        db.prepare('SELECT test_id FROM registration_tests WHERE registration_id = ?').all(reg.id).map(x => x.test_id)
      );
      for (const rep of expanded.reportItems) {
        if (keptTestIds.has(rep.test_row.id)) continue;
        keptTestIds.add(rep.test_row.id);
        const t = rep.test_row;
        const rtId = insertRT.run(
          reg.id, t.id, t.name, t.code, t.department, t.sample_type, rep.price,
          rep.is_outsourced, rep.outsource_lab_id, rep.outsource_cost,
          rep.is_outsourced ? 'Sent' : 'In-House',
          rep.source_profile_id, rep.source_profile_name || ''
        ).lastInsertRowid;
        const params = getParams.all(t.id);
        params.forEach((p, idx) => {
          const refRange = computeRefRangeText(p, reg.gender, reg.age, reg.age_unit);
          const defVal = defaultParamValue(p, t);
          const defFlag = defVal ? evaluateFlag(defVal, p, reg.gender, reg.age, reg.age_unit) : '';
          insertRR.run(rtId, p.id, p.section_name || '', p.name, p.sort_order || idx + 1, defVal, p.unit || '', refRange, defFlag, p.method || '');
        });
      }
      db.exec('COMMIT');
    } catch {
      db.exec('ROLLBACK');
    }
  }

  const tests = db.prepare(`
    SELECT rt.*, ol.name as outsource_lab_name, COALESCE(t.notes, '') as test_notes
    FROM registration_tests rt
    LEFT JOIN outsource_labs ol ON rt.outsource_lab_id = ol.id
    LEFT JOIN tests t ON rt.test_id = t.id
    WHERE rt.registration_id = ?
    ORDER BY rt.id ASC
  `).all(reg.id);

  const getResults = db.prepare(`
    SELECT rr.*, tp.input_type, tp.options, tp.male_min, tp.male_max, tp.female_min, tp.female_max,
      tp.child_min, tp.child_max, tp.normal_text, tp.print_index, tp.report_name, tp.default_value,
      tp.formula, tp.print_param_bold, tp.print_result_bold, tp.print_if_blank, tp.hide_from_print,
      tp.male_range_text, tp.female_range_text, tp.neonate_ranges, tp.critical_low, tp.critical_high, tp.help_notes
    FROM report_results rr
    LEFT JOIN test_parameters tp ON rr.parameter_id = tp.id
    WHERE rr.registration_test_id = ?
    ORDER BY rr.sort_order ASC, rr.id ASC
  `);

  for (const t of tests) {
    t.results = getResults.all(t.id);
    if (/^CBC$/i.test(t.test_code)) t.cbcLayout = cbcLayout(t,t.results,reg);
    try {
      t.histograms = t.histograms_json ? JSON.parse(t.histograms_json) : null;
    } catch {
      t.histograms = null;
    }
  }

  const storedBill = db.prepare('SELECT * FROM registration_bill_items WHERE registration_id = ? ORDER BY id ASC').all(reg.id);
  const bill_items = storedBill.length > 0
    ? storedBill
    : tests.map(t => ({
        test_id: t.test_id,
        test_code: t.test_code,
        test_name: t.test_name,
        sample_type: t.sample_type,
        price: t.price
      }));

  const payments = db.prepare(`
    SELECT * FROM payments WHERE registration_id = ? ORDER BY id ASC
  `).all(reg.id);

  const doctor = reg.doctor_id
    ? db.prepare('SELECT * FROM doctors WHERE id = ?').get(reg.doctor_id)
    : null;

  return { ...reg, ...versions.meta(reg), tests, bill_items, payments, doctor };
}

// Health
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

function formatSettingsResponse(row) {
  if (!row) return null;
  let ccConfig = {};
  try {
    ccConfig = JSON.parse(row.control_center_config || '{}');
  } catch {
    ccConfig = {};
  }
  const hasCcPwd = Boolean(row.control_center_password_hash);
  const safe = { ...row };
  delete safe.control_center_password_hash;
  return {
    ...safe,
    ...(local?{local_lab:true}:{}),
    ...(practice ? { practice: true, signatory_signature_data: '', pathologist_name: 'TRAINING ONLY', pathologist_qual: '', signatory_designation: '' } : {}),
    less_by_options: JSON.parse(row.less_by_options || '[]'),
    control_center_config: { ...DEFAULT_CONTROL_CENTER_CONFIG, ...ccConfig },
    has_control_center_password: hasCcPwd
  };
}

function sanitizeStaffUser(u) {
  if (!u) return null;
  let perms = {};
  try {
    perms = JSON.parse(u.permissions || '{}');
  } catch {
    perms = {};
  }
  return {
    id: u.id,
    username: u.username,
    full_name: u.full_name,
    role: u.role,
    permissions: { ...defaultPermissionsForRole(u.role), ...perms },
    is_active: Number(u.is_active) === 1,
    last_login_at: u.last_login_at || '',
    created_at: u.created_at || ''
  };
}

function resolveActor(req) {
  if(auth)return req.staffSession||null;
  const actorId = req.headers['x-lims-user-id'];
  if (!actorId) return null;
  const row = db.prepare('SELECT * FROM staff_users WHERE id = ? AND is_active = 1').get(Number(actorId));
  return row ? sanitizeStaffUser(row) : null;
}

// Lab Settings
app.get('/api/settings', (_req, res) => {
  const row = db.prepare('SELECT * FROM lab_settings WHERE id = 1').get();
  res.json(formatSettingsResponse(row));
});

app.put('/api/settings', (req, res) => {
  const s = req.body;
  const lessByJson = JSON.stringify(Array.isArray(s.less_by_options) ? s.less_by_options : []);
  db.prepare(`
    UPDATE lab_settings SET
      lab_name = ?, tagline = ?, address = ?, phone = ?, email = ?, website = ?,
      reg_no = ?, gst_no = ?, pathologist_name = ?, pathologist_qual = ?, signatory_designation = ?,
      signatory_signature_data = ?,
      technician_name = ?, technician_qual = ?, letterhead_color = ?, accent_color = ?,
      plain_top_margin_mm = ?, plain_bottom_margin_mm = ?, include_conditions_page = ?,
      custom_letterhead_data = ?, custom_letterhead_page2_data = ?, less_by_options = ?,
      bill_footer_note = ?, report_footer_note = ?
    WHERE id = 1
  `).run(
    s.lab_name || '', s.tagline || '', s.address || '', s.phone || '', s.email || '', s.website || '',
    s.reg_no || '', s.gst_no || '', s.pathologist_name || '', s.pathologist_qual || '', s.signatory_designation ?? '',
    s.signatory_signature_data ?? '',
    s.technician_name || '', s.technician_qual || '', s.letterhead_color || '#0c3b6a', s.accent_color || '#ea580c',
    Number(s.plain_top_margin_mm ?? 10), Number(s.plain_bottom_margin_mm ?? 46),
    s.include_conditions_page === 0 || s.include_conditions_page === false ? 0 : 1,
    s.custom_letterhead_data || '', s.custom_letterhead_page2_data || '', lessByJson,
    s.bill_footer_note || '', s.report_footer_note || ''
  );
  const updated = db.prepare('SELECT * FROM lab_settings WHERE id = 1').get();
  res.json(formatSettingsResponse(updated));
});

// Dashboard KPIs
app.get('/api/dashboard', (req, res) => {
  const date = req.query.date || nowDate();
  const regStats = db.prepare(`
    SELECT
      COUNT(*) as total_patients,
      SUM(CASE WHEN coalesce(report_sent_at,'')<>'' OR (SELECT action FROM desk_log WHERE kind='Dispatch' AND item=CAST(registrations.id AS TEXT) ORDER BY id DESC LIMIT 1)='Dispatched' THEN 1 ELSE 0 END) AS dispatched,
      COALESCE(SUM(gross_total), 0) as gross_billed,
      COALESCE(SUM(discount_amount), 0) as total_discount,
      COALESCE(SUM(net_amount), 0) as net_billed,
      COALESCE(SUM(due_amount), 0) as pending_due_from_today,
      SUM(CASE WHEN report_status = 'PENDING' OR report_status = 'PARTIAL' THEN 1 ELSE 0 END) as pending_reports,
      SUM(CASE WHEN report_status IN ('VERIFIED', 'APPROVED') THEN 1 ELSE 0 END) as verified_reports
    FROM registrations WHERE reg_date = ?
  `).get(date);

  const payStats = db.prepare(`
    SELECT
      COALESCE(SUM(cash_amount), 0) as cash_collected,
      COALESCE(SUM(online_amount), 0) as online_collected,
      COALESCE(SUM(total_amount), 0) as total_collected
    FROM payments WHERE payment_date = ?
  `).get(date);

  const ieStats = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN entry_type = 'INCOME' THEN amount ELSE 0 END), 0) as other_income,
      COALESCE(SUM(CASE WHEN entry_type = 'EXPENSE' THEN amount ELSE 0 END), 0) as total_expense,
      COALESCE(SUM(CASE WHEN entry_type = 'EXPENSE' AND payment_mode = 'Cash' THEN amount ELSE 0 END), 0) as cash_expense,
      COALESCE(SUM(CASE WHEN entry_type = 'INCOME' AND payment_mode = 'Cash' THEN amount ELSE 0 END), 0) as cash_other_income
    FROM income_expenses WHERE entry_date = ?
  `).get(date);

  const overallDue = db.prepare(`
    SELECT COALESCE(SUM(due_amount), 0) as total_due, COUNT(*) as due_count
    FROM registrations WHERE due_amount > 0
  `).get();

  const recentRegs = db.prepare(`
    SELECT r.*, GROUP_CONCAT(rt.test_code, ', ') as test_codes, COUNT(rt.id) as test_count
    FROM registrations r
    LEFT JOIN registration_tests rt ON rt.registration_id = r.id
    GROUP BY r.id
    ORDER BY r.id DESC
    LIMIT 30
  `).all();

  res.json({
    date,
    ...regStats,
    ...payStats,
    ...ieStats,
    overall_due: overallDue.total_due,
    overall_due_count: overallDue.due_count,
    net_cash_in_hand: (payStats.cash_collected || 0) + (ieStats.cash_other_income || 0) - (ieStats.cash_expense || 0),
    recent_registrations: recentRegs
  });
});

// Doctors Master
app.get('/api/doctors', (_req, res) => {
  const rows = db.prepare('SELECT * FROM doctors ORDER BY name ASC').all();
  res.json(rows);
});

app.post('/api/doctors', (req, res) => {
  const d = req.body;
  const info = db.prepare(`
    INSERT INTO doctors (name, qualification, specialization, clinic_hospital, phone, email, commission_pct, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    d.name, d.qualification || '', d.specialization || '', d.clinic_hospital || '',
    d.phone || '', d.email || '', Number(d.commission_pct || 0), d.is_active === 0 ? 0 : 1
  );
  res.json(db.prepare('SELECT * FROM doctors WHERE id = ?').get(info.lastInsertRowid));
});

app.put('/api/doctors/:id', (req, res) => {
  const d = req.body;
  db.prepare(`
    UPDATE doctors SET
      name = ?, qualification = ?, specialization = ?, clinic_hospital = ?,
      phone = ?, email = ?, commission_pct = ?, is_active = ?
    WHERE id = ?
  `).run(
    d.name, d.qualification || '', d.specialization || '', d.clinic_hospital || '',
    d.phone || '', d.email || '', Number(d.commission_pct || 0), d.is_active === 0 ? 0 : 1,
    req.params.id
  );
  res.json(db.prepare('SELECT * FROM doctors WHERE id = ?').get(req.params.id));
});

app.delete('/api/doctors/:id', (req, res) => {
  db.prepare('DELETE FROM doctors WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Outsource Labs Master
app.get('/api/outsource-labs', (_req, res) => {
  const rows = db.prepare('SELECT * FROM outsource_labs ORDER BY name ASC').all();
  res.json(rows);
});

app.post('/api/outsource-labs', (req, res) => {
  const o = req.body;
  const info = db.prepare(`
    INSERT INTO outsource_labs (name, contact_person, phone, email, address, default_tat, notes, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    o.name, o.contact_person || '', o.phone || '', o.email || '', o.address || '',
    o.default_tat || '24-48 Hours', o.notes || '', o.is_active === 0 ? 0 : 1
  );
  res.json(db.prepare('SELECT * FROM outsource_labs WHERE id = ?').get(info.lastInsertRowid));
});

app.put('/api/outsource-labs/:id', (req, res) => {
  const o = req.body;
  db.prepare(`
    UPDATE outsource_labs SET
      name = ?, contact_person = ?, phone = ?, email = ?, address = ?, default_tat = ?, notes = ?, is_active = ?
    WHERE id = ?
  `).run(
    o.name, o.contact_person || '', o.phone || '', o.email || '', o.address || '',
    o.default_tat || '24-48 Hours', o.notes || '', o.is_active === 0 ? 0 : 1, req.params.id
  );
  res.json(db.prepare('SELECT * FROM outsource_labs WHERE id = ?').get(req.params.id));
});

app.delete('/api/outsource-labs/:id', (req, res) => {
  db.prepare('DELETE FROM outsource_labs WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Tests Master (with nested parameters & linked profile tests)
app.get('/api/tests', (_req, res) => {
  const tests = db.prepare(`
    SELECT t.*, ol.name as outsource_lab_name
    FROM tests t
    LEFT JOIN outsource_labs ol ON t.default_outsource_lab_id = ol.id
    ORDER BY t.department ASC, t.name ASC
  `).all();
  for (const t of tests) {
    attachMetaToTest(t);
  }
  res.json(tests);
});

app.put('/api/tests/:id/links', (req, res) => {
  const profileId = Number(req.params.id);
  const childIds = Array.isArray(req.body?.child_test_ids)
    ? [...new Set(req.body.child_test_ids.map(Number).filter(cid => cid && cid !== profileId))]
    : [];

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM profile_links WHERE profile_test_id = ?').run(profileId);
    const ins = db.prepare('INSERT INTO profile_links (profile_test_id, child_test_id, sort_order) VALUES (?, ?, ?)');
    childIds.forEach((cid, idx) => {
      ins.run(profileId, cid, idx + 1);
    });
    db.exec('COMMIT');
    const updated = attachMetaToTest(db.prepare('SELECT t.*, ol.name as outsource_lab_name FROM tests t LEFT JOIN outsource_labs ol ON t.default_outsource_lab_id = ol.id WHERE t.id = ?').get(profileId));
    res.json(updated);
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/tests', (req, res) => {
  const t = req.body;
  db.exec('BEGIN');
  try {
    const info = db.prepare(`
      INSERT INTO tests (code, name, department, sample_type, price, tat, is_outsource_default, default_outsource_lab_id, outsource_cost, notes, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      t.code.toUpperCase().trim(), t.name.trim(), t.department || 'Biochemistry', t.sample_type || 'Serum',
      Number(t.price || 0), t.tat || 'Same Day', t.is_outsource_default ? 1 : 0,
      t.default_outsource_lab_id || null, Number(t.outsource_cost || 0), t.notes || '', t.is_active === 0 ? 0 : 1
    );
    const testId = info.lastInsertRowid;
    const insertParam = db.prepare(`
      INSERT INTO test_parameters (test_id, sort_order, section_name, name, unit, input_type, options, male_min, male_max, female_min, female_max, child_min, child_max, normal_text, method)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    (t.parameters || []).forEach((p, idx) => {
      insertParam.run(
        testId, idx + 1, p.section_name || '', p.name, p.unit || '', p.input_type || 'number', p.options || '',
        p.male_min === '' || p.male_min === null || p.male_min === undefined ? null : Number(p.male_min),
        p.male_max === '' || p.male_max === null || p.male_max === undefined ? null : Number(p.male_max),
        p.female_min === '' || p.female_min === null || p.female_min === undefined ? null : Number(p.female_min),
        p.female_max === '' || p.female_max === null || p.female_max === undefined ? null : Number(p.female_max),
        p.child_min === '' || p.child_min === null || p.child_min === undefined ? null : Number(p.child_min),
        p.child_max === '' || p.child_max === null || p.child_max === undefined ? null : Number(p.child_max),
        p.normal_text || '', p.method || ''
      );
    });
    db.exec('COMMIT');
    const created = attachMetaToTest(db.prepare('SELECT t.*, ol.name as outsource_lab_name FROM tests t LEFT JOIN outsource_labs ol ON t.default_outsource_lab_id = ol.id WHERE t.id = ?').get(testId));
    res.json(created);
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err.message });
  }
});

function validateParameter(p) {
  if (Array.isArray(p.neonate_ranges)) {
    const seen = new Set();
    for (const row of p.neonate_ranges) {
      if (!Number.isInteger(+row.max_days) || +row.max_days<=0 || seen.has(+row.max_days))
        throw new Error('Enter a unique positive day limit for each neonatal range.');
      seen.add(+row.max_days);
      if (!row.text && (row.min==='' || row.max==='' || !(Number(row.min)<=Number(row.max))))
        throw new Error('Each neonatal range needs text or valid lower and upper values.');
    }
  }
  if (!String(p.name || '').trim()) throw new Error('Parameter name is required.');
  for (const [group,lo,hi] of [['Male','male_min','male_max'],['Female','female_min','female_max'],['Child','child_min','child_max'],['Critical','critical_low','critical_high']]) {
    const bounds = [p[lo],p[hi]].filter(x=>x!=null && x!=='').map(Number);
    if (bounds.some(x=>!Number.isFinite(x)) || bounds[0]>bounds[1]) throw new Error(group+' range is invalid. Check lower and upper values.');
  }
}
function removeParameter(id) {
  if (db.prepare('SELECT 1 FROM report_results WHERE parameter_id=? LIMIT 1').get(id))
    throw new Error('This parameter has report history. Keep it in Test Master to preserve its links.');
  db.prepare('DELETE FROM test_parameters WHERE id=?').run(id);
}
app.put('/api/tests/:id', (req, res) => {
  const t = req.body;
  const testId = Number(req.params.id);
  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE tests SET
        code = ?, name = ?, department = ?, sample_type = ?, price = ?, tat = ?,
        is_outsource_default = ?, default_outsource_lab_id = ?, outsource_cost = ?, notes = ?, is_active = ?
      WHERE id = ?
    `).run(
      t.code.toUpperCase().trim(), t.name.trim(), t.department || 'Biochemistry', t.sample_type || 'Serum',
      Number(t.price || 0), t.tat || 'Same Day', t.is_outsource_default ? 1 : 0,
      t.default_outsource_lab_id || null, Number(t.outsource_cost || 0), t.notes || '', t.is_active === 0 ? 0 : 1,
      testId
    );
    const remaining = new Set(db.prepare('SELECT id FROM test_parameters WHERE test_id=?').all(testId).map(p=>p.id));
    const edit = db.prepare(`UPDATE test_parameters SET sort_order=?, section_name=?, name=?, unit=?, input_type=?, options=?,
      male_min=?,male_max=?,female_min=?,female_max=?,child_min=?,child_max=?,normal_text=?,method=? WHERE id=? AND test_id=?`);
    const insertParam = db.prepare(`
      INSERT INTO test_parameters (test_id, sort_order, section_name, name, unit, input_type, options, male_min, male_max, female_min, female_max, child_min, child_max, normal_text, method)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    if (Array.isArray(t.parameters)) {
    t.parameters.forEach((p, idx) => {
      validateParameter(p);
      const values = [
        Number(p.sort_order || idx + 1), p.section_name || '', p.name, p.unit || '', p.input_type || 'number', p.options || '',
        p.male_min === '' || p.male_min === null || p.male_min === undefined ? null : Number(p.male_min),
        p.male_max === '' || p.male_max === null || p.male_max === undefined ? null : Number(p.male_max),
        p.female_min === '' || p.female_min === null || p.female_min === undefined ? null : Number(p.female_min),
        p.female_max === '' || p.female_max === null || p.female_max === undefined ? null : Number(p.female_max),
        p.child_min === '' || p.child_min === null || p.child_min === undefined ? null : Number(p.child_min),
        p.child_max === '' || p.child_max === null || p.child_max === undefined ? null : Number(p.child_max),
        p.normal_text || '', p.method || ''
      ];
      if (!p.id) insertParam.run(testId,...values);
      else {
        if (!remaining.delete(Number(p.id))) throw new Error('Parameter list changed. Reopen Test Master.');
        edit.run(...values,p.id,testId);
      }
    });
    for (const id of remaining) removeParameter(id);
    }

    db.exec('COMMIT');
    const updated = attachMetaToTest(db.prepare('SELECT t.*, ol.name as outsource_lab_name FROM tests t LEFT JOIN outsource_labs ol ON t.default_outsource_lab_id = ol.id WHERE t.id = ?').get(testId));
    res.json(updated);
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/tests/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM tests WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: 'Cannot delete test already used in patient registrations. Mark it inactive instead.' });
  }
});

// F8 Parameter Settings CRUD (manage every parameter across tests)
app.get('/api/parameters', (req, res) => {
  const { test_id } = req.query;
  const rows = test_id
    ? db.prepare(`
        SELECT tp.*, t.name as test_name, t.code as test_code
        FROM test_parameters tp
        JOIN tests t ON tp.test_id = t.id
        WHERE tp.test_id = ?
        ORDER BY tp.sort_order ASC, tp.id ASC
      `).all(Number(test_id))
    : db.prepare(`
        SELECT tp.*, t.name as test_name, t.code as test_code
        FROM test_parameters tp
        JOIN tests t ON tp.test_id = t.id
        ORDER BY t.name ASC, tp.sort_order ASC, tp.id ASC
      `).all();
  res.json(rows);
});

app.post('/api/tests/:testId/parameters', (req, res) => {
  const testId = Number(req.params.testId);
  const p = req.body;
  const toNum = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
  const neoJson = typeof p.neonate_ranges === 'string' ? p.neonate_ranges : JSON.stringify(p.neonate_ranges || []);
  try {validateParameter(p);} catch(err){return res.status(400).json({error:err.message});}
  const info = db.prepare(`
    INSERT INTO test_parameters (
      test_id, sort_order, section_name, name, unit, input_type, options,
      male_min, male_max, female_min, female_max, child_min, child_max,
      normal_text, method, print_index, report_name, default_value, formula,
      print_param_bold, print_result_bold, print_if_blank, hide_from_print,
      male_range_text, female_range_text, neonate_ranges, critical_low, critical_high, help_notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    testId, Number(p.sort_order || 1), p.section_name || '', p.name || 'New Parameter', p.unit || '',
    p.input_type || 'number', p.options || '',
    toNum(p.male_min), toNum(p.male_max), toNum(p.female_min), toNum(p.female_max), toNum(p.child_min), toNum(p.child_max),
    p.normal_text || '', p.method || '', p.print_index || '', p.report_name || '', p.default_value || '', p.formula || '',
    p.print_param_bold ? 1 : 0, p.print_result_bold ? 1 : 0, p.print_if_blank === 0 ? 0 : 1, p.hide_from_print ? 1 : 0,
    p.male_range_text || '', p.female_range_text || '', neoJson, toNum(p.critical_low), toNum(p.critical_high), p.help_notes || ''
  );
  res.json(db.prepare('SELECT tp.*, t.name as test_name, t.code as test_code FROM test_parameters tp JOIN tests t ON tp.test_id = t.id WHERE tp.id = ?').get(info.lastInsertRowid));
});

app.put('/api/parameters/:id', (req, res) => {
  const paramId = Number(req.params.id);
  const p = req.body;
  const toNum = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
  const neoJson = typeof p.neonate_ranges === 'string' ? p.neonate_ranges : JSON.stringify(p.neonate_ranges || []);

  db.exec('BEGIN');
  try {
    validateParameter(p);
    db.prepare(`
      UPDATE test_parameters SET
        sort_order = ?, section_name = ?, name = ?, unit = ?, input_type = ?, options = ?,
        male_min = ?, male_max = ?, female_min = ?, female_max = ?, child_min = ?, child_max = ?,
        normal_text = ?, method = ?, print_index = ?, report_name = ?, default_value = ?, formula = ?,
        print_param_bold = ?, print_result_bold = ?, print_if_blank = ?, hide_from_print = ?,
        male_range_text = ?, female_range_text = ?, neonate_ranges = ?, critical_low = ?, critical_high = ?, help_notes = ?
      WHERE id = ?
    `).run(
      Number(p.sort_order || 1), p.section_name || '', p.name || '', p.unit || '',
      p.input_type || 'number', p.options || '',
      toNum(p.male_min), toNum(p.male_max), toNum(p.female_min), toNum(p.female_max), toNum(p.child_min), toNum(p.child_max),
      p.normal_text || '', p.method || '', p.print_index || '', p.report_name || '', p.default_value || '', p.formula || '',
      p.print_param_bold ? 1 : 0, p.print_result_bold ? 1 : 0, p.print_if_blank === 0 ? 0 : 1, p.hide_from_print ? 1 : 0,
      p.male_range_text || '', p.female_range_text || '', neoJson, toNum(p.critical_low), toNum(p.critical_high), p.help_notes || '',
      paramId
    );

    const updatedParam = db.prepare('SELECT * FROM test_parameters WHERE id = ?').get(paramId);

    // If open inside a patient report, sync this parameter's metadata & ref_range immediately
    if (p.sync_registration_id && updatedParam) {
      const reg = db.prepare('SELECT * FROM registrations WHERE id = ?').get(Number(p.sync_registration_id));
      if (reg) {
        const refRange = computeRefRangeText(updatedParam, reg.gender, reg.age, reg.age_unit);
        const rrRows = db.prepare(`
          SELECT rr.*,rt.result_status,rt.verified_at FROM report_results rr
          JOIN registration_tests rt ON rr.registration_test_id = rt.id
          WHERE rt.registration_id = ? AND rr.parameter_id = ?
        `).all(reg.id, paramId);
        for (const rr of rrRows) {
          if (cbcLocked(rr,reg)||versions.meta(reg).was_sent) continue;
          const newFlag = evaluateFlag(rr.result_value, updatedParam, reg.gender, reg.age, reg.age_unit);
          db.prepare(`
            UPDATE report_results SET
              sort_order = ?, section_name = ?, parameter_name = ?, unit = ?, ref_range = ?, method = ?, flag = ?
            WHERE id = ?
          `).run(
            updatedParam.sort_order, updatedParam.section_name || '', updatedParam.name,
            updatedParam.unit || '', refRange, updatedParam.method || '', newFlag, rr.id
          );
        }
      }
    }

    db.exec('COMMIT');
    res.json(db.prepare('SELECT tp.*, t.name as test_name, t.code as test_code FROM test_parameters tp JOIN tests t ON tp.test_id = t.id WHERE tp.id = ?').get(paramId));
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/parameters/:id', (req, res) => {
  try { removeParameter(req.params.id); } catch(err) {return res.status(409).json({error:err.message});}
  res.json({ ok: true });
});

// Registrations List & Search
app.get('/api/registrations', (req, res) => {
  const { search = '', from = '', to = '', payment_status = '', report_status = '' } = req.query;
  const conditions = [];
  const params = [];

  if (search.trim()) {
    const q = `%${search.trim()}%`;
    conditions.push('(r.lab_no LIKE ? OR r.barcode LIKE ? OR r.patient_name LIKE ? OR r.phone LIKE ?)');
    params.push(q, q, q, q);
  }
  if (from) {
    conditions.push('r.reg_date >= ?');
    params.push(from);
  }
  if (to) {
    conditions.push('r.reg_date <= ?');
    params.push(to);
  }
  if (payment_status) {
    conditions.push('r.payment_status = ?');
    params.push(payment_status);
  }
  if (report_status) {
    conditions.push('r.report_status = ?');
    params.push(report_status);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT r.*,
      (SELECT COUNT(*) FROM report_versions v WHERE v.visit=r.id) AS revision,
      (SELECT action FROM desk_log dl WHERE dl.kind='Dispatch' AND dl.item=CAST(r.id AS TEXT) ORDER BY dl.id DESC LIMIT 1) AS dispatch_state,
      COALESCE(
        NULLIF((SELECT GROUP_CONCAT(rbi.test_code, ', ') FROM registration_bill_items rbi WHERE rbi.registration_id = r.id), ''),
        GROUP_CONCAT(rt.test_code, ', ')
      ) as test_codes,
      COALESCE(
        NULLIF((SELECT COUNT(*) FROM registration_bill_items rbi WHERE rbi.registration_id = r.id), 0),
        COUNT(rt.id)
      ) as test_count
    FROM registrations r
    LEFT JOIN registration_tests rt ON rt.registration_id = r.id
    ${whereClause}
    GROUP BY r.id
    ORDER BY r.id DESC
  `).all(...params);
  res.json(rows);
});



app.get('/api/registrations/lookup/:code', (req, res) => {
  const code = req.params.code.trim();
  const row = db.prepare('SELECT * FROM registrations WHERE barcode = ? OR lab_no = ?').get(code, code);
  if (!row) return res.status(404).json({ error: 'Registration not found for barcode/Lab No' });
  res.json(hydrateRegistration(row));
});

app.get('/api/registrations/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM registrations WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Registration not found' });
  res.json(hydrateRegistration(row));
});

// Create Registration + Bill
app.post('/api/registrations', (req, res) => {
  const b = req.body;
  const rawLabNo = String(b.lab_no || '').trim();
  if (!rawLabNo) {
    return res.status(400).json({ error: 'Lab ID is required.' });
  }
  if (!b.patient_name || !b.tests || b.tests.length === 0) {
    return res.status(400).json({ error: 'Patient name and at least one test are required' });
  }

  db.exec('BEGIN');
  try {
    const dupLab = db.prepare('SELECT id FROM registrations WHERE upper(lab_no) = upper(?)').get(rawLabNo);
    if (dupLab) {
      throw new Error(`Lab ID "${rawLabNo}" already exists. Please enter a unique Lab ID.`);
    }
    if(sequence.taken.get(0,rawLabNo,rawLabNo))throw Error('Lab ID or barcode already exists.');
    const lab_no = rawLabNo;
    let barcode = String(b.barcode || '').trim() || rawLabNo;
    const dupBarcode = db.prepare('SELECT id FROM registrations WHERE upper(barcode) = upper(?)').get(barcode);
    if (dupBarcode) {
      if (b.barcode && String(b.barcode).trim()) {
        throw new Error(`Barcode "${barcode}" already exists. Please enter a unique Barcode.`);
      }
      barcode = sequence.next().barcode;
    }
    if(sequence.taken.get(0,barcode,barcode))throw Error('Barcode or Lab ID already exists.');
    const reg_date = b.reg_date || nowDate();
    const reg_time = b.reg_time || nowTime();

    const gross_total = b.tests.reduce((acc, t) => acc + Number(t.price || 0), 0);
    let payment_mode = b.payment_mode || 'Cash';
    const isFoc = payment_mode === 'FOC';
    const discount_amount = isFoc ? gross_total : Math.max(0, Number(b.discount_amount || 0));
    const discount_pct = gross_total > 0 ? Number(((discount_amount / gross_total) * 100).toFixed(2)) : 0;
    const net_amount = Math.max(0, gross_total - discount_amount);
    const less_by_val = isFoc ? (b.less_by || 'FOC') : (b.less_by || '');
    const discount_reason_val = isFoc ? (b.discount_reason || 'Free Of Cost (FOC)') : (b.discount_reason || '');

    let cash_paid = Number(b.cash_paid || 0);
    let online_paid = Number(b.online_paid || 0);

    if (payment_mode === 'Cash') {
      online_paid = 0;
      cash_paid = Number(b.paid_amount ?? cash_paid);
    } else if (payment_mode === 'Online') {
      cash_paid = 0;
      online_paid = Number(b.paid_amount ?? online_paid);
    } else if (payment_mode === 'Unpaid' || isFoc) {
      cash_paid = 0;
      online_paid = 0;
    }

    const paid_amount = Math.min(net_amount, Math.max(0, cash_paid + online_paid));
    const due_amount = Math.max(0, net_amount - paid_amount);
    const payment_status = due_amount <= 0 ? 'PAID' : paid_amount > 0 ? 'PARTIAL' : 'DUE';

    let doctorName = b.referred_by_name || 'Self';
    if (b.doctor_id) {
      const doc = db.prepare('SELECT name FROM doctors WHERE id = ?').get(b.doctor_id);
      if (doc) doctorName = doc.name;
    }

    const regInfo = db.prepare(`
      INSERT INTO registrations (
        lab_no, barcode, reg_date, reg_time, title, patient_name, age, age_unit, gender,
        phone, email, address, doctor_id, referred_by_name, sample_collected_at, sample_received_at, reported_at,
        gross_total, discount_amount, discount_pct, less_by, discount_reason,
        net_amount, paid_amount, cash_paid, online_paid, payment_mode, payment_ref,
        due_amount, payment_status, report_status, notes,
        visit_by, ward_bed, channel, phlebotomist, priority, fasting, dispatch_to
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      lab_no, barcode, reg_date, reg_time, b.title || 'Mr.', b.patient_name.trim(), Number(b.age || 0), b.age_unit || 'Years', b.gender || 'Male',
      b.phone || '', b.email || '', b.address || '', b.doctor_id || null, doctorName,
      String(b.sample_collected_at || '').trim() || `${reg_date} ${reg_time}`,
      String(b.sample_received_at || '').trim() || String(b.sample_collected_at || '').trim() || `${reg_date} ${reg_time}`,
      String(b.reported_at || '').trim(),
      gross_total, discount_amount, discount_pct, less_by_val, discount_reason_val,
      net_amount, paid_amount, cash_paid, online_paid, payment_mode, b.payment_ref || '',
      due_amount, payment_status, b.notes || '',
      String(b.visit_by ?? '').trim(),
      String(b.ward_bed ?? '').trim(),
      String(b.channel ?? '').trim(),
      String(b.phlebotomist ?? '').trim(),
      String(b.priority ?? '').trim(),
      String(b.fasting ?? '').trim(),
      String(b.dispatch_to ?? '').trim()
    );

    const regId = regInfo.lastInsertRowid;
    saveIdentity(regId,b);
    if(local){
      const branch=db.prepare('select id from locations where id=?').get(Number(b.branch_id||1));
      if(!branch)throw Error('Unknown branch.');
      db.prepare('update registrations set branch_id=? where id=?').run(branch.id,regId);
    }
    sequence.advance(reg_date,lab_no);

    if (paid_amount > 0) {
      db.prepare(`
        INSERT INTO payments (
          registration_id, payment_date, payment_time, payment_type, payment_mode,
          cash_amount, online_amount, total_amount, reference_no, received_by, notes
        ) VALUES (?, ?, ?, 'INITIAL', ?, ?, ?, ?, ?, 'Front Desk', ?)
      `).run(
        regId, reg_date, reg_time, payment_mode, cash_paid, online_paid, paid_amount, b.payment_ref || '', 'Initial Bill Payment'
      );
    }

    const { billItems, reportItems } = expandProfileItems(b.tests);
    const insBill = db.prepare(`
      INSERT INTO registration_bill_items (registration_id, test_id, test_code, test_name, sample_type, price)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const bi of billItems) {
      insBill.run(regId, bi.test_id, bi.test_code, bi.test_name, bi.sample_type, bi.price);
    }

    const getParams = db.prepare('SELECT * FROM test_parameters WHERE test_id = ? ORDER BY sort_order ASC, id ASC');
    const insertRT = db.prepare(`
      INSERT INTO registration_tests (
        registration_id, test_id, test_name, test_code, department, sample_type, price,
        is_outsourced, outsource_lab_id, outsource_cost, outsource_status, result_status,
        source_profile_id, source_profile_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)
    `);
    const insertRR = db.prepare(`
      INSERT INTO report_results (
        registration_test_id, parameter_id, section_name, parameter_name, sort_order, result_value, unit, ref_range, flag, method
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const rep of reportItems) {
      const t = rep.test_row;
      const rtId = insertRT.run(
        regId, t.id, t.name, t.code, t.department, t.sample_type, rep.price,
        rep.is_outsourced, rep.outsource_lab_id, rep.outsource_cost,
        rep.is_outsourced ? 'Sent' : 'In-House',
        rep.source_profile_id, rep.source_profile_name || ''
      ).lastInsertRowid;

      const params = getParams.all(t.id);
      params.forEach((p, idx) => {
        const refRange = computeRefRangeText(p, b.gender || 'Male', Number(b.age || 0), b.age_unit || 'Years');
        const defVal = defaultParamValue(p, t);
        const defFlag = defVal ? evaluateFlag(defVal, p, b.gender || 'Male', Number(b.age || 0), b.age_unit || 'Years') : '';
        insertRR.run(rtId, p.id, p.section_name || '', p.name, p.sort_order || idx + 1, defVal, p.unit || '', refRange, defFlag, p.method || '');
      });
    }

    db.exec('COMMIT');
    const full = hydrateRegistration(db.prepare('SELECT * FROM registrations WHERE id = ?').get(regId));
    res.json(full);
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err.message });
  }
});

// Edit Registration (Preserves entered results for kept tests, updates billing & tests)
app.put('/api/registrations/:id', (req, res) => {
  const regId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM registrations WHERE id = ?').get(regId);
  if (!existing) return res.status(404).json({ error: 'Registration not found' });

  const b = req.body;
  db.exec('BEGIN');
  try {
    let doctorName = b.referred_by_name || 'Self';
    if (b.doctor_id) {
      const doc = db.prepare('SELECT name FROM doctors WHERE id = ?').get(b.doctor_id);
      if (doc) doctorName = doc.name;
    }

    const incomingTests = b.tests || [];
    const { billItems, reportItems } = expandProfileItems(incomingTests);

    db.prepare('DELETE FROM registration_bill_items WHERE registration_id = ?').run(regId);
    const insBill = db.prepare(`
      INSERT INTO registration_bill_items (registration_id, test_id, test_code, test_name, sample_type, price)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    let gross_total = 0;
    for (const bi of billItems) {
      gross_total += bi.price;
      insBill.run(regId, bi.test_id, bi.test_code, bi.test_name, bi.sample_type, bi.price);
    }

    const existingRTs = db.prepare('SELECT * FROM registration_tests WHERE registration_id = ?').all(regId);
    const existingByTestId = new Map(existingRTs.map(rt => [rt.test_id, rt]));
    const nextReportTestIds = new Set(reportItems.map(r => r.test_row.id));

    if(existingRTs.some(t=>!nextReportTestIds.has(t.test_id)&&(cbcLocked(t,existing)||versions.meta(existing).revision||versions.meta(existing).was_sent)))throw Error('Signed or amended test results cannot be removed from registration.');
    // Remove deselected tests
    for (const oldRT of existingRTs) {
      if (!nextReportTestIds.has(oldRT.test_id)) {
        db.prepare('DELETE FROM registration_tests WHERE id = ?').run(oldRT.id);
      }
    }

    const getParams = db.prepare('SELECT * FROM test_parameters WHERE test_id = ? ORDER BY sort_order ASC, id ASC');
    const insertRT = db.prepare(`
      INSERT INTO registration_tests (
        registration_id, test_id, test_name, test_code, department, sample_type, price,
        is_outsourced, outsource_lab_id, outsource_cost, outsource_status, result_status,
        source_profile_id, source_profile_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)
    `);
    const insertRR = db.prepare(`
      INSERT INTO report_results (
        registration_test_id, parameter_id, section_name, parameter_name, sort_order, result_value, unit, ref_range, flag, method
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const rep of reportItems) {
      const t = rep.test_row;
      if (existingByTestId.has(t.id)) {
        const oldRT = existingByTestId.get(t.id);
        db.prepare(`
          UPDATE registration_tests
          SET price = ?, is_outsourced = ?, outsource_lab_id = ?, outsource_cost = ?, source_profile_id = ?, source_profile_name = ?
          WHERE id = ?
        `).run(rep.price, rep.is_outsourced, rep.outsource_lab_id, rep.outsource_cost, rep.source_profile_id, rep.source_profile_name || '', oldRT.id);
      } else {
        const rtId = insertRT.run(
          regId, t.id, t.name, t.code, t.department, t.sample_type, rep.price,
          rep.is_outsourced, rep.outsource_lab_id, rep.outsource_cost,
          rep.is_outsourced ? 'Sent' : 'In-House',
          rep.source_profile_id, rep.source_profile_name || ''
        ).lastInsertRowid;
        const params = getParams.all(t.id);
        params.forEach((p, idx) => {
          const refRange = computeRefRangeText(p, b.gender || existing.gender, Number(b.age ?? existing.age), b.age_unit || existing.age_unit);
          const defVal = defaultParamValue(p, t);
          const defFlag = defVal ? evaluateFlag(defVal, p, b.gender || existing.gender, Number(b.age ?? existing.age), b.age_unit || existing.age_unit) : '';
          insertRR.run(rtId, p.id, p.section_name || '', p.name, p.sort_order || idx + 1, defVal, p.unit || '', refRange, defFlag, p.method || '');
        });
      }
    }

    const isFocEdit = b.payment_mode === 'FOC';
    const discount_amount = isFocEdit ? gross_total : Math.max(0, Number(b.discount_amount ?? existing.discount_amount));
    const discount_pct = gross_total > 0 ? Number(((discount_amount / gross_total) * 100).toFixed(2)) : 0;
    const net_amount = Math.max(0, gross_total - discount_amount);

    const paid_amount = existing.paid_amount;
    const due_amount = Math.max(0, net_amount - paid_amount);
    const payment_status = due_amount <= 0 ? 'PAID' : paid_amount > 0 ? 'PARTIAL' : 'DUE';

    // Recompute report_status based on remaining tests (preserve APPROVED once sent unless all pending)
    const allRTs = db.prepare('SELECT result_status FROM registration_tests WHERE registration_id = ?').all(regId);
    let report_status = 'PENDING';
    if (allRTs.length > 0) {
      if ((existing.report_status === 'APPROVED' || existing.report_sent_at) && allRTs.some(r => r.result_status !== 'PENDING')) {
        report_status = 'APPROVED';
      } else if (allRTs.every(r => r.result_status === 'VERIFIED')) report_status = 'VERIFIED';
      else if (allRTs.every(r => r.result_status === 'ENTERED' || r.result_status === 'VERIFIED')) report_status = 'ENTERED';
      else if (allRTs.some(r => r.result_status !== 'PENDING')) report_status = 'PARTIAL';
    }

    const nextLabNo = String(b.lab_no ?? existing.lab_no).trim();
    if (!nextLabNo) {
      throw new Error('Lab ID cannot be empty.');
    }
    if(nextLabNo!==existing.lab_no||(b.reg_date&&b.reg_date!==existing.reg_date))throw Error('Use Change Lab ID / Date to correct the visit.');
    const dupLab = db.prepare('SELECT id FROM registrations WHERE upper(lab_no) = upper(?) AND id != ?').get(nextLabNo, regId);
    if (dupLab) {
      throw new Error(`Lab ID "${nextLabNo}" already exists. Please enter a unique Lab ID.`);
    }
    const nextBarcode = String(b.barcode ?? existing.barcode).trim() || nextLabNo;
    if(sequence.taken.get(regId,nextBarcode,nextBarcode))throw Error('Barcode or Lab ID already exists.');
    const dupBar = db.prepare('SELECT id FROM registrations WHERE upper(barcode) = upper(?) AND id != ?').get(nextBarcode, regId);
    if (dupBar) {
      throw new Error(`Barcode "${nextBarcode}" already exists. Please enter a unique Barcode.`);
    }

    const nextCollected = b.sample_collected_at !== undefined ? String(b.sample_collected_at).trim() : existing.sample_collected_at;
    const nextReceived = b.sample_received_at !== undefined ? String(b.sample_received_at).trim() : existing.sample_received_at;
    const nextReported = b.reported_at !== undefined ? String(b.reported_at).trim() : existing.reported_at;

    db.prepare(`
      UPDATE registrations SET
        lab_no = ?, barcode = ?,
        reg_date = ?, reg_time = ?, title = ?, patient_name = ?, age = ?, age_unit = ?, gender = ?,
        phone = ?, email = ?, address = ?, doctor_id = ?, referred_by_name = ?,
        sample_collected_at = ?, sample_received_at = ?, reported_at = ?,
        gross_total = ?, discount_amount = ?, discount_pct = ?, less_by = ?, discount_reason = ?,
        net_amount = ?, due_amount = ?, payment_status = ?, report_status = ?, notes = ?,
        visit_by = ?, ward_bed = ?, channel = ?, phlebotomist = ?, priority = ?, fasting = ?, dispatch_to = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      nextLabNo, nextBarcode,
      b.reg_date || existing.reg_date, b.reg_time || existing.reg_time,
      b.title || existing.title, (b.patient_name || existing.patient_name).trim(),
      Number(b.age ?? existing.age), b.age_unit || existing.age_unit, b.gender || existing.gender,
      b.phone ?? existing.phone, b.email ?? existing.email, b.address ?? existing.address,
      b.doctor_id !== undefined ? (b.doctor_id || null) : existing.doctor_id, doctorName,
      nextCollected, nextReceived, nextReported,
      gross_total, discount_amount, discount_pct, b.less_by ?? existing.less_by, b.discount_reason ?? existing.discount_reason,
      net_amount, due_amount, payment_status, report_status, b.notes ?? existing.notes,
      String(b.visit_by ?? existing.visit_by ?? '').trim(),
      String(b.ward_bed ?? existing.ward_bed ?? '').trim(),
      String(b.channel ?? existing.channel ?? '').trim(),
      String(b.phlebotomist ?? existing.phlebotomist ?? '').trim(),
      String(b.priority ?? existing.priority ?? '').trim(),
      String(b.fasting ?? existing.fasting ?? '').trim(),
      String(b.dispatch_to ?? existing.dispatch_to ?? '').trim(), regId
    );
    saveIdentity(regId,b,true);

    db.exec('COMMIT');
    res.json(hydrateRegistration(db.prepare('SELECT * FROM registrations WHERE id = ?').get(regId)));
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/registrations/:id', (req, res) => {
  const regId = Number(req.params.id);
  if(db.prepare('select 1 from report_versions where visit=?').get(regId))return res.status(409).json({error:'This visit has archived reports and cannot be deleted.'});
  const info = db.prepare('DELETE FROM registrations WHERE id = ?').run(regId);
  if (info.changes === 0) return res.status(404).json({ error: 'Registration not found' });
  res.json({ ok: true });
});

function recomputeRegistrationReportStatus(regId) {
  const existing = db.prepare('SELECT report_status, report_sent_at FROM registrations WHERE id = ?').get(regId);
  const allRTs = db.prepare('SELECT result_status FROM registration_tests WHERE registration_id = ?').all(regId);
  let regReportStatus = 'PENDING';
  if (allRTs.length > 0) {
    if ((existing?.report_status === 'APPROVED' || existing?.report_sent_at) && allRTs.some(r => r.result_status !== 'PENDING')) {
      regReportStatus = 'APPROVED';
    } else if (allRTs.every(r => r.result_status === 'VERIFIED')) {
      regReportStatus = 'VERIFIED';
    } else if (allRTs.every(r => r.result_status === 'ENTERED' || r.result_status === 'VERIFIED')) {
      regReportStatus = 'ENTERED';
    } else if (allRTs.some(r => r.result_status !== 'PENDING')) {
      regReportStatus = 'PARTIAL';
    }
  }
  db.prepare('UPDATE registrations SET report_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(regReportStatus, regId);
  return regReportStatus;
}

// Wipe entered report results (all tests in a registration, or a single registration_test_id) while preserving registration & billing
app.post('/api/registrations/:id/wipe-report', (req, res) => {
  const regId = Number(req.params.id);
  const reg = db.prepare('SELECT * FROM registrations WHERE id = ?').get(regId);
  if (!reg) return res.status(404).json({ error: 'Registration not found' });

  if(versions.meta(reg).was_sent||cbcLocked({},reg)||versions.meta(reg).revision||db.prepare("select 1 from registration_tests where registration_id=? and result_status in ('VERIFIED','APPROVED')").get(regId))return res.status(409).json({error:'Use Edit verified report. Wiping a signed or revised visit is disabled.'});
  const rtId = req.body?.registration_test_id ? Number(req.body.registration_test_id) : null;
  db.exec('BEGIN');
  try {
    if (rtId) {
      const owned = db.prepare('SELECT id FROM registration_tests WHERE id = ? AND registration_id = ?').get(rtId, regId);
      if (!owned) {
        db.exec('ROLLBACK');
        return res.status(404).json({ error: 'Test report not found on this registration' });
      }
      db.prepare(`UPDATE report_results SET result_value = '', flag = '', updated_at = CURRENT_TIMESTAMP WHERE registration_test_id = ?`).run(rtId);
      db.prepare(`UPDATE registration_tests SET result_status = 'PENDING', interpretation = '', verified_by = '', verified_at = '' WHERE id = ?`).run(rtId);
    } else {
      db.prepare(`
        UPDATE report_results
        SET result_value = '', flag = '', updated_at = CURRENT_TIMESTAMP
        WHERE registration_test_id IN (SELECT id FROM registration_tests WHERE registration_id = ?)
      `).run(regId);
      db.prepare(`
        UPDATE registration_tests
        SET result_status = 'PENDING', interpretation = '', verified_by = '', verified_at = ''
        WHERE registration_id = ?
      `).run(regId);
      db.prepare(`UPDATE registrations SET report_sent_at = '', reported_at = '' WHERE id = ?`).run(regId);
    }
    recomputeRegistrationReportStatus(regId);
    db.exec('COMMIT');
    res.json(hydrateRegistration(db.prepare('SELECT * FROM registrations WHERE id = ?').get(regId)));
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err.message });
  }
});

// Delete a single test report from a registration (recalculates billing totals)
app.delete('/api/registration-tests/:id', (req, res) => {
  const rtId = Number(req.params.id);
  const rt = db.prepare('SELECT * FROM registration_tests WHERE id = ?').get(rtId);
  if (!rt) return res.status(404).json({ error: 'Test report not found' });

  const reg = db.prepare('SELECT * FROM registrations WHERE id = ?').get(rt.registration_id);
  if (!reg) return res.status(404).json({ error: 'Registration not found' });

  if(cbcLocked(rt,reg)||versions.meta(reg).revision||versions.meta(reg).was_sent)return res.status(409).json({error:'A released or revised report cannot be deleted.'});
  const count = db.prepare('SELECT COUNT(*) as c FROM registration_tests WHERE registration_id = ?').get(rt.registration_id).c;
  if (count <= 1) {
    return res.status(400).json({ error: 'This is the only test on the registration. Use Wipe Report or Delete Entry instead.' });
  }

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM registration_tests WHERE id = ?').run(rtId);
    const remaining = db.prepare('SELECT price FROM registration_tests WHERE registration_id = ?').all(rt.registration_id);
    const gross = remaining.reduce((s, r) => s + Number(r.price || 0), 0);
    const disc = Math.min(Number(reg.discount_amount || 0), gross);
    const discPct = gross > 0 ? Number(((disc / gross) * 100).toFixed(2)) : 0;
    const net = Math.max(0, gross - disc);
    const paid = Number(reg.paid_amount || 0);
    const due = Math.max(0, net - paid);
    const payStatus = due <= 0 ? 'PAID' : (paid > 0 ? 'PARTIAL' : 'UNPAID');

    db.prepare(`
      UPDATE registrations SET
        gross_total = ?, discount_amount = ?, discount_pct = ?,
        net_amount = ?, due_amount = ?, payment_status = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(gross, disc, discPct, net, due, payStatus, rt.registration_id);

    recomputeRegistrationReportStatus(rt.registration_id);
    db.exec('COMMIT');
    res.json(hydrateRegistration(db.prepare('SELECT * FROM registrations WHERE id = ?').get(rt.registration_id)));
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err.message });
  }
});

// Collect Due Payment
app.post('/api/registrations/:id/collect-due', (req, res) => {
  const regId = Number(req.params.id);
  const reg = db.prepare('SELECT * FROM registrations WHERE id = ?').get(regId);
  if (!reg) return res.status(404).json({ error: 'Registration not found' });

  const b = req.body;
  const payment_mode = b.payment_mode || 'Cash';
  let cash_amount = Number(b.cash_amount || 0);
  let online_amount = Number(b.online_amount || 0);
  if (payment_mode === 'Cash') {
    online_amount = 0;
    cash_amount = Number(b.amount ?? cash_amount);
  } else if (payment_mode === 'Online') {
    cash_amount = 0;
    online_amount = Number(b.amount ?? online_amount);
  }
  const total_amount = cash_amount + online_amount;
  if(local&&(!Number.isFinite(total_amount)||cash_amount<0||online_amount<0||Math.round(total_amount*100)>Math.round(reg.due_amount*100)))return res.status(400).json({error:'Payment exceeds outstanding balance or is invalid.'});
  if (total_amount <= 0) return res.status(400).json({ error: 'Payment amount must be greater than 0' });

  db.exec('BEGIN');
  try {
    const pDate = b.payment_date || nowDate();
    const pTime = b.payment_time || nowTime();

    db.prepare(`
      INSERT INTO payments (
        registration_id, payment_date, payment_time, payment_type, payment_mode,
        cash_amount, online_amount, total_amount, reference_no, received_by, notes
      ) VALUES (?, ?, ?, 'DUE_COLLECTION', ?, ?, ?, ?, ?, ?, ?)
    `).run(
      regId, pDate, pTime, payment_mode, cash_amount, online_amount, total_amount,
      b.reference_no || '', b.received_by || 'Front Desk', b.notes || 'Due Balance Collection'
    );

    const newCash = reg.cash_paid + cash_amount;
    const newOnline = reg.online_paid + online_amount;
    const newPaid = Math.min(reg.net_amount, reg.paid_amount + total_amount);
    const newDue = Math.max(0, reg.net_amount - newPaid);
    const newStatus = newDue <= 0 ? 'PAID' : 'PARTIAL';
    const newMode = newCash > 0 && newOnline > 0 ? 'Split' : newOnline > 0 ? 'Online' : 'Cash';

    db.prepare(`
      UPDATE registrations SET
        paid_amount = ?, cash_paid = ?, online_paid = ?, due_amount = ?,
        payment_status = ?, payment_mode = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(newPaid, newCash, newOnline, newDue, newStatus, newMode, regId);

    db.exec('COMMIT');
    res.json(hydrateRegistration(db.prepare('SELECT * FROM registrations WHERE id = ?').get(regId)));
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err.message });
  }
});

// Save / Verify Report Results
app.put('/api/registrations/:id/reports', (req, res) => {
  const regId = Number(req.params.id);
  const reg = db.prepare('SELECT * FROM registrations WHERE id = ?').get(regId);
  if (!reg) return res.status(404).json({ error: 'Registration not found' });

  const {
    tests = [],
    verify_all = false,
    verified_by = '',
    sample_collected_at,
    sample_received_at,
    reported_at
  } = req.body;
  const settings = db.prepare('SELECT pathologist_name FROM lab_settings WHERE id = 1').get();
  const signer = verified_by || settings?.pathologist_name || 'Pathologist';
  const verifyTimestamp = `${nowDate()} ${nowTime()}`;

  db.exec('BEGIN');
  try {
    versions.checkSave(req,reg);
    const getParam = db.prepare('SELECT * FROM test_parameters WHERE id = ?');
    const updateRR = db.prepare(`
      UPDATE report_results SET result_value = ?, flag = ?, ref_range = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND registration_test_id = ?
    `);
    const savedTest = db.prepare('SELECT * FROM registration_tests WHERE id=? AND registration_id=?');
    for (const t of tests) {
      const current = savedTest.get(t.id,regId);
      if (!current || cbcLocked(current,reg)) continue;
      let hasAnyValue = false;
      for (const r of (t.results || [])) {
        const val = r.result_value ?? '';
        if (String(val).trim() !== '') hasAnyValue = true;
        const param = r.parameter_id ? getParam.get(r.parameter_id) : null;
        const flag = r.flag_override !== undefined
          ? r.flag_override
          : param
            ? evaluateFlag(val, param, reg.gender, reg.age, reg.age_unit)
            : '';
        const refRange = r.ref_range ?? '';
        updateRR.run(String(val), flag, refRange, r.id, t.id);
      }

      if ((verify_all || t.verify) && !hasAnyValue && db.prepare("SELECT 1 FROM report_results rr LEFT JOIN test_parameters p ON p.id=rr.parameter_id WHERE rr.registration_test_id=? AND coalesce(p.hide_from_print,0)=0 LIMIT 1").get(t.id))
        throw Error('Blank report. Enter a result before verifying '+current.test_name+'.');
      if(verify_all||t.verify){
        const sample=db.prepare("SELECT action FROM desk_log WHERE kind='Sample' AND item=? ORDER BY id DESC LIMIT 1").get(String(t.id));
        if(['Rejected','Recollection requested'].includes(sample?.action))throw Error('Resolve the rejected sample for '+current.test_name+' before verification.');
      }
      const status = verify_all || t.verify
        ? 'VERIFIED'
        : hasAnyValue
          ? 'ENTERED'
          : 'PENDING';

      db.prepare(`
        UPDATE registration_tests SET
          result_status = ?, interpretation = ?, verified_by = ?, verified_at = ?
        WHERE id = ? AND registration_id = ?
      `).run(
        status,
        t.interpretation || '',
        status === 'VERIFIED' ? signer : '',
        status === 'VERIFIED' ? verifyTimestamp : '',
        t.id,
        regId
      );
    }

    // Reporting Time automatically records the verification timestamp when verified, or preserves manual edit
    const nextCollectedAt = sample_collected_at !== undefined ? String(sample_collected_at).trim() : reg.sample_collected_at;
    const nextReceivedAt = sample_received_at !== undefined ? String(sample_received_at).trim() : reg.sample_received_at;
    const nextReportedAt = verify_all
      ? verifyTimestamp
      : (reported_at !== undefined ? String(reported_at).trim() : reg.reported_at);

    db.prepare(`
      UPDATE registrations SET
        sample_collected_at = ?, sample_received_at = ?, reported_at = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(nextCollectedAt, nextReceivedAt, nextReportedAt, regId);

    versions.afterSave(req,regId,recomputeRegistrationReportStatus(regId));
    db.exec('COMMIT');
    res.json(hydrateRegistration(db.prepare('SELECT * FROM registrations WHERE id = ?').get(regId)));
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err.message });
  }
});

// Sync parameters from Test Master for an existing registration_test (preserving entered values)
app.post('/api/registration-tests/:id/sync-params', (req, res) => {
  const rt = db.prepare(`
    SELECT rt.*, r.gender, r.age, r.age_unit
    FROM registration_tests rt
    JOIN registrations r ON rt.registration_id = r.id
    WHERE rt.id = ?
  `).get(req.params.id);
  if (!rt) return res.status(404).json({ error: 'Registration test not found' });

  db.exec('BEGIN');
  try {
    const existing = db.prepare('SELECT * FROM report_results WHERE registration_test_id = ?').all(rt.id);
    const patient = db.prepare('SELECT * FROM registrations WHERE id=?').get(rt.registration_id);
    const layout = cbcLayout(rt,existing,patient);
    if (layout.locked||versions.meta(patient).was_sent) throw new Error('Verified results are locked. Create an amendment before changing them.');
    const insert = db.prepare(`INSERT INTO report_results
      (registration_test_id,parameter_id,section_name,parameter_name,sort_order,result_value,unit,ref_range,flag,method)
      VALUES (?,?,?,?,?,'',?,?,'',?)`);
    for (const p of layout.missing) insert.run(rt.id,p.parameter_id,p.section_name,p.parameter_name,p.sort_order,p.unit,p.ref_range,p.method);
    const update=db.prepare('UPDATE report_results SET sort_order=?,section_name=?,parameter_name=?,unit=?,method=?,ref_range=? WHERE id=?');
    const source=db.prepare('SELECT * FROM test_parameters WHERE id=? AND test_id=?');
    for(const r of existing){
      const p=source.get(r.parameter_id,rt.test_id);
      if(!p||String(r.result_value??'').trim())continue;
      update.run(p.sort_order,p.section_name||'',p.name,p.unit||'',p.method||'',computeRefRangeText(p,patient.gender,patient.age,patient.age_unit),r.id);
    }
    db.exec('COMMIT');
    res.json(hydrateRegistration(patient));
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err.message });
  }
});

// Update Outsource Test Status
app.put('/api/registration-tests/:id/outsource', (req, res) => {
  const { is_outsourced, outsource_lab_id, outsource_cost, outsource_status } = req.body;
  db.prepare(`
    UPDATE registration_tests SET
      is_outsourced = ?, outsource_lab_id = ?, outsource_cost = ?, outsource_status = ?
    WHERE id = ?
  `).run(
    is_outsourced ? 1 : 0, outsource_lab_id || null, Number(outsource_cost || 0), outsource_status || 'Sent', req.params.id
  );
  res.json({ ok: true });
});

// Outsource Worklist
app.get('/api/outsource-worklist', (_req, res) => {
  const rows = db.prepare(`
    SELECT rt.*, r.lab_no, r.barcode, r.reg_date, r.patient_name, r.age, r.gender, ol.name as outsource_lab_name
    FROM registration_tests rt
    JOIN registrations r ON rt.registration_id = r.id
    LEFT JOIN outsource_labs ol ON rt.outsource_lab_id = ol.id
    WHERE rt.is_outsourced = 1
    ORDER BY r.id DESC, rt.id ASC
  `).all();
  res.json(rows);
});

// Total Collection & Accounts Summary
app.get('/api/accounts/collection', (req, res) => {
  const from = req.query.from || nowDate();
  const to = req.query.to || nowDate();

  const billingSummary = db.prepare(`
    SELECT
      COUNT(*) as patient_count,
      COALESCE(SUM(gross_total), 0) as gross_billed,
      COALESCE(SUM(discount_amount), 0) as total_discount,
      COALESCE(SUM(net_amount), 0) as net_billed,
      COALESCE(SUM(due_amount), 0) as current_due_on_bills
    FROM registrations
    WHERE reg_date >= ? AND reg_date <= ?
  `).get(from, to);

  const paymentsList = db.prepare(`
    SELECT p.*, r.lab_no, r.patient_name, r.phone, r.discount_amount, r.less_by
    FROM payments p
    JOIN registrations r ON p.registration_id = r.id
    WHERE p.payment_date >= ? AND p.payment_date <= ?
    ORDER BY p.payment_date DESC, p.id DESC
  `).all(from, to);

  const paymentSummary = db.prepare(`
    SELECT
      COALESCE(SUM(cash_amount), 0) as total_cash,
      COALESCE(SUM(online_amount), 0) as total_online,
      COALESCE(SUM(total_amount), 0) as total_collected,
      COALESCE(SUM(CASE WHEN payment_type = 'INITIAL' THEN total_amount ELSE 0 END), 0) as initial_collected,
      COALESCE(SUM(CASE WHEN payment_type = 'DUE_COLLECTION' THEN total_amount ELSE 0 END), 0) as due_collected
    FROM payments
    WHERE payment_date >= ? AND payment_date <= ?
  `).get(from, to);

  const discountAudit = db.prepare(`
    SELECT id, lab_no, reg_date, patient_name, gross_total, discount_amount, discount_pct, less_by, discount_reason, net_amount
    FROM registrations
    WHERE reg_date >= ? AND reg_date <= ? AND discount_amount > 0
    ORDER BY id DESC
  `).all(from, to);

  const doctorSummary = db.prepare(`
    SELECT
      COALESCE(d.name, 'Self') as doctor_name,
      COALESCE(d.commission_pct, 0) as commission_pct,
      COUNT(r.id) as patient_count,
      COALESCE(SUM(r.net_amount), 0) as net_business,
      COALESCE(SUM(r.net_amount * COALESCE(d.commission_pct, 0) / 100.0), 0) as referral_amount
    FROM registrations r
    LEFT JOIN doctors d ON r.doctor_id = d.id
    WHERE r.reg_date >= ? AND r.reg_date <= ?
    GROUP BY COALESCE(d.id, 0)
    ORDER BY net_business DESC
  `).all(from, to);

  const ieRows = db.prepare(`
    SELECT * FROM income_expenses
    WHERE entry_date >= ? AND entry_date <= ?
    ORDER BY entry_date DESC, id DESC
  `).all(from, to);

  const ieSummary = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN entry_type = 'INCOME' THEN amount ELSE 0 END), 0) as other_income,
      COALESCE(SUM(CASE WHEN entry_type = 'INCOME' AND payment_mode = 'Cash' THEN amount ELSE 0 END), 0) as other_income_cash,
      COALESCE(SUM(CASE WHEN entry_type = 'INCOME' AND payment_mode = 'Online' THEN amount ELSE 0 END), 0) as other_income_online,
      COALESCE(SUM(CASE WHEN entry_type = 'EXPENSE' THEN amount ELSE 0 END), 0) as total_expense,
      COALESCE(SUM(CASE WHEN entry_type = 'EXPENSE' AND payment_mode = 'Cash' THEN amount ELSE 0 END), 0) as expense_cash,
      COALESCE(SUM(CASE WHEN entry_type = 'EXPENSE' AND payment_mode = 'Online' THEN amount ELSE 0 END), 0) as expense_online
    FROM income_expenses
    WHERE entry_date >= ? AND entry_date <= ?
  `).get(from, to);

  const outsourceSummary = db.prepare(`
    SELECT
      COALESCE(ol.name, 'Unassigned') as outsource_lab_name,
      COUNT(rt.id) as test_count,
      COALESCE(SUM(rt.price), 0) as billed_amount,
      COALESCE(SUM(rt.outsource_cost), 0) as payable_cost
    FROM registration_tests rt
    JOIN registrations r ON rt.registration_id = r.id
    LEFT JOIN outsource_labs ol ON rt.outsource_lab_id = ol.id
    WHERE rt.is_outsourced = 1 AND r.reg_date >= ? AND r.reg_date <= ?
    GROUP BY COALESCE(ol.id, 0)
  `).all(from, to);

  res.json({
    from,
    to,
    billingSummary,
    paymentSummary,
    paymentsList,
    discountAudit,
    doctorSummary,
    ieRows,
    ieSummary,
    outsourceSummary,
    net_cash_in_hand: (paymentSummary.total_cash || 0) + (ieSummary.other_income_cash || 0) - (ieSummary.expense_cash || 0),
    net_online_balance: (paymentSummary.total_online || 0) + (ieSummary.other_income_online || 0) - (ieSummary.expense_online || 0)
  });
});

// Income & Expense CRUD
app.get('/api/income-expenses', (req, res) => {
  const { from, to, entry_type } = req.query;
  const conds = [];
  const params = [];
  if (from) { conds.push('entry_date >= ?'); params.push(from); }
  if (to) { conds.push('entry_date <= ?'); params.push(to); }
  if (entry_type) { conds.push('entry_type = ?'); params.push(entry_type); }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM income_expenses ${where} ORDER BY entry_date DESC, id DESC`).all(...params);
  res.json(rows);
});

app.post('/api/income-expenses', (req, res) => {
  const e = req.body;
  const info = db.prepare(`
    INSERT INTO income_expenses (entry_date, entry_type, category, description, party_name, amount, payment_mode, reference_no)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    e.entry_date || nowDate(), e.entry_type || 'EXPENSE', e.category || 'General',
    e.description || '', e.party_name || '', Number(e.amount || 0), e.payment_mode || 'Cash', e.reference_no || ''
  );
  res.json(db.prepare('SELECT * FROM income_expenses WHERE id = ?').get(info.lastInsertRowid));
});

app.delete('/api/income-expenses/:id', (req, res) => {
  db.prepare('DELETE FROM income_expenses WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------------- Mindray BC-20s LAN HL7 Analyzer Endpoints ----------------
const sseClients = new Set();

function broadcastAnalyzerEvent(eventName, data) {
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

function mapCanonicalToResultRow(canonicalParams, rrRow) {
  const p = String(rrRow.parameter_name || '').toLowerCase().trim();
  const sec = String(rrRow.section_name || '').toUpperCase();
  if (sec === 'SMEAR STUDY') return null;

  const exactMatchers = {
    Haemoglobin: () => (p.includes('haemoglobin') || p.includes('hemoglobin')) && !p.includes('foetal') && !p.includes('hba1c') && !p.includes('electrophoresis'),
    'Total RBC': () => p.includes('total rbc') || p.includes('red blood cells') || p === 'rbc count' || p === 'rbc',
    PCV: () => p === 'pcv' || p.includes('pcv /') || p.includes('p.c.v.'),
    MCV: () => p === 'mcv' || p === 'm.c.v.',
    MCH: () => p === 'mch' || p === 'm.c.h.',
    MCHC: () => p === 'mchc' || p === 'm.c.h.c.',
    RDW: () => p === 'rdw' || p === 'rdw-cv' || p === 'r.d.w.',
    PDW: () => p === 'pdw',
    MPV: () => p === 'mpv',
    'Total WBC': () => p.includes('total wbc') || p.includes('total w.b.c') || p === 'tlc',
    'Platelet Count': () => p.includes('platelet count') || p.includes('platelet cnt'),
    Neutrophils: () => p === 'neutrophils',
    Lymphocytes: () => p === 'lymphocytes',
    Eosinophils: () => p === 'eosinophils',
    Monocytes: () => p === 'monocytes',
    Basophils: () => p === 'basophils',
    'Absolute Neutrophils': () => p.includes('absolute neutrophils'),
    'Absolute Lymphocytes': () => p.includes('absolute lymphocytes'),
    'Absolute Eosinophils': () => p.includes('absolute eosinophils') || p === 'aec',
    'Absolute Monocytes': () => p.includes('absolute monocytes'),
    'Absolute Basophils': () => p.includes('absolute basophils')
  };

  for (const [canonKey, val] of Object.entries(canonicalParams || {})) {
    const fn = exactMatchers[canonKey];
    if (fn && fn()) return val;
  }
  return null;
}

const IPV4_REGEX = /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$/;

app.get('/api/analyzer/status', (_req, res) => {
  const settingsRow = db.prepare('SELECT hl7_host, hl7_port, hl7_enabled, analyzer_ip FROM lab_settings WHERE id = 1').get() || {};
  res.json({
    ...getHl7ServerState(),
    configured_host: settingsRow.hl7_host || '0.0.0.0',
    configured_port: Number(settingsRow.hl7_port || 5100),
    analyzer_ip: settingsRow.analyzer_ip || '',
    hl7_enabled: settingsRow.hl7_enabled !== 0
  });
});

app.put('/api/analyzer/settings', async (req, res) => {
  const port = Math.max(1024, Math.min(65535, Number(req.body?.hl7_port || 5100)));
  const rawHost = String(req.body?.hl7_host ?? '0.0.0.0').trim() || '0.0.0.0';
  const rawAnalyzerIp = String(req.body?.analyzer_ip ?? '').trim();
  const enabled = req.body?.hl7_enabled === false || req.body?.hl7_enabled === 0 ? 0 : 1;

  if (!IPV4_REGEX.test(rawHost)) {
    return res.status(400).json({ error: 'Invalid PC Listener IP. Use 0.0.0.0 (all interfaces) or a valid IPv4 like 192.168.29.138.' });
  }
  if (rawAnalyzerIp && !IPV4_REGEX.test(rawAnalyzerIp)) {
    return res.status(400).json({ error: 'Invalid Mindray IP address. Enter a valid IPv4 like 192.168.29.200.' });
  }

  db.prepare('UPDATE lab_settings SET hl7_host = ?, hl7_port = ?, hl7_enabled = ?, analyzer_ip = ? WHERE id = 1').run(
    rawHost,
    port,
    enabled,
    rawAnalyzerIp
  );
  if (enabled) {
    await startHl7Listener({ host: rawHost, port, analyzerIp: rawAnalyzerIp, onNewRun: (item) => broadcastAnalyzerEvent('incoming_cbc', item) });
  }
  res.json({
    ...getHl7ServerState(),
    configured_host: rawHost,
    configured_port: port,
    analyzer_ip: rawAnalyzerIp,
    hl7_enabled: Boolean(enabled)
  });
});

app.post('/api/analyzer/ping', (req, res) => {
  const settingsRow = db.prepare('SELECT analyzer_ip FROM lab_settings WHERE id = 1').get() || {};
  const targetIp = String(req.body?.ip ?? settingsRow.analyzer_ip ?? '').trim();
  if (!IPV4_REGEX.test(targetIp)) {
    return res.status(400).json({ error: 'Enter a valid Mindray IPv4 address (e.g. 192.168.29.200) to ping.' });
  }
  const args = process.platform === 'win32' ? ['-n', '1', '-w', '1200', targetIp] : ['-c', '1', '-W', '1', targetIp];
  const started = Date.now();
  execFile('ping', args, { timeout: 2500 }, (err, stdout, stderr) => {
    const latencyMs = Date.now() - started;
    const outText = String(stdout || stderr || '').trim();
    const reachable = !err && /ttl=/i.test(outText);
    res.json({ ok: true, ip: targetIp, reachable, latencyMs, output: outText.split(/\r?\n/).slice(0, 4).join(' | ') });
  });
});

app.get('/api/analyzer/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive'
  });
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  sseClients.add(res);
  req.on('close', () => sseClients.delete(res));
});

app.get('/api/analyzer/inbox', (req, res) => {
  const status = req.query.status;
  const rows = status
    ? db.prepare('SELECT * FROM analyzer_inbox WHERE status = ? ORDER BY id DESC LIMIT 50').all(status)
    : db.prepare('SELECT * FROM analyzer_inbox ORDER BY id DESC LIMIT 50').all();
  res.json(
    rows.map(r => ({
      ...r,
      parsed: (() => {
        try { return JSON.parse(r.parsed_results || '{}'); } catch { return {}; }
      })()
    }))
  );
});

app.post('/api/analyzer/inbox/:id/accept', (req, res) => {
  const item = db.prepare('SELECT * FROM analyzer_inbox WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Inbox item not found' });

  const regId = Number(req.body?.registration_id || item.matched_registration_id);
  if (!regId) return res.status(400).json({ error: 'Please select a patient registration to import CBC into.' });

  const reg = db.prepare('SELECT * FROM registrations WHERE id = ?').get(regId);
  if (!reg) return res.status(404).json({ error: 'Target registration not found' });

  if(cbcLocked({},reg)||versions.meta(reg).was_sent||versions.meta(reg).revision_pending)return res.status(409).json({error:'Do not import over a released report or a correction.'});
  const parsed = (() => {
    try { return JSON.parse(item.parsed_results || '{}'); } catch { return {}; }
  })();
  const histograms = (parsed.histograms && Object.keys(parsed.histograms).length > 0)
    ? parsed.histograms
    : (item.raw_hl7 ? parseHl7Message(item.raw_hl7).histograms : {});
  const canon = { ...(parsed.parameters || {}) };
  // Derive Absolute Eosinophils automatically if WBC & Eos% are present
  if (canon['Total WBC'] && canon['Eosinophils'] !== undefined && !canon['Absolute Eosinophils']) {
    canon['Absolute Eosinophils'] = String(Math.round((Number(canon['Total WBC']) * Number(canon['Eosinophils'])) / 100));
  }

  db.exec('BEGIN');
  try {
    const rts = db.prepare('SELECT * FROM registration_tests WHERE registration_id = ?').all(reg.id);
    const updateRR = db.prepare('UPDATE report_results SET result_value = ?, flag = ?, ref_range = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?');
    const getParam = db.prepare('SELECT * FROM test_parameters WHERE id = ?');

    let updatedCount = 0;
    for (const rt of rts) {
      const rows = db.prepare('SELECT * FROM report_results WHERE registration_test_id = ?').all(rt.id);
      let touchedThisTest = false;
      for (const rr of rows) {
        const mappedVal = mapCanonicalToResultRow(canon, rr);
        if (mappedVal === null || mappedVal === undefined || mappedVal === '') continue;
        const param = rr.parameter_id ? getParam.get(rr.parameter_id) : null;
        const refRange = param ? computeRefRangeText(param, reg.gender, reg.age, reg.age_unit) : (rr.ref_range || '');
        const flag = param ? evaluateFlag(mappedVal, param, reg.gender, reg.age, reg.age_unit) : '';
        updateRR.run(String(mappedVal), flag, refRange, rr.id);
        touchedThisTest = true;
        updatedCount++;
      }
      if (touchedThisTest && rt.result_status === 'PENDING') {
        db.prepare(`UPDATE registration_tests SET result_status = 'ENTERED' WHERE id = ?`).run(rt.id);
      }
      if (touchedThisTest && histograms && Object.keys(histograms).length > 0 && /^CBC/i.test(rt.test_code || rt.test_name)) {
        db.prepare(`UPDATE registration_tests SET histograms_json = ? WHERE id = ?`).run(JSON.stringify(histograms), rt.id);
      }
    }

    if (updatedCount === 0) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: `Patient ${reg.lab_no} does not have any CBC / Hematology parameters to fill.` });
    }

    recomputeRegistrationReportStatus(reg.id);
    const fullName = `${reg.title ? `${reg.title} ` : ''}${reg.patient_name}`.trim();
    db.prepare(`
      UPDATE analyzer_inbox
      SET status = 'ACCEPTED', matched_registration_id = ?, matched_lab_no = ?, matched_patient_name = ?
      WHERE id = ?
    `).run(reg.id, reg.lab_no, fullName, item.id);

    db.exec('COMMIT');
    res.json({
      ok: true,
      updatedCount,
      registration: hydrateRegistration(db.prepare('SELECT * FROM registrations WHERE id = ?').get(reg.id))
    });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/analyzer/inbox/:id/dismiss', (req, res) => {
  db.prepare(`UPDATE analyzer_inbox SET status = 'DISMISSED' WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

// Send a real MLLP-framed Mindray BC-20s HL7 packet over localhost TCP to verify end-to-end LAN listener
app.post('/api/analyzer/simulate', async (req, res) => {
  const sampleId = String(req.body?.sample_id || '').trim() || (() => {
    const latest = db.prepare(`
      SELECT r.barcode, r.lab_no
      FROM registrations r
      JOIN registration_tests rt ON rt.registration_id = r.id
      WHERE upper(rt.test_code) LIKE 'CBC%'
      ORDER BY r.id DESC LIMIT 1
    `).get();
    return latest?.barcode || latest?.lab_no || 'BC260012';
  })();

  const state = getHl7ServerState();
  const port = state.port || 5100;
  const targetHost = state.host && state.host !== '0.0.0.0' ? state.host : '127.0.0.1';
  const rawHl7 = buildSampleMindrayHl7(sampleId);
  const mllpPacket = Buffer.concat([Buffer.from([0x0b]), Buffer.from(rawHl7, 'utf8'), Buffer.from([0x1c, 0x0d])]);

  try {
    const ackText = await new Promise((resolve, reject) => {
      const client = net.createConnection({ host: targetHost, port }, () => {
        client.write(mllpPacket);
      });
      let resp = Buffer.alloc(0);
      const timer = setTimeout(() => {
        client.destroy();
        reject(new Error(`Timeout waiting for HL7 ACK on port ${port}`));
      }, 3000);
      client.on('data', (chunk) => {
        resp = Buffer.concat([resp, chunk]);
        if (resp.includes(0x1c)) {
          clearTimeout(timer);
          client.end();
          resolve(resp.toString('utf8').replace(/[\x0b\x1c]/g, '').trim());
        }
      });
      client.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    const matched = findRegistrationForSampleId(sampleId);
    res.json({ ok: true, sample_id: sampleId, port, ack: ackText, matched });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------- Direct WhatsApp PDF Delivery & QR Linking ----------------
app.get('/api/whatsapp/status', (_req, res) => {
  res.json(getWhatsAppState());
});

app.post('/api/whatsapp/connect', async (req, res) => {
  try {
    const st = await connectWhatsApp({ forceNew: Boolean(req.body?.force_new) });
    res.json(st);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/whatsapp/logout', async (_req, res) => {
  const st = await logoutWhatsApp();
  res.json(st);
});

app.post('/api/whatsapp/send-pdf', async (req, res) => {
  try {
    if(req.body?.regId && req.body.markApproved){
      const visit=db.prepare('select * from registrations where id=?').get(req.body.regId);
      if(!visit||versions.meta(visit).revision_pending)return res.status(409).json({error:'Reverify this correction first.'});
    }
    const out = await sendDirectWhatsAppPdf(req.body || {});
    const regId = req.body?.regId ? Number(req.body.regId) : null;
    const markApproved = Boolean(req.body?.markApproved);
    let updatedReg = null;
    if (regId && markApproved) {
      const approvedNow = `${nowDate()} ${nowTime()}`;
      db.prepare(`
        UPDATE registrations
        SET report_status = 'APPROVED',
            report_sent_at = CURRENT_TIMESTAMP,
            reported_at = CASE WHEN reported_at IS NULL OR reported_at = '' THEN ? ELSE reported_at END,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(approvedNow, regId);
      updatedReg = hydrateRegistration(db.prepare('SELECT * FROM registrations WHERE id = ?').get(regId));
    }
    res.json({ ...out, approved: Boolean(updatedReg), registration: updatedReg });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/whatsapp/stage-pdf', async (req, res) => {
  try {
    const { filename, pdfBase64 } = req.body || {};
    if (!pdfBase64) return res.status(400).json({ error: 'PDF data required' });
    const pdfBuffer = Buffer.from(pdfBase64, 'base64');
    const { safeName, fullPath } = savePdfExportFile(filename, pdfBuffer);
    const clipboardCopied = await copyFileToWindowsClipboard(fullPath);
    res.json({ ok: true, fileName: safeName, savedPath: fullPath, clipboardCopied });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- AUTH, STAFF USERS & CONTROL CENTER ---
app.post('/api/auth/login', (req, res) => {
  const { username = '', password = '' } = req.body || {};
  const uname = String(username).trim().toUpperCase();
  if (!uname || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }
  const userRow = db.prepare('SELECT * FROM staff_users WHERE upper(username) = ?').get(uname);
  if (!userRow || !verifySecret(password, userRow.password_hash)) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }
  if (Number(userRow.is_active) !== 1) {
    return res.status(403).json({ error: 'Account is disabled. Contact Admin.' });
  }
  const loginAt = `${nowDate()} ${nowTime()}`;
  db.prepare('UPDATE staff_users SET last_login_at = ? WHERE id = ?').run(loginAt, userRow.id);
  const refreshed = db.prepare('SELECT * FROM staff_users WHERE id = ?').get(userRow.id);
  auth?.issue(req,res,refreshed);
  res.json({ user: sanitizeStaffUser(refreshed) });
});

app.post('/api/auth/verify-control-password', (req, res) => {
  const { password = '' } = req.body || {};
  const row = db.prepare('SELECT control_center_password_hash FROM lab_settings WHERE id = 1').get();
  if (!row?.control_center_password_hash) {
    return res.json({ valid: true });
  }
  if (!verifySecret(password, row.control_center_password_hash)) {
    return res.status(401).json({ valid: false, error: 'Incorrect Control Center password.' });
  }
  res.json({ valid: true });
});

app.post('/api/auth/verify-discount-password', (req, res) => {
  const { password = '' } = req.body || {};
  const row = db.prepare('SELECT control_center_config FROM lab_settings WHERE id = 1').get();
  let cfg = {};
  try { cfg = JSON.parse(row?.control_center_config || '{}'); } catch { cfg = {}; }
  const requiredPwd = String(cfg.password_for_discount || '').trim();
  if (!requiredPwd) return res.json({ valid: true });
  if (String(password) !== requiredPwd) {
    return res.status(401).json({ valid: false, error: 'Invalid discount approval password.' });
  }
  res.json({ valid: true });
});

app.get('/api/users', (_req, res) => {
  const rows = db.prepare('SELECT * FROM staff_users ORDER BY role ASC, username ASC').all();
  res.json(rows.map(sanitizeStaffUser));
});

app.post('/api/users', (req, res) => {
  const actor = resolveActor(req);
  if (actor && !actor.permissions?.can_manage_users && actor.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Only Admin or authorized users can create staff credentials.' });
  }
  const { username = '', full_name = '', role = 'TECHNICIAN', password = '', permissions = {}, is_active = true } = req.body || {};
  const uname = String(username).trim().toUpperCase();
  if (!uname || !String(full_name).trim() || !password) {
    return res.status(400).json({ error: 'Username, Full Name, and Password are required.' });
  }
  const cleanRole = ['ADMIN', 'TECHNICIAN', 'RECEPTION'].includes(String(role).toUpperCase())
    ? String(role).toUpperCase()
    : 'TECHNICIAN';
  const mergedPerms = { ...defaultPermissionsForRole(cleanRole), ...(permissions || {}) };
  try {
    const info = db.prepare(`
      INSERT INTO staff_users (username, full_name, role, password_hash, permissions, is_active)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(uname, String(full_name).trim(), cleanRole, hashSecret(password), JSON.stringify(mergedPerms), is_active ? 1 : 0);
    const created = db.prepare('SELECT * FROM staff_users WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json(sanitizeStaffUser(created));
  } catch (err) {
    res.status(400).json({ error: err.message.includes('UNIQUE') ? `Username "${uname}" already exists.` : err.message });
  }
});

app.put('/api/users/:id', (req, res) => {
  const actor = resolveActor(req);
  if (actor && !actor.permissions?.can_manage_users && actor.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Only Admin or authorized users can modify staff credentials.' });
  }
  const userId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM staff_users WHERE id = ?').get(userId);
  if (!existing) return res.status(404).json({ error: 'Staff user not found.' });

  const { full_name, role, password, permissions, is_active } = req.body || {};
  const nextRole = role && ['ADMIN', 'TECHNICIAN', 'RECEPTION'].includes(String(role).toUpperCase())
    ? String(role).toUpperCase()
    : existing.role;
  const nextActive = is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active;

  // Prevent locking out the last active Admin
  if (existing.role === 'ADMIN' && (nextRole !== 'ADMIN' || nextActive === 0)) {
    const otherAdmins = db.prepare(`SELECT COUNT(*) as c FROM staff_users WHERE role = 'ADMIN' AND is_active = 1 AND id != ?`).get(userId).c;
    if (otherAdmins === 0) {
      return res.status(400).json({ error: 'Cannot disable or demote the only active ADMIN account.' });
    }
  }

  let oldPerms = {};
  try { oldPerms = JSON.parse(existing.permissions || '{}'); } catch { oldPerms = {}; }
  const nextPerms = { ...defaultPermissionsForRole(nextRole), ...oldPerms, ...(permissions || {}) };
  const nextHash = password && String(password).trim() ? hashSecret(String(password).trim()) : existing.password_hash;

  db.prepare(`
    UPDATE staff_users
    SET full_name = ?, role = ?, password_hash = ?, permissions = ?, is_active = ?
    WHERE id = ?
  `).run(
    full_name !== undefined ? String(full_name).trim() : existing.full_name,
    nextRole,
    nextHash,
    JSON.stringify(nextPerms),
    nextActive,
    userId
  );
  const updated = db.prepare('SELECT * FROM staff_users WHERE id = ?').get(userId);
  res.json(sanitizeStaffUser(updated));
});

app.delete('/api/users/:id', (req, res) => {
  const actor = resolveActor(req);
  if (actor && !actor.permissions?.can_manage_users && actor.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Only Admin can remove staff credentials.' });
  }
  const userId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM staff_users WHERE id = ?').get(userId);
  if (!existing) return res.status(404).json({ error: 'Staff user not found.' });
  if (existing.role === 'ADMIN') {
    const otherAdmins = db.prepare(`SELECT COUNT(*) as c FROM staff_users WHERE role = 'ADMIN' AND is_active = 1 AND id != ?`).get(userId).c;
    if (otherAdmins === 0) {
      return res.status(400).json({ error: 'Cannot delete the only active ADMIN account.' });
    }
  }
  db.prepare('DELETE FROM staff_users WHERE id = ?').run(userId);
  res.json({ ok: true });
});

app.put('/api/control-center', (req, res) => {
  const actor = resolveActor(req);
  if (actor && !actor.permissions?.can_control_center && actor.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Control Center access has not been granted to your account.' });
  }
  const {
    control_password = '',
    new_control_password = '',
    config = {},
    settings_patch = {}
  } = req.body || {};

  const row = db.prepare('SELECT * FROM lab_settings WHERE id = 1').get();
  if (row?.control_center_password_hash && !verifySecret(control_password, row.control_center_password_hash)) {
    return res.status(401).json({ error: 'Invalid Control Center password. Changes were not saved.' });
  }

  let existingCfg = {};
  try { existingCfg = JSON.parse(row?.control_center_config || '{}'); } catch { existingCfg = {}; }
  const mergedCfg = { ...DEFAULT_CONTROL_CENTER_CONFIG, ...existingCfg, ...(config || {}) };
  const override=String(req.body.next_lab_id||'').trim();
  try{sequence.configure(mergedCfg,override)}catch(e){return res.status(400).json({error:e.message})}
  if (mergedCfg.report_font_size!=null && !(Number(mergedCfg.report_font_size)>=7.5 && Number(mergedCfg.report_font_size)<=10.5))
    return res.status(400).json({error:'Choose a report size between 7.5 and 10.5 pt.'});
  const nextHash = new_control_password && String(new_control_password).trim()
    ? hashSecret(String(new_control_password).trim())
    : (row?.control_center_password_hash || '');

  const nextPathName = settings_patch.pathologist_name !== undefined ? String(settings_patch.pathologist_name) : row.pathologist_name;
  const nextPathQual = settings_patch.pathologist_qual !== undefined ? String(settings_patch.pathologist_qual) : row.pathologist_qual;
  const nextSigDesig = settings_patch.signatory_designation !== undefined ? String(settings_patch.signatory_designation) : row.signatory_designation;
  const nextSigImg = settings_patch.signatory_signature_data !== undefined ? String(settings_patch.signatory_signature_data) : (row.signatory_signature_data || '');
  const nextTopMm = settings_patch.plain_top_margin_mm !== undefined ? Number(settings_patch.plain_top_margin_mm) : row.plain_top_margin_mm;
  const nextBottomMm = settings_patch.plain_bottom_margin_mm !== undefined ? Number(settings_patch.plain_bottom_margin_mm) : row.plain_bottom_margin_mm;
  const nextCondPage = settings_patch.include_conditions_page !== undefined ? (settings_patch.include_conditions_page ? 1 : 0) : row.include_conditions_page;

  db.prepare(`
    UPDATE lab_settings
    SET control_center_config = ?, control_center_password_hash = ?,
        pathologist_name = ?, pathologist_qual = ?, signatory_designation = ?, signatory_signature_data = ?,
        plain_top_margin_mm = ?, plain_bottom_margin_mm = ?, include_conditions_page = ?
    WHERE id = 1
  `).run(
    JSON.stringify(mergedCfg),
    nextHash,
    nextPathName,
    nextPathQual,
    nextSigDesig,
    nextSigImg,
    nextTopMm,
    nextBottomMm,
    nextCondPage
  );
  if(override)sequence.override(override);
  const updated = db.prepare('SELECT * FROM lab_settings WHERE id = 1').get();
  res.json(formatSettingsResponse(updated));
});

app.get('/api/backup/export', (_req, res) => {
  const settings = formatSettingsResponse(db.prepare('SELECT * FROM lab_settings WHERE id = 1').get());
  const doctors = db.prepare('SELECT * FROM doctors ORDER BY id ASC').all();
  const outsource_labs = db.prepare('SELECT * FROM outsource_labs ORDER BY id ASC').all();
  const tests = db.prepare('SELECT * FROM tests ORDER BY id ASC').all();
  const registrations = db.prepare('SELECT * FROM registrations ORDER BY id DESC').all();
  const income_expenses = db.prepare('SELECT * FROM income_expenses ORDER BY id DESC').all();
  const staff_users = db.prepare('SELECT * FROM staff_users ORDER BY id ASC').all().map(sanitizeStaffUser);
  res.json({
    exported_at: new Date().toISOString(),
    settings,
    staff_users,
    doctors,
    outsource_labs,
    tests_count: tests.length,
    registrations_count: registrations.length,
    registrations,
    income_expenses
  });
});

// Serve static frontend in production if dist exists
const distPath = path.resolve(__dirname, '../dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

const PORT = process.env.PORT || 3001;
export const server = app.listen(Number(PORT), (practice||local) ? '127.0.0.1' : undefined, (error) => {
  if (error) {
    console.error(error.code === 'EADDRINUSE' ? 'Port ' + PORT + ' is already occupied. Reopen LIMS using the desktop shortcut.' : error.message);
    process.exit(1);
  }
  if (practice||local) {
    if (local||process.env.LIMS_SMOKE !== '1') initializePracticeLogin();
    const address = 'http://127.0.0.1:' + server.address().port;
    console.log(local?'Local lab workspace:':'Practice workspace:', address);
    if (process.platform === 'win32' && process.env.LIMS_OPEN === '1') execFile('explorer.exe', [address], () => {});
    return;
  }
  console.log(`Pathology LIMS Server running on http://localhost:${PORT}`);
  const settingsRow = db.prepare('SELECT hl7_host, hl7_port, hl7_enabled, analyzer_ip FROM lab_settings WHERE id = 1').get();
  if (!settingsRow || settingsRow.hl7_enabled !== 0) {
    const hl7Host = settingsRow?.hl7_host || '0.0.0.0';
    const hl7Port = Number(settingsRow?.hl7_port || 5100);
    const analyzerIp = settingsRow?.analyzer_ip || '';
    startHl7Listener({
      host: hl7Host,
      port: hl7Port,
      analyzerIp,
      onNewRun: (item) => broadcastAnalyzerEvent('incoming_cbc', item)
    });
  }
  if (hasSavedWhatsAppAuth()) {
    connectWhatsApp().catch(() => {});
  }
});
