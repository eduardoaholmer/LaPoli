/**
 * Texto de uma receita em PDF ou foto, lido no próprio aparelho.
 * - PDF com texto: pdf.js, sem internet.
 * - Foto ou PDF escaneado: reconhecimento de texto (Tesseract). Na primeira vez baixa o leitor e o
 *   dicionário de português e inglês (cerca de 15 MB); a foto não sai do aparelho.
 * As bibliotecas só carregam quando a função é chamada, para não pesar na abertura do app.
 */

export type ImportProgress = (message: string, fraction?: number) => void;

interface PdfTextItem {
  str: string;
  transform: number[];
  hasEOL?: boolean;
}

const loadPdf = async () => {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
};

/** Junta os pedaços de texto de uma página em linhas, pela altura de cada pedaço. */
export const linesFromItems = (items: PdfTextItem[]): string[] => {
  const rows: { y: number; parts: { x: number; s: string }[] }[] = [];
  items.forEach(it => {
    if (!it.str) return;
    const x = it.transform[4];
    const y = it.transform[5];
    const row = rows.find(r => Math.abs(r.y - y) < 3);
    if (row) row.parts.push({ x, s: it.str });
    else rows.push({ y, parts: [{ x, s: it.str }] });
  });
  return rows
    .sort((a, b) => b.y - a.y)
    .map(r =>
      r.parts
        .sort((a, b) => a.x - b.x)
        .map(p => p.s)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean);
};

export interface PdfText {
  text: string;
  pages: number;
  scanned: boolean; // quase sem texto: provavelmente escaneado (precisa ler as imagens)
}

export const pdfText = async (file: Blob, progress?: ImportProgress): Promise<PdfText> => {
  progress?.('Abrindo o PDF…');
  const pdfjs = await loadPdf();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    progress?.(`Lendo a página ${i} de ${doc.numPages}…`, i / doc.numPages);
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    out.push(linesFromItems(content.items as PdfTextItem[]).join('\n'));
  }
  const text = out.join('\n\n').trim();
  return { text, pages: doc.numPages, scanned: text.replace(/\s/g, '').length < 40 * doc.numPages };
};

/** Cada página do PDF como imagem (para ler o texto de um PDF escaneado). */
const pdfPageImages = async (file: Blob, progress?: ImportProgress, maxPages = 12): Promise<HTMLCanvasElement[]> => {
  const pdfjs = await loadPdf();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const canvases: HTMLCanvasElement[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
    progress?.(`Preparando a página ${i}…`);
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
    canvases.push(canvas);
  }
  return canvases;
};

/** Lê o texto de fotos (ou das páginas de um PDF escaneado). Precisa de internet só na primeira vez. */
export const ocrText = async (sources: (Blob | HTMLCanvasElement)[], progress?: ImportProgress): Promise<string> => {
  progress?.('Baixando o leitor de texto (só na primeira vez)…');
  const { createWorker } = await import('tesseract.js');
  let current = 0;
  const worker = await createWorker(['por', 'eng'], 1, {
    logger: m => {
      if (m.status === 'recognizing text') progress?.(`Lendo o texto ${sources.length > 1 ? `(${current + 1} de ${sources.length})` : ''}…`, (current + m.progress) / sources.length);
    }
  });
  try {
    const parts: string[] = [];
    for (const src of sources) {
      const { data } = await worker.recognize(src);
      parts.push(data.text.trim());
      current++;
    }
    return parts.join('\n\n');
  } finally {
    await worker.terminate();
  }
};

/** Texto de um arquivo qualquer de receita: PDF (com ou sem texto), imagem ou texto puro. */
export const textFromFile = async (file: File, progress?: ImportProgress): Promise<{ text: string; how: 'pdf' | 'ocr' | 'texto' }> => {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const pdf = await pdfText(file, progress);
    if (!pdf.scanned) return { text: pdf.text, how: 'pdf' };
    const pages = await pdfPageImages(file, progress);
    return { text: await ocrText(pages, progress), how: 'ocr' };
  }
  if (file.type.startsWith('image/')) return { text: await ocrText([file], progress), how: 'ocr' };
  return { text: await file.text(), how: 'texto' };
};

/** Arruma o texto lido por OCR: hífen de fim de linha, espaços, "Cl:" no lugar de "C1:", "C1O:" no lugar de "C10:". */
export const tidyOcr = (text: string): string =>
  text
    .replace(/-\n(?=\p{Ll})/gu, '')
    .replace(/^([CR])[lI|](?=\s*[:\d])/gm, '$11')
    .replace(/^([CR]\d)[oO](?=\s*:)/gm, '$10')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
