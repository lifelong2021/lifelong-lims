import { reportFaces } from './reportFaces.js';
function markPractice(doc, settings) {
  if (settings?.practice) doc.setProperties({ subject: 'Practice database - training copy' });
}

import { labelSlots } from './labelSlots.js';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import JsBarcode from 'jsbarcode';
import { formatPdfCurrency } from './api.js';
import { registerCenturyGothic } from './centuryGothicFont.js';

function hexToRgb(hex) {
  const clean = (hex || '#0c3b6a').replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function createBarcodeDataUrl(value, height = 38, width = 1.8, vertical = false) {
  if (!value) return null;
  const canvas = document.createElement('canvas');
  try {
    JsBarcode(canvas, String(value), {
      format: 'CODE128',
      width,
      height,
      displayValue: true,
      fontSize: 12,
      margin: 4,
      background: '#ffffff',
      lineColor: '#0f172a'
    });
    if (!vertical) {
      return canvas.toDataURL('image/png');
    }
    const rot = document.createElement('canvas');
    rot.width = canvas.height;
    rot.height = canvas.width;
    const ctx = rot.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, rot.width, rot.height);
    ctx.translate(0, rot.height);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(canvas, 0, 0);
    return rot.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * Vector recreation of the Lifelong Clinical Laboratory microscope emblem
 * drawn inside box (x, y, size) with given colors.
 */
function drawMicroscopeEmblem(doc, x, y, size, navyRgb, orangeRgb, isWatermark = false) {
  const s = size / 24;
  const [nr, ng, nb] = navyRgb;
  const [or, og, ob] = orangeRgb;

  // Rounded square background
  doc.setFillColor(nr, ng, nb);
  doc.roundedRect(x, y, size, size, 3 * s, 3 * s, 'F');

  // Small top-right floating square accent
  doc.setDrawColor(nr, ng, nb);
  doc.setLineWidth(0.35 * s);
  doc.rect(x + size + 1.1 * s, y - 0.8 * s, 3.2 * s, 3.2 * s, 'S');

  // White C-arm + base of microscope
  doc.setFillColor(255, 255, 255);
  // Base plate
  doc.roundedRect(x + 4.5 * s, y + 18.2 * s, 15 * s, 2.3 * s, 1 * s, 1 * s, 'F');
  // Curved arm (approximated cleanly with thick strokes/shapes)
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(2.6 * s);
  doc.line(x + 12 * s, y + 7.2 * s, x + 7.5 * s, y + 12 * s);
  doc.line(x + 7.5 * s, y + 12 * s, x + 8.5 * s, y + 17 * s);
  doc.line(x + 8.5 * s, y + 17 * s, x + 14.5 * s, y + 18.5 * s);

  // Orange wave accent at base
  doc.setDrawColor(or, og, ob);
  doc.setLineWidth(1.5 * s);
  doc.line(x + 8.5 * s, y + 17 * s, x + 17.5 * s, y + 17.6 * s);

  // Tilted microscope tube (white rectangle rotated via polygon)
  const cx = x + 14.5 * s;
  const cy = y + 7.5 * s;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(nr, ng, nb);
  doc.setLineWidth(0.3 * s);
  // Draw angled tube polygon (~30 deg)
  const pts = [
    [cx - 3.6 * s, cy + 2.8 * s],
    [cx + 1.8 * s, cy - 4.6 * s],
    [cx + 4.8 * s, cy - 2.6 * s],
    [cx - 0.6 * s, cy + 4.8 * s]
  ];
  doc.lines(
    [
      [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]],
      [pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]],
      [pts[3][0] - pts[2][0], pts[3][1] - pts[2][1]],
      [pts[0][0] - pts[3][0], pts[0][1] - pts[3][1]]
    ],
    pts[0][0],
    pts[0][1],
    [1, 1],
    'FD',
    true
  );

  // Small eyepiece tip
  if (!isWatermark) {
    doc.setFillColor(255, 255, 255);
    doc.circle(cx + 3.6 * s, cy - 4.1 * s, 1.3 * s, 'F');
  }
}

/**
 * Draws the exact Lifelong Clinical Laboratory Page 1 Letterhead
 * (or custom uploaded letterhead image if configured).
 */
