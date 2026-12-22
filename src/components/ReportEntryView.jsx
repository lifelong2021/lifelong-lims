import VisitStrip,{Previous,deltaReview} from './VisitStrip.jsx';
import { enableReportFaces } from '../utils/reportFaces.js';
import { plateletSuggestion, lipidEstimate } from '../utils/resultAssist.js';
import { archiveReports } from '../utils/archiveReports.js';
import { generateLabReportPdf, prepareRegHistogramsForPdf } from '../utils/pdfGenerator.js';
import React, { useState, useEffect, useRef } from 'react';
import {
  ClipboardCheck, CheckCircle2, Save, FileText, Printer, Search, ArrowLeft, AlertCircle, RefreshCw, Settings2, Eraser, Trash2, MessageCircle, ChevronDown
} from 'lucide-react';
import { apiFetch } from '../utils/api.js';
import BarcodeSvg from './BarcodeSvg.jsx';
import { moveLinear, moveSpatial } from '../utils/gridNav.js';
import ParameterSettingsModal from './ParameterSettingsModal.jsx';
import TimestampMaskedInput from './MaskedTimeInput.jsx';

function expandShorthandValue(row, valStr) {
  if (!row) return valStr;
  const raw = String(valStr ?? '').trim();
  if (!raw || !/^\d+(?:,\d+)*(?:\.\d+)?$/.test(raw)) return valStr;
  const num = parseFloat(raw.replace(/,/g, ''));
  if (Number.isNaN(num) || num <= 0) return valStr;
  const pLow = (row.parameter_name || '').toLowerCase().trim();
  const uLow = (row.unit || '').toLowerCase();
  const isWbc = !pLow.includes('morphology') && (pLow.includes('wbc') || pLow.includes('w.b.c') || pLow === 'tlc') && !pLow.includes('diff') && !pLow.includes('smear');
  const isPlt = (pLow.includes('platelet count') || pLow.includes('platelet cnt') || pLow === 'platelet') && !pLow.includes('smear');
  if (isWbc && num < 500) {
    return String(Math.round(num * 100));
  }
  if (isPlt && !uLow.includes('lac') && !uLow.includes('lakh') && ((row.male_max || 0) === 0 || (row.male_max || 0) > 1000)) {
    if (num < 20) return String(Math.round(num * 100000));
    if (num < 1000) return String(Math.round(num * 1000));
  }
  return valStr;
}

function evaluateExtreme(row, valStr, gender, age, ageUnit) {
  if (!row) return null;
  const expanded = expandShorthandValue(row, valStr);
  const raw = String(expanded ?? '').trim();
  if (!raw) return null;
  let num = parseFloat(raw.replace(/,/g, ''));
  if (Number.isNaN(num)) return null;

  const pLow = (row.parameter_name || '').toLowerCase().trim();
  const isHb = (pLow.includes('haemoglobin') || pLow.includes('hemoglobin')) &&
    !pLow.includes('foetal') && !pLow.includes('fetal') && !pLow.includes('hba1c') && !pLow.includes('electrophoresis');
  const isWbc = (pLow.includes('wbc') || pLow.includes('w.b.c') || pLow === 'tlc') && !pLow.includes('diff') && !pLow.includes('smear');
  const isPlt = (pLow.includes('platelet count') || pLow.includes('platelet cnt') || pLow === 'platelet') && !pLow.includes('smear');
  const isRbc = (row.section_name || '').toUpperCase() !== 'SMEAR STUDY' &&
    (pLow.includes('total rbc') || pLow.includes('red blood cells') || pLow === 'rbc count' || pLow === 'rbc');

  const isChild = ageUnit !== 'Years' || Number(age) < 12;
  let min = null;
  let max = null;
  if (isChild && (row.child_min !== null || row.child_max !== null)) {
    min = row.child_min;
    max = row.child_max;
  } else if (gender === 'Female' && (row.female_min !== null || row.female_max !== null)) {
    min = row.female_min;
    max = row.female_max;
  } else {
    min = row.male_min;
    max = row.male_max;
  }

  if (row.critical_low !== null && row.critical_low !== undefined && row.critical_low !== '' && num <= Number(row.critical_low)) {
    return { level: 'TOO LOW (Critical)', min, max };
  }
  if (row.critical_high !== null && row.critical_high !== undefined && row.critical_high !== '' && num >= Number(row.critical_high)) {
    return { level: 'TOO HIGH (Critical)', min, max };
  }
  // High / Low verification popup applies ONLY to Hb, WBC, Platelet Count, and RBC
  if (!isHb && !isWbc && !isPlt && !isRbc) return null;

  if (min !== null && min !== undefined && Number(min) > 0 && num < Number(min) * 0.65) {
    return { level: 'TOO LOW', min, max };
  }

  const isWbcRbcPlt = pLow.includes('wbc') || pLow.includes('rbc') || pLow.includes('platelet count');
  if (isWbcRbcPlt && max !== null && max !== undefined && num > Number(max) * 1.35) {
    return { level: 'TOO HIGH', min, max };
  }
  if (max !== null && max !== undefined && Number(max) > 0 && num > Number(max) * 2.0) {
    return { level: 'TOO HIGH', min, max };
  }
  if (min !== null && min !== undefined && num < Number(min)) {
    return { level: 'LOW VALUE', min, max };
  }
  if (max !== null && max !== undefined && num > Number(max)) {
    return { level: 'HIGH VALUE', min, max };
  }
  return null;
}



function getDiffSummary(testObj) {
  if (!testObj) return { hasAny: false, total: 0, items: [] };
  const items = (testObj.results || [])
    .map((r, rIdx) => ({ r, rIdx }))
    .filter(x => x.r.section_name === 'DIFFERENTIAL LEUCOCYTES COUNT');
  let hasAny = false;
  let total = 0;
  for (const { r } of items) {
    const raw = String(r.result_value ?? '').trim();
    if (raw !== '') hasAny = true;
    const n = parseFloat(raw.replace(/,/g, ''));
    if (!Number.isNaN(n)) total += n;
  }
  return { hasAny, total: Number(total.toFixed(2)), items };
}

function parseNumericOrRange(rawStr) {
  if (rawStr === undefined || rawStr === null) return null;
  const s = String(rawStr).trim().toLowerCase();
  if (!s) return null;
  if (s === 'nil' || s === 'absent' || s === 'none' || s === 'negative') return { low: 0, high: 0 };
  if (s.includes('more than 100') || s.includes('> 100') || s.includes('>100') || s.includes('plenty') || s.includes('packed')) {
    return { low: 101, high: 9999 };
  }
  const rangeMatch = s.match(/^(\d+(?:\.\d+)?)\s*(?:-|to|–)\s*(\d+(?:\.\d+)?)/i);
  if (rangeMatch) {
    return { low: parseFloat(rangeMatch[1]), high: parseFloat(rangeMatch[2]) };
  }
  const upperMatch = s.match(/^(?:up\s*to|<|<=|less\s*than)\s*(\d+(?:\.\d+)?)/i);
  if (upperMatch) {
    return { low: 0, high: parseFloat(upperMatch[1]) };
  }
  const singleMatch = s.match(/^(\d+(?:\.\d+)?)(?:\s*\/.*)?$/);
  if (singleMatch) {
    const n = parseFloat(singleMatch[1]);
    return { low: n, high: n };
  }
  return null;
}

function isUnconfiguredDraft(r) {
  return r.help_notes?.startsWith('Practice entry') && !String(r.ref_range || '').trim()
    && [r.male_min,r.male_max,r.female_min,r.female_max,r.child_min,r.child_max].every(x=>x==null);
}

