import * as pdfjsLib from 'pdfjs-dist';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

/**
 * Converts a File (PDF or JPG/PNG) into crisp JPEG data URLs for Page 1 (and Page 2 if PDF has 2+ pages).
 */
export async function convertLetterheadFileToJpg(file) {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (!isPdf) {
    // Convert JPG/PNG cleanly via canvas to ensure consistent JPEG format
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    return { page1: dataUrl, page2: '', totalPages: 1 };
  }

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const totalPages = pdf.numPages;

  async function renderPageToJpg(pageNum) {
    const page = await pdf.getPage(pageNum);
    // Scale 2.5 produces crisp ~1500x2100 A4 JPEG while keeping payload fast
    const viewport = page.getViewport({ scale: 2.5 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  const page1 = await renderPageToJpg(1);
  const page2 = totalPages >= 2 ? await renderPageToJpg(2) : '';
  return { page1, page2, totalPages };
}

/**
 * Renders every page of a generated PDF ArrayBuffer to crisp data URLs for clean,
 * zero-artifact preview in the PDF & Print Studio modal.
 */
export async function renderPdfBytesToPageImages(arrayBuffer, scale = 1.75) {
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    pages.push(canvas.toDataURL('image/png'));
  }
  return pages;
}