function drawLifelongLetterheadPage1(doc, settings) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // If user uploaded a custom image letterhead in Settings, draw it full-page
  if (settings.custom_letterhead_data && settings.custom_letterhead_data.startsWith('data:image/')) {
    try {
      const fmt = settings.custom_letterhead_data.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(settings.custom_letterhead_data, fmt, 0, 0, pageWidth, pageHeight);
      return;
    } catch {
      // fall back to vector Lifelong letterhead
    }
  }

  const navy = hexToRgb(settings.letterhead_color || '#0c3b6a');
  const orange = hexToRgb(settings.accent_color || '#ea580c');
  const [nr, ng, nb] = navy;
  const [or, og, ob] = orange;

  // 1. Center Pale Watermark Microscope Emblem
  drawMicroscopeEmblem(doc, 73, 112, 64, [241, 244, 248], [250, 241, 235], true);

  // 2. Right Edge Vertical Watermark ("TOGETHER THROUGH LIFE")
  doc.setFont('CenturyGothic', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(244, 238, 228);
  doc.text('"TOGETHER THROUGH LIFE"', 202, 224, { angle: 90 });

  // 3. Top-Left "TEST REPORT" Navy Tab
  doc.setFillColor(nr, ng, nb);
  doc.rect(18, 0, 50, 6.2, 'F');
  doc.setFont('CenturyGothic', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(255, 255, 255);
  doc.text('T E S T   R E P O R T', 43, 4.4, { align: 'center' });

  // 4. Top-Right Curved Navy + Orange Corner Swoosh & Microscope Emblem
  doc.setFillColor(nr, ng, nb);
  doc.ellipse(196, 2, 28, 22, 'F');
  doc.setFillColor(or, og, ob);
  doc.setDrawColor(or, og, ob);
  doc.setLineWidth(2.4);
  doc.line(170, 0, 174, 10);
  doc.line(174, 10, 186, 19);
  doc.line(186, 19, 210, 24.5);

  // White halo behind corner emblem + emblem itself
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(173, 8.5, 25, 25, 3, 3, 'F');
  drawMicroscopeEmblem(doc, 174, 9.5, 23, navy, orange, false);

  // 5. Bottom-Left Lifelong Clinical Laboratory Brand Lockup
  drawMicroscopeEmblem(doc, 16, 265, 16, navy, orange, false);

  doc.setTextColor(30, 41, 59);
  doc.setFont('CenturyGothic', 'bold');
  doc.setFontSize(18);
  doc.text('Lifelong', 35, 274.5);

  doc.setFont('CenturyGothic', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text('C L I N I C A L   L A B O R A T O R Y', 35.3, 279);

  // Three dark navy pills: AFFORDABLE | ACCURATE | ON-TIME
  const pills = [
    { label: 'AFFORDABLE', x: 16, w: 20.5 },
    { label: 'ACCURATE', x: 38.2, w: 18 },
    { label: 'ON-TIME', x: 57.9, w: 16 }
  ];
  pills.forEach(p => {
    doc.setFillColor(nr, ng, nb);
    doc.rect(p.x, 282.5, p.w, 4.2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('CenturyGothic', 'bold');
    doc.setFontSize(5.7);
    doc.text(p.label, p.x + p.w / 2, 285.4, { align: 'center' });
  });

  // 6. Full-width Bottom Navy Bar
  doc.setFillColor(nr, ng, nb);
  doc.rect(0, pageHeight - 4.5, pageWidth, 4.5, 'F');
}

/**
 * Draws Page 2: CONDITIONS OF REPORTING matching the user's Lifelong PDF.
 */
function drawConditionsOfReportingPage(doc, settings) {
  doc.addPage();
  if (settings.custom_letterhead_page2_data && settings.custom_letterhead_page2_data.startsWith('data:image/')) {
    try {
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const fmt = settings.custom_letterhead_page2_data.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(settings.custom_letterhead_page2_data, fmt, 0, 0, pageWidth, pageHeight);
      return;
    } catch {
      // fall through to text fallback
    }
  }
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFont('CenturyGothic', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(55, 65, 81);
  doc.text('CONDITIONS OF REPORTING', pageWidth / 2, 20, { align: 'center' });

  const conditions = [
    '1. All laboratory investigations have their limitations which are imposed by the limits of sensitivity and specificity of individual assay procedures as well as the quality of the specimen received by the laboratory. Isolated laboratory investigations never confirm the final diagnosis of the disease, but only help in arriving at a diagnosis in conjunction with clinical presentation and other related investigations.',
    '2. Results of test may vary from Laboratory to Laboratory and also in some parameters from time to time for the same Patient. The result(s) relate only to the sample(s) received. It is mandatory to send Biopsy / Histopathology specimen in 10% formalin.',
    '3. The test report shall not be reproduced except in full, without written approval of the Lifelong Clinical Laboratory.',
    '4. For any query in the report, it is suggested to contact the laboratory to help carry out follow-up action (rechecking, repeat sampling, reflex / confirmatory testing, etc.). Lifelong Clinical Laboratory follows a procedure of retaining & preserving samples after testing for a stipulated period. After the retention period of the sample, a fresh specimen is requested.',
    '5. Report result(s) are for the information of the referring doctor only.',
    '6. In an unanticipated circumstances (non-availability of kits, instrument breakdown & natural calamities) tests may not be reported as per schedule. Lifelong Clinical Laboratory will ensure that the delay is minimized.',
    '7. For tests performed on specimens received from non - Lifelong Clinical Laboratory locations (within and outside Surat) it is presumed that the specimen belongs to the patient named or identified, such verification have been carried out at the point of generation of the said specimen.',
    "8. A test requested might yield 'INCOMPLETE RESULTS' for various technical reasons and this response will appear against the test name followed by detailed comment at the end of the report. It is expected that a fresh specimen will be sent for the purpose of reporting on the same parameter(s).",
    '9. The reports are not valid for medico-legal purpose(s).'
  ];

  let y = 30;
  doc.setFont('CenturyGothic', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(75, 85, 99);
  conditions.forEach(c => {
    const lines = doc.splitTextToSize(c, pageWidth - 32);
    doc.text(lines, 16, y);
    y += lines.length * 4.2 + 3.2;
  });

  // Lab Address Block
  y += 4;
  doc.setFont('CenturyGothic', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(55, 65, 81);
  doc.text(settings.lab_name || 'Lifelong Clinical Laboratory', pageWidth / 2, y, { align: 'center' });

  doc.setFont('CenturyGothic', 'normal');
  doc.setFontSize(9.5);
  doc.text(settings.address || 'Shop No. 2, First Floor, Smeet Residency, Cross Road, Amroli, Surat, Gujarat - 394107', pageWidth / 2, y + 6.5, { align: 'center' });

  doc.setFont('CenturyGothic', 'bold');
  doc.text(`Phone : ${settings.phone || '97372 38112'}   |   E-mail : ${settings.email || 'lifelonglaboratory@gmail.com'}`, pageWidth / 2, y + 12.5, { align: 'center' });
  doc.text('(Proudly independent, We have no other branches.)', pageWidth / 2, y + 18.5, { align: 'center' });

  // "You can Reach us at..." box
  const boxY = y + 28;
  const boxW = 112;
  const boxX = (pageWidth - boxW) / 2;
  doc.setDrawColor(107, 114, 128);
  doc.setLineWidth(0.35);
  doc.roundedRect(boxX, boxY, boxW, 44, 4, 4, 'S');

  doc.setFillColor(107, 114, 128);
  doc.roundedRect(boxX + 26, boxY - 4, 60, 8, 3, 3, 'F');
  doc.setFont('CenturyGothic', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text('You can Reach us at...', pageWidth / 2, boxY + 1.3, { align: 'center' });

  doc.setTextColor(55, 65, 81);
  doc.setFont('CenturyGothic', 'normal');
  doc.setFontSize(10);
  const channels = [
    `WhatsApp / Call :  ${settings.phone || '97372 38112'}`,
    `Email :  ${settings.email || 'lifelonglaboratory@gmail.com'}`,
    `Instagram :  www.instagram.com/lifelonglab_surat`,
    `Facebook :  www.facebook.com/lifelonglabsurat`
  ];
  channels.forEach((ch, idx) => {
    doc.text(ch, boxX + 10, boxY + 11.5 + idx * 8.2);
  });

  // Bottom badges
  doc.setFont('CenturyGothic', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(75, 85, 99);
  doc.text('24/7  Always here for you — 24x7 Emergency Service', 16, 282);
  doc.text('Save A Tree — Ask for an E-Copy!', pageWidth - 16, 282, { align: 'right' });
}

function drawSignaturesBlock(doc, settings, pageNum, totalPages, isLetterhead) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Right-side only signatory aligned vertically alongside the bottom-left Lifelong logo (no line above name)
  const sigY = isLetterhead ? 273 : pageHeight - 26;

  // Transparent handwritten signature above Signatory Name in With-Letterhead mode
  const sigImg = settings?.signatory_signature_data;
  if (isLetterhead && sigImg && sigImg.startsWith('data:image/')) {
    try {
      const fmt = sigImg.includes('image/jpeg') ? 'JPEG' : 'PNG';
      let drawH = 14.0;
      let drawW = 20.0;
      try {
        const props = doc.getImageProperties(sigImg);
        if (props?.width && props?.height) {
          drawW = Math.min(28, Math.max(15, drawH * (props.width / props.height)));
        }
      } catch {
        // fallback 20x14mm
      }
      const imgX = pageWidth - 18 - drawW - 2;
      const imgY = sigY - drawH - 2.2;
      doc.addImage(sigImg, fmt, imgX, imgY, drawW, drawH);
    } catch {
      // ignore invalid image data
    }
  }

  doc.setFont('CenturyGothic', 'bold');
  doc.setFontSize(9.0);
  doc.setTextColor(0, 0, 0);
  if (!settings.practice && settings.pathologist_name) {
    doc.text(settings.pathologist_name, pageWidth - 18, sigY, { align: 'right' });
  }

  doc.setFont('CenturyGothic', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(51, 65, 85);
  if (settings.pathologist_qual) {
    doc.text(settings.pathologist_qual, pageWidth - 18, sigY + 4.2, { align: 'right' });
  }

  if (settings.signatory_designation) {
    doc.setFont('CenturyGothic', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(settings.signatory_designation, pageWidth - 18, sigY + 8.4, { align: 'right' });
  }
}

/**
 * Top-aligned Patient Report Header box (y = 9.5mm to 33.5mm, x = 14mm to 164mm)
 * Perfectly aligned beneath the top-left TEST REPORT tab and clear of the top-right Lifelong emblem!
 */
function formatHeaderTimestamp(ts, dateOnly = false) {
  const raw = String(ts || '').trim();
  if (!raw || raw === '-') return '-';
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(.*))?$/);
  if (!m) return raw;
  const datePart = `${m[3]}/${m[2]}/${m[1]}`;
  if (dateOnly) return datePart;
  return m[4] ? `${datePart} ${m[4]}` : datePart;
}

function drawTopPatientHeader(doc, reg, startY, barcodeUrl, maxWidth = 150, settings = {}) {
  const cc = settings?.control_center_config || {};
  const navy = hexToRgb(settings.letterhead_color || '#0c3b6a');
  const boxH = 25.0;

  // Subtle vertical hairline between Patient focus and Lab/Specimen timeline
  const divX = 105.5;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.line(divX, startY + 1.5, divX, startY + boxH - 1.5);

  const regTimestamp = `${reg.reg_date || ''} ${reg.reg_time || ''}`.trim();
  const drawnAt = formatHeaderTimestamp(reg.sample_collected_at || regTimestamp || '-');
  const receivedAt = formatHeaderTimestamp(reg.sample_received_at || reg.sample_collected_at || regTimestamp || '-');
  const verifiedFallback = Array.isArray(reg.tests) ? (reg.tests.find(t => t.verified_at)?.verified_at || '') : '';
  const reportedAt = formatHeaderTimestamp(reg.reported_at || verifiedFallback || '-');
  const displayStatus =
    reg.report_status === 'APPROVED' || reg.report_status === 'VERIFIED' || Boolean(reg.report_sent_at)
      ? 'APPROVED'
      : (reg.report_status || 'PENDING');
  const dueAmt = cc.print_dues_on_report === false ? 0 : Number(reg.due_amount || 0);

  const mutedLabel = [100, 116, 139];
  const strongBlack = [0, 0, 0];
  const darkSlate = [15, 23, 42];

  // Zone 1 (Left x = 14.5..103.5): Patient Identity & Referral
  doc.setFont('CenturyGothic', 'normal');
  doc.setFontSize(6.3);
  doc.setTextColor(...mutedLabel);
  doc.text('P A T I E N T   D E T A I L S', 14.5, startY + 3.2);

  const fullPatientName = `${reg.title || ''} ${reg.patient_name || ''}`.trim() || '-';
  const maxNameWidth = divX - 16.5;
  let nameFontSize = Math.min(12,Math.max(8,Number(cc.patient_pt)||10.2));
  doc.setFont('CenturyGothic', cc.print_patient_name_bold === false ? 'normal' : 'bold');
  doc.setFontSize(nameFontSize);
  while (nameFontSize > 7.6 && doc.getTextWidth(fullPatientName) > maxNameWidth) {
    nameFontSize = Number((nameFontSize - 0.4).toFixed(1));
    doc.setFontSize(nameFontSize);
  }
  doc.setTextColor(...strongBlack);
  doc.text(fullPatientName, 14.5, startY + 7.9);

  // Row: Age / Sex & Reg Date
  doc.setFont('CenturyGothic', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(...mutedLabel);
  doc.text('Age / Sex', 14.5, startY + 13.3);
  doc.setFont('CenturyGothic', 'bold');
  doc.setFontSize(8.1);
  doc.setTextColor(...darkSlate);
  const ageGenderStr = `${reg.age || ''} ${reg.age_unit || 'Years'} / ${reg.gender || '-'}`.trim();
  doc.text(ageGenderStr, 28.5, startY + 13.3);

  doc.setFont('CenturyGothic', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(...mutedLabel);
  doc.text('Reg. Date:', 64.5, startY + 13.3);
  doc.setFont('CenturyGothic', 'bold');
  doc.setFontSize(7.9);
  doc.setTextColor(...darkSlate);
  doc.text(formatHeaderTimestamp(reg.reg_date || '-', true), 78.5, startY + 13.3);

  // Row: Referred By
  doc.setFont('CenturyGothic', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(...mutedLabel);
  doc.text('Ref. By', 14.5, startY + 18.1);
  doc.setFont('CenturyGothic', 'bold');
  doc.setFontSize(8.1);
  doc.setTextColor(...strongBlack);
  doc.text((reg.referred_by_name || 'Self').slice(0, 44), 28.5, startY + 18.1);

  // Row: Contact
  doc.setFont('CenturyGothic', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(...mutedLabel);
  doc.text('Contact', 14.5, startY + 22.7);
  doc.setFont('CenturyGothic', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...darkSlate);
  doc.text(`${reg.phone || '-'}${reg.address ? ' | ' + reg.address : ''}`.slice(0, 46), 28.5, startY + 22.7);

  // Zone 2 (Middle x = 108..150): Lab No, Status & Specimen Timeline
  const midX = 108;
  doc.setFont('CenturyGothic', 'normal');
  doc.setFontSize(6.3);
  doc.setTextColor(...mutedLabel);
  if (cc.print_lab_number !== false) {
    doc.text('L A B   I D', midX, startY + 3.2);
  }
  doc.text('S T A T U S', midX + 20, startY + 3.2);

  if (cc.print_lab_number !== false) {
    doc.setFont('CenturyGothic', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(...navy);
    doc.text(String(reg.lab_no || '-').slice(0, 14), midX, startY + 7.9);
  }

  doc.setFont('CenturyGothic', 'bold');
  doc.setFontSize(7.8);
  if (displayStatus === 'APPROVED' || displayStatus === 'VERIFIED') {
    doc.setTextColor(4, 120, 87);
  } else {
    doc.setTextColor(180, 83, 9);
  }
  doc.text(reg.revision?'REVISED '+reg.revision:displayStatus, midX + 20, startY + 7.9);

  if (cc.input_print_sample_timings !== false) {
    const timeRows = [
      { label: 'Collected', val: drawnAt, y: startY + 13.4 },
      { label: 'Received', val: receivedAt, y: startY + 18.1 },
      { label: 'Reported', val: reportedAt, y: startY + 22.7 }
    ];
    for (const tr of timeRows) {
      doc.setFont('CenturyGothic', 'normal');
      doc.setFontSize(7.1);
      doc.setTextColor(...mutedLabel);
      doc.text(tr.label, midX, tr.y);
      doc.setFont('CenturyGothic', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...darkSlate);
      doc.text(String(tr.val).slice(0, 18), midX + 13.5, tr.y);
    }
  }

  // Zone 3 (Far Right x = 152.5..163.5): Vertical Barcode & Conditional Due Amount
  if (barcodeUrl) {
    doc.addImage(barcodeUrl, 'PNG', 14 + maxWidth - 11.5, startY + 1.0, 10.5, 22.8);
  }
  if (dueAmt > 0) {
    doc.setFont('CenturyGothic', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(185, 28, 28);
    doc.text(`Due: Rs. ${Math.round(dueAmt)}`, 14 + maxWidth - 13.0, startY + 10.7, { align: 'right' });
  }
}

function drawFlagLetter(doc, x, midY, flag, size) {
  if (flag !== 'HIGH' && flag !== 'LOW') return;
  const {fontName, fontStyle} = doc.getFont();
  const previousSize = doc.getFontSize();
  const previousColor = doc.getTextColor();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.min(9, size));
  doc.setTextColor(0, 0, 0);
  doc.text(flag === 'HIGH' ? 'H' : 'L', x, midY, {align:'center', baseline:'middle'});
  doc.setFont(fontName, fontStyle);
  doc.setFontSize(previousSize);
  doc.setTextColor(previousColor);
}

function getTestPrintGroup(t, rowCount) {
  const code = String(t.test_code || '').toUpperCase().trim();
  const name = String(t.test_name || '').toUpperCase().trim();
  const dept = String(t.department || 'GENERAL').toUpperCase().trim();

  // Only true full-page standalone panels get their own dedicated page in Multiple-In-One mode;
  // medium panels (e.g. RFT, Iron Profile, Lipid, TFT) share a page with same-department tests whenever they fit.
  const isDedicatedPanel =
    /^CBC/.test(code) || /COMPLETE BLOOD|HAEMOGRAM/.test(name) ||
    code === 'URINE' || /URINE.*R&?M|URINE ANALYSIS/.test(name) ||
    code === 'LFT' || /LIVER FUNCTION/.test(name) ||
    /ANA?EMIA/.test(code) || /ANA?EMIA/.test(name) ||
    /PREGNANCY|PRE.?OP|ANC\b/.test(code) || /PREGNANCY|PRE.?OP|ANTE.?NATAL/.test(name) ||
    /WIDAL|SEMEN|STOOL|FLUID/.test(code) ||
    rowCount >= 12;

  if (isDedicatedPanel) {
    return { dedicated: true, groupKey: `PANEL:${t.id || code || name}` };
  }

  let normDept = dept;
  if (code === 'HBA1C' || /HBA1C|GLYCOSYLATED/.test(name)) {
    normDept = 'HBA1C';
  } else if (/VITB12|VITD|VITAMIN|B12|D3|25-?OH|FOLIC|FOLATE/.test(`${code} ${name}`)) {
    normDept = 'VITAMINS';
  } else if (/HIV|HBSAG|HCV|VDRL|TYPHI|DENGUE|MALARIA|MP\b|HAV|HEV/.test(`${code} ${name}`)) {
    normDept = 'IMMUNO_SEROLOGY';
  } else if (/IMMUN|SEROL|MICRO|INFECT|INFEC/.test(dept) || /\bCRP\b|\bRA\b|\bRF\b|\bASO\b|TROPONIN|RARF|TFT|T3|T4|TSH|THYROID/.test(`${code} ${name}`)) {
    normDept = 'IMMUNO_SEROLOGY';
  } else if (/BIOCHEM|ENDOCRIN|DIABET|CHEM/.test(dept) || /FBS|PP2BS|PPBS|RBS|GLUCOSE|SUGAR|RFT|KFT|RENAL|CREAT|UREA|URIC|CALCIUM|FERRITIN|IRON|LIPID/.test(`${code} ${name}`)) {
    normDept = 'BIOCHEMISTRY';
  } else if (/HAEMAT|HEMAT/.test(dept) || /ESR|AEC|BLOOD GROUP|BT\/CT|PT\b|APTT|RETIC/.test(`${code} ${name}`)) {
    normDept = 'HAEMATOLOGY';
  }
  return { dedicated: false, groupKey: `DEPT:${normDept}` };
}

function formatSampleTypeLabel(rawSample) {
  const s = String(rawSample || '').trim();
  if (!s) return 'Serum';
  const up = s.toUpperCase();
  if (/FLORIDE|FLUORIDE/.test(up)) return 'Fluoride Plasma';
  if (/EDTA/.test(up)) return 'EDTA Whole Blood';
  if (/CITRAT/.test(up)) return 'Sodium Citrate Plasma';
  if (/HEPARIN/.test(up)) return 'Heparinized Plasma';
  if (up === 'SERUM') return 'Serum';
  if (up === 'URINE') return 'Urine';
  if (up === 'STOOL') return 'Stool';
  if (up === 'SPUTUM') return 'Sputum';
  if (up === 'WHOLE BLOOD') return 'Whole Blood';
  if (up === 'PLASMA') return 'Plasma';
  return s
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function resolvePremiumDepartment(t) {
  const code = String(t.test_code || '').toUpperCase();
  const name = String(t.test_name || '').toUpperCase();
  const dept = String(t.department || '').toUpperCase();
  const combo = `${code} ${name}`;

  if (/HIV|HBSAG|HBS AG|HCV|VDRL|RA FACTOR|RARF|RHUMAT|RHEUMATOID|CRP|HSCRP|HS-CRP|THYROID|T3|T4|TSH|TFT|VIT.?B12|VITAMIN B|VIT.?D|25-OH|FERRITIN|ANTI-|ANTIBODY|ANA\b|PROLACTIN|LH\b|FSH\b|AMH\b|BETA.?HCG|BHCG|PSA\b|TORCH|IGE\b|IGG\b|IGM\b|IMMUN/.test(combo) || /IMMUN/.test(dept)) {
    return 'Immunology';
  }
  if (/TYPHI|WIDAL|DENGUE|NS1|CHIKUNGUNYA|WEIL|BRUCELLA|SEROLOG/.test(combo) || /SEROL/.test(dept)) {
    return 'Serology';
  }
  if (/FBS|PPBS|PP2BS|RBS|GLUCOSE|SUGAR|HBA1C|OGTT|GTT|LFT|LIVER|BILIRUBIN|SGPT|SGOT|ALT\b|AST\b|ALKALINE|GGT|RFT|KFT|RENAL|UREA|BUN\b|CREATININE|EGFR|URIC ACID|PROTEIN|ALBUMIN|LIPID|CHOLESTEROL|TRIGLYCER|HDL|LDL|ELECTROLYTE|SODIUM|POTASSIUM|CHLORIDE|CALCIUM|PHOSPHOR|MAGNESIUM|IRON|TIBC|AMYLASE|LIPASE|LDH\b|CPK|CK-MB|TROPONIN|BIOCHEM/.test(combo) || /BIOCHEM/.test(dept)) {
    return 'Biochemistry';
  }
  if (/CBC|COMPLETE BLOOD|HAEMOGRAM|HEMOGRAM|ESR|AEC|EOSINOPHIL|BLOOD GROUP|RH TYP|PROTHROMBIN|PTINR|PINR|APTT|BT\/CT|RETIC|MALARIA|\bMP\b|G6PD|SICKLING|ANAEMIA|ANEMIA|HAEMAT|HEMAT/.test(combo) || /\bPT\b/.test(code) || /\bPT\s*(\/|WITH|-)?\s*INR\b|\bPT\s+TIME\b/.test(name) || /HAEMAT|HEMAT/.test(dept)) {
    return 'Haematology';
  }
  if (/URINE|STOOL|SEMEN|SPUTUM|FLUID|ASCITIC|PLEURAL|CSF\b/.test(combo) || /CLINICAL PATH/.test(dept)) {
    return 'Clinical Pathology';
  }
  if (/CULTURE|SENSITIVITY|AFB|ZN STAIN|GRAM STAIN|MICROBIO/.test(combo) || /MICROBIO/.test(dept)) {
    return 'Microbiology';
  }
  if (/HISTO|BIOPSY|FNAC|CYTOLOGY|PAP SMEAR/.test(combo) || /HISTO|CYTO/.test(dept)) {
    return 'Histopathology';
  }
  if (/PCR|RT-PCR|VIRAL LOAD|GENOTYPE|HLA|MOLECULAR/.test(combo) || /MOLECULAR/.test(dept)) {
    return 'Molecular Diagnostics';
  }
  if (dept && !/GENERAL PATH|OUTSOURCE|OTHER|MISC/.test(dept)) {
    return dept.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return 'Clinical Pathology';
}

function formatPremiumTestHeader(t) {
  const code = String(t.test_code || '').toUpperCase().trim();
  const rawName = String(t.test_name || '').trim();
  const up = rawName.toUpperCase();
  const combo = `${code} ${up}`;

  const department = resolvePremiumDepartment(t);
  const sample = formatSampleTypeLabel(t.sample_type);

  let title = '';
  if (/\bCBC\b|COMPLETE BLOOD COUNT|HAEMOGRAM|HEMOGRAM/.test(combo)) {
    title = 'HAEMATOLOGY ANALYSIS';
  } else if (/URINE.*(R\/?M|ROUTINE|MICRO|ANALYSIS|EXAM)/.test(combo) || code === 'URINERM' || code === 'URINE') {
    title = 'URINE ROUTINE EXAMINATION';
  } else {
    const deptUp = department.toUpperCase();
    if (deptUp.includes('HAEMATOLOGY') || deptUp.includes('HEMATOLOGY') || deptUp.includes('COAGULATION')) {
      title = 'HAEMATOLOGY';
    } else if (deptUp.includes('BIOCHEMISTRY')) {
      title = 'BIOCHEMISTRY';
    } else if (deptUp.includes('IMMUNOLOGY') || deptUp.includes('SEROLOGY')) {
      title = 'SEROLOGY & IMMUNOLOGY';
    } else if (deptUp.includes('ENDOCRINOLOGY') || deptUp.includes('HORMONE')) {
      title = 'ENDOCRINOLOGY & HORMONES';
    } else if (deptUp.includes('MICROBIOLOGY')) {
      title = 'MICROBIOLOGY';
    } else if (deptUp.includes('HISTOPATHOLOGY')) {
      title = 'HISTOPATHOLOGY';
    } else if (deptUp.includes('MOLECULAR')) {
      title = 'MOLECULAR DIAGNOSTICS';
    } else if (deptUp && deptUp !== 'CLINICAL PATHOLOGY') {
      title = deptUp;
    } else {
      title = up.replace(/\s+/g, ' ').trim();
    }
  }

  return { title, department, sample };
}

const NOTE_TEXT_WIDTH_MM = 174;

function isTestNoteHeading(trimmedPara) {
  return (
    /^(Note\.?|Interpretation:?|Additional Information:?|Comments:?|EXPLANATION:?|Degree of Glucose Control.*|HbA1c assay Interferences:?|FACTORS THAT AFFECT.*|Decreased Levels:?|Increased levels:?|Pregnant Populations.*|Recommended Therapeutic range.*|INR\s*[\d.-]+\s*:?)/i.test(trimmedPara) ||
    /^[A-Za-z\s]{3,35}:$/.test(trimmedPara)
  );
}

const bmpToPngCache = new Map();

function convertBmpDataUrlToPng(bmpDataUrl) {
  if (!bmpDataUrl || !String(bmpDataUrl).startsWith('data:image/bmp')) return Promise.resolve(bmpDataUrl);
  if (bmpToPngCache.has(bmpDataUrl)) return Promise.resolve(bmpToPngCache.get(bmpDataUrl));
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 200;
        canvas.height = img.naturalHeight || 200;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        const pngUrl = canvas.toDataURL('image/png');
        bmpToPngCache.set(bmpDataUrl, pngUrl);
        resolve(pngUrl);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = bmpDataUrl;
  });
}

export async function prepareRegHistogramsForPdf(reg) {
  if (!reg || !Array.isArray(reg.tests)) return reg;
  for (const t of reg.tests) {
    if (!t?.histograms || typeof t.histograms !== 'object') continue;
    for (const k of ['wbc', 'rbc', 'plt']) {
      const val = t.histograms[k];
      if (val && String(val).startsWith('data:image/bmp')) {
        const png = await convertBmpDataUrlToPng(val);
        if (png) t.histograms[k] = png;
      }
    }
  }
  return reg;
}

function estimateTestSectionHeight(doc, rows, { isCbcTest, hasHistograms, interpretation, rawTestNote, isAdminNote }) {
  const colWidths = [51.8, 33.9, 15.8, 36.8, 19.8];
  let tableHeight = 16.0; // Banner + columns header
  doc.setFont('CenturyGothic', 'normal');
  doc.setFontSize(8.9);
  for (const row of rows) {
    if (row.isSectionHeader) {
      tableHeight += 7.0;
      continue;
    }
    let maxLines = 1;
    const cells = row.cells || [];
    if (cells.length === 2 && cells[1] && typeof cells[1] === 'object' && cells[1].colSpan === 4) {
      const c0 = doc.splitTextToSize(String(cells[0] ?? ''), colWidths[0]).length;
      const c1 = doc.splitTextToSize(String(cells[1].content ?? ''), 118).length;
      maxLines = Math.max(1, c0, c1);
    } else {
      for (let idx = 0; idx < Math.min(cells.length, 5); idx++) {
        const txt = typeof cells[idx] === 'object' && cells[idx] !== null ? cells[idx].content : cells[idx];
        const lines = doc.splitTextToSize(String(txt ?? ''), colWidths[idx]).length;
        if (lines > maxLines) maxLines = lines;
      }
    }
    tableHeight += maxLines * 3.6 + 3.1;
  }
  tableHeight += 2.5;

  let extraHeight = (isCbcTest ? (hasHistograms ? 24 : 5.5) : 0);
  if (interpretation && interpretation.trim()) {
    doc.setFont('CenturyGothic', 'italic');
    doc.setFontSize(8.3);
    const interpLines = doc.splitTextToSize(`Interpretation / Remarks: ${interpretation}`, NOTE_TEXT_WIDTH_MM);
    extraHeight += interpLines.length * 4.0 + 4.0;
  } else {
    extraHeight += 1.5;
  }

  if (!isCbcTest && rawTestNote && !isAdminNote) {
    extraHeight += 1.5;
    const paragraphs = rawTestNote.split(/\r?\n/);
    for (const para of paragraphs) {
      const trimmedPara = para.trim();
      if (!trimmedPara) {
        extraHeight += 2.0;
        continue;
      }
      doc.setFont('CenturyGothic', isTestNoteHeading(trimmedPara) ? 'bold' : 'normal');
      doc.setFontSize(isTestNoteHeading(trimmedPara) ? 8.3 : 8.0);
      const wrapped = doc.splitTextToSize(trimmedPara, NOTE_TEXT_WIDTH_MM);
      extraHeight += wrapped.length * 3.75;
    }
    extraHeight += 1.5;
  }

  return {
    tableOnly: tableHeight,
    total: tableHeight + extraHeight
  };
}

export function generateLabReportPdf(reg, settings, style = 'letterhead', outputMode = 'download', pdfOptions = {}) {
  const cc = settings?.control_center_config || {};
  const sampleStyle = cc.sample_report_style !== false;
  const size=(key,def,min=7,max=11)=>Math.min(max,Math.max(min,Number(cc[key])||def));
  const gap=size('row_gap',1.65,1,3);
  const methodSize=size('method_pt',7.4,6.5,8);
  const bodyFontSize = Math.min(10.5, Math.max(7.5, Number(cc.report_font_size) || 8.9));
  const {
    layoutMode = cc.default_report_layout || 'merge', // 'merge' (pack tightly) | 'grouped' (major panels on single page, same-dept tests share page)
    orderedTestIds = null,
    selectedTestIds = null,
    pageBreakBeforeIds = [],
    reportStatusOverride = ''
  } = pdfOptions || {};
  if(reg.partial_release&&(!reg.tests.length||reg.tests.some(t=>t.result_status!=='VERIFIED'||!t.verified_at)))throw Error('Partial report contains unverified orders.');
  if(reg.revision_pending)throw Error('Reverify the correction before exporting a report.');
  const effectiveReg = reportStatusOverride ? { ...reg, report_status: reportStatusOverride } : reg;

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  registerCenturyGothic(doc);
  const faces = sampleStyle ? reportFaces(doc) : {};
  doc.setFont('CenturyGothic', 'normal');
  const isLetterhead = style === 'letterhead';

  // Report Header strictly at TOP (y = 9.5mm) below TEST REPORT ribbon and beside top-right emblem
  const mm = (value, fallback, min, max) => value === '' || !Number.isFinite(Number(value))
    ? fallback : Math.min(max, Math.max(min, Number(value)));
  const left = mm(cc.report_left_mm, 14, 5, 22);
  const right = cc.equal_report_margins ? left : mm(cc.report_right_mm, 18, 5, 22);
  const headerStartY = isLetterhead ? mm(cc.report_header_mm, 9.5, 5, 65) : Number(settings.plain_top_margin_mm || 10);
  const bottomMargin = isLetterhead
    ? mm(cc.report_footer_mm, settings?.signatory_signature_data ? 43 : 36, settings?.signatory_signature_data ? 43 : 36, 75)
    : Math.max(Number(settings.plain_bottom_margin_mm || 36), 34);
  const barcodeUrl = createBarcodeDataUrl(effectiveReg.barcode, 34, 1.5, true);

  if (isLetterhead) {
    drawLifelongLetterheadPage1(doc, settings);
  }

  // 150mm width stops at x=164mm, cleanly clearing the top-right Lifelong emblem (x=170..210mm)
  drawTopPatientHeader(doc, effectiveReg, headerStartY, barcodeUrl, 150, settings);

  // Slight breathing gap (~2.5-3mm) between patient header bottom and Parameter/Result/Unit/Ref top border
  const tableStartY = headerStartY + 28.5;
  const columnBarHeight = 8.2;
  const bodyStartY = tableStartY + columnBarHeight;
  let cursorY = bodyStartY;

  const drawPageColumnHeaderBar = () => {
    const barY = tableStartY;
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.32);
    doc.line(left, barY, 210 - right, barY);
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.38);
    doc.line(left, barY + 6.0, 210 - right, barY + 6.0);

    doc.setFont(faces.columns || 'CenturyGothic', 'bold');
    doc.setFontSize(Math.min(8.2, bodyFontSize));
    doc.setTextColor(0, 0, 0);
    doc.text('Parameter', left + 1.6, barY + 4.3);
    doc.text('Result', left + 66 + 5.5, barY + 4.3);
    doc.text('Unit', left + 66 + 42 + 1.6, barY + 4.3);
    doc.text('Biological Ref. Interval', left + 66 + 42 + 22 + 1.6, barY + 4.3);
  };

  drawPageColumnHeaderBar();

  const drawnHeaderPages = new Set([1]);
  let printedAnyOnPage = false;
  let currentPageGroupKey = null;
  let currentPageDedicated = false;

  const startNewReportPage = () => {
    doc.addPage();
    const pNum = doc.getNumberOfPages();
    if (!drawnHeaderPages.has(pNum)) {
      if (isLetterhead) {
        drawLifelongLetterheadPage1(doc, settings);
      }
      drawTopPatientHeader(doc, effectiveReg, headerStartY, barcodeUrl, 150, settings);
      drawPageColumnHeaderBar();
      drawnHeaderPages.add(pNum);
    }
    cursorY = bodyStartY;
    printedAnyOnPage = false;
    currentPageGroupKey = null;
    currentPageDedicated = false;
  };

  // Apply custom print selection & ordering if provided
  const rawTests = reg.tests || [];
  let tests = rawTests;
  if (Array.isArray(orderedTestIds) && orderedTestIds.length > 0) {
    const byId = new Map(rawTests.map(t => [t.id, t]));
    const ordered = [];
    for (const id of orderedTestIds) {
      if (byId.has(id)) {
        ordered.push(byId.get(id));
        byId.delete(id);
      }
    }
    for (const leftover of byId.values()) ordered.push(leftover);
    tests = ordered;
  }
  if (Array.isArray(selectedTestIds)) {
    const allowedSet = new Set(selectedTestIds);
    tests = tests.filter(t => allowedSet.has(t.id));
  }
  const pageBreakSet = new Set(Array.isArray(pageBreakBeforeIds) ? pageBreakBeforeIds : []);

  for (const t of tests) {
    const isCbcTest = /^CBC/i.test(t.test_code || t.test_name);
    const isUrineTest = /^URINE$/i.test(t.test_code || '') || /urine.*r&?m|urine analysis/i.test(t.test_name || '');
    const visibleMethods = [];
    for (const r of (t.results || [])) {
      if (r.hide_from_print) continue;
      const v = String(r.result_value ?? '').trim();
      if (v === '' || v === '-' || /^-?0+(?:\.0+)?$/.test(v)) continue;
      const m = String(r.method || '').trim();
      if (m && !visibleMethods.includes(m)) visibleMethods.push(m);
    }
    const singleTestMethod = !isUrineTest && visibleMethods.length === 1 ? visibleMethods[0] : '';
    const useInlineMethod = cc.show_methods!==false && !isUrineTest && visibleMethods.length > 1;
    const rows = [];
    let lastSection = '';
    let pendingSection = '';

    for (const r of (t.results || [])) {
      if (r.hide_from_print) continue;
      const pLower = (r.parameter_name || '').toLowerCase();
      let valStr = String(r.result_value ?? '').trim();

      // A deliberately recorded zero is a result. Only omit empty entries and placeholders.
      if (valStr === '' || valStr === '-') continue;

      let effectiveSection = r.section_name || '';
      if (isUrineTest && (pLower === 'ph' || pLower.includes('specific gravity') || pLower.includes('sp. gravity'))) {
        effectiveSection = 'CHEMICAL EXAMINATION';
      }
      if (effectiveSection && effectiveSection !== lastSection) {
        lastSection = effectiveSection;
        pendingSection = effectiveSection;
      }

      // Safety fallback: ensure any unexpanded WBC/Platelet shorthand prints in full counts on PDF
      const isWbcParam = (pLower.includes('wbc') || pLower.includes('w.b.c') || pLower === 'tlc') && !pLower.includes('diff') && !pLower.includes('morphology');
      const isPltParam = (pLower.includes('platelet count') || pLower.includes('platelet cnt') || pLower === 'platelet') && !pLower.includes('smear') && !pLower.includes('morphology');
      const isDiffParam = /^(neutrophils|lymphocytes|eosinophils|monocytes|basophils|band cells?)$/i.test(pLower) || (r.section_name || '').toUpperCase().includes('DIFFERENTIAL');
      const uLow = String(r.unit || '').toLowerCase();
      const isCellCountParam = isWbcParam || isPltParam || pLower.includes('aec') || pLower.includes('absolute') || uLow.includes('/cmm') || uLow.includes('cu.mm') || uLow.includes('/ul');

      const rawNum = parseFloat(valStr.replace(/,/g, ''));
      if (!Number.isNaN(rawNum) && rawNum > 0) {
        if (isWbcParam && rawNum < 500 && /^\d+(?:\.\d+)?$/.test(valStr)) {
          valStr = String(Math.round(rawNum * 100));
        } else if (isPltParam && !uLow.includes('lac') && !uLow.includes('lakh') && rawNum < 1000 && /^\d+(?:\.\d+)?$/.test(valStr)) {
          valStr = rawNum < 20 ? String(Math.round(rawNum * 100000)) : String(Math.round(rawNum * 1000));
        }
      }

      // Format numeric values consistently on PDF: 2 decimals (e.g. 30.00, 12.60), Indian commas for counts (12,400 / 3,70,000), 2-digit ints for diff %
      const cleanNumericStr = valStr.replace(/,/g, '');
      if (/^-?\d+(?:\.\d+)?$/.test(cleanNumericStr)) {
        const numVal = Number(cleanNumericStr);
        if (!Number.isNaN(numVal)) {
          if (isDiffParam) {
            valStr = String(Math.round(numVal)).padStart(2, '0');
          } else if (isCellCountParam && Number.isInteger(Math.round(numVal)) && Math.abs(numVal) >= 100) {
            valStr = Math.round(numVal).toLocaleString('en-IN');
          } else if (isUrineTest && pLower.includes('specific gravity')) {
            valStr = numVal.toFixed(3);
          } else if (isUrineTest && (pLower === 'ph' || pLower.includes('reaction'))) {
            valStr = numVal.toFixed(1);
          } else if (isUrineTest && pLower === 'quantity') {
            valStr = String(Math.round(numVal));
          } else {
            valStr = numVal.toFixed(2);
          }
        }
      }

      if (pendingSection) {
        rows.push({
          isSectionHeader: true,
          sectionTitle: pendingSection,
          cells: [{ content: pendingSection, colSpan: 4 }]
        });
        pendingSection = '';
      }

      const isBloodGroup = pLower.includes('blood group') || pLower.includes('rh typing') || pLower === 'bl.grp';
      const isBloodGrpNeg = isBloodGroup && valStr.toUpperCase().includes('NEGATIVE');
      const isSmearRow = r.section_name === 'SMEAR STUDY';
      const isMorphologyRow =
        pLower.includes('morphology') ||
        (isSmearRow && (pLower === 'rbc' || pLower.includes('wbc') || pLower.includes('platelet') || pLower === 'remarks' || pLower === 'advice'));
      const isAbnormal = !isBloodGroup && !isMorphologyRow && (r.flag === 'HIGH' || r.flag === 'LOW' || r.flag === 'ABNORMAL');
      const hasHighLowIndicator = cc.print_high_low_indicators !== false && !isBloodGroup && !isMorphologyRow && (r.flag === 'HIGH' || r.flag === 'LOW');
      const rawParamLabel = r.report_name && r.report_name.trim() ? r.report_name.trim() : r.parameter_name;
      // Strip embedded method suffixes (e.g. "CREATININE BY DRY CHEMISTRY" -> "Serum Creatinine" / "Creatinine")
      let paramLabel = rawParamLabel.replace(/\s+BY\s+(DRY\s+CHEMISTRY|ELISA|CLIA|IFCC|JAFFE'?S?|GOD[-\s]?POD|HEXOKINASE)\b/i, '').trim();
      if (/^total lipids?$/i.test(r.parameter_name.trim()) && !/direct|measured/i.test(r.method || '')) paramLabel += ' (estimated)';
      if (/^CREATININE$/i.test(paramLabel)) paramLabel = 'Serum Creatinine';

      // On Urine R/M, show reference intervals for Chemical & Microscopic rows (pH, Sp. Gravity, Albumin, Pus, RBC, Epithelial, etc.) while keeping Physical rows blank
      let urineRef = '';
      if (isUrineTest) {
        const rawRef = String(r.ref_range || '').trim();
        const isPhysicalBlank = /^(sample|quantity|colour|color|transperancy|transparency|deposits|remarks|advice)$/i.test(pLower);
        if (!isPhysicalBlank) {
          if (pLower === 'ph') urineRef = rawRef || '5.0 - 7.0';
          else if (pLower.includes('specific gravity') || pLower.includes('sp. gravity')) urineRef = rawRef || '1.000 - 1.030';
          else if (pLower.includes('epithelial')) urineRef = rawRef || '1 - 2';
          else urineRef = rawRef;
        }
      }

      const methodText = useInlineMethod ? String(r.method || '').trim() : '';
      rows.push({
        isSectionHeader: false,
        rawFlag: r.flag,
        isAbnormal,
        hasHighLowIndicator,
        printParamBold: Boolean(r.print_param_bold),
        printResultBold: Boolean(r.print_result_bold) || isBloodGrpNeg,
        valueText: valStr,
        methodText,
        cells: isSmearRow
          ? [paramLabel, { content: valStr, colSpan: 3 }]
          : [
              paramLabel,
              valStr,
              r.unit || '',
              isUrineTest ? urineRef : (r.ref_range || '').trim()
            ]
      });
    }

    if (rows.length === 0) continue;

    const groupInfo = getTestPrintGroup(t, rows.length);
    const manualBreak = pageBreakSet.has(t.id);
    if (printedAnyOnPage) {
      if (
        manualBreak ||
        (layoutMode === 'grouped' && (groupInfo.dedicated || currentPageDedicated || currentPageGroupKey !== groupInfo.groupKey))
      ) {
        startNewReportPage();
      }
    }

    const headerMeta = formatPremiumTestHeader(t);
    const metaParts = [];
    if (!isUrineTest && cc.print_department_sample_header !== false) {
      metaParts.push(`${sampleStyle ? "Specimen" : "Sample"}: ${headerMeta.sample}`);
    }
    if (cc.show_methods!==false && singleTestMethod) {
      metaParts.push(`Method: ${singleTestMethod}`);
    }
    const subtitleText = metaParts.join(sampleStyle ? ', ' : '  •  ');
    const titleBlockH = sampleStyle ? (subtitleText ? 11 : 7) : subtitleText ? 9.5 : 6.2;

    const rawTestNote = String(t.test_notes || '').trim();
    const isAdminNote = /^Price List Sr #/i.test(rawTestNote) || /^\(\s*Done On Fully Automated/i.test(rawTestNote);
    const pageH = doc.internal.pageSize.getHeight();
    const maxPageBodyH = pageH - bottomMargin - bodyStartY;
    const hasHistograms = Boolean(
      isCbcTest &&
      t.histograms &&
      ['wbc', 'rbc', 'plt'].some(k => String(t.histograms[k] || '').startsWith('data:image/'))
    );
    const estH = estimateTestSectionHeight(doc, rows, {
      isCbcTest,
      hasHistograms,
      interpretation: t.interpretation,
      rawTestNote,
      isAdminNote
    });
    // Move entire test + notes section to next page if it fits cleanly on one page and does not fit in remaining space here
    const fitsSinglePage = estH.total <= maxPageBodyH;
    const tableFitsSinglePage = estH.tableOnly <= maxPageBodyH;
    const neededHere = fitsSinglePage
      ? estH.total
      : tableFitsSinglePage
        ? estH.tableOnly + 6
        : Math.min(maxPageBodyH * 0.5, rows.length <= 4 ? 18 + rows.length * 6.8 : 34);
    if (printedAnyOnPage && cursorY + neededHere > pageH - bottomMargin) {
      startNewReportPage();
    }

    // Centered Test Title + Specimen/Method Subtitle (clean premium layout)
    doc.setFont(faces.heading || 'CenturyGothic', 'bold');
    doc.setFontSize(size('heading_pt',bodyFontSize+2,9,13));
    doc.setTextColor(0, 0, 0);
    doc.text(headerMeta.title, 103, cursorY + 3.7, { align: 'center' });
    if (isUrineTest) {
      const tw = doc.getTextWidth(headerMeta.title);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.32);
      doc.line(103 - tw / 2, cursorY + 4.5, 103 + tw / 2, cursorY + 4.5);
    }
    if (subtitleText) {
      doc.setFont(faces.heading || 'CenturyGothic', 'bold');
      doc.setFontSize(bodyFontSize - 0.8);
      doc.setTextColor(25, 25, 25);
      doc.text(subtitleText, 103, cursorY + 7.9, { align: 'center' });
    }
    cursorY += titleBlockH;

    const pagesBeforeTable = doc.getNumberOfPages();
    autoTable(doc, {
      startY: cursorY,
      margin: { top: bodyStartY, bottom: bottomMargin, left, right },
      rowPageBreak: 'avoid',
      columns: [
        { dataKey: 'param' },
        { dataKey: 'result' },
        { dataKey: 'unit' },
        { dataKey: 'ref' }
      ],
      columnStyles: {
        param: { cellWidth: 66 },
        result: { cellWidth: 42, cellPadding: { left: 5.5, top: 1.55, bottom: 1.55, right: 1.5 } },
        unit: { cellWidth: 22 },
        ref: { cellWidth: 210 - left - right - 130 }
      },
      body: rows.map(r => r.cells),
      theme: 'plain',
      styles: {
        font: faces.body || 'CenturyGothic',
        fontSize: bodyFontSize,
        fillColor: false,
        cellPadding: { top: gap, bottom: gap, left: 1.6, right: 1.6 },
        textColor: [0, 0, 0],
        lineWidth: 0
      },
      didParseCell(data) {
        if (data.section !== 'body') return;
        const rowMeta = rows[data.row.index];
        if (!rowMeta) return;

        if (sampleStyle) {
          if (rowMeta.isSectionHeader) data.cell.styles.font = faces.heading;
          else if (data.column.index === 0) {
            data.cell.styles.fontSize = bodyFontSize - 0.5;
            if (rowMeta.printParamBold) data.cell.styles.font = faces.parameter;
          }
          if (/[^\x20-\x7e]/.test(data.cell.text.join(''))) data.cell.styles.font = 'CenturyGothic';
        }
        if (rowMeta.isSectionHeader) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fontSize = bodyFontSize + 0.2;
          data.cell.styles.textColor = [0, 0, 0];
          data.cell.styles.fillColor = false;
          data.cell.styles.cellPadding = isCbcTest
            ? { top: 1.8, bottom: 0.9, left: 1.6, right: 1.6 }
            : { top: 2.8, bottom: 1.2, left: 1.6, right: 1.6 };
          data.cell.styles.lineWidth = 0;
          return;
        }

        const sizes=[size('parameter_pt',bodyFontSize-.5),size('result_pt',bodyFontSize,7.5,12),size('unit_pt',bodyFontSize),size('interval_pt',bodyFontSize)];
        data.cell.styles.fontSize=sizes[data.column.index]||bodyFontSize;
        if (data.column.index === 0) {
          if (rowMeta.printParamBold) {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.textColor = [0, 0, 0];
          }
          if (rowMeta.methodText) {
            data.cell.styles.cellPadding = isCbcTest
              ? { top: 0.95, bottom: 3.1, left: 1.6, right: 1.6 }
              : { top: 1.4, bottom: 4.1, left: 1.6, right: 1.6 };
            doc.setFont('CenturyGothic', 'normal');
            doc.setFontSize(methodSize);
            rowMeta.methodLines = doc.splitTextToSize(rowMeta.methodText, 62.8);
            data.cell.styles.cellPadding.bottom += (rowMeta.methodLines.length - 1) * 3.4;
          } else if (isCbcTest) {
            data.cell.styles.cellPadding = { top: 1.0, bottom: 1.0, left: 1.6, right: 1.6 };
          }
        } else if (isCbcTest && data.column.index !== 1) {
          data.cell.styles.cellPadding = { top: 1.0, bottom: 1.0, left: 1.6, right: 1.6 };
        }

        if (data.column.index === 1) {
          data.cell.styles.cellPadding = isCbcTest
            ? { top: 1.0, bottom: 1.0, left: 5.5, right: 1.6 }
            : { top: gap, bottom: gap, left: 5.5, right: 1.6 };
          const abnormalBold = cc.abnormality_style !== 'NORMAL';
          if ((rowMeta.isAbnormal && abnormalBold) || rowMeta.printResultBold) {
            data.cell.styles.fontStyle = 'bold';
            if (sampleStyle && data.cell.styles.font === faces.body) data.cell.styles.font = faces.heading;
            data.cell.styles.fontSize = sizes[1];
            data.cell.styles.textColor = [0, 0, 0];
          } else {
            data.cell.styles.fontStyle = 'normal';
            data.cell.styles.textColor = [0, 0, 0];
          }
        }
      },
      didDrawCell(data) {
        if (data.section === 'head' && data.row.index === 1) {
          const headerText = Array.isArray(data.cell.text) ? data.cell.text.join(' ').trim() : String(data.cell.text || '').trim();
          if (headerText) {
            doc.setFont('CenturyGothic', 'bold');
            doc.setFontSize(8.6);
            const padLeft = typeof data.cell.padding === 'function' ? data.cell.padding('left') : 1.6;
            const textX = data.cell.textPos?.x ?? (data.cell.x + padLeft);
            const textW = Math.min(doc.getTextWidth(headerText), data.cell.width - padLeft - 1);
            const lineY = (data.cell.textPos?.y ?? (data.cell.y + data.cell.height / 2 + 1.2)) + 0.9;
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.32);
            doc.line(textX, lineY, textX + textW, lineY);
          }
          return;
        }
        if (data.section !== 'body') return;
        const rowMeta = rows[data.row.index];
        if (!rowMeta) return;

        if (rowMeta.isSectionHeader) {
          if (data.column.index === 0 && rowMeta.sectionTitle) {
            doc.setFont(data.cell.styles.font, 'bold');
            doc.setFontSize(data.cell.styles.fontSize);
            const sx = data.cell.textPos?.x ?? (data.cell.x + 1.6);
            const sy = data.cell.y + data.cell.height - (isCbcTest ? 0.45 : 0.7);
            const sw = doc.getTextWidth(String(rowMeta.sectionTitle));
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.28);
            doc.line(sx, sy, sx + sw, sy);
          }
          return;
        }

        if (data.column.index === 0 && rowMeta.methodText) {
          doc.setFont('CenturyGothic', 'normal');
          doc.setFontSize(methodSize);
          doc.setTextColor(35, 45, 60);
          const mX = data.cell.x + 1.6;
          const lines = rowMeta.methodLines || [rowMeta.methodText];
          const mY = data.cell.y + data.cell.height - 0.65 - (lines.length - 1) * 3.4;
          doc.text(lines, mX, mY);
        }

        if (data.column.index === 1 && rowMeta.hasHighLowIndicator) {
          const midY = Math.min(data.cell.y + data.cell.height / 2, data.cell.y + 3.2);
          drawFlagLetter(doc, data.cell.x + 2.4, midY, rowMeta.rawFlag, bodyFontSize);
        }
        if (data.column.index === 1 && rowMeta.isAbnormal && cc.abnormality_style === 'BOLD_UNDERLINE') {
          const midY = Math.min(data.cell.y + data.cell.height / 2, data.cell.y + 3.2);
          doc.setFont(data.cell.styles.font, 'bold');
          doc.setFontSize(data.cell.styles.fontSize);
          const maxLineW = Math.min(doc.getTextWidth(String(rowMeta.valueText || '')), data.cell.width - 7);
          doc.setDrawColor(0, 0, 0);
          doc.setLineWidth(0.24);
          doc.line(data.cell.x + 5.5, midY + 1.4, data.cell.x + 5.5 + maxLineW, midY + 1.4);
        }
      },
      didDrawPage(data) {
        const pNum = doc.getCurrentPageInfo().pageNumber;
        if (data.pageNumber > 1 && !drawnHeaderPages.has(pNum)) {
          if (isLetterhead) {
            drawLifelongLetterheadPage1(doc, settings);
          }
          drawTopPatientHeader(doc, effectiveReg, headerStartY, barcodeUrl, 150, settings);
          drawPageColumnHeaderBar();
          drawnHeaderPages.add(pNum);
        }
      }
    });

    const pagesAfterTable = doc.getNumberOfPages();
    doc.setPage(pagesAfterTable);
    printedAnyOnPage = true;
    currentPageGroupKey = groupInfo.groupKey;
    currentPageDedicated = pagesAfterTable > pagesBeforeTable ? groupInfo.dedicated : groupInfo.dedicated;
    cursorY = doc.lastAutoTable.finalY + 1.8;

    let drewCbcAnalyzerLine = false;
    if (isCbcTest && t.histograms) {
      const graphItems = [
        { key: 'wbc', label: 'WBC Histogram' },
        { key: 'rbc', label: 'RBC Histogram' },
        { key: 'plt', label: 'PLT Histogram' }
      ].filter(g => {
        const u = String(t.histograms[g.key] || '');
        return u.startsWith('data:image/png') || u.startsWith('data:image/jpeg');
      });
      if (graphItems.length > 0) {
        const graphCardH = 20.5;
        if (cursorY + graphCardH + 3.0 > pageH - bottomMargin) {
          startNewReportPage();
        }
        // Place the 3 compact graphs on the bottom-right side (x = 96..192), aligned to the CBC end line
        const rightAreaW = 96.0;
        const rightStartX = 192.0 - rightAreaW;
        const gap = 2.25;
        const cardW = (rightAreaW - gap * (graphItems.length - 1)) / graphItems.length;
        const graphTopY = cursorY + 0.5;
        const graphBottomY = graphTopY + graphCardH;

        graphItems.forEach((g, idx) => {
          const x = rightStartX + idx * (cardW + gap);
          doc.setDrawColor(203, 213, 225);
          doc.setLineWidth(0.24);
          doc.roundedRect(x, graphTopY, cardW, graphCardH, 1.0, 1.0, 'S');
          doc.setFont('CenturyGothic', 'bold');
          doc.setFontSize(6.5);
          doc.setTextColor(51, 65, 85);
          doc.text(g.label, x + cardW / 2, graphTopY + 3.1, { align: 'center' });
          try {
            doc.addImage(t.histograms[g.key], 'PNG', x + 1.0, graphTopY + 3.8, cardW - 2.0, graphCardH - 4.5);
          } catch {}
        });

        // Align the Mindray analyzer note on the bottom-left flush with the bottom of the graphs
        doc.setFont('CenturyGothic', 'italic');
        doc.setFontSize(7.1);
        doc.setTextColor(71, 85, 105);
        doc.text('( Done On Fully Automated Mindray BC-20s Auto Hematology Analyzer )', 14, graphBottomY - 1.2);
        drewCbcAnalyzerLine = true;

        cursorY = graphBottomY + 1.2;
        printedAnyOnPage = true;
      }
    }

    if (isCbcTest && !drewCbcAnalyzerLine) {
      if (cursorY + 5 > pageH - bottomMargin) {
        startNewReportPage();
      }
      doc.setFont('CenturyGothic', 'italic');
      doc.setFontSize(7.4);
      doc.setTextColor(71, 85, 105);
      doc.text('( Done On Fully Automated Mindray BC-20s Auto Hematology Analyzer )', 14, cursorY + 1.5);
      cursorY += 5;
      printedAnyOnPage = true;
      currentPageGroupKey = groupInfo.groupKey;
      currentPageDedicated = groupInfo.dedicated;
    }

    if (t.interpretation && t.interpretation.trim()) {
      doc.setFont('CenturyGothic', 'italic');
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      const lines = doc.splitTextToSize(`Interpretation / Remarks: ${t.interpretation}`, NOTE_TEXT_WIDTH_MM);
      const interpNeeded = lines.length * 3.8 + 4;
      if (cursorY + interpNeeded > pageH - bottomMargin) {
        startNewReportPage();
        doc.setFont('CenturyGothic', 'italic');
        doc.setFontSize(7.8);
        doc.setTextColor(71, 85, 105);
      }
      cursorY += 2;
      for (const iLine of lines) {
        if (cursorY + 4.2 > pageH - bottomMargin) {
          startNewReportPage();
          doc.setFont('CenturyGothic', 'italic');
          doc.setFontSize(7.8);
          doc.setTextColor(71, 85, 105);
        }
        doc.text(iLine, 14, cursorY);
        cursorY += 3.8;
      }
      cursorY += 2;
      printedAnyOnPage = true;
      currentPageGroupKey = groupInfo.groupKey;
      currentPageDedicated = groupInfo.dedicated;
    } else {
      cursorY += 1.5;
    }

    if (!isCbcTest && cc.print_notes_on_report !== false && rawTestNote && !isAdminNote) {
      const paragraphs = rawTestNote.split(/\r?\n/);
      cursorY += 1.5;
      for (const para of paragraphs) {
        const trimmedPara = para.trim();
        if (!trimmedPara) {
          cursorY += 1.8;
          continue;
        }
        const isHeading = isTestNoteHeading(trimmedPara);
        const isBulletLine = /^[•·]\s*/.test(trimmedPara);
        const xOffset = isBulletLine ? 18 : 14;
        const wrapWidth = isBulletLine ? NOTE_TEXT_WIDTH_MM - 4 : NOTE_TEXT_WIDTH_MM;
        const applyNoteFont = () => {
          doc.setFont('CenturyGothic', isHeading ? 'bold' : 'normal');
          doc.setFontSize(isHeading ? 8.3 : 8.0);
          doc.setTextColor(isHeading ? 0 : 20, isHeading ? 0 : 20, isHeading ? 0 : 20);
        };
        applyNoteFont();
        const wrapped = doc.splitTextToSize(trimmedPara, wrapWidth);
        for (const wLine of wrapped) {
          if (cursorY + 4.4 > pageH - bottomMargin) {
            startNewReportPage();
            applyNoteFont();
          }
          doc.text(wLine, xOffset, cursorY);
          cursorY += 3.75;
        }
      }
      cursorY += 1.5;
      printedAnyOnPage = true;
      currentPageGroupKey = groupInfo.groupKey;
      currentPageDedicated = groupInfo.dedicated;
    }

    // Separator line after each individual test report ends
    if (cc.separator_line_merged !== false && cursorY + 2 <= pageH - bottomMargin) {
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.32);
      doc.line(14, cursorY + 1.0, 192, cursorY + 1.0);
      cursorY += 4.5;
    }
  }

  doc.setPage(doc.getNumberOfPages());
  const pageHeight = doc.internal.pageSize.getHeight();
  const isCbcOnly = tests.length > 0 && tests.every(t => /^CBC/i.test(t.test_code || t.test_name));

  // Print custom footer note (if any, excluding removed medico-legal boilerplate) on non-CBC-only reports
  const footerNoteText = (settings.report_footer_note || '').trim();
  if (!isCbcOnly && footerNoteText && !/not valid for medico-legal purpose/i.test(footerNoteText)) {
    doc.setFont('CenturyGothic', 'italic');
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    const noteLines = doc.splitTextToSize(footerNoteText, NOTE_TEXT_WIDTH_MM);
    const noteHeight = noteLines.length * 3.6 + 4;
    if (cursorY + noteHeight > pageHeight - bottomMargin) {
      startNewReportPage();
      doc.setFont('CenturyGothic', 'italic');
      doc.setFontSize(7.6);
      doc.setTextColor(71, 85, 105);
    }
    const noteY = cursorY + 2;
    doc.text(noteLines, 14, noteY);
    cursorY = noteY + noteLines.length * 3.6 + 2;
  }

  // End of report marker — strictly below all tables/notes (add clean page if near bottom margin instead of clamping into rows)
  if (cc.print_summary_line !== false) {
    if (cursorY + 5 > pageHeight - bottomMargin) {
      startNewReportPage();
    }
    doc.setFont('CenturyGothic', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(cc.summary_line_text || '*** END OF REPORT ***', 103, cursorY + 2.5, { align: 'center' });
  }

  // Draw signatures on all report pages
  if (cc.auto_signature_on_report !== false) {
    const reportPages = doc.getNumberOfPages();
    for (let i = 1; i <= reportPages; i++) {
      doc.setPage(i);
      drawSignaturesBlock(doc, settings, i, reportPages, isLetterhead);
    }
  }

  if(reg.partial_release){
    for(let i=1;i<=doc.getNumberOfPages();i++){
      doc.setPage(i);doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(135,65,10);
      doc.text('PARTIAL REPORT - VERIFIED TESTS ONLY',105,6,{align:'center'});
    }
  }
  // Optional Page 2: CONDITIONS OF REPORTING (strictly in With-Letterhead mode only, never Plain PDF)
  if (style === 'letterhead' && settings.include_conditions_page !== 0) {
    drawConditionsOfReportingPage(doc, settings);
  }

  markPractice(doc, settings);
  if (outputMode === 'arraybuffer') {
    return doc.output('arraybuffer');
  }
  if (outputMode === 'bloburl') {
    return doc.output('bloburl');
  }
  const suffix = isLetterhead ? 'Letterhead' : 'Plain';
  doc.save(`${reg.partial_release?"Partial_":""}${settings?.practice ? 'Practice_' : ''}${reg.lab_no}_${reg.patient_name.replace(/\s+/g, '_')}_${suffix}${reg.revision?"_R"+reg.revision:""}_Report.pdf`);
  return null;
}

const topRightLogoCache = new Map();

async function extractUpperRightLogo(dataUrl) {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  if (topRightLogoCache.has(dataUrl)) return topRightLogoCache.get(dataUrl);

  const cropped = await new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      try {
        const sx = Math.round(img.width * 0.78);
        const sy = 0;
        const sw = Math.round(img.width * 0.22);
        const sh = Math.round(img.height * 0.135);
        const canvas = document.createElement('canvas');
        canvas.width = sw;
        canvas.height = sh;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, sw, sh);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });

  if (cropped) topRightLogoCache.set(dataUrl, cropped);
  return cropped;
}

export async function generateBillPdf(reg, settings, style = 'letterhead', outputMode = 'download') {
  // Half of A4 in height: 210mm wide x 148.5mm high (A5 Landscape)
  const doc = new jsPDF({ orientation: 'l', unit: 'mm', format: [210, 148.5] });
  registerCenturyGothic(doc);
  doc.setFont('CenturyGothic', 'normal');
  const isLetterhead = style !== 'plain';
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const navy = hexToRgb(settings.letterhead_color || '#0c3b6a');
  const orange = hexToRgb(settings.accent_color || '#ea580c');
  const barcodeUrl = createBarcodeDataUrl(reg.barcode, 30, 1.4);
  const upperRightLogo = isLetterhead ? await extractUpperRightLogo(settings.custom_letterhead_data) : null;

  const drawHalfBillHeader = () => {
    if (isLetterhead) {
      // ONLY keep the upper-right side logo in Letterhead mode
      if (upperRightLogo) {
        doc.addImage(upperRightLogo, 'PNG', pageWidth - 31, 0, 31, 27);
      } else {
        drawMicroscopeEmblem(doc, pageWidth - 31, 4, 19, navy, orange, false);
      }
    }

    // Lab Name, Address, Phone, Email & Bill Title on top-left (included in both Plain & Letterhead)
    doc.setFont('CenturyGothic', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(settings.lab_name || 'Lifelong Clinical Laboratory', 12, 9.5);

    doc.setFont('CenturyGothic', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    doc.text(settings.address || 'Shop No. 2, First Floor, Smeet Residency, Cross Road, Amroli, Surat, Gujarat - 394107', 12, 14);
    doc.setFont('CenturyGothic', 'bold');
    doc.setTextColor(51, 65, 85);
    doc.text(`Phone : ${settings.phone || '97372 38112'}   |   E-mail : ${settings.email || 'lifelonglaboratory@gmail.com'}`, 12, 18.2);

    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('BILL / PAYMENT RECEIPT', 12, 23.5);

    doc.setDrawColor(214, 220, 228);
    doc.setLineWidth(0.3);
    doc.line(12, 25.5, isLetterhead ? pageWidth - 34 : pageWidth - 12, 25.5);

    // Compact Patient Box (y = 27.5 to 46.5, full width clear of upper-right logo)
    const bx = 12;
    const by = 27.5;
    const bw = pageWidth - 24;
    const bh = 19;
    doc.setFillColor(250, 251, 252);
    doc.setDrawColor(214, 220, 228);
    doc.roundedRect(bx, by, bw, bh, 1.5, 1.5, 'FD');

    doc.setFontSize(7.4);
    doc.setFont('CenturyGothic', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('Patient:', bx + 3, by + 4.8);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(8);
    doc.text(`${reg.title || ''} ${reg.patient_name}`.trim().slice(0, 28), bx + 18, by + 4.8);

    doc.setFontSize(7.3);
    doc.setTextColor(71, 85, 105);
    doc.setFont('CenturyGothic', 'bold');
    doc.text('Age / Sex:', bx + 3, by + 9.6);
    doc.setFont('CenturyGothic', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(`${reg.age} ${reg.age_unit || 'Years'} / ${reg.gender}`, bx + 18, by + 9.6);

    doc.setTextColor(71, 85, 105);
    doc.setFont('CenturyGothic', 'bold');
    doc.text('Ref. By:', bx + 3, by + 14.4);
    doc.setFont('CenturyGothic', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text((reg.referred_by_name || 'Self').slice(0, 28), bx + 18, by + 14.4);

    // Middle Column
    const mx = bx + 80;
    doc.setFont('CenturyGothic', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('Lab / Bill No:', mx, by + 4.8);
    doc.setTextColor(15, 23, 42);
    doc.text(reg.lab_no, mx + 20, by + 4.8);

    doc.setTextColor(71, 85, 105);
    doc.text('Bill Date:', mx, by + 9.6);
    doc.setFont('CenturyGothic', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(`${reg.reg_date} ${reg.reg_time || ''}`, mx + 20, by + 9.6);

    doc.setFont('CenturyGothic', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('Contact:', mx, by + 14.4);
    doc.setFont('CenturyGothic', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(reg.phone || '-', mx + 20, by + 14.4);

    if (barcodeUrl) {
      doc.addImage(barcodeUrl, 'PNG', bx + bw - 34, by + 2.2, 31, 14.5);
    }
  };

  drawHalfBillHeader();

  const tableStartY = 48.5;
  const billedList = (reg.bill_items && reg.bill_items.length > 0) ? reg.bill_items : (reg.tests || []);
  const testRows = billedList.map((t, idx) => [
    String(idx + 1),
    t.test_code,
    t.test_name,
    t.sample_type,
    formatPdfCurrency(t.price)
  ]);

  autoTable(doc, {
    startY: tableStartY,
    margin: { top: tableStartY, bottom: 16, left: 12, right: 12 },
    head: [['#', 'Code', 'Test / Investigation Name', 'Sample', 'Amount']],
    body: testRows,
    theme: 'plain',
    styles: {
      fontSize: 7.6,
      cellPadding: 1.35,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: { bottom: 0.2 }
    },
    headStyles: {
      fillColor: [243, 244, 246],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7.4,
      lineColor: [203, 213, 225],
      lineWidth: { top: 0.25, bottom: 0.3 }
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 24 },
      3: { cellWidth: 34 },
      4: { cellWidth: 28, halign: 'right', fontStyle: 'bold' }
    },
    didDrawPage(data) {
      if (data.pageNumber > 1) {
        drawHalfBillHeader();
      }
    }
  });

  let y = doc.lastAutoTable.finalY + 3.5;
  if (y + 30 > pageHeight - 13) {
    doc.addPage();
    drawHalfBillHeader();
    y = tableStartY;
  }

  const cardH = 27;
  const cardWLeft = 104;
  doc.setFillColor(250, 251, 252);
  doc.setDrawColor(214, 220, 228);
  doc.setLineWidth(0.3);
  doc.roundedRect(12, y, cardWLeft, cardH, 1.5, 1.5, 'FD');

  doc.setFont('CenturyGothic', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text('PAYMENT & DISCOUNT DETAILS', 15, y + 4.5);

  doc.setFont('CenturyGothic', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(51, 65, 85);
  doc.text(`Mode: ${reg.payment_mode}  |  Cash: ${formatPdfCurrency(reg.cash_paid)}  |  Online: ${formatPdfCurrency(reg.online_paid)}`, 15, y + 9.2);
  if (reg.payment_ref) {
    doc.text(`Ref: ${reg.payment_ref}`.slice(0, 56), 15, y + 13.5);
  }
  if (Number(reg.discount_amount) > 0) {
    doc.text(`Less By: ${reg.less_by || 'Authorized'}${reg.discount_reason ? ' (' + reg.discount_reason + ')' : ''}`.slice(0, 58), 15, y + 18);
  }
  doc.setFont('CenturyGothic', 'bold');
  doc.setTextColor(reg.due_amount > 0 ? 185 : 21, reg.due_amount > 0 ? 28 : 128, reg.due_amount > 0 ? 28 : 61);
  doc.text(`Status: ${reg.payment_mode === 'FOC' ? 'FOC (Free Of Cost)' : reg.payment_status}`, 15, y + 23.2);

  const adjusted=Number(reg.refunded||0)+Number(reg.credit_issued||0);
  if(adjusted||reg.credit_used){
    doc.setFontSize(7);
    doc.text('Refund '+formatPdfCurrency(reg.refunded||0)+' / Credit issued '+formatPdfCurrency(reg.credit_issued||0)+' / Used '+formatPdfCurrency(reg.credit_used||0),15,y+27);
  }
  // Totals Card on Right
  const totX = 120;
  const totW = pageWidth - 12 - totX;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(totX, y, totW, cardH, 1.5, 1.5, 'FD');

  const lineRow = (label, val, rowY, bold = false, color = [30, 41, 59]) => {
    doc.setFont('CenturyGothic', bold ? 'bold' : 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...color);
    doc.text(label, totX + 3.5, rowY);
    doc.text(val, pageWidth - 15.5, rowY, { align: 'right' });
  };

  lineRow('Gross Total:', formatPdfCurrency(reg.gross_total), y + 4.8);
  lineRow(adjusted?"Discount + adjustments:":`Discount (${reg.discount_pct || 0}%):`, `- ${formatPdfCurrency(Number(reg.discount_amount||0)+adjusted)}`, y + 9.2, false, [180, 83, 9]);
  doc.setDrawColor(214, 220, 228);
  doc.line(totX + 3, y + 11.2, pageWidth - 15, y + 11.2);
  lineRow('Net Payable:', formatPdfCurrency(reg.net_amount), y + 15.2, true, [15, 23, 42]);
  lineRow('Total Paid:', formatPdfCurrency(reg.paid_amount), y + 19.6, true, [21, 128, 61]);
  lineRow(
    'Balance Due:',
    formatPdfCurrency(reg.due_amount),
    y + 24.2,
    true,
    reg.due_amount > 0 ? [185, 28, 28] : [21, 128, 61]
  );

  // Clean bottom footer line on every page of the Half-A4 bill
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(12, pageHeight - 10, pageWidth - 12, pageHeight - 10);

    doc.setFont('CenturyGothic', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text('(Proudly independent, We have no other branches.)  |  24x7 Emergency Service', 12, pageHeight - 5.5);

    doc.setFont('CenturyGothic', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    if (!settings.practice) doc.text(settings.pathologist_name || 'Authorized Signatory', pageWidth - 12, pageHeight - 5.5, { align: 'right' });
  }

  markPractice(doc, settings);
  if (outputMode === 'arraybuffer') {
    return doc.output('arraybuffer');
  }
  if (outputMode === 'bloburl') {
    return doc.output('bloburl');
  }
  const suffix = isLetterhead ? 'Letterhead' : 'Plain';
  doc.save(`${settings?.practice ? 'Practice_' : ''}${reg.lab_no}_Bill_${reg.patient_name.replace(/\s+/g, '_')}_${suffix}.pdf`);
  return null;
}

function toReadableSmallTitle(str) {
  const preserveAcronyms = new Set([
    'CBC', 'FBS', 'PPBS', 'PP2BS', 'RBS', 'ESR', 'AEC', 'LFT', 'RFT', 'KFT', 'TFT', 'FTFT',
    'TSH', 'T3', 'T4', 'FT3', 'FT4', 'HIV', 'HBSAG', 'HCV', 'VDRL', 'CRP', 'HS-CRP', 'HSCRP',
    'PT', 'INR', 'APTT', 'LDH', 'BUN', 'SGPT', 'SGOT', 'ALT', 'AST', 'GGT', 'ALP', 'EGFR',
    'HBA1C', 'OGTT', 'GTT', 'UPT', 'BT', 'CT', 'MCH', 'MCV', 'MCHC', 'MPV', 'PDW', 'RDW',
    'RA', 'RF', 'ASO', 'ANA', 'PSA', 'B12', 'D3', 'RH', 'AB', 'NS1', 'IGG', 'IGM', 'PCR', 'MP'
  ]);
  return String(str || '')
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map(word => {
      const bare = word.replace(/[^a-zA-Z0-9-]/g, '').toUpperCase();
      if (bare && preserveAcronyms.has(bare)) return word.toUpperCase();
      if (/^(mr|mrs|ms|dr)\.?$/i.test(word)) {
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      }
      return word.toLowerCase().replace(/(^|[/(-])([a-z])/g, (_, pre, ch) => `${pre}${ch.toUpperCase()}`);
    })
    .join(' ');
}

function getReadableStickerTestLabel(t) {
  const rawName = String(t.test_name || t.test_code || '').trim();
  const code = String(t.test_code || '').toUpperCase().trim();
  if (!rawName) return code;
  if (code === 'LFT' || /LFT\s*\(/i.test(rawName)) return 'LFT (Liver Function)';
  if (code === 'RFTURCRTPR' || /RFT\s*\(/i.test(rawName)) return 'RFT (Renal Function)';
  if (code === 'RARFQUANTA') return 'RA Factor (Quant.)';
  if (code === 'IRONDEFICI') return 'Iron Deficiency Profile';
  if (code === 'T3T4TSH' || code === 'TFT') return 'Thyroid (T3, T4, TSH)';
  if (code === 'BLOODGROUP') return 'Blood Group & Rh';
  if (code === 'HIVRAPID') return 'HIV I & II';
  if (code === 'HBSAGRAPID') return 'HBsAg';
  return toReadableSmallTitle(rawName);
}

export const BARCODE_SHEET_PRESETS = {
  '24': {
    id: '24',
    label: 'Saco 24 Labels (3×8 • 64×34mm)',
    cols: 3,
    rows: 8,
    labelW: 64.0,
    labelH: 34.0,
    topMargin: 12.5,
    leftMargin: 7.0,
    colGap: 2.0,
    rowGap: 0
  },
  '16': {
    id: '16',
    label: 'Saco 16 Labels (2×8 • 99×34mm)',
    cols: 2,
    rows: 8,
    labelW: 99.1,
    labelH: 34.0,
    topMargin: 12.5,
    leftMargin: 4.5,
    colGap: 2.8,
    rowGap: 0
  },
  '40': {
    id: '40',
    label: 'Saco 40 Labels (4×10 • 52.5×29.7mm)',
    cols: 4,
    rows: 10,
    labelW: 52.5,
    labelH: 29.7,
    topMargin: 0,
    leftMargin: 0,
    colGap: 0,
    rowGap: 0
  },
  '65': {
    id: '65',
    label: 'Saco 65 Labels (5×13 • 38.1×21.2mm)',
    cols: 5,
    rows: 13,
    labelW: 38.1,
    labelH: 21.2,
    topMargin: 10.7,
    leftMargin: 4.8,
    colGap: 2.5,
    rowGap: 0
  },
  '12': {
    id: '12',
    label: 'Saco 12 Labels (2×6 • 99×44mm)',
    cols: 2,
    rows: 6,
    labelW: 99.1,
    labelH: 44.0,
    topMargin: 16.5,
    leftMargin: 4.5,
    colGap: 2.8,
    rowGap: 0
  }
};

export function generateBarcodePdf(reg, settings, outputMode = 'download', barcodeOptions = {}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  registerCenturyGothic(doc);
  doc.setFont('CenturyGothic', 'normal');
  const barcodeUrl = createBarcodeDataUrl(reg.barcode, 44, 2.0);
  const readablePatient = toReadableSmallTitle(`${reg.title || ''} ${reg.patient_name || ''}`.trim());

  const presetKey = barcodeOptions.presetId || '24';
  const baseLayout = BARCODE_SHEET_PRESETS[presetKey] || BARCODE_SHEET_PRESETS['24'];
  const custom = barcodeOptions.customLayout || {};
  const layout = presetKey === 'custom'
    ? {
        cols: Math.max(1, Math.min(8, Number(custom.cols || 3))),
        rows: Math.max(1, Math.min(20, Number(custom.rows || 8))),
        labelW: Math.max(20, Math.min(200, Number(custom.labelW || 64))),
        labelH: Math.max(15, Math.min(140, Number(custom.labelH || 34))),
        topMargin: Math.max(0, Number(custom.topMargin ?? 12.5)),
        leftMargin: Math.max(0, Number(custom.leftMargin ?? 7.0)),
        colGap: Math.max(0, Number(custom.colGap ?? 2.0)),
        rowGap: Math.max(0, Number(custom.rowGap ?? 0))
      }
    : baseLayout;

  const showBorders = Boolean(barcodeOptions.showBorders);

  const sourceList = (reg.tests && reg.tests.length > 0) ? reg.tests : (reg.bill_items || []);
  const labels = [];
  for (const t of sourceList) {
    const label = getReadableStickerTestLabel(t);
    if (label && !labels.includes(label)) labels.push(label);
  }
  const allTestNames = labels.length > 0 ? labels.join(', ') : 'General';

  const perPage = layout.cols * layout.rows;
  const cardW = layout.labelW;
  const cardH = layout.labelH;
  const padX = cardW < 55 ? 2.0 : 3.2;
  const padY = cardH < 25 ? 1.8 : 2.8;

  const positions = labelSlots(barcodeOptions, perPage);
  for (let i = 0; i < positions.length; i++) {
    const globalSlot = positions[i] - 1;
    const pageIdx = Math.floor(globalSlot / perPage);
    while (doc.getNumberOfPages() <= pageIdx) {
      doc.addPage();
    }
    doc.setPage(pageIdx + 1);

    const slotInPage = globalSlot % perPage;
    const col = slotInPage % layout.cols;
    const row = Math.floor(slotInPage / layout.cols);

    const x = layout.leftMargin + col * (cardW + layout.colGap);
    const y = layout.topMargin + row * (cardH + layout.rowGap);

    if (showBorders) {
      doc.setDrawColor(180, 192, 206);
      doc.setLineWidth(0.25);
      doc.roundedRect(x, y, cardW, cardH, 1.5, 1.5, 'S');
    }

    const innerW = cardW - padX * 2;
    const patientFont = cardW < 45 ? 5.6 : cardW < 70 ? 6.6 : 7.5;
    const metaFont = cardW < 45 ? 5.0 : cardW < 70 ? 5.8 : 6.4;
    const testFont = cardH < 24 ? 4.7 : cardW < 60 ? 5.3 : 6.1;

    // Top Line: Readable Patient Name (+ Date on right for wide stickers)
    doc.setFont('CenturyGothic', 'bold');
    doc.setFontSize(patientFont);
    doc.setTextColor(15, 23, 42);
    const maxNameChars = cardW < 45 ? 19 : cardW < 70 ? 24 : 30;
    doc.text(readablePatient.slice(0, maxNameChars), x + padX, y + padY + 2.2);

    if (cardW >= 65) {
      doc.setFont('CenturyGothic', 'normal');
      doc.setFontSize(metaFont - 0.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`${reg.reg_date || ''}`, x + cardW - padX, y + padY + 2.2, { align: 'right' });
    }

    // Sub-line: Lab ID & Age/Sex (No Sample Type)
    doc.setFont('CenturyGothic', 'normal');
    doc.setFontSize(metaFont);
    doc.setTextColor(51, 65, 85);
    const subY = y + padY + (cardH < 24 ? 4.8 : 5.6);
    doc.text(
      `Lab ID: ${reg.lab_no} | ${reg.age}${reg.age_unit?.[0] || 'Y'}/${reg.gender?.[0] || ''}`,
      x + padX,
      subY
    );

    // Barcode PNG centered cleanly (no Sample Type box)
    const barTop = subY + 1.1;
    const maxBarH = cardH < 24 ? 7.5 : cardH < 32 ? 10.5 : 13.0;
    const barH = Math.min(maxBarH, Math.max(6.5, cardH * 0.35));
    const barW = Math.min(innerW, Math.max(36, cardW * 0.78));
    const barX = x + (cardW - barW) / 2;
    if (barcodeUrl) {
      doc.addImage(barcodeUrl, 'PNG', barX, barTop, barW, barH);
    }

    // Bottom: Small readable Test Names inside sticker bounds
    const testsStartY = barTop + barH + (cardH < 24 ? 2.1 : 2.8);
    const remainingH = (y + cardH - 1.2) - testsStartY;
    if (remainingH >= 1.5) {
      doc.setFont('CenturyGothic', 'normal');
      doc.setFontSize(testFont);
      doc.setTextColor(30, 41, 59);
      const lineStep = testFont * 0.42;
      const maxFitLines = Math.max(1, Math.floor((remainingH + lineStep * 0.6) / lineStep));
      let lines = doc.splitTextToSize(`Tests: ${allTestNames}`, innerW);
      if (lines.length > maxFitLines) {
        lines = lines.slice(0, maxFitLines);
        const last = lines[maxFitLines - 1];
        lines[maxFitLines - 1] = last.length > 3 ? `${last.slice(0, -3)}...` : last;
      }
      lines.forEach((line, lIdx) => {
        doc.text(line, x + padX, testsStartY + lIdx * lineStep);
      });
    }
  }

  markPractice(doc, settings);
  if (outputMode === 'arraybuffer') {
    return doc.output('arraybuffer');
  }
  if (outputMode === 'bloburl') {
    return doc.output('bloburl');
  }
  doc.save(`${settings?.practice ? 'Practice_' : ''}${reg.lab_no}_Barcode_Stickers.pdf`);
  return null;
}
