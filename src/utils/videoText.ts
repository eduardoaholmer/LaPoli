import { ocrText, tidyOcr, type ImportProgress } from './importText';
import { screenTextLines } from '../calculations/referenceSummary';

/**
 * Texto que aparece num vídeo (letreiros, receita escrita na tela), lido no próprio aparelho: o app tira
 * quadros a cada poucos segundos e passa cada um pelo leitor de texto (o mesmo da foto da receita).
 * Nada sai do aparelho e não usa inteligência artificial paga.
 */

const waitFor = (el: HTMLMediaElement, event: string, ms = 10000) =>
  new Promise<void>((resolve, reject) => {
    const done = (fn: () => void) => () => {
      window.clearTimeout(timer);
      el.removeEventListener(event, ok);
      el.removeEventListener('error', fail);
      fn();
    };
    const ok = done(resolve);
    const fail = done(() => reject(new Error('O aparelho não conseguiu abrir este vídeo.')));
    const timer = window.setTimeout(done(() => reject(new Error(`O vídeo demorou para responder (${event}).`))), ms);
    el.addEventListener(event, ok);
    el.addEventListener('error', fail);
  });

const SIG = 48;
/** Miniatura em tons de cinza (48 de largura), para comparar quadros sem ler o texto de novo. */
const signature = (frame: HTMLCanvasElement): Uint8ClampedArray => {
  const w = SIG;
  const h = Math.max(1, Math.round((SIG * frame.height) / frame.width));
  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const ctx = small.getContext('2d', { willReadFrequently: true });
  if (!ctx) return new Uint8ClampedArray(w * h);
  ctx.drawImage(frame, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const gray = new Uint8ClampedArray(w * h);
  for (let i = 0; i < gray.length; i++) gray[i] = (rgba[i * 4] * 3 + rgba[i * 4 + 1] * 6 + rgba[i * 4 + 2]) / 10;
  return gray;
};
/**
 * Quanto do quadro mudou: a fração de pontos da miniatura que mudou de verdade. A média enganaria: um
 * letreiro novo sobre fundo liso muda pouco a média, mas muda muito os pontos onde está o texto.
 */
export const changedShare = (a: Uint8ClampedArray, b: Uint8ClampedArray): number => {
  if (a.length !== b.length || !a.length) return 1;
  let changed = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 24) changed++;
  return changed / a.length;
};

/** Quadros do vídeo a cada `every` segundos (no máximo `max`), pulando os quase iguais ao anterior. */
export const videoFrames = async (blob: Blob, { every = 2, max = 24, width = 960 } = {}): Promise<HTMLCanvasElement[]> => {
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  try {
    await waitFor(video, 'loadedmetadata');
    // o iPhone só desenha o quadro no canvas depois que o vídeo tocou uma vez
    await video.play().catch(() => undefined);
    video.pause();
    let duration = video.duration;
    if (!Number.isFinite(duration)) {
      // vídeos gravados por alguns apps não informam a duração: pular para o fim faz o navegador calcular
      video.currentTime = 1e7;
      await waitFor(video, 'seeked').catch(() => undefined);
      duration = Number.isFinite(video.duration) ? video.duration : video.currentTime;
    }
    if (!duration || !video.videoWidth) return [];
    const step = Math.max(every, duration / max);
    const scale = Math.min(1, width / video.videoWidth);
    const w = Math.round(video.videoWidth * scale);
    const h = Math.round(video.videoHeight * scale);
    const frames: HTMLCanvasElement[] = [];
    let last: Uint8ClampedArray | null = null;
    for (let t = Math.min(0.5, duration / 2); t < duration && frames.length < max; t += step) {
      video.currentTime = t;
      await waitFor(video, 'seeked');
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) break;
      ctx.drawImage(video, 0, 0, w, h);
      const sig = signature(canvas);
      if (last && changedShare(last, sig) < 0.004) continue; // o mesmo letreiro: não precisa ler de novo
      last = sig;
      frames.push(canvas);
    }
    return frames;
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
};

/** Texto da tela de um vídeo (ou de uma imagem), já sem ruído e sem linhas repetidas. */
export const screenText = async (file: Blob, progress?: ImportProgress): Promise<string> => {
  let sources: (Blob | HTMLCanvasElement)[] = [file];
  if (!file.type.startsWith('image/')) {
    progress?.('Separando os quadros do vídeo…');
    sources = await videoFrames(file);
    if (!sources.length) return '';
  }
  const raw = await ocrText(sources, progress);
  return screenTextLines(tidyOcr(raw)).join('\n');
};