function liveFlag(value, row, gender, age, ageUnit) {
  if (value === undefined || value === null || String(value).trim() === '') return '';
  const pLow = (row.parameter_name || '').toLowerCase().trim();
  const secUp = String(row.section_name || '').toUpperCase().trim();
  const isMorphologyRow =
    pLow.includes('morphology') ||
    (secUp === 'SMEAR STUDY' && (pLow === 'rbc' || pLow.includes('wbc') || pLow.includes('platelet') || pLow === 'remarks' || pLow === 'advice'));
  if (isMorphologyRow) {
    return '';
  }
  if (row.input_type === 'number') {
    const expanded = expandShorthandValue(row, value);
    let num = parseFloat(String(expanded).replace(/,/g, ''));
    if (Number.isNaN(num)) return '';
    const isChild = ageUnit !== 'Years' || Number(age) < 12;
    let min = null;
    let max = null;
    if (isChild && (row.child_min !== null || row.child_max !== null)) {
      min = row.child_min;
      max = row.child_max;
    } else if (gender === 'Female' && (row.female_min !== null || row.female_max !== null)) {
      min = row.female_min;
      max = row.female_max;
    } else {
      min = row.male_min;
      max = row.male_max;
    }
    if (min == null && max == null) return '';
    if (min !== null && num < min) return 'LOW';
    if (max !== null && num > max) return 'HIGH';
    return 'NORMAL';
  }
  const pLowAfter = (row.parameter_name || '').toLowerCase();
  if (pLowAfter.includes('blood group') || pLowAfter.includes('rh typing') || pLowAfter === 'bl.grp') {
    return 'NORMAL';
  }
  const valLower = String(value).trim().toLowerCase();
  if (valLower === 'sample not received') return '';

  // Evaluate configured gender/child numeric or range bounds on non-numeric fields (e.g. Epithelial / Pus / RBC)
  const valBounds = parseNumericOrRange(value);
  if (valBounds) {
    const isChild = ageUnit !== 'Years' || Number(age) < 12;
    let refBounds = null;
    if (isChild && (row.child_min !== null || row.child_max !== null)) {
      refBounds = { low: row.child_min ?? 0, high: row.child_max ?? Infinity };
    } else if (gender === 'Female') {
      if (row.female_range_text && row.female_range_text.trim()) refBounds = parseNumericOrRange(row.female_range_text);
      else if (row.female_min !== null || row.female_max !== null) refBounds = { low: row.female_min ?? 0, high: row.female_max ?? Infinity };
    } else {
      if (row.male_range_text && row.male_range_text.trim()) refBounds = parseNumericOrRange(row.male_range_text);
      else if (row.male_min !== null || row.male_max !== null) refBounds = { low: row.male_min ?? 0, high: row.male_max ?? Infinity };
    }
    if (!refBounds && row.normal_text) {
      refBounds = parseNumericOrRange(row.normal_text);
    }
    if (refBounds) {
      if (refBounds.high !== null && valBounds.high > refBounds.high) return 'HIGH';
      return 'NORMAL';
    }
  }

  const normal = (row.normal_text || '').trim().toLowerCase();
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

const RBC_MORPHOLOGY_ITEMS = [
  'NORMOCYTES',
  'NORMOCHROMASIA',
  'HYPOCHROMIA',
  'ANISOCYTOSIS',
  'MICROCYTES',
  'MACROCYTES',
  'POIKILOCYTOSIS',
  'TEAR DROP',
  'POLYCHROMASIA',
  'NORMOBLAST',
  'TARGET CELL',
  'SICKLE CELL',
  'FRAGMENT CELL',
  'ELLIPTOCYTES',
  'MEGALOCYTES',
  'HOWELL JOLLY',
  'BASOPHILIC STIPPLING',
  'CABOT RING'
];

const MORPHOLOGY_GRADE_OPTIONS = ['', '+', '++', '+++', '++++', 'MILD', 'FEW', 'PRESENT'];

const SMEAR_STUDY_PRESETS = [
  'NORMOCYTIC, NORMOCHROMIC',
  'MILD HYPOCHROMIC MICROCYTIC',
  'SUGGESTIVE OF MEGALOBLASTIC ANEMIA',
  'SUGGESTIVE OF IRON DEFICIENCY ANEMIA',
  'DIMORPHIC RBCS ARE SEEN',
  'LEUKO ERYTHROBLASTIC REACTION',
  'S/O MIXED NUTRITIONAL ANEMIA',
  'HYPERCHROMIC, MACROCYTIC'
];

const MALARIA_OPTIONS = [
  'M.P. NOT DETECTED',
  'RINGS OF P.FALCIPARUM ARE SEEN',
  'RINGS OF P.VIVAX ARE SEEN',
  'RINGS AND TROPHOZOITES OF P.VIVAX ARE SEEN',
  'TROPHOZOITES OF P.VIVAX ARE SEEN',
  'RINGS, TROPHO. AND SCHIZONT OF P.VIVAX ARE SEEN',
  'RINGS AND GAMETOCYTES OF P.FALCIPARUM ARE SEEN',
  'MICROFILARIAE ARE SEEN',
  'MICROFILARIAL NOT DETECTED',
  'M.P. OR OTHER PARASITES NOT DETECTED'
];

const MALARIA_GRADE_OPTIONS = [
  '',
  '(OCC)',
  '(+)',
  '(++)',
  '(+++)',
  '(++++)',
  'VERY SCANTY',
  'MORE THAN(++++)'
];

const SMEAR_PLT_OPTIONS = [
  'ADEQUATE',
  'ADEQUATE IN CLUMPS',
  'DIMINISHED',
  'MILDLY REDUCED',
  'MARKEDLY DIMINISHED',
  'INCREASED'
];

const ADVICE_CHIPS = [
  'REPEAT CBC IN FOLLOW UP',
  'CORRELATE CLINICALLY',
  'PERIPHERAL SMEAR REVIEW',
  'IRON STUDIES ADVISED',
  'MALARIA ANTIGEN RECOMMENDED'
];

const REMARKS_OPTIONS = [
  'TOXIC CHANGES IN NEUTROPHILS ARE SEEN',
  'MACROCYTIC ANEMIA',
  'MICROCYTIC ANEMIA',
  'IRON DEFICIENCY ANEMIA',
  'MEGALOBLASTIC ANEMIA',
  'HAEMOLYTIC ANEMIA',
  'ANEMIA DUE TO CHRONIC BLOOD LOSS',
  'FEW ATYPICAL LYMPHOCYTES ARE SEEN',
  'PANCYTOPENIA',
  'ACTIVATED LYMPHOCYTES ARE SEEN',
  'TOXIC GRANULATION OF POLYMORPHS ARE SEEN',
  'A FEW ACTIVATED LYMPHOCYTES ARE SEEN',
  'DIMORPHIC ANEMIA',
  'HYPER SEGMENTED NEUTROPHILS ARE SEEN',
  'GIANT PLATELETS ARE SEEN',
  'MICROSPHEROCYTES PRESENT'
];

function TypableSearchCombo({
  value = '',
  options = [],
  onChange,
  suggestion = '',
  onPickTransform = null,
  onMoveNext,
  placeholder = 'Type or pick...',
  inputClassName = '',
  containerClassName = 'w-full',
  testId = '',
  tIdx,
  rIdx
}) {
  const [open, setOpen] = useState(false);
  const [filterMode, setFilterMode] = useState(false);
  const [hiIdx, setHiIdx] = useState(-1);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const uniqueOpts = React.useMemo(() => {
    const seen = new Set();
    const out = ['']; // Always keep first option blank so Enter/click can leave or clear to blank
    for (const o of options) {
      const s = String(o || '').trim();
      if (!s || seen.has(s.toLowerCase())) continue;
      seen.add(s.toLowerCase());
      out.push(s);
    }
    return out;
  }, [options]);

  const filteredOpts = React.useMemo(() => {
    const q = String(value || '').trim().toLowerCase();
    if (!filterMode || !q) return uniqueOpts;
    const matched = uniqueOpts.filter(o => o.toLowerCase().includes(q));
    return matched.sort((a, b) => {
      const aStarts = a.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.toLowerCase().startsWith(q) ? 0 : 1;
      return aStarts - bStarts;
    });
  }, [uniqueOpts, value, filterMode]);

  useEffect(() => {
    if (!open || hiIdx < 0 || !listRef.current) return;
    const item = listRef.current.querySelector(`[data-combo-idx="${hiIdx}"]`);
    item?.scrollIntoView({ block: 'nearest' });
  }, [hiIdx, open]);

  const pickOption = (opt, moveNextAfter = true) => {
    const nextVal = opt !== '' && onPickTransform ? onPickTransform(opt, value) : opt;
    onChange(nextVal);
    setOpen(false);
    setFilterMode(false);
    setHiIdx(-1);
    if (moveNextAfter && onMoveNext && inputRef.current) {
      setTimeout(() => onMoveNext(inputRef.current), 15);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      if (filteredOpts.length === 0) return;
      e.preventDefault();
      e.stopPropagation();
      if (!open) {
        setOpen(true);
        setHiIdx(0);
      } else {
        setHiIdx(prev => (prev < 0 ? 0 : (prev + 1) % filteredOpts.length));
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      if (!open || filteredOpts.length === 0) return;
      e.preventDefault();
      e.stopPropagation();
      setHiIdx(prev => (prev <= 0 ? filteredOpts.length - 1 : prev - 1));
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (open && hiIdx >= 0 && hiIdx < filteredOpts.length) {
        pickOption(filteredOpts[hiIdx], true);
      } else {
        setOpen(false);
        setFilterMode(false);
        setHiIdx(-1);
        if (onMoveNext && inputRef.current) {
          setTimeout(() => onMoveNext(inputRef.current), 15);
        }
      }
      return;
    }
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setFilterMode(false);
      setHiIdx(-1);
    }
  };

  return (
    <div className={`relative ${containerClassName}`}>
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          type="text"
          data-typable-combo="true"
          data-t-idx={tIdx}
          data-r-idx={rIdx}
          data-testid={testId || undefined}
          value={value || ''}
          onFocus={() => {
            setFilterMode(false);
            setOpen(true);
            const cur = String(value || '').trim().toLowerCase();
            const matchIdx = cur ? uniqueOpts.findIndex(o => o.toLowerCase() === cur) : -1;
            setHiIdx(!cur && suggestion ? uniqueOpts.indexOf(suggestion) : matchIdx);
          }}
          onChange={e => {
            const v = e.target.value;
            onChange(v);
            setFilterMode(true);
            setOpen(true);
            const q = v.trim().toLowerCase();
            if (q) {
              const hasMatch = uniqueOpts.some(o => o.toLowerCase().includes(q));
              setHiIdx(hasMatch ? 0 : -1);
            } else {
              setHiIdx(-1);
            }
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            setTimeout(() => {
              setOpen(false);
              setFilterMode(false);
              setHiIdx(-1);
            }, 140);
          }}
          placeholder={placeholder}
          className={`w-full pr-6 ${inputClassName}`}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Toggle preset options"
          onMouseDown={e => {
            e.preventDefault();
            if (open) {
              setOpen(false);
              setFilterMode(false);
            } else {
              inputRef.current?.focus();
              setFilterMode(false);
              setOpen(true);
              setHiIdx(-1);
            }
          }}
          className="absolute right-1 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>

      {open && filteredOpts.length > 0 && (
        <div
          ref={listRef}
          className="absolute z-40 left-0 right-0 mt-0.5 max-h-44 overflow-y-auto bg-white border border-sky-400 rounded-md shadow-xl divide-y divide-slate-100"
        >
          {filteredOpts.map((opt, idx) => {
            const isHi = idx === hiIdx;
            const isCurr = String(value || '').trim().toUpperCase() === opt.toUpperCase();
            return (
              <button
                key={opt === '' ? '__blank__' : opt}
                type="button"
                tabIndex={-1}
                data-combo-idx={idx}
                onMouseDown={e => {
                  e.preventDefault();
                  pickOption(opt, true);
                }}
                onMouseEnter={() => setHiIdx(idx)}
                className={`w-full text-left px-2 py-1 text-[11px] cursor-pointer truncate min-h-[22px] ${
                  isHi
                    ? 'bg-sky-600 text-white font-bold'
                    : isCurr
                      ? 'bg-sky-50 text-sky-900 font-bold'
                      : 'text-slate-700 hover:bg-slate-50 font-medium'
                }`}
                title={opt || '(Blank)'}
              >
                {opt || '\u00A0'}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ReportEntryView({
  regId = null,
  registrationsList = [],
  settings,
  currentUser = null,
  refreshSignal = 0,
  onSelectRegId,
  onSaved,
  onOpenPrintModal,
  onOpenWhatsApp,
  onWipeReport,
  onDeleteTestReport,
  onDeleteEntry,
  onBack
}) {
  const cc = settings?.control_center_config || {};
  const canVerify = !currentUser || currentUser.role === 'ADMIN' || Boolean(currentUser.permissions?.can_verify_reports);
  const [reg, setReg] = useState(null);
  const [selectedPanel,setSelectedPanel]=useState(null),[focusMode,setFocusMode]=useState(false),[history,setHistory]=useState([]);
  useEffect(()=>{const key=e=>{
    if(document.querySelector('[data-modal=true]'))return;
    if(e.ctrlKey&&e.key.toLowerCase()==='s'){e.preventDefault();persistDraftSilently({expandAll:true})}
  };window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key)});
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState('idle'); // 'idle' | 'pending' | 'saving' | 'saved' | 'error'
  const [message, setMessage] = useState('');
  const [archiveFolder, setArchiveFolder] = useState(null);
  const chooseArchive = async () => {
    if (archiveFolder) { setArchiveFolder(null); return; }
    if (!window.showDirectoryPicker) {
      setMessage('Folder saving requires a compatible browser on localhost or HTTPS.');
      return;
    }
    try {
      setArchiveFolder(await window.showDirectoryPicker({ mode: 'readwrite' }));
    } catch (error) {
      if (error.name !== 'AbortError') setMessage('Could not access the selected folder.');
    }
  };
  const [queueSearch, setQueueSearch] = useState('');
  const [paramSettingsModal, setParamSettingsModal] = useState(null); // { testId, testName, parameterId }
  const [extremeAlert, setExtremeAlert] = useState(null); // { tIdx, rIdx, row, value, reason, inputEl, onContinue }
  const [diffAlert, setDiffAlert] = useState(null); // { tIdx, verifyAfter }
  const [smearModal, setSmearModal] = useState(null); // { tIdx, returnEl }
  const skipNextSmearFocusRef = useRef(false);
  const entryContainerRef = useRef(null);
  const openSelectRef = useRef(null);
  const focusedMetaRef = useRef(null);
  const confirmedExtremeRef = useRef(new Set());
  const dirtyFieldsRef = useRef(new Set());
  const reenterBtnRef = useRef(null);
  const testsRef = useRef([]);
  const regRef = useRef(null);
  const saveVersionRef = useRef(0);
  const lastSavedVersionRef = useRef(0);
  const [changeTick, setChangeTick] = useState(0);

  useEffect(() => {
    testsRef.current = tests;
  }, [tests]);

  useEffect(() => {
    regRef.current = reg;
  }, [reg]);

  useEffect(() => {
    if (extremeAlert) {
      setTimeout(() => reenterBtnRef.current?.focus(), 20);
    }
  }, [extremeAlert]);

  const checkInputExtremeAndRun = (el, onProceed) => {
    if (!el || el.tagName !== 'INPUT' || !reg) {
      onProceed();
      return;
    }
    const tIdxAttr = el.dataset.tIdx;
    const rIdxAttr = el.dataset.rIdx;
    if (tIdxAttr === undefined || rIdxAttr === undefined) {
      onProceed();
      return;
    }
    const tIdx = Number(tIdxAttr);
    const rIdx = Number(rIdxAttr);
    const row = tests[tIdx]?.results?.[rIdx];
    if (!row) {
      onProceed();
      return;
    }
    const rawVal = String((el.value !== undefined ? el.value : row.result_value) ?? '').trim();
    const expandedVal = expandShorthandValue(row, rawVal);
    if (expandedVal !== rawVal) {
      handleValueChange(tIdx, rIdx, expandedVal, true);
    }

    const fieldKey = `${tIdx}:${rIdx}`;
    const isDirty = dirtyFieldsRef.current.has(fieldKey) || expandedVal !== rawVal;
    if (!isDirty) {
      onProceed();
      return;
    }

    const key = `${row.id}:${expandedVal}`;
    if (confirmedExtremeRef.current.has(key)) {
      dirtyFieldsRef.current.delete(fieldKey);
      onProceed();
      return;
    }
    const ext = evaluateExtreme(row, expandedVal, reg.gender, reg.age, reg.age_unit);
    if (ext && (cc.extreme_value_popups!==false || row.critical_low!=null || row.critical_high!=null)) {
      setTimeout(() => {
        setExtremeAlert({
          tIdx,
          rIdx,
          row,
          value: expandedVal,
          reason: ext.level,
          inputEl: el,
          onContinue: onProceed
        });
      }, 15);
      return;
    }
    dirtyFieldsRef.current.delete(fieldKey);
    onProceed();
  };

  const [tableOverride,setTableOverride]=useState(null);
  const tableView=tableOverride ?? Boolean(cc.cbc_table);
  const openSettings=async meta=>{
    if (paramSettingsModal || saving) return;
    if (saveVersionRef.current!==lastSavedVersionRef.current && !await persistDraftSilently()) {
      setMessage('Error saving results. Resolve this before opening F8.');
      return;
    }
    setParamSettingsModal(meta);
  };

  // Press F8 inside Report Entry to open F8 - Parameter Settings for the active parameter/test
  useEffect(() => {
    const onF8 = (e) => {
      if (e.key !== 'F8'||document.querySelector('dialog[open]')) return;
      e.preventDefault();
      e.stopPropagation();
      const meta = focusedMetaRef.current;
      const firstTest = tests[0];
      const targetTestId = meta?.testId || firstTest?.test_id || null;
      const targetTestName = meta?.testName || firstTest?.test_name || '';
      const targetParamId = meta?.parameterId || firstTest?.results?.[0]?.parameter_id || null;
      openSettings({
        testId: targetTestId,
        testName: targetTestName,
        parameterId: targetParamId
      });
    };
    window.addEventListener('keydown', onF8, true);
    return () => window.removeEventListener('keydown', onF8, true);
  }, [tests,paramSettingsModal,saving]);

  const handleEntryFocusCapture = (e) => {
    if(e.target.closest?.('dialog'))return;
    const el = e.target;
    if (!el) return;
    const card = el.closest('[data-test-id]');
    const row = el.closest('[data-param-id]');
    if (card && !row && el.closest("button")) return;
    if (card || row) {
      focusedMetaRef.current = {
        testId: card ? Number(card.dataset.testId) : null,
        testName: card ? card.dataset.testName : '',
        parameterId: row ? Number(row.dataset.paramId) : null
      };
    }
  };

  const handleEntryKeyDown = (e) => {
    if(e.target.closest?.('dialog'))return;
    const el = e.target;
    const container = entryContainerRef.current;
    if (!container || !el) return;
    const tag = el.tagName;
    if (tag !== 'INPUT' && tag !== 'SELECT' && !(tag === 'BUTTON' && el.dataset.nav === 'true')) return;

    if (tag === 'INPUT' && el.dataset.typableCombo === 'true' && ['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
      return;
    }

    if (e.key === 'Escape' && tag === 'SELECT') {
      openSelectRef.current = null;
      return;
    }

    if (e.key === 'Enter') {
      if (tag === 'BUTTON') {
        e.preventDefault();
        el.click();
        return;
      }
      if (tag === 'SELECT') {
        e.preventDefault();
        openSelectRef.current = null;
        moveLinear(container, el, e.shiftKey ? -1 : 1);
        return;
      }
      if (tag === 'INPUT') {
        e.preventDefault();
        const tIdxAttr = el.dataset.tIdx;
        const rIdxAttr = el.dataset.rIdx;
        const proceedAfterEnter = () => {
          // If leaving Basophils (last Diff WBC field) via Enter and Differential total != 100, prompt immediately
          if (tIdxAttr !== undefined && rIdxAttr !== undefined) {
            const tObj = tests[Number(tIdxAttr)];
            const rObj = tObj?.results?.[Number(rIdxAttr)];
            if (
              rObj?.section_name === 'DIFFERENTIAL LEUCOCYTES COUNT' &&
              (rObj.parameter_name.toLowerCase() === 'basophils' || rObj.parameter_name.toLowerCase() === 'monocytes')
            ) {
              const ds = getDiffSummary(tObj);
              if (cc.enforce_diff_wbc_100!==false && ds.hasAny && ds.total !== 100) {
                setDiffAlert({ tIdx: Number(tIdxAttr), verifyAfter: null });
                return;
              }
            }
          }
          moveLinear(container, el, e.shiftKey ? -1 : 1);
        };
        checkInputExtremeAndRun(el, proceedAfterEnter);
        return;
      }
    }

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      if (tag === 'SELECT') {
        e.preventDefault();
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const opts = Array.from(el.options || []);
          if (opts.length > 0) {
            const delta = e.key === 'ArrowDown' ? 1 : -1;
            let nextIdx = el.selectedIndex + delta;
            if (nextIdx < 0) nextIdx = opts.length - 1;
            if (nextIdx >= opts.length) nextIdx = 0;
            const nextVal = opts[nextIdx].value;
            const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')?.set;
            if (setter) setter.call(el, nextVal);
            else el.value = nextVal;
            el.dispatchEvent(new Event('change', { bubbles: true }));
          }
          return;
        }
        moveLinear(container, el, e.key === 'ArrowRight' ? 1 : -1);
        return;
      }
      if (tag === 'INPUT') {
        const val = el.value || '';
        const s = el.selectionStart;
        const end = el.selectionEnd;
        if (e.key === 'ArrowLeft' && s !== null && (s > 0 || end > 0)) return;
        if (e.key === 'ArrowRight' && s !== null && (s < val.length || end < val.length)) return;
        e.preventDefault();
        checkInputExtremeAndRun(el, () => moveSpatial(container, el, e.key));
        return;
      }
      e.preventDefault();
      moveSpatial(container, el, e.key);
    }
  };

  const handleEntryMouseDown = (e) => {
    if(e.target.closest?.('dialog'))return;
    if (e.target?.tagName === 'SELECT') {
      openSelectRef.current = e.target;
    } else {
      openSelectRef.current = null;
    }
  };

  const handleEntryChange = (e) => {
    if(e.target.closest?.('dialog'))return;
    const el = e.target;
    if (el?.tagName === 'SELECT' && openSelectRef.current === el) {
      openSelectRef.current = null;
      setTimeout(() => {
        moveLinear(entryContainerRef.current, el, 1);
      }, 15);
    }
  };

  const handleEntryBlur = (e) => {
    if(e.target.closest?.('dialog'))return;
    const el = e.target;
    if (openSelectRef.current === el) {
      openSelectRef.current = null;
    }
    if (el?.tagName === 'INPUT' && !extremeAlert && !diffAlert) {
      const related = e.relatedTarget;
      if (related && related.closest('[data-modal="true"]')) return;
      const fallbackNext = () => {
        if (related && entryContainerRef.current?.contains(related)) {
          related.focus();
          related.select?.();
        }
      };
      checkInputExtremeAndRun(el, fallbackNext);
    }
  };

  const firstListId = registrationsList[0]?.id;
  useEffect(() => {
    const targetId = regId || firstListId;
    if (!targetId) {
      setReg(null);
      setTests([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setMessage('');
    setAutoSaveStatus('idle');
    Promise.all([apiFetch('/registrations/'+targetId),apiFetch('/desk/previous/'+targetId+'?summary=1').catch(e=>({problem:e.message}))])
      .then(([data,summary]) => {
        if(cancelled)return;
        setHistory([]);setSelectedPanel(null);
        data.historySummary=summary;data.historyProblem=summary.problem;
        if (cancelled) return;
        dirtyFieldsRef.current.clear();
        confirmedExtremeRef.current.clear();
        saveVersionRef.current = 0;
        lastSavedVersionRef.current = 0;
        setReg(data);
        setTests(data.tests || []);
      })
      .catch(() => {
        if (cancelled) return;
        setReg(null);
        setTests([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [regId, regId?null:firstListId, refreshSignal]);

  const handleValueChange = (tIdx, rIdx, newVal, skipMarkDirty = false) => {
    if (!skipMarkDirty) {
      dirtyFieldsRef.current.add(`${tIdx}:${rIdx}`);
    }
    saveVersionRef.current += 1;
    setChangeTick(c => c + 1);
    setAutoSaveStatus('pending');
    setTests(prev => {
      let cbcTotalWbc = null;
      let cbcEosPct = null;
      let renalCreatinine = null;

      const copy = prev.map((t, ti) => {
        if (ti !== tIdx || ['VERIFIED','APPROVED'].includes(t.result_status)) return t;
        const editedParamLow = (t.results[rIdx]?.parameter_name || '').toLowerCase().trim();
        const updatedResults = t.results.map((r, ri) => {
          if (ri !== rIdx) return r;
          const flag = liveFlag(newVal, r, reg.gender, reg.age, reg.age_unit);
          return { ...r, result_value: newVal, flag };
        });

        if(cc.auto_calculate_indices===false)return {...t,results:updatedResults};
        // Smart auto-calculations within the same test panel
        const findVal = (substr) => {
          const item = updatedResults.find(x => (x.section_name || '').toUpperCase() !== 'SMEAR STUDY' && x.parameter_name.toLowerCase().includes(substr));
          const n = item ? parseFloat(String(item.result_value).replace(/,/g, '')) : NaN;
          return Number.isNaN(n) ? null : n;
        };
        const setCalc = (substr, computed, decimals = 2) => {
          const idx = updatedResults.findIndex(x => (x.section_name || '').toUpperCase() !== 'SMEAR STUDY' && x.parameter_name.toLowerCase().includes(substr));
          if (idx >= 0 && idx !== rIdx && computed !== null && !Number.isNaN(computed)) {
            const valStr = String(Number(computed.toFixed(decimals)));
            updatedResults[idx] = {
              ...updatedResults[idx],
              result_value: valStr,
              flag: liveFlag(valStr, updatedResults[idx], reg.gender, reg.age, reg.age_unit)
            };
          }
        };
        const setCalcExact = (exactNames, computed, decimals = 1) => {
          const idx = updatedResults.findIndex(x => {
            if ((x.section_name || '').toUpperCase() === 'SMEAR STUDY') return false;
            const p = x.parameter_name.toLowerCase().trim();
            return exactNames.includes(p);
          });
          if (idx >= 0 && idx !== rIdx && computed !== null && !Number.isNaN(computed)) {
            const valStr = String(Number(computed.toFixed(decimals)));
            updatedResults[idx] = {
              ...updatedResults[idx],
              result_value: valStr,
              flag: liveFlag(valStr, updatedResults[idx], reg.gender, reg.age, reg.age_unit)
            };
          }
        };

        const findExactVal = (names, excludes = []) => {
          const item = updatedResults.find(x => {
            if ((x.section_name || '').toUpperCase() === 'SMEAR STUDY') return false;
            const p = x.parameter_name.toLowerCase();
            return names.some(n => p === n || p.includes(n)) && !excludes.some(ex => p.includes(ex));
          });
          if (!item) return null;
          const n = parseFloat(String(item.result_value).replace(/,/g, ''));
          return Number.isNaN(n) ? null : n;
        };

        // CBC Red Cell Indices (MCV, MCH, MCHC) auto-calc when Hb / RBC / PCV edited
        const hb = findExactVal(['haemoglobin', 'hemoglobin'], ['foetal', 'fetal', 'hba1c', 'electrophoresis']);
        const rbc = findExactVal(['total rbc', 'red blood cells', 'rbc count'], ['smear', 'morphology']);
        const pcv = findExactVal(['pcv', 'p.c.v.']);
        const editedIndexDirectly = ['mcv', 'm.c.v.', 'mch', 'm.c.h.', 'mchc', 'm.c.h.c.'].includes(editedParamLow);
        if (!editedIndexDirectly) {
          if (pcv !== null && pcv > 0 && rbc !== null && rbc > 0) {
            setCalcExact(['mcv', 'm.c.v.'], (pcv * 10) / rbc, 1);
          }
          if (hb !== null && hb > 0 && rbc !== null && rbc > 0) {
            setCalcExact(['mch', 'm.c.h.'], (hb * 10) / rbc, 1);
          }
          if (hb !== null && hb > 0 && pcv !== null && pcv > 0) {
            setCalcExact(['mchc', 'm.c.h.c.'], (hb * 100) / pcv, 1);
          }
        }

        // LFT derived values
        const totBili = findVal('total bilirubin');
        const dirBili = findExactVal(['direct bilirubin', 'direct (conjugated)']);
        if (totBili !== null && dirBili !== null && totBili >= dirBili) setCalc('indirect bilirubin', Math.max(0, totBili - dirBili));

        const totProt = findVal('total protein');
        const alb = findVal('albumin');
        if (totProt !== null && alb !== null && totProt > alb) {
          const glob = Math.max(0.1, totProt - alb);
          setCalc('globulin', glob);
          if (updatedResults.some(x => x.parameter_name.toLowerCase().includes('a.g. ratio'))) {
            setCalc('a.g. ratio', alb / glob);
          } else {
            setCalc('a/g ratio', alb / glob);
          }
        }

        // Prothrombin Time Ratio / INR
        const ptPat = findExactVal(['patient', 'pt patient', 'prothrombin time (test)'], ['p.']);
        const ptCtrl = findExactVal(['control', 'pt control', 'control (mnpt)']);
        const ptIsi = findExactVal(['isi', 'i.s.i.']) ?? 1.0;
        if (ptPat !== null && ptCtrl !== null && ptCtrl > 0) {
          const ratio = ptPat / ptCtrl;
          if (!editedParamLow.includes('ratio') && (updatedResults.some(x => x.parameter_name.toLowerCase() === 'p. ratio' || x.parameter_name.toLowerCase() === 'p.ratio'))) {
            setCalc('p. ratio', ratio);
          }
          if (ptIsi > 0 && editedParamLow !== 'inr' && editedParamLow !== 'i.n.r.') {
            if (updatedResults.some(x => x.parameter_name.toLowerCase() === 'inr')) setCalc('inr', Math.pow(ratio, ptIsi));
            if (updatedResults.some(x => x.parameter_name.toLowerCase() === 'i.n.r.')) setCalc('i.n.r.', Math.pow(ratio, ptIsi));
          }
        }

        // KFT BUN & eGFR (CKD-EPI 2021)
        const urea = findExactVal(['blood urea'], ['nitrogen', 'bun']);
        if (urea !== null && !editedParamLow.includes('bun') && !editedParamLow.includes('nitrogen')) {
          if (updatedResults.some(x => x.parameter_name.toLowerCase().includes('blood urea nitrogen'))) {
            setCalc('blood urea nitrogen', urea * 0.467);
          } else {
            setCalc('bun', urea * 0.467);
          }
        }
        const scr = findExactVal(['serum creatinine', 's. creatinine']);
        if (scr !== null && scr > 0) {
          renalCreatinine = scr;
          const isFem = reg.gender === 'Female';
          const ageYrs = reg.age_unit === 'Years' ? Math.max(18, Number(reg.age || 35)) : 18;
          const k = isFem ? 0.7 : 0.9;
          const a = isFem ? -0.241 : -0.302;
          const egfr = 142 * Math.pow(Math.min(scr / k, 1), a) * Math.pow(Math.max(scr / k, 1), -1.2) * Math.pow(0.9938, ageYrs) * (isFem ? 1.012 : 1);
          setCalc('egfr', Math.round(egfr), 0);
        }

        // Absolute Differential Counts (ANC / ALC / AEC / AMC / ABC)
        const rawTwbc = findExactVal(['total w.b.c.', 'total wbc', 'w.b.c.', 'tlc']);
        const effTwbc = rawTwbc !== null && rawTwbc > 0 && rawTwbc < 500 ? Math.round(rawTwbc * 100) : rawTwbc;
        if (t.cbcLayout) {
          const wbcChanged = /total wbc|total w\.b\.c\.|^tlc$/.test(editedParamLow);
          for (const cell of ['neutrophils','lymphocytes','eosinophils','monocytes','basophils']) {
            if (!wbcChanged && editedParamLow !== cell) continue;
            const pct = findExactVal([cell], ['absolute']);
            if (effTwbc > 0 && pct !== null && pct >= 0 && pct <= 100) continue;
            const index = updatedResults.findIndex(x => x.parameter_name.toLowerCase() === 'absolute '+cell);
            if (index >= 0) updatedResults[index] = {...updatedResults[index],result_value:'',flag:''};
          }
        }
        if (effTwbc !== null && effTwbc > 0) {
          cbcTotalWbc = effTwbc;
          const calcAbs = (diffSub, absSub) => {
            const pct = findExactVal([diffSub], ['absolute']);
            if (diffSub === 'eosinophils' && pct !== null) cbcEosPct = pct;
            if (pct !== null && pct >= 0 && pct <= 100 && (!t.cbcLayout || editedParamLow === diffSub || /total wbc|total w\.b\.c\.|^tlc$/.test(editedParamLow))) setCalc(absSub, Math.round((effTwbc * pct) / 100), 0);
          };
          calcAbs('neutrophils', 'absolute neutrophils');
          calcAbs('lymphocytes', 'absolute lymphocytes');
          calcAbs('eosinophils', 'absolute eosinophils');
          calcAbs('monocytes', 'absolute monocytes');
          calcAbs('basophils', 'absolute basophils');
        }

        const estimate = lipidEstimate(updatedResults, rIdx);
        if (estimate) {
          const out = updatedResults[estimate.index];
          updatedResults[estimate.index] = { ...out, result_value: estimate.value,
            flag: estimate.value ? liveFlag(estimate.value, out, reg.gender, reg.age, reg.age_unit) : '' };
        }

        // Lipid VLDL, LDL (Calc), Non-HDL & Ratios
        const tg = findExactVal(['triglycerides', 's. triglycerides']);
        const chol = findExactVal(['cholesterol', 'total cholesterol'], ['hdl', 'ldl', 'vldl', 'non', 'ratio']);
        const hdl = findExactVal(['hdl cholesterol'], ['ratio', 'non']);
        if (tg !== null) setCalc('vldl', tg / 5);
        if (chol !== null && hdl !== null && hdl > 0) {
          setCalc('non hdl cholesterol', Math.max(0, chol - hdl));
          if (updatedResults.some(x => x.parameter_name.toLowerCase().includes('cholesterol : hdl'))) {
            setCalc('cholesterol : hdl', chol / hdl);
          } else {
            setCalc('cholesterol / hdl', chol / hdl);
          }
          if (tg !== null) {
            const ldlDirect = findExactVal(['ldl cholesterol (direct)']);
            const ldlCalcRaw = chol - hdl - tg / 5;
            if (ldlDirect === null && ldlCalcRaw > 0) {
              setCalc('ldl cholesterol (calc.)', ldlCalcRaw);
            }
            const ldlForRatio = ldlDirect !== null ? ldlDirect : ldlCalcRaw;
            if (ldlForRatio > 0) {
              setCalc('ldl chol/hdl chol ratio', ldlForRatio / hdl);
            }

          }
        }
        const apoA1 = findExactVal(['apo-a1'], [':']);
        const apoB = findExactVal(['apo-b'], [':']);
        if (apoA1 !== null && apoB !== null && apoB > 0) {
          setCalc('apo-a1 : b', apoA1 / apoB);
        }

        // Anaemia Iron Profile TIBC & Transferrin Saturation
        const sIron = findVal('serum iron');
        const uibc = findVal('u.i.b.c.');
        if (sIron !== null && uibc !== null) {
          const tibc = sIron + uibc;
          setCalc('t.i.b.c.', tibc);
          if (tibc > 0) setCalc('transferrin saturation', (sIron / tibc) * 100);
        }

        // HbA1c eAG
        const hba1c = findVal('hba1c');
        if (hba1c !== null) setCalc('estimated average glucose', 28.7 * hba1c - 46.7);

        return { ...t, results: updatedResults };
      });

      // Cross-test sync: CBC -> standalone AEC test; KFT/RFT Serum Creatinine -> standalone GFR test
      if (cbcTotalWbc !== null && cbcEosPct !== null) {
        const aecVal = String(Math.round((cbcTotalWbc * cbcEosPct) / 100));
        return copy.map(t => {
          if ((t.test_code || '').toUpperCase() !== 'AEC') return t;
          return {
            ...t,
            results: t.results.map(r => ({
              ...r,
              result_value: aecVal,
              flag: liveFlag(aecVal, r, reg.gender, reg.age, reg.age_unit)
            }))
          };
        });
      }
      if (renalCreatinine !== null && renalCreatinine > 0) {
        const isFem = reg.gender === 'Female';
        const ageYrs = reg.age_unit === 'Years' ? Math.max(18, Number(reg.age || 35)) : 18;
        const k = isFem ? 0.7 : 0.9;
        const a = isFem ? -0.241 : -0.302;
        const egfrStr = String(Math.round(142 * Math.pow(Math.min(renalCreatinine / k, 1), a) * Math.pow(Math.max(renalCreatinine / k, 1), -1.2) * Math.pow(0.9938, ageYrs) * (isFem ? 1.012 : 1)));
        return copy.map(t => {
          if (!/^GFR$/i.test(t.test_code || '')) return t;
          return {
            ...t,
            results: t.results.map(r => ({
              ...r,
              result_value: egfrStr,
              flag: liveFlag(egfrStr, r, reg.gender, reg.age, reg.age_unit)
            }))
          };
        });
      }

      return copy;
    });
  };

  const prepareTestsWithShorthand = (list, currentReg, skipActiveInput = false) => {
    const activeEl = skipActiveInput ? document.activeElement : null;
    const activeTIdx = activeEl?.dataset?.tIdx !== undefined ? Number(activeEl.dataset.tIdx) : -1;
    const activeRIdx = activeEl?.dataset?.rIdx !== undefined ? Number(activeEl.dataset.rIdx) : -1;

    return list.map((t, ti) => ({
      ...t,
      results: t.results.map((r, ri) => {
        if (skipActiveInput && ti === activeTIdx && ri === activeRIdx) {
          return r;
        }
        const expanded = expandShorthandValue(r, r.result_value);
        if (expanded === r.result_value) return r;
        return { ...r, result_value: expanded, flag: liveFlag(expanded, r, currentReg.gender, currentReg.age, currentReg.age_unit) };
      })
    }));
  };

  const persistDraftSilently = async ({ expandAll = false } = {}) => {
    const currentReg = regRef.current;
    const currentTests = testsRef.current;
    if (!currentReg || !currentTests?.length) return null;
    if(currentReg.was_sent||['VERIFIED','APPROVED','FINAL','RELEASED','SENT','DISPATCHED'].includes(currentReg.report_status))return currentReg;
    if (saveVersionRef.current === lastSavedVersionRef.current && !expandAll) return currentReg;

    const reqVer = saveVersionRef.current;
    const preparedTests = prepareTestsWithShorthand(currentTests, currentReg, !expandAll);
    if (expandAll) {
      setTests(preparedTests);
    }

    setAutoSaveStatus('saving');
    try {
      const updated = await apiFetch(`/registrations/${currentReg.id}/reports`, {
        method: 'PUT',
        body: {
          tests: preparedTests.map(t => ({
            id: t.id,
            interpretation: t.interpretation,
            verify: false,
            results: t.results.map(r => ({
              id: r.id,
              parameter_id: r.parameter_id,
              result_value: r.result_value,
              ref_range: r.ref_range, ...(isUnconfiguredDraft(r) ? {flag_override:''} : {})
            }))
          })),
          revision:currentReg.revision,verify_all: false,
          verified_by: settings?.pathologist_name,
          sample_collected_at: currentReg.sample_collected_at,
          sample_received_at: currentReg.sample_received_at,
          reported_at: currentReg.reported_at
        }
      });
      if (regRef.current?.id===currentReg.id && saveVersionRef.current === reqVer) {
        lastSavedVersionRef.current = reqVer;
        setAutoSaveStatus('saved');
        setReg(prev => prev ? {
          ...prev,
          report_status: updated.report_status,
          sample_collected_at: updated.sample_collected_at,
          sample_received_at: updated.sample_received_at,
          reported_at: updated.reported_at
        } : updated);
        if (expandAll) {
          setTests(updated.tests || []);
        }
      }
      onSaved?.(updated);
      return updated;
    } catch (e) {
      setMessage('Error saving draft · '+e.message);
      setAutoSaveStatus('error');
      return null;
    }
  };

  // Automatic background save 700ms after any result/interpretation edit
  useEffect(() => {
    if (saving || !reg || changeTick === 0 || cc.auto_save_drafts === false) return;
    if (saveVersionRef.current === lastSavedVersionRef.current) return;
    const timer = setTimeout(() => {
      persistDraftSilently({ expandAll: false });
    }, Number(cc.draft_delay) || 700);
    return () => clearTimeout(timer);
  }, [saving,changeTick, reg?.id, cc.auto_save_drafts,cc.draft_delay]);

  const getNowTimestamp = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day} ${hh}:${mm}`;
  };

  const released=reg?.was_sent||['VERIFIED','APPROVED','FINAL','RELEASED','SENT','DISPATCHED'].includes(reg?.report_status);
  const updateRegTimestamp = (field, val) => {
    if(released)return;
    setReg(prev => {
      if (!prev) return prev;
      const next = { ...prev, [field]: val };
      regRef.current = next;
      return next;
    });
    saveVersionRef.current += 1;
    setChangeTick(c => c + 1);
    setAutoSaveStatus('pending');
  };

  // Flush unsaved draft via keepalive if user navigates away before 700ms debounce fires
  useEffect(() => {
    return () => {
      const currentReg = regRef.current;
      const currentTests = testsRef.current;
      if (!currentReg || !currentTests?.length) return;
      if (saveVersionRef.current === lastSavedVersionRef.current) return;
      const prepared = currentTests.map(t => ({
        ...t,
        results: t.results.map(r => ({
          id: r.id,
          parameter_id: r.parameter_id,
          result_value: expandShorthandValue(r, r.result_value),
          ref_range: r.ref_range, ...(isUnconfiguredDraft(r) ? {flag_override:''} : {})
        }))
      }));
      try {
        fetch(`/api/registrations/${currentReg.id}/reports`, {
          method: 'PUT',
          keepalive: true,
          headers: { 'Content-Type': 'application/json','x-lims-user-id':String(currentUser?.id||'') },
          body: JSON.stringify({
            tests: prepared.map(t => ({
              id: t.id,
              interpretation: t.interpretation,
              verify: false,
              results: t.results
            })),
            revision:currentReg.revision,verify_all: false,
            sample_collected_at: currentReg.sample_collected_at,
            sample_received_at: currentReg.sample_received_at,
            reported_at: currentReg.reported_at
          })
        });
      } catch {
        // ignore unmount network errors
      }
    };
  }, []);

  const handleSave = async (verifyAll = false, skipDiffCheck = false, onlyId = null) => {
    if (!reg) return;
    if(released)return;
    const reqVer = saveVersionRef.current;
    const preparedTests = prepareTestsWithShorthand(tests, reg, false);
    const target=onlyId?preparedTests.filter(t=>t.id===onlyId):preparedTests;
    if(verifyAll||onlyId){
      const blank=target.filter(t=>t.results.some(r=>!r.hide_from_print)&&!t.results.some(r=>!r.hide_from_print&&String(r.result_value??'').trim()));
      if(blank.length){setSelectedPanel(blank[0].id);setMessage('Error · Missing results for '+blank.map(t=>t.test_name).join(', '));return}
      const alerts=target.flatMap(t=>t.results.filter(r=>String(r.result_value??'').trim()&&((r.critical_low!=null&&+r.result_value<=r.critical_low)||(r.critical_high!=null&&+r.result_value>=r.critical_high))).map(r=>r.parameter_name+' '+r.result_value+' '+r.unit));
      if(alerts.length&&!window.confirm('Critical values. Confirm review before verification.\n'+alerts.join('\n')))return;
      const changes=target.flatMap(t=>t.results.filter(r=>deltaReview(r,history,cc)).map(r=>r.parameter_name+' '+r.result_value+' '+(r.unit||'')));
      if(changes.length&&!window.confirm('Review changes from prior results.\n'+changes.join('\n')))return;
      if(!window.confirm((onlyId?'Verify only '+target[0].test_name:'Verify all '+preparedTests.length+' orders')+' for '+reg.patient_name+' ('+reg.lab_no+')? Verify only after reviewing each result.'))return;
    }
    setTests(preparedTests);

    if (!skipDiffCheck) {
      for (let i = 0; i < preparedTests.length; i++) {
        if(onlyId&&preparedTests[i].id!==onlyId)continue;
        const ds = getDiffSummary(preparedTests[i]);
        if (cc.enforce_diff_wbc_100!==false && ds.hasAny && ds.total !== 100) {
          setDiffAlert({ tIdx: i, verifyAfter: verifyAll, onlyId });
          return;
        }
      }
    }
    setSaving(true);
    setAutoSaveStatus('saving');
    setMessage('');
    try {
      const updated = await apiFetch(`/registrations/${reg.id}/reports`, {
        method: 'PUT',
        body: {
          tests: preparedTests.map(t => ({
            id: t.id,
            interpretation: t.interpretation,
            verify: verifyAll || t.id===onlyId,
            results: t.results.map(r => ({
              id: r.id,
              parameter_id: r.parameter_id,
              result_value: r.result_value,
              ref_range: r.ref_range, ...(isUnconfiguredDraft(r) ? {flag_override:''} : {})
            }))
          })),
          revision:reg.revision,verify_all: verifyAll,
          verified_by: settings?.pathologist_name,
          sample_collected_at: reg.sample_collected_at,
          sample_received_at: reg.sample_received_at,
          reported_at: reg.reported_at
        }
      });
      dirtyFieldsRef.current.clear();
      lastSavedVersionRef.current = reqVer;
      setAutoSaveStatus('saved');
      setReg(updated);
      setTests(updated.tests || []);
      setMessage(onlyId ? 'Order verified. Review remaining orders.' : verifyAll ? 'Report Verified & Signed successfully!' : 'Report saved automatically!');
      onSaved?.(updated);
      if (verifyAll && archiveFolder) {
        try {
          const day = await archiveReports(archiveFolder, updated, settings, generateLabReportPdf, prepareRegHistogramsForPdf);
          setMessage('Both PDFs saved in ' + archiveFolder.name + '/' + day);
        } catch (error) {
          setMessage('Report saved to database. PDF pair incomplete. Check folder before retrying. ' + error.message);
        }
      }
    } catch (e) {
      setAutoSaveStatus('error');
      setMessage(`Error: ${e.message}`);
    } finally {
      setSaving(false);
    }
  };

  const filteredQueue = registrationsList.filter(r => {
    const q = queueSearch.trim().toLowerCase();
    if (!q) return true;
    return [r.lab_no, r.patient_name, r.barcode].some(field => String(field ?? '').toLowerCase().includes(q));
  });

  const openVisit = async id => {
    if (loading || saving || regRef.current?.id === id) return;
    if (regRef.current && saveVersionRef.current !== lastSavedVersionRef.current) {
      const saved = await persistDraftSilently();
      if (!saved || saveVersionRef.current !== lastSavedVersionRef.current) {
        setMessage('Draft not saved. Please review before changing patients.');
        return;
      }
    }
    onSelectRegId(id);
  };

  const flagStyle = (flag) => {
    if (flag === 'HIGH') return 'bg-rose-100 text-rose-800 border-rose-300 font-bold';
    if (flag === 'LOW') return 'bg-blue-100 text-blue-800 border-blue-300 font-bold';
    if (flag === 'ABNORMAL') return 'bg-amber-100 text-amber-800 border-amber-300 font-bold';
    if (flag === 'NORMAL') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    return 'bg-slate-50 text-slate-500 border-slate-200';
  };

  return (
    <div className={'report-work p-3 grid grid-cols-1 lg:grid-cols-12 gap-2.5 h-full '+(focusMode?'report-focus':'')}>
      {/* Left 2 Cols: Compact Patient Report Worklist Selector */}
      <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col max-h-[calc(100vh-76px)]">
        <div className="p-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <button
              onClick={async () => {
                await persistDraftSilently({ expandAll: true });
                onBack?.();
              }}
              className="p-1 rounded bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-bold text-slate-800">Report Queue</span>
          </div>
          <span className="text-[11px] text-slate-500">{filteredQueue.length} patients</span>
        </div>

        <div className="p-2 border-b border-slate-100">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              value={queueSearch}
              onChange={e => setQueueSearch(e.target.value)}
              placeholder="Lab ID / name / barcode ↵"
              onKeyDown={event => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                event.stopPropagation();
                const q = queueSearch.trim().toLowerCase();
                if (!q) return;
                const exact = filteredQueue.filter(item => [item.lab_no, item.barcode]
                  .some(field => String(field ?? '').toLowerCase() === q));
                const hits = exact.length ? exact : filteredQueue;
                if (hits.length === 1) openVisit(hits[0].id);
                else setMessage(hits.length ? 'Multiple matches. Select a visit.' : 'No matching visit.');
              }}
              className="w-full pl-8 pr-2 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filteredQueue.map(item => {
            const active = reg && item.id === reg.id;
            return (
              <button
                key={item.id}
                onClick={() => openVisit(item.id)}
                className={`w-full text-left p-2.5 transition cursor-pointer ${
                  active ? 'bg-sky-50 border-l-4 border-l-sky-600' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-sky-800">{item.lab_no}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                    item.report_status === 'VERIFIED' || item.report_status === 'APPROVED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : item.report_status === 'ENTERED'
                        ? 'bg-sky-100 text-sky-800'
                        : 'bg-amber-100 text-amber-800'
                  }`}>
                    {item.report_status}
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-900 truncate mt-0.5">
                  {item.title} {item.patient_name}
                </div>
                <div className="text-[11px] text-slate-500 truncate">{item.test_codes}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right 10 Cols: Report Entry Grid */}
      <div
        ref={entryContainerRef}
        onFocusCapture={handleEntryFocusCapture}
        onKeyDownCapture={handleEntryKeyDown}
        onMouseDownCapture={handleEntryMouseDown}
        onChangeCapture={handleEntryChange}
        onBlurCapture={handleEntryBlur}
        className="lg:col-span-10 space-y-2.5 overflow-y-auto max-h-[calc(100vh-76px)] pr-1"
      >
        {loading ? (
          <div className="bg-white p-10 rounded-xl border border-slate-200 text-center text-slate-500">Loading patient tests...</div>
        ) : !reg ? (
          <div className="bg-white p-10 rounded-xl border border-slate-200 text-center text-slate-500">Select a patient from the queue to enter results.</div>
        ) : (
          <>
            {/* Patient Header & Action Bar */}
            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      {reg.title} {reg.patient_name}
                      {reg.priority === 'STAT' && <span className="ml-2 text-rose-700">STAT</span>}
                      {reg.fasting && <small className="ml-2 text-slate-600">Fasting: {reg.fasting}</small>}
                    </h2>
                    <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 text-xs font-bold">{reg.lab_no}</span>
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                      reg.report_status === 'VERIFIED' || reg.report_status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {reg.report_status}
                    </span>
                    {cc.alert_dues_pending !== false && Number(reg.due_amount || 0) > 0 && (
                      <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300 text-xs font-bold">
                        Due Pending: ₹{Math.round(Number(reg.due_amount))}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {reg.age} {reg.age_unit} / {reg.gender} • Ref: {reg.referred_by_name} • Date: {reg.reg_date}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                    <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5">
                      <span className="font-semibold text-slate-600">Collected:</span>
                      <TimestampMaskedInput
                        compact={true}
                        timeTestId="entry-sample-collected-input"
                        defaultDate={reg.reg_date}
                        value={reg.sample_collected_at || ''}
                        onChange={val => updateRegTimestamp('sample_collected_at', val)}
                      />
                      <button
                        type="button"
                        onClick={() => updateRegTimestamp('sample_collected_at', getNowTimestamp())}
                        className="px-1 py-0.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded text-[10px] font-semibold cursor-pointer"
                        title="Set Sample Collection Time to Now"
                      >
                        Now
                      </button>
                    </div>
                    <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5">
                      <span className="font-semibold text-slate-600">Received:</span>
                      <TimestampMaskedInput
                        compact={true}
                        timeTestId="entry-sample-received-input"
                        defaultDate={reg.reg_date}
                        value={reg.sample_received_at || ''}
                        onChange={val => updateRegTimestamp('sample_received_at', val)}
                      />
                      <button
                        type="button"
                        onClick={() => updateRegTimestamp('sample_received_at', getNowTimestamp())}
                        className="px-1 py-0.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded text-[10px] font-semibold cursor-pointer"
                        title="Set Sample Receiving Time to Now"
                      >
                        Now
                      </button>
                    </div>
                    <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5">
                      <span className="font-semibold text-slate-600">Reported:</span>
                      <TimestampMaskedInput
                        compact={true}
                        timeTestId="entry-reported-at-input"
                        defaultDate={reg.reg_date}
                        value={reg.reported_at || ''}
                        onChange={val => updateRegTimestamp('reported_at', val)}
                      />
                      <button
                        type="button"
                        onClick={() => updateRegTimestamp('reported_at', getNowTimestamp())}
                        className="px-1 py-0.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded text-[10px] font-semibold cursor-pointer"
                        title="Set Reporting Time to Now"
                      >
                        Now
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span
                  data-testid="autosave-status-badge"
                  className={`px-2 py-1 rounded text-[11px] font-bold border ${
                    autoSaveStatus === 'saving' || saving
                      ? 'bg-sky-50 text-sky-800 border-sky-200'
                      : autoSaveStatus === 'saved'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : autoSaveStatus === 'pending'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : autoSaveStatus === 'error'
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  {autoSaveStatus === 'saving' || saving
                    ? 'Auto-Saving...'
                    : autoSaveStatus === 'saved'
                      ? '✓ Auto-Saved'
                      : autoSaveStatus === 'pending'
                        ? 'Unsaved...'
                        : autoSaveStatus === 'error'
                          ? 'Auto-Save Error'
                          : cc.auto_save_drafts===false?'Manual save':'Auto-Save On'}
                </span>
                {cc.sample_report_style !== false && <button type="button" className="text-xs border rounded p-1 bg-white text-sky-800"
                  title="Use local Calibri, Cambria and Arial fonts for PDFs in this tab"
                  onClick={async()=>{try { setMessage('Report fonts loaded: ' + await enableReportFaces()); } catch(err) {setMessage(err.message);} }}>Load PC fonts</button>}
                {canVerify && <button type="button" disabled={saving}
                  title="Select a private folder for both PDFs after Verify & Sign. Click again to stop. Session only."
                  className="border rounded px-2 py-1 text-xs font-semibold bg-white text-sky-800"
                  onClick={chooseArchive}>{archiveFolder ? 'Auto PDF: ' + archiveFolder.name + ' ×' : 'Set PDF folder'}</button>}
                <BarcodeSvg value={reg.barcode} height={24} width={1.1} fontSize={9} />
                <button
                  data-nav="true"
                  onClick={() => {
                    if (!canVerify) {
                      setMessage('Permission denied: Admin must grant Verify & Sign permission in User Master.');
                      return;
                    }
                    handleSave(true);
                  }}
                  id="verify-visit" disabled={saving || !canVerify || released || autoSaveStatus==='saving'}
                  title={canVerify ? 'Verify & Sign Report' : 'Verification access restricted by Admin'}
                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verify &amp; Sign
                </button>
                {!released&&!reg.revision_pending&&tests.some(t=>t.result_status==='VERIFIED')&&<button type="button" className="px-3 py-1 rounded border border-teal-600 text-sm text-teal-800" onClick={()=>onOpenPrintModal(reg.id,'partial')}>Partial PDF · verified only</button>}
                <button
                  onClick={async () => {
                    if(!await persistDraftSilently({ expandAll: true }))return;
                    onOpenPrintModal(reg.id, 'plain');
                  }}
                  className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Plain PDF
                </button>
                <button
                  onClick={async () => {
                    if(!await persistDraftSilently({ expandAll: true }))return;
                    onOpenPrintModal(reg.id, 'letterhead');
                  }}
                  className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Letterhead PDF
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await persistDraftSilently({ expandAll: true });
                    onOpenWhatsApp?.(reg.id);
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  title="Send Report / PDF directly via WhatsApp to Patient or Doctor"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </button>
                <button
                  type="button"
                  disabled={released||!!reg.revision||tests.some(t=>t.verified_at)} onClick={() => onWipeReport?.(reg, null, (updated) => {
                    confirmedExtremeRef.current.clear();
                    setReg(updated);
                    setTests(updated.tests || []);
                    setMessage('All report results wiped cleanly (status reset to PENDING).');
                  })}
                  className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  title="Wipe all entered report results & reset status to PENDING"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Wipe Report
                </button>
                <button
                  type="button"
                  disabled={!!reg.revision} onClick={() => onDeleteEntry?.(reg, () => {
                    setReg(null);
                    setTests([]);
                    onBack?.();
                  })}
                  className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  title="Delete complete patient entry, bill & reports"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Entry
                </button>
              </div>
            </div>

            {message && (
              <div className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 border ${
                message.startsWith('Error')
                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}>
                {message.startsWith('Error') ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                {message}
              </div>
            )}

            <VisitStrip key={reg.id} canVerify={canVerify} amended={updated=>{
              dirtyFieldsRef.current.clear();confirmedExtremeRef.current.clear();
              saveVersionRef.current=0;lastSavedVersionRef.current=0;setAutoSaveStatus('idle');
              setReg(updated);setTests(updated.tests);setMessage('Original preserved. Edit the results and verify again.');onSaved?.(updated);
            }} reg={reg} tests={tests} history={history} setHistory={setHistory} full={focusMode} setFull={setFocusMode} selected={selectedPanel} setSelected={setSelectedPanel} saving={saving||['pending','saving','error'].includes(autoSaveStatus)} save={()=>persistDraftSilently({expandAll:true})}/>
            {/* Tests Parameter Entry Cards */}
            {tests.map((t, tIdx) => {
              const countRow = t.results?.find(r => /^(platelet (count|cnt\.?)|platelets?|plt)$/i.test(r.parameter_name.trim()));
              const suggestedPlt = countRow ? plateletSuggestion({ ...countRow, result_value: expandShorthandValue(countRow, countRow.result_value) }, reg.gender, reg.age, reg.age_unit) : '';
              const layout = t.cbcLayout;
              const locked = Boolean(released||(reg.revision_pending&&!canVerify)||layout?.locked||['VERIFIED','APPROVED'].includes(t.result_status)||reg.report_sent_at);
              const isCbcCompact = Boolean(layout) || /^CBC/i.test(t.test_code || t.test_name) && (t.results || []).some(r => r.section_name === 'BLOOD COUNTS & INDICES');
              const isUrineCompact = /^URINE/i.test(t.test_code || '') && (t.results || []).some(r => r.section_name === 'PHYSICAL EXAMINATION');

              const renderCbcGrid = () => {
                const indexed = (t.results || []).map((row, rIdx) => ({
                  r: {...row, section_name: row.section_name || layout?.sections[row.id] || ''}, rIdx
                }));
                const counts = indexed.filter(x => x.r.section_name === 'BLOOD COUNTS & INDICES');
                const diff = indexed.filter(x => x.r.section_name === 'DIFFERENTIAL LEUCOCYTES COUNT');
                const esr = indexed.filter(x => x.r.section_name === 'ESR');
                const smearPlt = indexed.find(x => x.r.parameter_name.toLowerCase() === 'platelet in smear');
                const parasite = indexed.find(x => x.r.parameter_name.toLowerCase() === 'parasites');
                const remarks = indexed.find(x => x.r.parameter_name.toLowerCase() === 'remarks');
                const advice = indexed.find(x => x.r.parameter_name.toLowerCase() === 'advice');
                const rbcMorph = indexed.find(x => x.r.parameter_name.toLowerCase() === 'rbc');

                const used = new Set([...counts,...diff,...esr,smearPlt,parasite,remarks,advice,rbcMorph]);
                const extra = new Map();
                for (const item of indexed) {
                  if (used.has(item)) continue;
                  const group = item.r.section_name || 'Additional parameters';
                  if (!extra.has(group)) extra.set(group, []);
                  extra.get(group).push(item);
                }
                const renderNumericRow = ({ r, rIdx }) => {
                  const nLow = (r.parameter_name || '').toLowerCase();
                  if (nLow.includes('blood group') || nLow === 'bl.grp') {
                    const rawBg = (r.result_value || '').toUpperCase();
                    const abo = (rawBg.match(/\b(AB|A|B|O)\b/) || [])[1] || '';
                    const rh = (rawBg.match(/\b(POSITIVE|NEGATIVE)\b/) || [])[1] || '';
                    const isNeg = rh === 'NEGATIVE';
                    const setBg = (nextAbo, nextRh) => handleValueChange(tIdx, rIdx, [nextAbo, nextRh].filter(Boolean).join(' '));
                    return (
                      <div key={r.id} data-param-id={r.parameter_id || ''} className="flex items-center justify-between gap-1 py-1 px-2 border-b border-slate-100 last:border-b-0 hover:bg-slate-50">
                        <span className="text-[11px] font-medium text-slate-800 flex-1 min-w-0 leading-tight">{r.parameter_name}<Previous config={cc} row={r} history={history}/></span>
                        <div className="flex items-center gap-1 shrink-0">
                          <select
                            value={abo}
                            onChange={e => setBg(e.target.value, rh)}
                            className={`w-12 border rounded px-1 py-0.5 text-[11px] ${isNeg ? 'font-extrabold border-rose-400 bg-rose-50' : 'font-bold border-slate-300 bg-white'}`}
                          >
                            <option value="">--</option>
                            <option value="A">A</option>
                            <option value="B">B</option>
                            <option value="O">O</option>
                            <option value="AB">AB</option>
                          </select>
                          <select
                            value={rh}
                            onChange={e => setBg(abo, e.target.value)}
                            className={`w-20 border rounded px-1 py-0.5 text-[11px] ${isNeg ? 'font-extrabold border-rose-400 bg-rose-50 text-rose-900' : 'font-bold border-slate-300 bg-white'}`}
                          >
                            <option value="">-- Rh --</option>
                            <option value="POSITIVE">POSITIVE</option>
                            <option value="NEGATIVE">NEGATIVE</option>
                          </select>
                        </div>
                      </div>
                    );
                  }
                  if (r.input_type==='select' && r.options) return (
                    <label key={r.id} data-param-id={r.parameter_id} className="flex items-center justify-between gap-2 border-b border-slate-100 px-2 py-1 text-xs">
                      <span>{r.parameter_name}<Previous config={cc} row={r} history={history}/></span>
                      <select className="w-1/2 border rounded p-1" value={r.result_value || ''} data-t-idx={tIdx} data-r-idx={rIdx}
                        onChange={e=>handleValueChange(tIdx,rIdx,e.target.value)}>
                        <option value=""></option>
                        {[...new Set([...r.options.split(','),r.result_value].map(s=>String(s||'').trim()).filter(Boolean))].map(opt=><option key={opt}>{opt}</option>)}
                      </select>
                    </label>);
                  const expandedHint = expandShorthandValue(r, r.result_value);
                  const showExpandedHint = expandedHint !== String(r.result_value ?? '').trim();
                  return (
                  <div key={r.id} data-param-id={r.parameter_id || ''} className="flex items-center justify-between gap-1 py-1 px-2 border-b border-slate-100 last:border-b-0 hover:bg-slate-50">
                    <span className="text-[11px] font-medium text-slate-800 flex-1 min-w-0 leading-tight" title={r.parameter_name}>
                      {r.parameter_name}
                      <Previous config={cc} row={r} test={t} history={history}/>
                      {showExpandedHint && (
                        <span className="ml-1 text-[10px] font-mono font-bold text-sky-700">→{expandedHint}</span>
                      )}
                    </span>
                    <input
                      type="text"
                      data-t-idx={tIdx}
                      data-r-idx={rIdx}
                      value={r.result_value}
                      onChange={e => handleValueChange(tIdx, rIdx, e.target.value)}
                      placeholder="-"
                      className={`w-16 shrink-0 border rounded px-1.5 py-0.5 text-xs font-bold text-right focus:outline-none focus:border-sky-500 ${
                        r.flag === 'HIGH'
                          ? 'border-rose-400 bg-rose-50 text-rose-900'
                          : r.flag === 'LOW'
                            ? 'border-blue-400 bg-blue-50 text-blue-900'
                            : 'border-slate-300 bg-white text-slate-900'
                      }`}
                    />
                    <span className={`w-3 shrink-0 text-center text-[10px] font-extrabold ${
                      r.flag === 'HIGH' ? 'text-rose-600' : r.flag === 'LOW' ? 'text-blue-600' : 'text-transparent'
                    }`}>
                      {r.flag === 'HIGH' ? 'H' : r.flag === 'LOW' ? 'L' : '.'}
                    </span>
                    <div className="w-20 shrink-0 text-right leading-tight">
                      <div className="text-[10px] text-slate-600 font-medium truncate" title={r.ref_range}>{r.ref_range}</div>
                      <div className="text-[9px] text-slate-400 truncate">{r.unit}</div>
                    </div>
                  </div>
                  );
                };

                // Parse Malaria (2 slots for mixed infections e.g. P. FALCIPARUM + P. VIVAX)
                const parseMpSlot = (partRaw) => {
                  const raw = String(partRaw || '').trim();
                  if (!raw) return { spec: '', grade: '', isNeg: false };
                  const up = raw.toUpperCase();
                  const matched = MALARIA_OPTIONS.find(opt => up.startsWith(opt));
                  const gr = MALARIA_GRADE_OPTIONS.slice(1).reverse().find(g => up.endsWith(g)) || '';
                  const spec = matched || (gr ? raw.slice(0, raw.length - gr.length).trim() : raw);
                  return { spec, grade: gr, isNeg: up.includes('NOT DETECTED') };
                };
                const mpRawFull = (parasite?.r.result_value || '').trim();
                const mpParts = mpRawFull ? mpRawFull.split(/\s*;\s*|\s*\+\s*(?=P\.|M\.P\.)/).map(s => s.trim()).filter(Boolean) : [];
                const mpSlot1 = parseMpSlot(mpParts[0] || '');
                const mpSlot2 = parseMpSlot(mpParts[1] || '');
                const formatMpSlot = (s) => {
                  if (!s.spec) return '';
                  if (s.isNeg || String(s.spec).toUpperCase().includes('NOT DETECTED')) return s.spec;
                  return `${s.spec}${s.grade ? ` ${s.grade}` : ''}`;
                };
                const updateMpSlots = (next1, next2) => {
                  if (!parasite) return;
                  const joined = [formatMpSlot(next1), formatMpSlot(next2)].filter(Boolean).join('; ');
                  handleValueChange(tIdx, parasite.rIdx, joined);
                };

                // Parse Advice (2 typable boxes joined by '; ')
                const advRaw = (advice?.r.result_value || '').trim();
                const advParts = advRaw ? advRaw.split(/\s*;\s*/) : [];
                const adv1 = advParts[0] || '';
                const adv2 = advParts[1] || '';
                const updateAdvicePair = (a1, a2) => {
                  if (!advice) return;
                  const joined = [String(a1 || '').trim(), String(a2 || '').trim()].filter(Boolean).join('; ');
                  handleValueChange(tIdx, advice.rIdx, joined);
                };

                // Parse Smear Plt
                const pltRaw = (smearPlt?.r.result_value || '').trim();
                const pltBase = pltRaw.replace(/\(\s*\+{1,4}\s*\)\s*$/, '').trim();

                // Parse RBC Morph
                const parseMorph = () => {
                  const map = {};
                  const cur = (rbcMorph?.r.result_value || '').trim();
                  if (!cur || SMEAR_STUDY_PRESETS.some(pr => pr === cur.toUpperCase())) return map;
                  cur.split(',').forEach(part => {
                    const p = part.trim();
                    if (!p) return;
                    const m = p.match(/^(.+?)\s*\((MILD|FEW|PRESENT|\+{1,4})\)$/i);
                    if (m) map[m[1].trim().toUpperCase()] = m[2].toUpperCase();
                    else map[p.toUpperCase()] = 'PRESENT';
                  });
                  return map;
                };
                const setMorph = (item, grade) => {
                  if (!rbcMorph) return;
                  const map = parseMorph();
                  if (!grade) delete map[item];
                  else map[item] = grade;
                  const entries = Object.entries(map);
                  const composed = entries.length
                    ? entries.map(([k, g]) => (g === 'PRESENT' ? k : `${k} (${g})`)).join(', ')
                    : '';
                  handleValueChange(tIdx, rbcMorph.rIdx, composed);
                };
                const morphMap = parseMorph();

                return (
                  <div className="p-2 grid grid-cols-1 lg:grid-cols-12 gap-2 bg-slate-50/60">
                    {/* Col 1: BLOOD COUNTS & INDICES */}
                    <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
                      <div className="px-2.5 py-1 bg-sky-50 border-b border-sky-200 flex items-center justify-between">
                        <span className="text-[11px] font-extrabold text-sky-900 uppercase">Blood Counts &amp; Indices</span>
                        <span className="text-[10px] text-slate-500">Val · Unit · Ref ({reg.gender[0]})</span>
                      </div>
                      <div>{counts.map(renderNumericRow)}</div>
                      {[...extra].map(([name,items]) => <div key={name}>
                        <h4 className="px-2 py-1 text-[11px] font-bold bg-sky-50 text-sky-900">{name}</h4>
                        {items.map(renderNumericRow)}
                      </div>)}
                    </div>

                    {/* Col 2: DIFFERENTIAL + ESR + SMEAR PLT + M.P. + REMARKS + ADVICE */}
                    {(() => {
                      const ds = getDiffSummary({...t,results:indexed.map(x=>x.r)});
                      return (
                    <div className="lg:col-span-4 space-y-2">
                      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                        <div className="px-2.5 py-1 bg-sky-50 border-b border-sky-200 flex items-center justify-between">
                          <span className="text-[11px] font-extrabold text-sky-900 uppercase">Differential WBC &amp; ESR</span>
                          {ds.hasAny && (
                            <button
                              type="button"
                              onClick={() => setDiffAlert({ tIdx, verifyAfter: null })}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                                ds.total === 100
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800 animate-pulse'
                              }`}
                              title="Differential WBC total must equal 100%"
                            >
                              Total: {ds.total}% {ds.total === 100 ? '✓' : '(≠ 100%)'}
                            </button>
                          )}
                        </div>
                        <div>
                          {diff.map(renderNumericRow)}
                          {esr.map(renderNumericRow)}
                        </div>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-lg p-2 space-y-1.5 text-xs">
                        {smearPlt && (
                          <div data-param-id={smearPlt.r.parameter_id || ''} className="flex items-center gap-1.5">
                            <span className="w-20 text-[11px] font-semibold text-slate-700 shrink-0">Smear Plt</span>
                            <TypableSearchCombo
                              value={pltBase}
                              suggestion={suggestedPlt}
                              options={SMEAR_PLT_OPTIONS}
                              tIdx={tIdx}
                              rIdx={smearPlt.rIdx}
                              testId="cbc-smear-plt-combo"
                              placeholder={suggestedPlt ? 'Confirm ' + suggestedPlt : ''}
                              containerClassName="flex-1 min-w-0"
                              inputClassName="border border-slate-300 rounded px-1.5 py-1 text-[11px] font-semibold bg-white focus:outline-none focus:border-sky-500"
                              onChange={val => handleValueChange(tIdx, smearPlt.rIdx, val)}
                              onMoveNext={el => moveLinear(entryContainerRef.current, el, 1)}
                            />
                            {!pltBase && suggestedPlt && <button type="button" data-testid="accept-platelet-suggestion"
                              title="Count-based suggestion only. Confirm after checking the smear."
                              className="text-[10px] font-semibold rounded border border-sky-300 bg-sky-50 px-1 text-sky-800"
                              onClick={() => handleValueChange(tIdx, smearPlt.rIdx, suggestedPlt)}>Confirm {suggestedPlt}</button>}
                            {pltBase && suggestedPlt && !pltBase.toUpperCase().includes(suggestedPlt) &&
                              <small className="text-amber-800">Check smear · count suggests {suggestedPlt}</small>}
                          </div>
                        )}

                        {parasite && (
                          <div data-param-id={parasite.r.parameter_id || ''} className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <span className="w-20 text-[11px] font-semibold text-slate-700 shrink-0">M.P. 1</span>
                              <TypableSearchCombo
                                value={mpSlot1.spec}
                                options={MALARIA_OPTIONS}
                                tIdx={tIdx}
                                rIdx={parasite.rIdx}
                                testId="cbc-parasite-combo"
                                placeholder=""
                                containerClassName="flex-1 min-w-0"
                                inputClassName={`border rounded px-1.5 py-1 text-[11px] font-bold focus:outline-none focus:border-sky-500 ${
                                  !mpSlot1.spec || mpSlot1.isNeg ? 'border-slate-300 bg-white text-slate-900' : 'border-rose-400 bg-rose-50 text-rose-900'
                                }`}
                                onChange={sp => updateMpSlots({ spec: sp, grade: mpSlot1.grade, isNeg: String(sp || '').toUpperCase().includes('NOT DETECTED') }, mpSlot2)}
                                onMoveNext={el => moveLinear(entryContainerRef.current, el, 1)}
                              />
                              <select
                                value={mpSlot1.isNeg ? '' : mpSlot1.grade}
                                disabled={!mpSlot1.spec || mpSlot1.isNeg}
                                onChange={e => updateMpSlots({ ...mpSlot1, grade: e.target.value }, mpSlot2)}
                                className="w-20 border border-slate-300 rounded px-1 py-1 text-[11px] font-bold bg-white disabled:bg-slate-100 shrink-0"
                              >
                                {MALARIA_GRADE_OPTIONS.map(g => <option key={g} value={g}>{g}</option>)}
                              </select>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="w-20 text-[11px] font-semibold text-slate-500 shrink-0">M.P. 2 (Mix)</span>
                              <TypableSearchCombo
                                value={mpSlot2.spec}
                                options={MALARIA_OPTIONS}
                                tIdx={tIdx}
                                rIdx={parasite.rIdx}
                                testId="cbc-parasite-combo-2"
                                placeholder="2nd species (if mixed)..."
                                containerClassName="flex-1 min-w-0"
                                inputClassName={`border rounded px-1.5 py-1 text-[11px] font-bold focus:outline-none focus:border-sky-500 ${
                                  !mpSlot2.spec || mpSlot2.isNeg ? 'border-slate-300 bg-white text-slate-900' : 'border-rose-400 bg-rose-50 text-rose-900'
                                }`}
                                onChange={sp => updateMpSlots(mpSlot1, { spec: sp, grade: mpSlot2.grade, isNeg: String(sp || '').toUpperCase().includes('NOT DETECTED') })}
                                onMoveNext={el => moveLinear(entryContainerRef.current, el, 1)}
                              />
                              <select
                                value={mpSlot2.isNeg ? '' : mpSlot2.grade}
                                disabled={!mpSlot2.spec || mpSlot2.isNeg}
                                onChange={e => updateMpSlots(mpSlot1, { ...mpSlot2, grade: e.target.value })}
                                className="w-20 border border-slate-300 rounded px-1 py-1 text-[11px] font-bold bg-white disabled:bg-slate-100 shrink-0"
                              >
                                {MALARIA_GRADE_OPTIONS.map(g => <option key={g} value={g}>{g}</option>)}
                              </select>
                            </div>
                          </div>
                        )}

                        {remarks && (
                          <div data-param-id={remarks.r.parameter_id || ''} className="flex items-center gap-1.5 pt-0.5 border-t border-slate-100">
                            <span className="w-20 text-[11px] font-semibold text-slate-700 shrink-0">Remarks</span>
                            <TypableSearchCombo
                              value={remarks.r.result_value}
                              options={REMARKS_OPTIONS}
                              tIdx={tIdx}
                              rIdx={remarks.rIdx}
                              testId="cbc-remarks-combo"
                              placeholder=""
                              containerClassName="flex-1 min-w-0"
                              inputClassName="border border-slate-300 rounded px-2 py-1 text-[11px] font-bold bg-white focus:outline-none focus:border-sky-500"
                              onChange={val => handleValueChange(tIdx, remarks.rIdx, val)}
                              onMoveNext={el => moveLinear(entryContainerRef.current, el, 1)}
                            />
                          </div>
                        )}

                        {advice && (
                          <div data-param-id={advice.r.parameter_id || ''} className="space-y-1 pt-0.5 border-t border-slate-100">
                            <div className="flex items-center gap-1.5">
                              <span className="w-20 text-[11px] font-semibold text-slate-700 shrink-0">Advice 1</span>
                              <TypableSearchCombo
                                value={adv1}
                                options={ADVICE_CHIPS}
                                tIdx={tIdx}
                                rIdx={advice.rIdx}
                                testId="cbc-advice-combo-1"
                                placeholder=""
                                containerClassName="flex-1 min-w-0"
                                inputClassName="border border-slate-300 rounded px-2 py-1 text-[11px] font-bold bg-white focus:outline-none focus:border-sky-500"
                                onChange={val => updateAdvicePair(val, adv2)}
                                onMoveNext={el => moveLinear(entryContainerRef.current, el, 1)}
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="w-20 text-[11px] font-semibold text-slate-500 shrink-0">Advice 2</span>
                              <TypableSearchCombo
                                value={adv2}
                                options={ADVICE_CHIPS}
                                tIdx={tIdx}
                                rIdx={advice.rIdx}
                                testId="cbc-advice-combo-2"
                                placeholder=""
                                containerClassName="flex-1 min-w-0"
                                inputClassName="border border-slate-300 rounded px-2 py-1 text-[11px] font-bold bg-white focus:outline-none focus:border-sky-500"
                                onChange={val => updateAdvicePair(adv1, val)}
                                onMoveNext={el => moveLinear(entryContainerRef.current, el, 1)}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                      );
                    })()}

                    {/* Col 3: R.B.C. MORPHOLOGY + SMEAR STUDY POPUP */}
                    {rbcMorph && (
                      <div data-param-id={rbcMorph.r.parameter_id || ''} className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-1 border-b border-slate-100 pb-1">
                          <span className="text-[11px] font-extrabold text-sky-900 uppercase">R.B.C. Morphology</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              data-nav="true"
                              data-testid="open-smear-study-btn"
                              onClick={e => setSmearModal({ tIdx, returnEl: e.currentTarget })}
                              className="px-2 py-0.5 text-[10px] rounded bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 font-bold cursor-pointer"
                            >
                              Smear Study
                            </button>
                            <button
                              type="button"
                              data-nav="true"
                              onClick={() => handleValueChange(tIdx, rbcMorph.rIdx, 'NORMOCYTIC, NORMOCHROMIC')}
                              className="px-2 py-0.5 text-[10px] rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold cursor-pointer"
                            >
                              Reset Normal
                            </button>
                          </div>
                        </div>

                        <div onFocus={e => {
                          if (skipNextSmearFocusRef.current) {
                            skipNextSmearFocusRef.current = false;
                            return;
                          }
                          if (!smearModal) setSmearModal({ tIdx, returnEl: e.target });
                        }}>
                          <TypableSearchCombo
                            value={rbcMorph.r.result_value}
                            options={SMEAR_STUDY_PRESETS}
                            tIdx={tIdx}
                            rIdx={rbcMorph.rIdx}
                            testId="cbc-rbc-morph-combo"
                            placeholder=""
                            inputClassName="border border-slate-300 rounded px-2 py-1 text-[11px] font-bold bg-white text-slate-900 focus:outline-none focus:border-sky-500"
                            onChange={val => handleValueChange(tIdx, rbcMorph.rIdx, val)}
                            onMoveNext={el => moveLinear(entryContainerRef.current, el, 1)}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-1">
                          {RBC_MORPHOLOGY_ITEMS.map(item => (
                            <div key={item} className="flex items-center justify-between gap-1 bg-slate-50 border border-slate-200 rounded px-1 py-0.5 min-w-0">
                              <span className="text-[9.5px] font-medium text-slate-700 leading-tight min-w-0 truncate" title={item}>{item}</span>
                              <select
                                value={morphMap[item] || ''}
                                onChange={e => setMorph(item, e.target.value)}
                                className={`text-[10px] font-bold border rounded px-0.5 py-0.5 w-11 shrink-0 ${
                                  morphMap[item] ? 'border-sky-500 bg-sky-50 text-sky-900' : 'border-slate-200 bg-white text-slate-500'
                                }`}
                              >
                                {MORPHOLOGY_GRADE_OPTIONS.map(g => <option key={g} value={g}>{g}</option>)}
                              </select>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              };

              const renderUrineGrid = () => {
                const indexed = (t.results || []).map((r, rIdx) => ({ r, rIdx }));
                const sampleRow = indexed.filter(x => !x.r.section_name && x.r.parameter_name.toLowerCase() === 'sample');
                const physical = indexed.filter(x => x.r.section_name === 'PHYSICAL EXAMINATION');
                const chemical = indexed.filter(x => x.r.section_name === 'CHEMICAL EXAMINATION');
                const microscopic = indexed.filter(x => x.r.section_name === 'MICROSCOPIC EXAMINATION');
                const special = indexed.filter(x => x.r.section_name === 'SPECIAL TESTS');
                const notes = indexed.filter(x => !x.r.section_name && ['remarks', 'advice'].includes(x.r.parameter_name.toLowerCase()));

                const renderUrineDropdownRow = ({ r, rIdx }) => {
                  const baseOpts = (r.input_type==='select' && r.options || '').split(',').map(s => s.trim()).filter(Boolean);
                  const pLow = (r.parameter_name || '').toLowerCase();
                  const opts = baseOpts.length > 0
                    ? baseOpts
                    : pLow === 'remarks'
                      ? ['NONE SIGNIFICANT', 'BACTERIURIA PRESENT', 'PYURIA PRESENT', 'HAEMATURIA PRESENT', 'CRYSTALLURIA PRESENT', 'GLYCOSURIA PRESENT', 'PROTEINURIA PRESENT']
                      : pLow === 'advice'
                        ? ['CORRELATE CLINICALLY', 'REPEAT URINE R/M IN FOLLOW UP', 'URINE CULTURE & SENSITIVITY ADVISED']
                        : [];
                  const curVal = r.result_value || '';
                  const isAbn = r.flag === 'ABNORMAL' || r.flag === 'HIGH' || r.flag === 'LOW';
                  const crystalTransform = (picked, existingVal) => {
                    if ((pLow.includes('crystal') || pLow === 'cast') && picked.startsWith('PRESENT (') && existingVal && !existingVal.startsWith('NIL') && !existingVal.startsWith('PRESENT')) {
                      const grade = picked.match(/\+{1,4}/)?.[0] || '+';
                      const base = existingVal.replace(/\s*\(\+{1,4}\)$/, '').trim();
                      return `${base} (${grade})`;
                    }
                    return picked;
                  };
                  return (
                    <div key={r.id} data-param-id={r.parameter_id || ''} className="flex items-center justify-between gap-1.5 py-1 px-2 border-b border-slate-100 last:border-b-0 hover:bg-slate-50">
                      <span className="text-[11px] font-medium text-slate-800 flex-1 min-w-0 leading-tight" title={r.parameter_name}>
                        {r.parameter_name}<Previous config={cc} row={r} history={history}/>
                      </span>
                      <TypableSearchCombo
                        value={curVal}
                        options={opts}
                        tIdx={tIdx}
                        rIdx={rIdx}
                        onPickTransform={crystalTransform}
                        placeholder=""
                        containerClassName="w-44 shrink-0"
                        inputClassName={`border rounded px-1.5 py-0.5 text-[11px] font-bold focus:outline-none focus:border-sky-500 ${
                          isAbn
                            ? 'border-rose-400 bg-rose-50 text-rose-900'
                            : 'border-slate-300 bg-white text-slate-900'
                        }`}
                        onChange={val => handleValueChange(tIdx, rIdx, val)}
                        onMoveNext={el => moveLinear(entryContainerRef.current, el, 1)}
                      />
                      <span className="w-5 shrink-0 text-[10px] font-semibold text-slate-500 truncate">{r.unit || ''}</span>
                      <span className={`w-3 shrink-0 text-center text-[10px] font-extrabold ${isAbn ? 'text-rose-600' : 'text-transparent'}`}>
                        {isAbn ? '!' : '.'}
                      </span>
                    </div>
                  );
                };

                return (
                  <div className="p-2 grid grid-cols-1 lg:grid-cols-12 gap-2 bg-slate-50/60">
                    {/* Col 1: SAMPLE + PHYSICAL EXAMINATION + CHEMICAL EXAMINATION */}
                    <div className="lg:col-span-4 space-y-2">
                      {sampleRow.length > 0 && (
                        <div className="bg-white border border-slate-200 rounded-lg">
                          {sampleRow.map(renderUrineDropdownRow)}
                        </div>
                      )}
                      <div className="bg-white border border-slate-200 rounded-lg">
                        <div className="px-2.5 py-1 bg-sky-50 border-b border-sky-200 rounded-t-lg">
                          <span className="text-[11px] font-extrabold text-sky-900 uppercase">Physical Examination</span>
                        </div>
                        <div>{physical.map(renderUrineDropdownRow)}</div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg">
                        <div className="px-2.5 py-1 bg-sky-50 border-b border-sky-200 rounded-t-lg">
                          <span className="text-[11px] font-extrabold text-sky-900 uppercase">Chemical Examination</span>
                        </div>
                        <div>{chemical.map(renderUrineDropdownRow)}</div>
                      </div>
                    </div>

                    {/* Col 2: MICROSCOPIC EXAMINATION */}
                    <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg h-fit">
                      <div className="px-2.5 py-1 bg-sky-50 border-b border-sky-200 rounded-t-lg flex items-center justify-between">
                        <span className="text-[11px] font-extrabold text-sky-900 uppercase">Microscopic Examination</span>
                        <span className="text-[10px] text-slate-500">/ h.p.f.</span>
                      </div>
                      <div>{microscopic.map(renderUrineDropdownRow)}</div>
                    </div>

                    {/* Col 3: SPECIAL TESTS + REMARKS & ADVICE */}
                    <div className="lg:col-span-4 space-y-2">
                      <div className="bg-white border border-slate-200 rounded-lg">
                        <div className="px-2.5 py-1 bg-sky-50 border-b border-sky-200 rounded-t-lg">
                          <span className="text-[11px] font-extrabold text-sky-900 uppercase">Special Tests (Optional)</span>
                        </div>
                        <div>{special.map(renderUrineDropdownRow)}</div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg">
                        <div className="px-2.5 py-1 bg-slate-100 border-b border-slate-200 rounded-t-lg">
                          <span className="text-[11px] font-extrabold text-slate-800 uppercase">Remarks &amp; Advice</span>
                        </div>
                        <div>{notes.map(renderUrineDropdownRow)}</div>
                      </div>
                    </div>
                  </div>
                );
              };

              return (
              <div key={t.id} hidden={!!selectedPanel&&selectedPanel!==t.id} data-test-id={t.test_id} data-test-name={t.test_name} className="bg-white rounded-xl border border-slate-200 shadow-2xs">
                <div className="px-3 py-1.5 bg-slate-800 text-white rounded-t-xl flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-sky-400" />
                    <span className="text-xs font-bold">{t.test_name}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-200">{t.department}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-sky-300">{t.sample_type}</span>
                    {t.source_profile_name && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-700 text-white">
                        Profile: {t.source_profile_name}
                      </span>
                    )}
                    {Boolean(t.is_outsourced) && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-600 text-white">
                        Outsourced: {t.outsource_lab_name || 'External'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {canVerify&&!locked&&tests.length>1&&!reg.revision_pending&&<button type="button" disabled={saving} className="bg-teal-700 text-white rounded px-2 py-1 text-xs" onClick={()=>handleSave(false,false,t.id)}>Verify this test</button>}
                    <button
                      type="button"
                      onClick={() => openSettings({
                        testId: t.test_id,
                        testName: t.test_name,
                        parameterId: focusedMetaRef.current?.testId === t.test_id
                          ? focusedMetaRef.current.parameterId
                          : t.results?.[0]?.parameter_id || null
                      })}
                      className="px-2 py-0.5 bg-sky-700 hover:bg-sky-600 text-white rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                      title="Open Parameter Settings (F8)"
                    >
                      <Settings2 className="w-3 h-3" />
                      F8 Param Settings
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                        const updated = await apiFetch(`/registration-tests/${t.id}/sync-params`, { method: 'POST' });
                        setReg(updated);
                        setTests(updated.tests || []);
                        setMessage(`Synced latest parameters for ${t.test_name} from Test Master.`);
                        } catch(err) { setMessage("Error syncing parameters. " + err.message); }
                      }}
                      disabled={locked || saving || ['pending','saving','error'].includes(autoSaveStatus)}
                      className="px-2 py-0.5 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded text-[10px] font-medium flex items-center gap-1 cursor-pointer"
                      title="Refresh parameter list from Test Master (keeps entered values)"
                    >
                      <RefreshCw className="w-3 h-3" />
                      {locked ? "Verified · locked" : "Sync Params"}
                    </button>
                    <button
                      type="button"
                      disabled={locked||!!reg.revision||tests.some(x=>x.verified_at)} onClick={() => onWipeReport?.(reg, t, (updated) => {
                        confirmedExtremeRef.current.clear();
                        setReg(updated);
                        setTests(updated.tests || []);
                        setMessage(`Wiped results for ${t.test_name}.`);
                      })}
                      className="px-2 py-0.5 bg-amber-600 hover:bg-amber-700 text-white rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                      title="Wipe results for this test only"
                    >
                      <Eraser className="w-3 h-3" />
                      Wipe
                    </button>
                    {tests.length > 1 && (
                      <button
                        type="button"
                        disabled={locked||!!reg.revision} onClick={() => onDeleteTestReport?.(reg, t, (updated) => {
                          setReg(updated);
                          setTests(updated.tests || []);
                          setMessage(`Deleted ${t.test_name} report & updated bill.`);
                        })}
                        className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                        title="Delete this test report from patient registration"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete Report
                      </button>
                    )}
                    <span className="text-[11px] font-semibold text-emerald-300">{t.result_status}</span>
                  </div>
                </div>

                {!t.results?.length ? <div className="p-3 bg-amber-50 text-amber-900 text-xs">No parameters on this order. Open F8 to check Test Master, then use Sync Params.</div> :
                 t.results.some(isUnconfiguredDraft) && <div className="px-3 py-2 bg-amber-50 text-amber-900 text-xs">Practice template · Check units, method and reference intervals in F8. A blank flag does not indicate a normal result.</div>}
                {layout && <div data-testid="cbc-coverage" className="px-3 py-2 bg-sky-50 text-xs text-sky-950">
                  <button type="button" className="mr-3 bg-white border rounded px-2 py-1 font-semibold" onClick={()=>setTableOverride(!tableView)}>{tableView?"Show grid":"Show table"}</button><strong>CBC · {layout.total - layout.missing.length} of {layout.total} Test Master parameters on file</strong>
                  {layout.missing.length > 0 && <>
                    <span className="ml-2">{layout.locked ? 'Verified copy · these fields were absent from the original and will not print.' : 'Use Sync Params to add the missing fields. Entered results are kept.'}</span>
                    <div className="grid md:grid-cols-3 gap-2 mt-2">
                      {[...new Set(layout.missing.map(p=>p.section_name))].map(group=>
                        <div key={group} className="bg-white border rounded p-2">
                          <strong className="text-[10px]">{group || 'Other'}</strong>
                          <div>{layout.missing.filter(p=>p.section_name===group).map(p=>p.parameter_name).join(' · ')}</div>
                        </div>)}
                    </div>
                  </>}
                </div>}
                <fieldset disabled={locked} className="min-w-0">
                {isCbcCompact && !tableView ? renderCbcGrid() : isUrineCompact ? renderUrineGrid() : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-600 text-[11px] uppercase border-b border-slate-200">
                      <th className="py-2 px-3 w-1/4">Parameter</th>
                      <th className="py-2 px-3 w-2/5">Result Value</th>
                      <th className="py-2 px-3 w-20">Flag</th>
                      <th className="py-2 px-3">Unit</th>
                      <th className="py-2 px-3">Ref. Interval ({reg.gender})</th>
                      <th className="py-2 px-3">Method</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(t.results || []).map((r, rIdx) => {
                      const prevSec = rIdx > 0 ? t.results[rIdx - 1]?.section_name : '';
                      const showSecHeader = r.section_name && r.section_name !== prevSec;
                      const pNameLower = (r.parameter_name || '').toLowerCase();
                      const isRbcMorph = pNameLower === 'rbc' && r.section_name === 'SMEAR STUDY';
                      const isParasite = pNameLower === 'parasites';
                      const isSmearPlt = pNameLower === 'platelet in smear';
                      const isAdvice = pNameLower === 'advice' && r.input_type !== 'select';
                      const isBloodGroup = pNameLower.includes('blood group') || pNameLower === 'bl.grp' || pNameLower.includes('rh typing');

                      // Parse current RBC morphology selections from result_value
                      const parseMorphMap = () => {
                        const map = {};
                        const cur = (r.result_value || '').trim();
                        if (!cur || SMEAR_STUDY_PRESETS.some(pr => pr === cur.toUpperCase())) return map;
                        cur.split(',').forEach(part => {
                          const p = part.trim();
                          if (!p) return;
                          const m = p.match(/^(.+?)\s*\((MILD|FEW|PRESENT|\+{1,4})\)$/i);
                          if (m) {
                            map[m[1].trim().toUpperCase()] = m[2].toUpperCase();
                          } else {
                            map[p.toUpperCase()] = 'PRESENT';
                          }
                        });
                        return map;
                      };

                      const setMorphGrade = (item, grade) => {
                        const map = parseMorphMap();
                        if (!grade) {
                          delete map[item];
                        } else {
                          map[item] = grade;
                        }
                        const entries = Object.entries(map);
                        if (entries.length === 0) {
                          handleValueChange(tIdx, rIdx, '');
                          return;
                        }
                        const composed = entries
                          .map(([k, g]) => (g === 'PRESENT' ? k : `${k} (${g})`))
                          .join(', ');
                        handleValueChange(tIdx, rIdx, composed);
                      };

                      // Parse current Malaria Parasites dropdown + grade
                      const curMpRaw = (r.result_value || '').trim();
                      const curMpUpper = curMpRaw.toUpperCase();
                      const curMpSpecies =
                        MALARIA_OPTIONS.find(opt => curMpUpper.startsWith(opt)) || '';
                      const curMpGrade =
                        MALARIA_GRADE_OPTIONS.slice(1).reverse().find(g => curMpUpper.endsWith(g)) || '';
                      const isMpNegative = curMpSpecies.includes('NOT DETECTED');

                      const updateMalaria = (species, grade) => {
                        if (!species || species.includes('NOT DETECTED')) {
                          handleValueChange(tIdx, rIdx, species || '');
                          return;
                        }
                        const gStr = grade ? ` ${grade}` : '';
                        handleValueChange(tIdx, rIdx, `${species}${gStr}`);
                      };

                      // Parse current Smear Platelet dropdown + grade
                      const curPltRaw = (r.result_value || '').trim();
                      const pltGradeMatch = curPltRaw.match(/\(\s*(\+{1,4})\s*\)\s*$/);
                      const curPltGrade = pltGradeMatch ? pltGradeMatch[1] : '';
                      const curPltBase =
                        SMEAR_PLT_OPTIONS.find(opt => curPltRaw.toUpperCase() === opt) || SMEAR_PLT_OPTIONS.find(opt => curPltRaw.toUpperCase().startsWith(opt)) || '';

                      const updateSmearPlt = (base, grade) => {
                        if (!base) {
                          handleValueChange(tIdx, rIdx, '');
                          return;
                        }
                        const gStr = grade ? ` (${grade})` : '';
                        handleValueChange(tIdx, rIdx, `${base}${gStr}`);
                      };

                      return (
                        <React.Fragment key={r.id}>
                          {showSecHeader && (
                            <tr className="bg-sky-50/80 border-y border-sky-200">
                              <td colSpan={6} className="py-1.5 px-3 text-[11px] font-extrabold uppercase tracking-wider text-sky-900">
                                {r.section_name}
                              </td>
                            </tr>
                          )}
                          <tr key={r.id} data-param-id={r.parameter_id || ''} className="hover:bg-slate-50/70">
                            <td className="py-1.5 px-3 font-medium text-slate-800 align-top">{r.parameter_name}
                              <Previous config={cc} row={r} test={t} history={history}/>
                              {/^total lipids?$/i.test(r.parameter_name.trim()) && !/direct|measured/i.test(r.method || '') &&
                                <small className="block text-sky-800">Estimate · 2.27 × TC + TG + 62.3 (mg/dL)</small>}
                            </td>
                            <td className="py-1.5 px-3 align-top">
                              {isParasite ? (
                                <div className="flex items-center gap-1.5">
                                  <TypableSearchCombo
                                    value={curMpSpecies}
                                    options={MALARIA_OPTIONS}
                                    tIdx={tIdx}
                                    rIdx={rIdx}
                                    placeholder="Type or pick M.P...."
                                    containerClassName="flex-1 min-w-0"
                                    inputClassName={`border rounded px-2 py-1 text-xs font-bold focus:outline-none focus:border-sky-500 ${
                                      isMpNegative
                                        ? 'border-slate-300 bg-white text-slate-900'
                                        : 'border-rose-400 bg-rose-50 text-rose-900'
                                    }`}
                                    onChange={val => updateMalaria(val, String(val || '').toUpperCase().includes('NOT DETECTED') ? '' : curMpGrade)}
                                    onMoveNext={el => moveLinear(entryContainerRef.current, el, 1)}
                                  />
                                  <select
                                    value={isMpNegative ? '' : curMpGrade}
                                    disabled={isMpNegative}
                                    onChange={e => updateMalaria(curMpSpecies, e.target.value)}
                                    className="w-32 border border-slate-300 rounded px-1.5 py-1 text-xs font-bold bg-white disabled:bg-slate-100 disabled:text-slate-400"
                                    title="Parasite Grade"
                                  >
                                    {MALARIA_GRADE_OPTIONS.map(g => (
                                      <option key={g} value={g}>{g}</option>
                                    ))}
                                  </select>
                                </div>
                              ) : isRbcMorph ? (
                                <div className="space-y-1.5">
                                  <TypableSearchCombo
                                    value={r.result_value}
                                    options={SMEAR_STUDY_PRESETS}
                                    tIdx={tIdx}
                                    rIdx={rIdx}
                                    placeholder="Type or pick smear study..."
                                    inputClassName="border border-slate-300 rounded px-2 py-1 text-xs font-bold bg-white text-slate-900 focus:outline-none focus:border-sky-500"
                                    onChange={val => handleValueChange(tIdx, rIdx, val)}
                                    onMoveNext={el => moveLinear(entryContainerRef.current, el, 1)}
                                  />

                                  {/* Structured R.B.C. Morphology Dropdown Grid */}
                                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                                        R.B.C. Morphology (Select Finding + Grade)
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleValueChange(tIdx, rIdx, 'NORMOCYTIC, NORMOCHROMIC')}
                                        className="px-2 py-0.5 text-[10px] rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold cursor-pointer"
                                      >
                                        Reset Normal
                                      </button>
                                    </div>
                                    <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                                      {(() => {
                                        const mMap = parseMorphMap();
                                        return RBC_MORPHOLOGY_ITEMS.map(item => (
                                          <div key={item} className="flex items-center justify-between gap-1 bg-white border border-slate-200 rounded px-1.5 py-0.5">
                                            <span className="text-[10px] font-medium text-slate-700 truncate" title={item}>{item}</span>
                                            <select
                                              value={mMap[item] || ''}
                                              onChange={e => setMorphGrade(item, e.target.value)}
                                              className={`text-[10px] font-bold border rounded px-1 py-0.5 w-20 shrink-0 ${
                                                mMap[item] ? 'border-sky-500 bg-sky-50 text-sky-900' : 'border-slate-200 bg-slate-50 text-slate-500'
                                              }`}
                                            >
                                              {MORPHOLOGY_GRADE_OPTIONS.map(g => (
                                                <option key={g} value={g}>{g}</option>
                                              ))}
                                            </select>
                                          </div>
                                        ));
                                      })()}
                                    </div>
                                  </div>
                                </div>
                              ) : isSmearPlt ? (
                                <div className="flex items-center gap-1.5">
                                  <TypableSearchCombo
                                    value={curPltBase} suggestion={suggestedPlt}
                                    options={SMEAR_PLT_OPTIONS}
                                    tIdx={tIdx}
                                    rIdx={rIdx}
                                    placeholder="Type or pick..."
                                    containerClassName="flex-1 min-w-0"
                                    inputClassName="border border-slate-300 rounded px-2 py-1 text-xs font-semibold bg-white focus:outline-none focus:border-sky-500"
                                    onChange={val => updateSmearPlt(val, curPltGrade)}
                                    onMoveNext={el => moveLinear(entryContainerRef.current, el, 1)}
                                  />
                                  <select
                                    value={curPltGrade}
                                    disabled={!curPltBase}
                                    onChange={e => updateSmearPlt(curPltBase, e.target.value)}
                                    className="w-20 border border-slate-300 rounded px-1.5 py-1 text-xs font-bold bg-white disabled:bg-slate-100"
                                    title="Grade (+ to ++++)"
                                  >
                                    <option value="">--</option>
                                    <option value="+">+</option>
                                    <option value="++">++</option>
                                    <option value="+++">+++</option>
                                    <option value="++++">++++</option>
                                  </select>
                                </div>
                              ) : isAdvice ? (
                                <TypableSearchCombo
                                  value={r.result_value}
                                  options={ADVICE_CHIPS}
                                  tIdx={tIdx}
                                  rIdx={rIdx}
                                  placeholder="Type or pick advice..."
                                  inputClassName="border border-slate-300 rounded px-2 py-1 text-xs font-bold bg-white focus:outline-none focus:border-sky-500"
                                  onChange={val => handleValueChange(tIdx, rIdx, val)}
                                  onMoveNext={el => moveLinear(entryContainerRef.current, el, 1)}
                                />
                              ) : isBloodGroup ? (() => {
                                const rawBg = (r.result_value || '').toUpperCase();
                                const abo = (rawBg.match(/\b(AB|A|B|O)\b/) || [])[1] || '';
                                const rh = (rawBg.match(/\b(POSITIVE|NEGATIVE)\b/) || [])[1] || '';
                                const isNeg = rh === 'NEGATIVE';
                                const setBg = (nextAbo, nextRh) => handleValueChange(tIdx, rIdx, [nextAbo, nextRh].filter(Boolean).join(' '));
                                return (
                                  <div className="flex items-center gap-2">
                                    <select
                                      value={abo}
                                      onChange={e => setBg(e.target.value, rh)}
                                      className={`w-28 border rounded px-2 py-1 text-xs focus:outline-none focus:border-sky-500 ${
                                        isNeg ? 'font-extrabold border-rose-400 bg-rose-50 text-slate-950' : 'font-semibold border-slate-300 bg-white text-slate-900'
                                      }`}
                                    >
                                      <option value="">-- Type (A/B/O) --</option>
                                      <option value="A">A</option>
                                      <option value="B">B</option>
                                      <option value="O">O</option>
                                      <option value="AB">AB</option>
                                    </select>
                                    <select
                                      value={rh}
                                      onChange={e => setBg(abo, e.target.value)}
                                      className={`w-36 border rounded px-2 py-1 text-xs focus:outline-none focus:border-sky-500 ${
                                        isNeg ? 'font-extrabold border-rose-400 bg-rose-50 text-rose-900' : 'font-semibold border-slate-300 bg-white text-slate-900'
                                      }`}
                                    >
                                      <option value="">-- Rh Factor --</option>
                                      <option value="POSITIVE">POSITIVE</option>
                                      <option value="NEGATIVE">NEGATIVE</option>
                                    </select>
                                  </div>
                                );
                              })() : r.input_type==='select' && r.options ? (
                                <TypableSearchCombo
                                  value={r.result_value || ''}
                                  options={r.options.split(',').map(s => s.trim()).filter(Boolean)}
                                  tIdx={tIdx}
                                  rIdx={rIdx}
                                  placeholder="Type or pick..."
                                  inputClassName={`border rounded px-2 py-1 text-xs font-bold focus:outline-none focus:border-sky-500 ${
                                    r.flag === 'ABNORMAL'
                                      ? 'border-rose-400 bg-rose-50 text-rose-900'
                                      : 'border-slate-300 bg-white text-slate-900'
                                  }`}
                                  onChange={val => handleValueChange(tIdx, rIdx, val)}
                                  onMoveNext={el => moveLinear(entryContainerRef.current, el, 1)}
                                />
                              ) : r.input_type==='text' && /findings|description|microscopy|interpretation|diagnosis|impression|susceptibility report|panel components|clinical history/i.test(pNameLower) ? (
                                <textarea aria-label={r.parameter_name} rows={3} className="w-full border border-slate-300 rounded p-2 text-xs resize-y"
                                  data-t-idx={tIdx} data-r-idx={rIdx} value={r.result_value || ''}
                                  onChange={e=>handleValueChange(tIdx,rIdx,e.target.value)} placeholder="Enter findings"/>
                              ) : (
                                <input
                                  type="text"
                                  data-t-idx={tIdx}
                                  data-r-idx={rIdx}
                                  value={r.result_value}
                                  onChange={e => handleValueChange(tIdx, rIdx, e.target.value)}
                                  aria-label={r.parameter_name}
                                  placeholder={r.section_name === 'ESR' || pNameLower === 'remarks' ? 'Optional...' : 'Enter result...'}
                                  className={`w-full border rounded px-2 py-1 text-xs font-bold focus:outline-none focus:border-sky-500 ${
                                    r.flag === 'HIGH' || r.flag === 'ABNORMAL'
                                      ? 'border-rose-400 bg-rose-50 text-rose-900'
                                      : r.flag === 'LOW'
                                        ? 'border-blue-400 bg-blue-50 text-blue-900'
                                        : 'border-slate-300 bg-white text-slate-900'
                                  }`}
                                />
                              )}
                            </td>
                            <td className="py-1.5 px-3 align-top">
                              {r.flag && !isUnconfiguredDraft(r) && (
                                <span title={r.flag} aria-label={r.flag} className={`px-1.5 py-0.5 rounded border text-[10px] ${flagStyle(r.flag)}`}>
                                  {r.flag === 'HIGH' ? 'H' : r.flag === 'LOW' ? 'L' : r.flag}
                                </span>
                              )}
                            </td>
                            <td className="py-1.5 px-3 text-slate-600 align-top">{r.unit}</td>
                            <td className="py-1.5 px-3 text-slate-600 font-medium align-top">
                              {r.section_name === 'SMEAR STUDY' ? '' : (r.ref_range || '-')}
                            </td>
                            <td className="py-1.5 px-3 text-slate-400 text-[11px] align-top">{r.method || '-'}</td>
                          </tr>
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
                )}
                </fieldset>

                <div className="p-2 bg-slate-50 border-t border-slate-100">
                  <input
                    type="text"
                    disabled={locked}
                      list={'remarks-'+t.id}
                      value={t.interpretation || ''}
                    onChange={e => {
                      const val = e.target.value;
                      saveVersionRef.current += 1;
                      setChangeTick(c => c + 1);
                      setAutoSaveStatus('pending');
                      setTests(prev => prev.map((x, i) => (i === tIdx ? { ...x, interpretation: val } : x)));
                    }}
                    placeholder="Clinical remarks / pathologist interpretation for this test (optional)..."
                    className="w-full border border-slate-200 rounded px-2.5 py-1 text-xs bg-white"
                  />
                  <datalist id={'remarks-'+t.id}>{String(cc.remark_templates||'').split('\n').filter(Boolean).map((s,i)=><option key={i} value={s}/>)}</datalist>
                </div>
              </div>
              );
            })}
          </>
        )}
      </div>
      {/* F8 Parameter Settings Modal */}
      {/* SMEAR STUDY Popup Modal (Esc returns directly to report typing) */}
      {smearModal && (() => {
        const tObj = tests[smearModal.tIdx];
        const indexed = (tObj?.results || []).map((r, rIdx) => ({ r, rIdx }));
        const rbcM = indexed.find(x => x.r.section_name === 'SMEAR STUDY' && x.r.parameter_name.toLowerCase() === 'rbc');
        const pltM = indexed.find(x => x.r.section_name === 'SMEAR STUDY' && x.r.parameter_name.toLowerCase().includes('platelet'));
        const parM = indexed.find(x => x.r.section_name === 'SMEAR STUDY' && x.r.parameter_name.toLowerCase().includes('parasite'));
        const closeSmear = () => {
          const ret = smearModal.returnEl;
          skipNextSmearFocusRef.current = true;
          setSmearModal(null);
          requestAnimationFrame(() => {
            if (ret && typeof ret.focus === 'function') ret.focus();
          });
        };
        return (
          <div
            data-modal="true"
            data-submodal="true"
            onKeyDown={e => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                closeSmear();
              }
            }}
            className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4"
          >
            <div className="bg-white rounded-xl shadow-2xl border-2 border-sky-500 w-full max-w-lg overflow-hidden">
              <div className="px-4 py-2.5 bg-sky-800 text-white font-bold text-sm flex items-center justify-between">
                <span>SMEAR STUDY (R.B.C. / Platelet / Thick &amp; Thin Smear)</span>
                <button
                  type="button"
                  onClick={closeSmear}
                  className="px-2 py-0.5 bg-sky-700 hover:bg-sky-600 rounded text-xs cursor-pointer"
                >
                  Esc — Back to Report
                </button>
              </div>
              <div className="p-4 space-y-3 text-xs">
                {rbcM && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">R.B.C. Morphology</label>
                    <input
                      type="text"
                      autoFocus
                      value={rbcM.r.result_value || ''}
                      onChange={e => handleValueChange(smearModal.tIdx, rbcM.rIdx, e.target.value)}
                      list="smear-rbc-presets-list"
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-bold bg-white focus:outline-none focus:border-sky-500"
                    />
                    <datalist id="smear-rbc-presets-list">
                      {SMEAR_STUDY_PRESETS.map(p => <option key={p} value={p} />)}
                    </datalist>
                  </div>
                )}
                {pltM && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Platelet In Smear</label>
                    <input
                      type="text"
                      value={pltM.r.result_value || ''}
                      onChange={e => handleValueChange(smearModal.tIdx, pltM.rIdx, e.target.value)}
                      list="smear-plt-presets-list"
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-bold bg-white focus:outline-none focus:border-sky-500"
                    />
                    <datalist id="smear-plt-presets-list">
                      {SMEAR_PLT_OPTIONS.map(p => <option key={p} value={p} />)}
                    </datalist>
                  </div>
                )}
                {parM && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Thick / Thin Smear (Parasites)</label>
                    <input
                      type="text"
                      value={parM.r.result_value || ''}
                      onChange={e => handleValueChange(smearModal.tIdx, parM.rIdx, e.target.value)}
                      list="smear-mp-presets-list"
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-bold bg-white focus:outline-none focus:border-sky-500"
                    />
                    <datalist id="smear-mp-presets-list">
                      {MALARIA_OPTIONS.map(p => <option key={p} value={p} />)}
                    </datalist>
                  </div>
                )}
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={closeSmear}
                    className="px-4 py-1.5 bg-sky-700 hover:bg-sky-800 text-white rounded-lg font-bold cursor-pointer"
                  >
                    Done (Esc)
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {paramSettingsModal && (
        <ParameterSettingsModal
          testId={paramSettingsModal.testId}
          testName={paramSettingsModal.testName}
          initialParameterId={paramSettingsModal.parameterId}
          registrationId={reg?.id || null}
          onSaved={async () => {
            if (reg?.id) {
              const refreshed = await apiFetch(`/registrations/${reg.id}`);
              setReg(refreshed);
              setTests(refreshed.tests || []);
              onSaved?.(refreshed);
            }
          }}
          onClose={() => setParamSettingsModal(null)}
        />
      )}

      {/* Out-of-Range (HIGH/LOW) & Extreme Value Verification Modal */}
      {extremeAlert && (
        <div
          data-modal="true"
          data-submodal="true"
          onKeyDown={e => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              reenterBtnRef.current?.click();
            }
          }}
          className="fixed inset-0 bg-slate-900/65 z-50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-xl shadow-2xl border-2 border-rose-400 w-full max-w-md overflow-hidden">
            <div className="px-4 py-2.5 bg-rose-700 text-white font-bold text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              Out-of-Range Check — {extremeAlert.row.parameter_name}
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 space-y-1">
                <div className="text-rose-900 font-extrabold text-sm">
                  {extremeAlert.reason}: {extremeAlert.value} {extremeAlert.row.unit}
                </div>
                <div className="text-slate-600">
                  Reference Interval: <strong>{extremeAlert.row.ref_range || '-'}</strong>
                </div>
              </div>
              <p className="text-slate-700 font-medium">
                Entered value is <strong>{extremeAlert.reason.includes('LOW') ? 'below normal' : 'above normal'}</strong>. Re-enter value to correct, or confirm to keep &amp; move next.
              </p>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  ref={reenterBtnRef}
                  type="button"
                  data-testid="value-reenter-btn"
                  onClick={() => {
                    const targetEl = extremeAlert.inputEl;
                    setExtremeAlert(null);
                    setTimeout(() => {
                      if (targetEl) {
                        targetEl.focus();
                        targetEl.select?.();
                      }
                    }, 20);
                  }}
                  className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold cursor-pointer focus:ring-2 focus:ring-rose-400"
                >
                  Re-enter Value
                </button>
                <button
                  type="button"
                  data-testid="value-keep-next-btn"
                  onClick={() => {
                    confirmedExtremeRef.current.add(`${extremeAlert.row.id}:${extremeAlert.value}`);
                    dirtyFieldsRef.current.delete(`${extremeAlert.tIdx}:${extremeAlert.rIdx}`);
                    const cont = extremeAlert.onContinue;
                    setExtremeAlert(null);
                    if (cont) {
                      setTimeout(() => cont(), 20);
                    }
                  }}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold cursor-pointer"
                >
                  Keep &amp; Move Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Differential WBC Total = 100% Validation Modal */}
      {diffAlert && (() => {
        const tObj = tests[diffAlert.tIdx];
        const ds = getDiffSummary(tObj);
        const remaining = Number((100 - ds.total).toFixed(2));
        return (
          <div
            data-modal="true"
            data-submodal="true"
            onKeyDown={e => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setDiffAlert(null);
              }
            }}
            className="fixed inset-0 bg-slate-900/65 z-50 flex items-center justify-center p-4"
          >
            <div className="bg-white rounded-xl shadow-2xl border-2 border-amber-400 w-full max-w-md overflow-hidden">
              <div className="px-4 py-2.5 bg-amber-600 text-white font-bold text-sm flex items-center justify-between">
                <span>Differential WBC Total Must Be 100%</span>
                <span className={`px-2 py-0.5 rounded text-xs font-extrabold ${ds.total === 100 ? 'bg-emerald-700' : 'bg-rose-800'}`}>
                  Current: {ds.total}%
                </span>
              </div>
              <div className="p-4 space-y-3 text-xs">
                <p className="text-slate-700">
                  Differential counts (Band Cells, Neutrophils, Lymphocytes, Eosinophils, Monocytes, Basophils) must total exactly <strong>100%</strong>.{' '}
                  {ds.total !== 100 && (
                    <span className="text-rose-700 font-bold">
                      ({remaining > 0 ? `Short by ${remaining}%` : `Exceeds by ${Math.abs(remaining)}%`})
                    </span>
                  )}
                </p>

                <div className="space-y-1.5 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  {ds.items.map(({ r, rIdx }) => (
                    <div key={r.id} className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">{r.parameter_name}</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={r.result_value}
                          onChange={e => handleValueChange(diffAlert.tIdx, rIdx, e.target.value)}
                          className="w-20 border border-slate-300 rounded px-2 py-1 text-right font-bold bg-white"
                        />
                        <span className="text-slate-500 w-4">%</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDiffAlert(null)}
                    className="px-3 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-700 cursor-pointer"
                  >
                    Back to Report
                  </button>
                  <button
                    type="button"
                    disabled={ds.total !== 100}
                    onClick={() => {
                      const ver = diffAlert.verifyAfter;
                      setDiffAlert(null);
                      if (ver !== null) {
                        handleSave(ver,true,diffAlert.onlyId);
                      }
                    }}
                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {diffAlert.verifyAfter !== null ? 'Confirm 100% & Save' : 'Confirm 100%'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
