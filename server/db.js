import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function hashSecret(plain) {
  const pwd = String(plain ?? '');
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pwd, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(plain, stored) {
  if (!stored || !String(stored).includes(':')) return false;
  const [salt, expectedHex] = String(stored).split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(String(plain ?? ''), salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export const DEFAULT_CONTROL_CENTER_CONFIG = {
  default_payment_mode: 'Cash',
  allow_rate_editing: true,
  password_for_discount: '',
  input_print_sample_timings: true,
  sync_drawn_from_receive: false,
  age_sex_compulsory: true,
  show_pending_dues_at_reg: true,
  alert_dues_pending: true,
  auto_calculate_indices: true,
  extreme_value_popups: true,
  wbc_plt_shorthand: true,
  enforce_diff_wbc_100: true,
  auto_save_drafts: true,
  abnormality_style: 'BOLD',
  print_high_low_indicators: true,
  print_dues_on_report: true,
  print_lab_number: true,
  auto_signature_on_report: true,
  print_summary_line: true,
  summary_line_text: '*** END OF REPORT ***',
  print_notes_on_report: true,
  print_department_sample_header: true,
  print_patient_name_bold: true,
  require_verification_to_print: false,
  stop_print_when_dues: false,
  default_report_layout: 'merge',
  report_font_size: 8.9,
  auto_logoff_minutes: 0,
  editing_permitted: true
};

export function defaultPermissionsForRole(role) {
  const r = String(role || 'TECHNICIAN').toUpperCase();
  if (r === 'ADMIN') {
    return {
      can_control_center: true,
      can_manage_users: true,
      can_delete_records: true,
      can_edit_billing: true,
      can_verify_reports: true,
      can_edit_masters: true,
      can_view_accounts: true
    };
  }
  if (r === 'RECEPTION') {
    return {
      can_control_center: false,
      can_manage_users: false,
      can_delete_records: false,
      can_edit_billing: true,
      can_verify_reports: false,
      can_edit_masters: false,
      can_view_accounts: true
    };
  }
  // TECHNICIAN
  return {
    can_control_center: false,
    can_manage_users: false,
    can_delete_records: false,
    can_edit_billing: false,
    can_verify_reports: true,
    can_edit_masters: false,
    can_view_accounts: false
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.LIMS_LOCAL_LAB==='1'?path.join(process.env.LIMS_DATA_DIR,'laboratory.sqlite'):process.env.LIMS_PRACTICE === '1'
  ? (process.env.LIMS_SMOKE === '1' ? ':memory:' : path.join(process.env.LIMS_DATA_DIR||__dirname, 'practice.sqlite'))
  : path.join(__dirname, 'pathology_lims.db');

export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS lab_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      lab_name TEXT NOT NULL DEFAULT 'Lifelong Clinical Laboratory',
      tagline TEXT DEFAULT 'AFFORDABLE  •  ACCURATE  •  ON-TIME  |  "TOGETHER THROUGH LIFE"',
      address TEXT DEFAULT 'Shop No. 2, First Floor, Smeet Residency, Cross Road, Amroli, Surat, Gujarat - 394107',
      phone TEXT DEFAULT '97372 38112',
      email TEXT DEFAULT 'lifelonglaboratory@gmail.com',
      website TEXT DEFAULT 'www.instagram.com/lifelonglab_surat',
      reg_no TEXT DEFAULT 'GJ/SURAT/PATH/2026',
      gst_no TEXT DEFAULT '',
      pathologist_name TEXT DEFAULT 'Dr. Ananya Sharma, MD (Pathology)',
      pathologist_qual TEXT DEFAULT 'Consultant Pathologist',
      signatory_designation TEXT DEFAULT 'Medical Laboratory Technologist',
      technician_name TEXT DEFAULT 'Rajesh Kumar, DMLT',
      technician_qual TEXT DEFAULT 'Senior Lab Technologist',
      letterhead_color TEXT DEFAULT '#0c3b6a',
      accent_color TEXT DEFAULT '#ea580c',
      plain_top_margin_mm REAL DEFAULT 10,
      plain_bottom_margin_mm REAL DEFAULT 46,
      include_conditions_page INTEGER DEFAULT 1,
      custom_letterhead_data TEXT DEFAULT '',
      custom_letterhead_page2_data TEXT DEFAULT '',
      less_by_options TEXT DEFAULT '["Dr. Ananya Sharma (Director)","Lab Manager","Front Desk","Referring Doctor","Staff Welfare","Camp Discount"]',
      bill_footer_note TEXT DEFAULT 'Thank you for choosing Lifelong Clinical Laboratory. Proudly independent, we have no other branches.',
      report_footer_note TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS doctors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      qualification TEXT DEFAULT '',
      specialization TEXT DEFAULT '',
      clinic_hospital TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      commission_pct REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS outsource_labs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact_person TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      default_tat TEXT DEFAULT '24-48 Hours',
      notes TEXT DEFAULT '',
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      department TEXT NOT NULL,
      sample_type TEXT NOT NULL DEFAULT 'Serum',
      price REAL NOT NULL DEFAULT 0,
      tat TEXT DEFAULT 'Same Day',
      is_outsource_default INTEGER DEFAULT 0,
      default_outsource_lab_id INTEGER REFERENCES outsource_labs(id) ON DELETE SET NULL,
      outsource_cost REAL DEFAULT 0,
      notes TEXT DEFAULT '',
      is_active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS test_parameters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
      sort_order INTEGER DEFAULT 0,
      section_name TEXT DEFAULT '',
      name TEXT NOT NULL,
      unit TEXT DEFAULT '',
      input_type TEXT DEFAULT 'number',
      options TEXT DEFAULT '',
      male_min REAL,
      male_max REAL,
      female_min REAL,
      female_max REAL,
      child_min REAL,
      child_max REAL,
      normal_text TEXT DEFAULT '',
      method TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lab_no TEXT UNIQUE NOT NULL,
      barcode TEXT UNIQUE NOT NULL,
      reg_date TEXT NOT NULL,
      reg_time TEXT NOT NULL,
      title TEXT DEFAULT 'Mr.',
      patient_name TEXT NOT NULL,
      age REAL NOT NULL,
      age_unit TEXT DEFAULT 'Years',
      gender TEXT NOT NULL DEFAULT 'Male',
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      doctor_id INTEGER REFERENCES doctors(id) ON DELETE SET NULL,
      referred_by_name TEXT DEFAULT 'Self',
      sample_collected_at TEXT DEFAULT '',
      gross_total REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      discount_pct REAL NOT NULL DEFAULT 0,
      less_by TEXT DEFAULT '',
      discount_reason TEXT DEFAULT '',
      net_amount REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      cash_paid REAL NOT NULL DEFAULT 0,
      online_paid REAL NOT NULL DEFAULT 0,
      payment_mode TEXT NOT NULL DEFAULT 'Cash',
      payment_ref TEXT DEFAULT '',
      due_amount REAL NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'PAID',
      report_status TEXT NOT NULL DEFAULT 'PENDING',
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS registration_tests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      registration_id INTEGER NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
      test_id INTEGER NOT NULL REFERENCES tests(id),
      test_name TEXT NOT NULL,
      test_code TEXT NOT NULL,
      department TEXT NOT NULL,
      sample_type TEXT NOT NULL,
      price REAL NOT NULL DEFAULT 0,
      is_outsourced INTEGER DEFAULT 0,
      outsource_lab_id INTEGER REFERENCES outsource_labs(id) ON DELETE SET NULL,
      outsource_cost REAL DEFAULT 0,
      outsource_status TEXT DEFAULT 'In-House',
      result_status TEXT DEFAULT 'PENDING',
      interpretation TEXT DEFAULT '',
      verified_by TEXT DEFAULT '',
      verified_at TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS report_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      registration_test_id INTEGER NOT NULL REFERENCES registration_tests(id) ON DELETE CASCADE,
      parameter_id INTEGER REFERENCES test_parameters(id) ON DELETE SET NULL,
      section_name TEXT DEFAULT '',
      parameter_name TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0,
      result_value TEXT DEFAULT '',
      unit TEXT DEFAULT '',
      ref_range TEXT DEFAULT '',
      flag TEXT DEFAULT '',
      method TEXT DEFAULT '',
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      registration_id INTEGER NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
      payment_date TEXT NOT NULL,
      payment_time TEXT NOT NULL,
      payment_type TEXT NOT NULL DEFAULT 'INITIAL',
      payment_mode TEXT NOT NULL DEFAULT 'Cash',
      cash_amount REAL NOT NULL DEFAULT 0,
      online_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      reference_no TEXT DEFAULT '',
      received_by TEXT DEFAULT 'Front Desk',
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS profile_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
      child_test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
      sort_order INTEGER DEFAULT 0,
      UNIQUE(profile_test_id, child_test_id)
    );

    CREATE TABLE IF NOT EXISTS registration_bill_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      registration_id INTEGER NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
      test_id INTEGER NOT NULL REFERENCES tests(id),
      test_code TEXT NOT NULL,
      test_name TEXT NOT NULL,
      sample_type TEXT DEFAULT '',
      price REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS income_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_date TEXT NOT NULL,
      entry_type TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      party_name TEXT DEFAULT '',
      amount REAL NOT NULL,
      payment_mode TEXT NOT NULL DEFAULT 'Cash',
      reference_no TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS analyzer_inbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      analyzer_name TEXT DEFAULT 'Mindray BC-20s',
      sample_id TEXT NOT NULL,
      control_id TEXT DEFAULT '',
      matched_registration_id INTEGER REFERENCES registrations(id) ON DELETE SET NULL,
      matched_lab_no TEXT DEFAULT '',
      matched_patient_name TEXT DEFAULT '',
      parsed_results TEXT NOT NULL,
      raw_hl7 TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PENDING',
      received_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS staff_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'TECHNICIAN',
      password_hash TEXT NOT NULL,
      permissions TEXT NOT NULL DEFAULT '{}',
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Ensure new columns exist on existing databases
  const cols = db.prepare(`PRAGMA table_info(lab_settings)`).all().map(c => c.name);
  if (!cols.includes('hl7_port')) {
    db.exec(`ALTER TABLE lab_settings ADD COLUMN hl7_port INTEGER DEFAULT 5100`);
  }
  if (!cols.includes('hl7_host')) {
    db.exec(`ALTER TABLE lab_settings ADD COLUMN hl7_host TEXT DEFAULT '0.0.0.0'`);
  }
  if (!cols.includes('analyzer_ip')) {
    db.exec(`ALTER TABLE lab_settings ADD COLUMN analyzer_ip TEXT DEFAULT ''`);
  }
  if (!cols.includes('hl7_enabled')) {
    db.exec(`ALTER TABLE lab_settings ADD COLUMN hl7_enabled INTEGER DEFAULT 1`);
  }
  if (!cols.includes('include_conditions_page')) {
    db.exec(`ALTER TABLE lab_settings ADD COLUMN include_conditions_page INTEGER DEFAULT 1`);
  }
  if (!cols.includes('custom_letterhead_data')) {
    db.exec(`ALTER TABLE lab_settings ADD COLUMN custom_letterhead_data TEXT DEFAULT ''`);
  }
  if (!cols.includes('custom_letterhead_page2_data')) {
    db.exec(`ALTER TABLE lab_settings ADD COLUMN custom_letterhead_page2_data TEXT DEFAULT ''`);
  }
  if (!cols.includes('signatory_designation')) {
    db.exec(`ALTER TABLE lab_settings ADD COLUMN signatory_designation TEXT DEFAULT 'Medical Laboratory Technologist'`);
  }
  if (!cols.includes('signatory_signature_data')) {
    db.exec(`ALTER TABLE lab_settings ADD COLUMN signatory_signature_data TEXT DEFAULT ''`);
  }
  if (!cols.includes('control_center_config')) {
    db.exec(`ALTER TABLE lab_settings ADD COLUMN control_center_config TEXT DEFAULT '{}'`);
  }
  if (!cols.includes('control_center_password_hash')) {
    db.exec(`ALTER TABLE lab_settings ADD COLUMN control_center_password_hash TEXT DEFAULT ''`);
  }

  const tpCols = db.prepare(`PRAGMA table_info(test_parameters)`).all().map(c => c.name);
  const tpMigrations = [
    ['section_name', "TEXT DEFAULT ''"],
    ['print_index', "TEXT DEFAULT ''"],
    ['report_name', "TEXT DEFAULT ''"],
    ['default_value', "TEXT DEFAULT ''"],
    ['formula', "TEXT DEFAULT ''"],
    ['print_param_bold', 'INTEGER DEFAULT 0'],
    ['print_result_bold', 'INTEGER DEFAULT 0'],
    ['print_if_blank', 'INTEGER DEFAULT 1'],
    ['hide_from_print', 'INTEGER DEFAULT 0'],
    ['male_range_text', "TEXT DEFAULT ''"],
    ['female_range_text', "TEXT DEFAULT ''"],
    ['neonate_ranges', "TEXT DEFAULT '[]'"],
    ['critical_low', 'REAL'],
    ['critical_high', 'REAL'],
    ['help_notes', "TEXT DEFAULT ''"]
  ];
  for (const [col, def] of tpMigrations) {
    if (!tpCols.includes(col)) {
      db.exec(`ALTER TABLE test_parameters ADD COLUMN ${col} ${def}`);
    }
  }

  const rrCols = db.prepare(`PRAGMA table_info(report_results)`).all().map(c => c.name);
  if (!rrCols.includes('section_name')) {
    db.exec(`ALTER TABLE report_results ADD COLUMN section_name TEXT DEFAULT ''`);
  }

  const rtCols = db.prepare(`PRAGMA table_info(registration_tests)`).all().map(c => c.name);
  if (!rtCols.includes('source_profile_id')) {
    db.exec(`ALTER TABLE registration_tests ADD COLUMN source_profile_id INTEGER REFERENCES tests(id) ON DELETE SET NULL`);
  }
  if (!rtCols.includes('source_profile_name')) {
    db.exec(`ALTER TABLE registration_tests ADD COLUMN source_profile_name TEXT DEFAULT ''`);
  }
  if (!rtCols.includes('histograms_json')) {
    db.exec(`ALTER TABLE registration_tests ADD COLUMN histograms_json TEXT DEFAULT ''`);
  }

  const regCols = db.prepare(`PRAGMA table_info(registrations)`).all().map(c => c.name);
  for (const column of ["visit_by","ward_bed","channel","phlebotomist","priority","fasting","dispatch_to"]) {
    if (!regCols.includes(column)) db.exec(`ALTER TABLE registrations ADD COLUMN ${column} TEXT DEFAULT ''`);
  }
  if (!regCols.includes('report_sent_at')) {
    db.exec(`ALTER TABLE registrations ADD COLUMN report_sent_at TEXT DEFAULT ''`);
  }
  if (!regCols.includes('sample_received_at')) {
    db.exec(`ALTER TABLE registrations ADD COLUMN sample_received_at TEXT DEFAULT ''`);
  }

  // Keep URINE R&M parameter defaults blank so Urine entries always start plain/blank
  db.exec(`
    UPDATE test_parameters
    SET default_value = ''
    WHERE test_id IN (SELECT id FROM tests WHERE upper(code) = 'URINE' OR upper(name) LIKE '%URINE R&M%' OR upper(name) LIKE '%URINE ROUTINE%')
      AND COALESCE(default_value, '') != ''
  `);
  if (!regCols.includes('reported_at')) {
    db.exec(`ALTER TABLE registrations ADD COLUMN reported_at TEXT DEFAULT ''`);
  }

  db.exec(`
    UPDATE registrations
    SET sample_received_at = sample_collected_at
    WHERE (sample_received_at IS NULL OR sample_received_at = '')
      AND sample_collected_at IS NOT NULL AND sample_collected_at != '';

    UPDATE registrations
    SET reported_at = COALESCE(
      (SELECT verified_at FROM registration_tests WHERE registration_id = registrations.id AND verified_at != '' ORDER BY id DESC LIMIT 1),
      ''
    )
    WHERE (reported_at IS NULL OR reported_at = '')
      AND report_status IN ('VERIFIED', 'APPROVED');
  `);
}

export function ensureAuthAndControlDefaults() {
  const userCount = db.prepare('SELECT COUNT(*) as c FROM staff_users').get().c;
  if (userCount === 0) {
    const adminPerms = JSON.stringify(defaultPermissionsForRole('ADMIN'));
    db.prepare(`
      INSERT INTO staff_users (username, full_name, role, password_hash, permissions, is_active)
      VALUES (?, ?, 'ADMIN', ?, ?, 1)
    `).run('ANKIT', 'Mr. Ankit D. Tank', hashSecret('admin123'), adminPerms);
  }

  const row = db.prepare('SELECT id, control_center_config, control_center_password_hash, signatory_signature_data FROM lab_settings WHERE id = 1').get();
  if (row) {
    let parsed = {};
    try {
      parsed = JSON.parse(row.control_center_config || '{}');
    } catch {
      parsed = {};
    }
    const merged = { ...DEFAULT_CONTROL_CENTER_CONFIG, ...parsed };
    const nextHash = row.control_center_password_hash || hashSecret('admin123');
    let sigData = row.signatory_signature_data || '';
    if (!sigData && process.env.LIMS_LOCAL_LAB!=='1' && process.env.LIMS_PRACTICE !== '1') {
      const defaultSigPath = path.join(__dirname, 'assets', 'ankit_signature.png');
      if (fs.existsSync(defaultSigPath)) {
        sigData = `data:image/png;base64,${fs.readFileSync(defaultSigPath).toString('base64')}`;
      }
    }
    db.prepare(`
      UPDATE lab_settings
      SET control_center_config = ?, control_center_password_hash = ?, signatory_signature_data = ?
      WHERE id = 1
    `).run(JSON.stringify(merged), nextHash, sigData);
  }
}
