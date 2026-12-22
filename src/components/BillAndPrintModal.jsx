import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X, Download, Receipt, FileText, Printer, Barcode, Upload, ArrowUp, ArrowDown, ArrowUpDown, RotateCcw, PanelLeftClose, PanelLeftOpen, MessageCircle } from 'lucide-react';
import { apiFetch } from '../utils/api.js';
import { generateBillPdf, generateLabReportPdf, generateBarcodePdf, BARCODE_SHEET_PRESETS, prepareRegHistogramsForPdf } from '../utils/pdfGenerator.js';
import { convertLetterheadFileToJpg, renderPdfBytesToPageImages } from '../utils/pdfToImages.js';

const BARCODE_PREFS_KEY = 'lims_barcode_sheet_prefs_v2';
function loadSavedBarcodePrefs() {
  try {
    const raw = localStorage.getItem(BARCODE_PREFS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default function BillAndPrintModal({ regId, initialMode = 'bill-letterhead', settings, refreshSignal = 0, onSettingsUpdated, onOpenWhatsApp, onClose }) {
  const family=m=>m==='barcode'?'Barcode':m.startsWith('bill')?'Bill':'Report';
  const documentKind=family(initialMode);
  const normalizedInitial = initialMode==='partial'?'plain':initialMode === 'bill' ? 'bill-letterhead' : initialMode;
  const [reg, setReg] = useState(null);
  const [mode, setMode] = useState(normalizedInitial); // 'bill-plain' | 'bill-letterhead' | 'plain' | 'letterhead' | 'barcode'
  const [blobUrl, setBlobUrl] = useState(null);
  const [pageImages, setPageImages] = useState([]);
  const [rendering, setRendering] = useState(false);
  const [uploadingLH, setUploadingLH] = useState(false);
  const [zoomPct, setZoomPct] = useState(85);
  const [reportLayoutMode, setReportLayoutMode] = useState('merge'); // 'merge' | 'grouped'
  const [displayOrderIds, setDisplayOrderIds] = useState([]);
  const [indexMap, setIndexMap] = useState({});
  const [selectedMap, setSelectedMap] = useState({});
  const [pageBreakIds, setPageBreakIds] = useState([]);
  const [showSelectionPanel, setShowSelectionPanel] = useState(true);
  const [barcodeCount, setBarcodeCount] = useState(() => {
    const saved = loadSavedBarcodePrefs();
    return Number(saved.defaultCount || 2);
  });
  const [barcodeStartSlot, setBarcodeStartSlot] = useState(() => Number(loadSavedBarcodePrefs().nextStartSlot || 1));
  const [barcodePresetId, setBarcodePresetId] = useState(() => loadSavedBarcodePrefs().presetId || '24');
  const [barcodeShowBorders, setBarcodeShowBorders] = useState(() => Boolean(loadSavedBarcodePrefs().showBorders));
  const [showSlotMap, setShowSlotMap] = useState(false);
  const [sheetAdvanceNote, setSheetAdvanceNote] = useState(null);
  const pendingNextSlotRef = useRef(null);
  const [barcodeCustomLayout, setBarcodeCustomLayout] = useState(() => ({
    cols: 3,
    rows: 8,
    labelW: 64.0,
    labelH: 34.0,
    topMargin: 12.5,
    leftMargin: 7.0,
    colGap: 2.0,
    rowGap: 0,
    ...(loadSavedBarcodePrefs().customLayout || {})
  }));
  const iframeRef = useRef(null);
  const [printUrl,setPrintUrl] = useState(null);
  const [printLoading,setPrintLoading] = useState(false);
  useEffect(()=>{
    if(!printLoading) return;
    const timer=setTimeout(()=>{
      setPrintLoading(false);
      setPrintUrl(null);
      alert('Print preview timed out. Download the PDF and print it from your PDF viewer.');
    },15000);
    return ()=>clearTimeout(timer);
  },[printLoading]);
  const fileInputRef = useRef(null);
  const indexInputRefs = useRef([]);

  useEffect(() => {
    apiFetch(`/registrations/${regId}`).then(data => {
      if(initialMode==='partial'){
        const verified=data.tests.filter(t=>t.result_status==='VERIFIED'&&t.verified_at);
        if(!verified.length||data.revision_pending){alert('No verified orders available.');onClose();return}
        data={...data,tests:verified,partial_release:true,report_status:'PARTIAL'};
      }
      setReg(data);
      const tests = data?.tests || [];
      setDisplayOrderIds(tests.map(t => t.id));
      const idxInit = {};
      const selInit = {};
      tests.forEach((t, i) => {
        idxInit[t.id] = String(i + 1);
        selInit[t.id] = true;
      });
      setIndexMap(idxInit);
      setSelectedMap(selInit);
      setPageBreakIds([]);
    });
  }, [regId, refreshSignal,initialMode]);

  const tableRows = useMemo(() => {
    const raw = reg?.tests || [];
    if (!displayOrderIds.length) return raw;
    const byId = new Map(raw.map(t => [t.id, t]));
    const list = [];
    for (const id of displayOrderIds) {
      if (byId.has(id)) {
        list.push(byId.get(id));
        byId.delete(id);
      }
    }
    for (const leftover of byId.values()) list.push(leftover);
    return list;
  }, [reg, displayOrderIds]);

  // Sort tests by the user's editable Index numbers for live PDF generation
  const { pdfOrderedTestIds, pdfSelectedTestIds } = useMemo(() => {
    const withPos = tableRows.map((t, pos) => {
      const parsed = parseFloat(String(indexMap[t.id] ?? '').trim());
      return {
        id: t.id,
        pos,
        sortVal: Number.isFinite(parsed) ? parsed : pos + 1
      };
    });
    withPos.sort((a, b) => (a.sortVal !== b.sortVal ? a.sortVal - b.sortVal : a.pos - b.pos));
    const orderedIds = withPos.map(x => x.id);
    const selectedIds = orderedIds.filter(id => selectedMap[id] !== false);
    return { pdfOrderedTestIds: orderedIds, pdfSelectedTestIds: selectedIds };
  }, [tableRows, indexMap, selectedMap]);

  const moveRowOrder = (rowIdx, dir) => {
    const ids = tableRows.map(t => t.id);
    const target = rowIdx + dir;
    if (target < 0 || target >= ids.length) return;
    const a = ids[rowIdx];
    const b = ids[target];
    [ids[rowIdx], ids[target]] = [b, a];
    setDisplayOrderIds(ids);
    setIndexMap(prev => {
      const next = { ...prev };
      const tmp = next[a] ?? String(rowIdx + 1);
      next[a] = next[b] ?? String(target + 1);
      next[b] = tmp;
      return next;
    });
  };

  const sortTableByIndex = () => {
    setDisplayOrderIds(pdfOrderedTestIds);
  };

  const resetSelectionAndOrder = () => {
    const raw = reg?.tests || [];
    setDisplayOrderIds(raw.map(t => t.id));
    const idxInit = {};
    const selInit = {};
    raw.forEach((t, i) => {
      idxInit[t.id] = String(i + 1);
      selInit[t.id] = true;
    });
    setIndexMap(idxInit);
    setSelectedMap(selInit);
    setPageBreakIds([]);
  };

  const togglePageBreak = (testId) => {
    setPageBreakIds(prev =>
      prev.includes(testId) ? prev.filter(id => id !== testId) : [...prev, testId]
    );
  };

  const handleIndexKeyDown = (e, rowIdx) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      if (e.key === 'Enter') sortTableByIndex();
      const nextEl = indexInputRefs.current[rowIdx + 1];
      if (nextEl) {
        nextEl.focus();
        nextEl.select();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevEl = indexInputRefs.current[rowIdx - 1];
      if (prevEl) {
        prevEl.focus();
        prevEl.select();
      }
    }
  };

  const pdfOptions = useMemo(() => ({
    layoutMode: reportLayoutMode,
    orderedTestIds: pdfOrderedTestIds,
    selectedTestIds: pdfSelectedTestIds,
    pageBreakBeforeIds: pageBreakIds
  }), [reportLayoutMode, pdfOrderedTestIds, pdfSelectedTestIds, pageBreakIds]);

  const activeSheetGrid = useMemo(() => {
    if (barcodePresetId === 'custom') {
      return {
        cols: Math.max(1, Math.min(8, Number(barcodeCustomLayout.cols || 3))),
        rows: Math.max(1, Math.min(20, Number(barcodeCustomLayout.rows || 8)))
      };
    }
    const p = BARCODE_SHEET_PRESETS[barcodePresetId] || BARCODE_SHEET_PRESETS['24'];
    return { cols: p.cols, rows: p.rows };
  }, [barcodePresetId, barcodeCustomLayout]);

  const sheetPerPage = activeSheetGrid.cols * activeSheetGrid.rows;

  const [picked, setPicked] = useState([]);
  const [sheets, setSheets] = useState(() => {
    try { return JSON.parse(localStorage.getItem('lims_used_labels_v1')) || {}; }
    catch { return {}; }
  });
  const sheetId = barcodePresetId + ':' + activeSheetGrid.cols + 'x' + activeSheetGrid.rows;
  const used = sheets[sheetId] || [];
  const updateSheet = slots => {
    const next = { ...sheets, [sheetId]: slots };
    setSheets(next);
    try { localStorage.setItem('lims_used_labels_v1', JSON.stringify(next)); }
    catch { window.alert('Sheet saved in memory only. Check positions next time.'); }
  };
  const [manual, setManual] = useState(false);
  const resetSelection = () => { setPicked([]); setManual(false); setSheetAdvanceNote(null); };
  useEffect(resetSelection, [sheetId]);
  const nonePicked = mode === 'barcode' && manual && !picked.length;

  const saveBarcodePrefs = (nextSlotOverride = null) => {
    try {
      const slotToSave = nextSlotOverride ?? pendingNextSlotRef.current ?? barcodeStartSlot;
      localStorage.setItem(BARCODE_PREFS_KEY, JSON.stringify({
        presetId: barcodePresetId,
        showBorders: barcodeShowBorders,
        defaultCount: barcodeCount,
        nextStartSlot: slotToSave,
        customLayout: barcodeCustomLayout
      }));
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    saveBarcodePrefs();
  }, [barcodePresetId, barcodeShowBorders, barcodeCount, barcodeStartSlot, barcodeCustomLayout]);

  const recordBarcodePrinted = () => {
    if (manual) {
      updateSheet([...new Set([...used, ...picked])]);
      setPicked([]);
      return;
    }
    const start = Math.max(1, Number(barcodeStartSlot || 1));
    const count = Math.max(1, Number(barcodeCount || 1));
    const nextSlot = ((start - 1 + count) % sheetPerPage) + 1;
    const lastPrinted = ((start - 1 + count - 1) % sheetPerPage) + 1;
    const end = start + count - 1;
    updateSheet(end > sheetPerPage
      ? Array.from({ length: lastPrinted }, (_, i) => i + 1)
      : [...new Set([...used, ...Array.from({ length: count }, (_, i) => start + i)])]);
    pendingNextSlotRef.current = nextSlot;
    saveBarcodePrefs(nextSlot);
    setSheetAdvanceNote({
      usedRange: count === 1 ? `#${start}` : `#${start}–#${lastPrinted}`,
      nextSlot
    });
  };

  const barcodeOptions = useMemo(() => ({
    slots: manual ? picked : undefined,
    count: Math.max(1, Number(barcodeCount || 1)),
    startSlot: Math.max(1, Number(barcodeStartSlot || 1)),
    presetId: barcodePresetId,
    showBorders: barcodeShowBorders,
    customLayout: barcodeCustomLayout
  }), [manual, picked, barcodeCount, barcodeStartSlot, barcodePresetId, barcodeShowBorders, barcodeCustomLayout]);

  useEffect(() => {
    if (!reg || !settings) return;
    let cancelled = false;
    let createdBlobUrl = null;
    const isReportMode = mode === 'plain' || mode === 'letterhead';

    // When all reports are unchecked, clear preview immediately without generating a PDF
    if (nonePicked || (isReportMode && pdfOptions.selectedTestIds && pdfOptions.selectedTestIds.length === 0)) {
      setBlobUrl(null);
      setPageImages([]);
      setRendering(false);
      return () => {};
    }

    setPrintUrl(null);
    setPrintLoading(false);
    setRendering(true);

    async function renderPreview() {
      let ab = null;
      if (mode === 'bill-plain') {
        ab = await generateBillPdf(reg, settings, 'plain', 'arraybuffer');
      } else if (mode === 'bill-letterhead' || mode === 'bill') {
        ab = await generateBillPdf(reg, settings, 'letterhead', 'arraybuffer');
      } else if (mode === 'plain') {
        await prepareRegHistogramsForPdf(reg);
        if (cancelled) return;
        ab = generateLabReportPdf(reg, settings, 'plain', 'arraybuffer', pdfOptions);
      } else if (mode === 'letterhead') {
        await prepareRegHistogramsForPdf(reg);
        if (cancelled) return;
        ab = generateLabReportPdf(reg, settings, 'letterhead', 'arraybuffer', pdfOptions);
      } else if (mode === 'barcode') {
        ab = generateBarcodePdf(reg, settings, 'arraybuffer', barcodeOptions);
      }

      if (cancelled) return;
      if (ab) {
        createdBlobUrl = URL.createObjectURL(new Blob([ab], { type: 'application/pdf' }));
        setBlobUrl(createdBlobUrl);
        try {
          const imgs = await renderPdfBytesToPageImages(ab, 1.75);
          if (!cancelled) setPageImages(imgs);
        } catch {
          if (!cancelled) setPageImages([]);
        }
      } else {
        setBlobUrl(null);
        setPageImages([]);
      }
      if (!cancelled) setRendering(false);
    }

    // Debounce report preview regeneration so rapid checkbox/order clicks stay instant
    const timer = setTimeout(renderPreview, isReportMode ? 320 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (createdBlobUrl) {
        try { URL.revokeObjectURL(createdBlobUrl); } catch {}
      }
    };
  }, [reg, settings, mode, pdfOptions, barcodeOptions]);

  const [secret,setSecret]=useState(''),[protecting,waitProtect]=useState(false);
  async function protectedDownload(){
    waitProtect(true);
    try{
      const blob=await (await fetch(blobUrl)).blob();
      const pdf=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob)});
      const res=await fetch('/api/local/protect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:secret,pdf})});
      if(!res.ok)throw Error((await res.json()).error);
      const link=document.createElement('a');link.href=URL.createObjectURL(await res.blob());link.download=documentKind+'_'+reg.lab_no+'_protected.pdf';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);setSecret('');
    }catch(e){alert(e.message)}finally{waitProtect(false)}
  }
  const handleDownload = async () => {
    if (!reg || !settings) return;
    if (mode === 'bill-plain') await generateBillPdf(reg, settings, 'plain', 'download');
    else if (mode === 'bill-letterhead' || mode === 'bill') await generateBillPdf(reg, settings, 'letterhead', 'download');
    else if (mode === 'plain') {
      await prepareRegHistogramsForPdf(reg);
      generateLabReportPdf(reg, settings, 'plain', 'download', pdfOptions);
    } else if (mode === 'letterhead') {
      await prepareRegHistogramsForPdf(reg);
      generateLabReportPdf(reg, settings, 'letterhead', 'download', pdfOptions);
    }
    else if (mode === 'barcode') {
      generateBarcodePdf(reg, settings, 'download', barcodeOptions);
    }
  };

  const handlePrint = () => {
    if (nonePicked || rendering || !blobUrl || printLoading) return;
    if (printUrl===blobUrl && iframeRef.current) return printLoaded();
    setPrintLoading(true);
    setPrintUrl(blobUrl);
  };
  const printLoaded = () => {
    if (!iframeRef.current || !blobUrl || blobUrl!==printUrl || rendering || nonePicked) return;
    setPrintLoading(false);
    try { iframeRef.current.contentWindow.print(); }
    catch {
      setPrintUrl(null);
      alert('Printing is unavailable here. Download the PDF and print it from your PDF viewer.');
      return;
    }
    if (mode === 'barcode' && window.confirm('Did all stickers print correctly? Cancel keeps this sheet unchanged.')) {
      recordBarcodePrinted();
    }
  };

  const handleQuickUploadLetterhead = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !settings) return;
    setUploadingLH(true);
    try {
      const converted = await convertLetterheadFileToJpg(file);
      const updated = await apiFetch('/settings', {
        method: 'PUT',
        body: {
          ...settings,
          custom_letterhead_data: converted.page1,
          custom_letterhead_page2_data: converted.page2 || ''
        }
      });
      if (onSettingsUpdated) onSettingsUpdated(updated);
    } catch (err) {
      alert(`Failed to upload letterhead: ${err.message}`);
    } finally {
      setUploadingLH(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={documentKind+" preview"} data-modal="true" className="fixed inset-0 bg-slate-900/75 z-50 flex items-center justify-center p-2 sm:p-3">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-6xl h-[93vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-sm font-bold">
            {documentKind} preview {reg ? `— ${reg.lab_no} (${reg.patient_name})` : ''}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'bill-plain', label: 'Bill (Plain)', icon: FileText },
              { id: 'bill-letterhead', label: 'Bill (Letterhead)', icon: Receipt },
              { id: 'plain', label: 'Report (Plain)', icon: FileText },
              { id: 'letterhead', label: 'Report (Letterhead)', icon: Printer },
              { id: 'barcode', label: 'Barcode Stickers', icon: Barcode }
            ].filter(tab=>family(tab.id)===documentKind).map(tab => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setMode(tab.id)}
                  className={`px-2.5 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                    mode === tab.id ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={zoomPct}
              onChange={e => setZoomPct(Number(e.target.value))}
              className="bg-slate-800 text-slate-200 border border-slate-700 rounded px-2 py-1 text-xs cursor-pointer"
              title="Preview Zoom"
            >
              <option value={65}>65%</option>
              <option value={85}>85%</option>
              <option value={100}>100%</option>
            </select>
            <button
              disabled={nonePicked || rendering || !blobUrl || printLoading} onClick={handlePrint}
              className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              {printLoading ? "Preparing…" : "Print"}
            </button>
            {settings?.local_lab&&mode!=='barcode'&&<><input aria-label="PDF password" autoComplete="new-password" type="password" className="bg-white rounded text-slate-800 px-2 py-1 w-40" placeholder="PDF password · 12+" value={secret} onChange={e=>setSecret(e.target.value)}/><button disabled={secret.length<12||!blobUrl||nonePicked||rendering||protecting} onClick={protectedDownload} className="rounded bg-teal-700 text-white text-xs p-2 disabled:opacity-50">{protecting?'Encrypting…':'Protected PDF'}</button></>}
            <button
              disabled={nonePicked||!!secret} onClick={handleDownload}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
            {!reg?.partial_release&&onOpenWhatsApp && mode!=='barcode' && (
              <button
                type="button"
                onClick={() => onOpenWhatsApp(regId, {
                  attachType: mode === 'barcode' ? 'letterhead' : mode,
                  pdfOptions: (mode === 'plain' || mode === 'letterhead') ? pdfOptions : null
                })}
                className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                title="Send directly to Patient or Doctor on WhatsApp"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </button>
            )}
            <button aria-label="Close preview" onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Info Banner */}
        {(mode === 'plain' || mode === 'bill-plain') && (
          <div className="px-4 py-1.5 bg-slate-100 border-b border-slate-200 text-xs text-slate-700 shrink-0">
            {mode === 'bill-plain' ? (
              <>
                <strong>Plain Bill Receipt Mode (Half-A4):</strong> Includes Lab Name, Address, Phone &amp; Email in clean plain text (no logo graphic).
              </>
            ) : (
              <>
                <strong>Plain Report PDF Mode:</strong> Clean neutral report with light-gray separator lines; top header aligned at{' '}
                <strong>{settings?.plain_top_margin_mm ?? 10}mm</strong> (left of logo) &amp; bottom margin <strong>{settings?.plain_bottom_margin_mm ?? 46}mm</strong>.
              </>
            )}
          </div>
        )}
        {mode === 'letterhead' && (
          <div className="px-4 py-1.5 bg-slate-100 border-b border-slate-200 text-xs text-slate-800 shrink-0 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Letterhead PDF Mode:</strong>{' '}
              {settings?.custom_letterhead_data
                ? 'Using your exact uploaded PDF/JPG letterhead background.'
                : 'Using Lifelong layout. Upload your exact PDF or JPG letterhead anytime:'}
            </span>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf,image/png,image/jpeg"
                onChange={handleQuickUploadLetterhead}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingLH}
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                {uploadingLH ? 'Converting PDF...' : 'Upload Letterhead (PDF / JPG)'}
              </button>
            </div>
          </div>
        )}

        {mode === 'barcode' && (
          <div className="px-4 py-2 bg-slate-100 border-b border-slate-200 text-xs text-slate-800 shrink-0 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <label className="font-bold text-slate-700">How Many Barcodes:</label>
                  <button
                    type="button"
                    onClick={() => setBarcodeCount(c => Math.max(1, Number(c || 1) - 1))}
                    className="w-6 h-6 rounded border border-slate-300 bg-white hover:bg-slate-200 font-bold cursor-pointer"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    data-testid="barcode-count-input"
                    value={barcodeCount}
                    onChange={e => setBarcodeCount(Math.max(1, Math.min(100, Number(e.target.value || 1))))}
                    className="w-14 text-center border border-slate-300 rounded px-1.5 py-1 bg-white font-mono font-bold text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setBarcodeCount(c => Math.min(100, Number(c || 1) + 1))}
                    className="w-6 h-6 rounded border border-slate-300 bg-white hover:bg-slate-200 font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <label className="font-bold text-slate-700">Start At Sticker #:</label>
                  <input
                    type="number"
                    min="1"
                    max={sheetPerPage}
                    data-testid="barcode-start-input"
                    value={barcodeStartSlot}
                    onChange={e => {
                      pendingNextSlotRef.current = null;
                      setSheetAdvanceNote(null);
                      setBarcodeStartSlot(Math.max(1, Math.min(sheetPerPage, Number(e.target.value || 1))));
                    }}
                    title="Start at label position # on A4 sheet (auto-advances after printing peeled stickers)"
                    className="w-14 text-center border border-slate-300 rounded px-1.5 py-1 bg-white font-mono font-bold text-xs"
                  />
                  <button
                    type="button"
                    data-testid="barcode-reset-slot-btn"
                    onClick={() => {
                      pendingNextSlotRef.current = null;
                      setSheetAdvanceNote(null);
                      resetSelection(); updateSheet([]); setBarcodeStartSlot(1);
                    }}
                    title="Reset back to Sticker #1 (when loading a fresh A4 sheet)"
                    className="px-2 py-1 bg-white hover:bg-sky-50 text-sky-800 border border-sky-300 rounded text-[11px] font-bold cursor-pointer"
                  >
                    New Sheet (#1)
                  </button>
                  <button
                    type="button"
                    data-testid="barcode-pick-slot-btn"
                    onClick={() => setShowSlotMap(v => !v)}
                    className="px-2 py-1 bg-white hover:bg-slate-200 text-slate-700 border border-slate-300 rounded text-[11px] font-semibold cursor-pointer"
                  >
                    {showSlotMap ? 'Hide Grid' : manual ? 'Selected: ' + picked.length : `Sheet Map (${barcodeStartSlot}/${sheetPerPage})`}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <label className="font-bold text-slate-700">Saco A4 Sheet:</label>
                  <select
                    data-testid="barcode-preset-select"
                    value={barcodePresetId}
                    onChange={e => setBarcodePresetId(e.target.value)}
                    className="border border-slate-300 rounded px-2 py-1 bg-white text-xs font-semibold"
                  >
                    {Object.values(BARCODE_SHEET_PRESETS).map(p => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                    <option value="custom">Custom Saco Size (mm)...</option>
                  </select>
                </div>
              </div>

              <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="barcode-show-borders-check"
                  checked={barcodeShowBorders}
                  onChange={e => setBarcodeShowBorders(e.target.checked)}
                  className="accent-sky-600 cursor-pointer"
                />
                Show Sheet Grid Outline
              </label>
            </div>

            {sheetAdvanceNote && (
              <div data-testid="barcode-advance-note" className="px-2.5 py-1.5 rounded bg-emerald-50 border border-emerald-300 text-emerald-900 text-[11px] font-semibold flex flex-wrap items-center justify-between gap-2">
                <span>
                  Used stickers <strong>{sheetAdvanceNote.usedRange}</strong> — next time Barcode opens, it will auto-start at{' '}
                  <strong>Sticker #{sheetAdvanceNote.nextSlot}</strong>.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    pendingNextSlotRef.current = null;
                    setBarcodeStartSlot(sheetAdvanceNote.nextSlot);
                    setSheetAdvanceNote(null);
                  }}
                  className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-bold cursor-pointer"
                >
                  Move Preview to #{sheetAdvanceNote.nextSlot} Now
                </button>
              </div>
            )}

            {showSlotMap && (
              <div data-testid="barcode-slot-map" className="p-2.5 bg-white border border-slate-300 rounded-lg space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-700"><button type="button" className="border rounded p-1 mr-2" onClick={() => {
                    if (manual) resetSelection();
                    else { setManual(true); setSheetAdvanceNote(null); }
                  }}>{manual ? 'Return to consecutive labels' : 'Pick individual labels'}</button>
                  {manual ? picked.length + ' selected · overrides count and start' : 'Click a starting position'}</span>
                  <span className="text-slate-500">Gray = Used • Blue = Selected</span>
                </div>
                <div
                  className="grid gap-1"
                  style={{ gridTemplateColumns: `repeat(${activeSheetGrid.cols}, minmax(0, 1fr))` }}
                >
                  {Array.from({ length: sheetPerPage }, (_, idx) => {
                    const slotNum = idx + 1;
                    const isPeeled = used.includes(slotNum);
                    const isPrintingHere = manual ? picked.includes(slotNum) : slotNum >= barcodeStartSlot && slotNum < barcodeStartSlot + Number(barcodeCount || 1);
                    return (
                      <button
                        key={slotNum}
                        type="button"
                        data-testid={`barcode-slot-${slotNum}`}
                        onClick={() => {
                          pendingNextSlotRef.current = null;
                          setSheetAdvanceNote(null);
                          if (manual) {
                            if (isPeeled && !picked.includes(slotNum) && !window.confirm('Reuse a marked sticker?')) return;
                            setPicked(prev => prev.includes(slotNum) ? prev.filter(n => n !== slotNum) : [...prev, slotNum]);
                          } else setBarcodeStartSlot(slotNum);
                        }}
                        className={`py-1 rounded text-[10px] font-mono font-bold border cursor-pointer transition ${
                          isPrintingHere
                            ? 'bg-sky-600 text-white border-sky-700'
                            : isPeeled
                              ? 'bg-slate-200 text-slate-400 border-slate-300 line-through'
                              : 'bg-slate-50 hover:bg-sky-50 text-slate-700 border-slate-300'
                        }`}
                      >
                        #{slotNum}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {barcodePresetId === 'custom' && (
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 pt-1 border-t border-slate-200 text-[11px]">
                {[
                  { k: 'cols', label: 'Cols' },
                  { k: 'rows', label: 'Rows' },
                  { k: 'labelW', label: 'W (mm)' },
                  { k: 'labelH', label: 'H (mm)' },
                  { k: 'topMargin', label: 'Top (mm)' },
                  { k: 'leftMargin', label: 'Left (mm)' },
                  { k: 'colGap', label: 'GapX (mm)' },
                  { k: 'rowGap', label: 'GapY (mm)' }
                ].map(f => (
                  <div key={f.k}>
                    <label className="block text-[10px] font-bold text-slate-600">{f.label}</label>
                    <input
                      type="number"
                      step="0.1"
                      value={barcodeCustomLayout[f.k]}
                      onChange={e => setBarcodeCustomLayout(prev => ({ ...prev, [f.k]: Number(e.target.value || 0) }))}
                      className="w-full border border-slate-300 rounded px-1.5 py-0.5 bg-white font-mono text-xs"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Hidden iframe solely for browser native print */}
        {printUrl && printUrl===blobUrl && !nonePicked && <iframe ref={iframeRef} src={printUrl} onLoad={()=>{if(printLoading) printLoaded();}} title="Print Frame" className="fixed w-px h-px opacity-0 pointer-events-none" />}

        {/* Main Workspace: Reports Selection & Index Table + Live PDF Preview */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {(mode === 'plain' || mode === 'letterhead') && reg && (
            showSelectionPanel ? (
              <div className="w-full lg:w-[440px] max-h-[38vh] lg:max-h-none shrink-0 bg-slate-50 border-b lg:border-b-0 lg:border-r border-slate-300 flex flex-col overflow-hidden">
                {/* Selection Header */}
                <div className="px-3 py-2 bg-slate-200/80 border-b border-slate-300 flex items-center justify-between gap-2 shrink-0">
                  <div className="text-xs font-bold text-slate-800 truncate">
                    Reports Selection For Lab No. : <span className="font-mono text-sky-800">{reg.lab_no}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-bold text-slate-700">
                      Total : {pdfSelectedTestIds.length} / {tableRows.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSelectionPanel(false)}
                      title="Hide Selection Table"
                      className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-300/60 rounded cursor-pointer"
                    >
                      <PanelLeftClose className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Reports Selection Table */}
                <div className="flex-1 min-h-0 overflow-auto bg-white">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-slate-100 sticky top-0 z-10 border-b border-slate-300 text-[11px] text-slate-700">
                      <tr>
                        <th className="py-1.5 px-2 text-center border-r border-slate-200 w-9" title="Select / Deselect All">
                          <input
                            type="checkbox"
                            checked={tableRows.length > 0 && pdfSelectedTestIds.length === tableRows.length}
                            onChange={e => {
                              const checked = e.target.checked;
                              const next = {};
                              tableRows.forEach(t => { next[t.id] = checked; });
                              setSelectedMap(next);
                            }}
                            className="cursor-pointer accent-sky-600"
                          />
                        </th>
                        <th className="py-1.5 px-1.5 text-center border-r border-slate-200 w-24">Index</th>
                        <th className="py-1.5 px-2 text-left border-r border-slate-200">Report Of</th>
                        <th className="py-1.5 px-1.5 text-center border-r border-slate-200 w-16">Status</th>
                        <th className="py-1.5 px-1.5 text-center w-12" title="Start test on new page">Break</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tableRows.map((t, rowIdx) => {
                        const isChecked = selectedMap[t.id] !== false;
                        const hasBreak = pageBreakIds.includes(t.id);
                        const printPos = pdfSelectedTestIds.indexOf(t.id);
                        const statusColor =
                          t.status === 'VERIFIED'
                            ? 'bg-emerald-600 text-white'
                            : t.status === 'ENTERED'
                              ? 'bg-sky-600 text-white'
                              : 'bg-purple-800 text-white';

                        return (
                          <tr
                            key={t.id}
                            data-testid={`report-sel-row-${rowIdx}`}
                            className={`border-b border-slate-200 hover:bg-sky-50/50 ${!isChecked ? 'opacity-55 bg-slate-50' : ''}`}
                          >
                            <td className="py-1 px-2 text-center border-r border-slate-200">
                              <input
                                type="checkbox"
                                data-testid={`report-sel-check-${rowIdx}`}
                                checked={isChecked}
                                onChange={e => setSelectedMap(prev => ({ ...prev, [t.id]: e.target.checked }))}
                                className="cursor-pointer accent-sky-600"
                              />
                            </td>
                            <td className="py-1 px-1 border-r border-slate-200">
                              <div className="flex items-center gap-0.5 justify-center">
                                <input
                                  ref={el => { indexInputRefs.current[rowIdx] = el; }}
                                  type="text"
                                  inputMode="decimal"
                                  data-testid={`test-index-input-${rowIdx}`}
                                  value={indexMap[t.id] ?? String(rowIdx + 1)}
                                  onChange={e => {
                                    const v = e.target.value;
                                    setIndexMap(prev => ({ ...prev, [t.id]: v }));
                                  }}
                                  onKeyDown={e => handleIndexKeyDown(e, rowIdx)}
                                  title="Type print order number (1, 2, 3, 4... or decimal like 1.5)"
                                  className="w-11 text-center font-mono font-bold text-slate-800 bg-white border border-slate-300 focus:border-sky-600 focus:outline-none rounded px-1 py-0.5 text-xs"
                                />
                                <div className="flex flex-col">
                                  <button
                                    type="button"
                                    disabled={rowIdx === 0}
                                    onClick={() => moveRowOrder(rowIdx, -1)}
                                    title="Move Up"
                                    className="text-slate-500 hover:text-sky-700 disabled:opacity-25 cursor-pointer leading-none"
                                  >
                                    <ArrowUp className="w-2.5 h-2.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={rowIdx === tableRows.length - 1}
                                    onClick={() => moveRowOrder(rowIdx, 1)}
                                    title="Move Down"
                                    className="text-slate-500 hover:text-sky-700 disabled:opacity-25 cursor-pointer leading-none"
                                  >
                                    <ArrowDown className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              </div>
                            </td>
                            <td className="py-1 px-2 border-r border-slate-200">
                              <div className="font-semibold text-slate-800 leading-tight truncate max-w-[185px]" title={t.test_name}>
                                {t.test_name}
                              </div>
                              <div className="text-[10px] text-slate-500 flex items-center gap-1.5">
                                <span>{t.test_code}</span>
                                {isChecked && printPos >= 0 && (
                                  <span className="text-sky-700 font-semibold">• Print #{printPos + 1}</span>
                                )}
                              </div>
                            </td>
                            <td className="py-1 px-1.5 text-center border-r border-slate-200">
                              <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wide ${statusColor}`}>
                                {t.status === 'PENDING' ? 'PEND' : t.status === 'VERIFIED' ? 'VER' : 'ENT'}
                              </span>
                            </td>
                            <td className="py-1 px-1 text-center">
                              <button
                                type="button"
                                onClick={() => togglePageBreak(t.id)}
                                title="Force new page before this test"
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                                  hasBreak
                                    ? 'bg-amber-100 border-amber-500 text-amber-900'
                                    : 'bg-slate-50 border-slate-300 text-slate-500 hover:bg-slate-100'
                                }`}
                              >
                                {hasBreak ? 'Page↵' : '—'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Bottom Controls matching Reference Dialog: Page: Merge / Multiple In One + Sort / Reset */}
                <div className="p-2.5 bg-slate-100 border-t border-slate-300 space-y-2 shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-700">Page :</span>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-800">
                        <input
                          type="radio"
                          name="reportPageLayout"
                          data-testid="layout-mode-merge"
                          checked={reportLayoutMode === 'merge'}
                          onChange={() => setReportLayoutMode('merge')}
                          className="accent-sky-600 cursor-pointer"
                        />
                        Merge
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-800">
                        <input
                          type="radio"
                          name="reportPageLayout"
                          data-testid="layout-mode-grouped"
                          checked={reportLayoutMode === 'grouped'}
                          onChange={() => setReportLayoutMode('grouped')}
                          className="accent-sky-600 cursor-pointer"
                        />
                        Multiple In One
                      </label>
                    </div>
                  </div>

                  <div className="text-[10px] text-slate-600 leading-snug">
                    {reportLayoutMode === 'merge'
                      ? 'Merge: packs selected tests continuously onto minimum pages whenever they fit.'
                      : 'Multiple In One: major panels (CBC, Urine, LFT) & HbA1c/Vitamins print separately; same-dept tests (e.g. RFT + Iron, HIV + HBsAg) fit together on one page.'}
                  </div>

                  <div className="flex items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      data-testid="sort-by-index-btn"
                      onClick={sortTableByIndex}
                      className="flex-1 px-2 py-1 bg-sky-600 hover:bg-sky-700 text-white rounded text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <ArrowUpDown className="w-3 h-3" /> Sort by Index
                    </button>
                    <button
                      type="button"
                      data-testid="reset-order-btn"
                      onClick={resetSelectionAndOrder}
                      className="px-2.5 py-1 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset 1..N
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="px-2 py-2 bg-slate-100 border-b lg:border-b-0 lg:border-r border-slate-300 flex lg:flex-col items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowSelectionPanel(true)}
                  title="Show Reports Selection & Order"
                  className="px-2 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <PanelLeftOpen className="w-3.5 h-3.5" />
                  <span className="lg:hidden">Order ({pdfSelectedTestIds.length})</span>
                </button>
              </div>
            )
          )}

          {/* Crisp Canvas-Rendered PDF Pages Preview (shrink-0 prevents vertical cropping) */}
          <div className="flex-1 min-h-0 bg-slate-200 overflow-y-auto p-4 flex flex-col items-center gap-4">
            {rendering ? (
              <div className="my-auto text-slate-600 text-sm font-medium">Rendering PDF pages...</div>
            ) : (mode === 'plain' || mode === 'letterhead') && pdfSelectedTestIds.length === 0 ? (
              <div className="my-auto bg-white px-5 py-4 rounded-lg border border-slate-300 text-slate-600 text-sm font-medium">
                No tests selected. Check at least one test in <strong>Sel</strong> to preview/print.
              </div>
            ) : pageImages.length > 0 ? (
              pageImages.map((src, idx) => (
                <div
                  key={idx}
                  style={{ maxWidth: `${Math.round((780 * zoomPct) / 100)}px` }}
                  className="bg-white shadow-lg border border-slate-300 rounded w-full shrink-0 overflow-hidden"
                >
                  <img src={src} alt={`PDF Page ${idx + 1}`} className="w-full h-auto block" />
                </div>
              ))
            ) : (
              <div className="my-auto text-slate-500 text-sm">Generating PDF preview...</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
