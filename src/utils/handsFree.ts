import { useEffect, useRef, useState } from 'react';

/**
 * Controles de mãos ocupadas para o modo crochê. Tudo é recurso do próprio navegador:
 * - tela acesa (Wake Lock);
 * - leitura em voz alta (speechSynthesis), sem internet;
 * - comandos de voz (reconhecimento de fala): no iPhone e no Android o navegador manda o áudio para o
 *   serviço de voz da Apple ou do Google, então precisa de internet;
 * - pedal Bluetooth e teclado: chegam como teclas (setas, Page Down, espaço);
 * - relógio e fone: os botões de música (próxima/anterior) via Media Session, enquanto um áudio
 *   silencioso toca. Funciona no iPhone com relógios que controlam a música do celular.
 */

export type HandsFreeCommand = 'next' | 'prev' | 'count' | 'uncount' | 'read' | 'pause' | 'resume';

// ---------- Tela acesa ----------

type WakeLockSentinelLike = { release: () => Promise<void>; released?: boolean };

export const wakeLockSupported = (): boolean => typeof navigator !== 'undefined' && 'wakeLock' in navigator;

export const useWakeLock = (enabled: boolean): boolean => {
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!enabled || !wakeLockSupported()) return;
    let lock: WakeLockSentinelLike | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        lock = await (navigator as unknown as { wakeLock: { request: (t: 'screen') => Promise<WakeLockSentinelLike> } }).wakeLock.request('screen');
        if (cancelled) lock.release();
        else setActive(true);
      } catch {
        setActive(false);
      }
    };
    // o navegador solta a tela quando o app sai de cena; volta a pedir quando ele reaparece
    const onVisible = () => document.visibilityState === 'visible' && request();
    request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      lock?.release().catch(() => undefined);
      setActive(false);
    };
  }, [enabled]);
  return active;
};

// ---------- Voz alta ----------

export const speechSupported = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window;

let speakingUntil = 0;
/** Enquanto o app fala (e logo depois), o reconhecimento de voz ignora o que ouve: não obedece a si mesmo. */
export const isAppSpeaking = (): boolean => Date.now() < speakingUntil || (speechSupported() && window.speechSynthesis.speaking);

const ptVoice = (): SpeechSynthesisVoice | undefined => {
  const voices = window.speechSynthesis.getVoices();
  return voices.find(v => v.lang === 'pt-BR') ?? voices.find(v => v.lang.toLowerCase().startsWith('pt'));
};

export const speak = (text: string, rate = 0.95): void => {
  if (!speechSupported() || !text.trim()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'pt-BR';
  u.rate = rate;
  const voice = ptVoice();
  if (voice) u.voice = voice;
  speakingUntil = Date.now() + 1500 + text.length * 90;
  u.onend = () => (speakingUntil = Date.now() + 700);
  synth.speak(u);
};

export const stopSpeaking = (): void => {
  if (speechSupported()) window.speechSynthesis.cancel();
};

// ---------- Comandos de voz ----------

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}

const Recognition = (): (new () => RecognitionLike) | undefined =>
  typeof window === 'undefined' ? undefined : ((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => RecognitionLike) | undefined;

export const voiceSupported = (): boolean => !!Recognition();

/**
 * Ouve uma frase só (o microfone do Consultor). `onEnd` recebe o motivo quando não deu para ouvir.
 * Devolve a função que para de ouvir, ou null quando o aparelho não reconhece fala.
 */
export const listenOnce = (onText: (text: string) => void, onEnd: (error?: string) => void): (() => void) | null => {
  const Ctor = Recognition();
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = 'pt-BR';
  rec.continuous = false;
  rec.interimResults = false;
  let error: string | undefined;
  rec.onresult = e => {
    const heard = e.results[e.results.length - 1]?.[0]?.transcript?.trim();
    if (heard) onText(heard);
  };
  rec.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') error = 'O navegador não deixou usar o microfone. Libere o microfone para este site nas configurações.';
    else if (e.error === 'network') error = 'Para ouvir a pergunta, o reconhecimento de fala do aparelho precisa de internet. Você pode digitar.';
    else if (e.error === 'no-speech') error = 'Não ouvi nada. Toque no microfone e fale a pergunta.';
  };
  rec.onend = () => onEnd(error);
  try {
    rec.start();
  } catch {
    return null;
  }
  return () => {
    try {
      rec.stop();
    } catch {
      /* já parado */
    }
  };
};

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** O que foi dito → comando. "próxima", "volta", "repete", "conta", "pausa", "continua". */
export const commandFromSpeech = (heard: string): HandsFreeCommand | null => {
  const t = ` ${strip(heard)} `;
  if (/\b(proxim[oa]|avanca|avancar|seguinte|pronto|pronta|feito|next)\b/.test(t)) return 'next';
  if (/\b(volta|voltar|anterior|back)\b/.test(t)) return 'prev';
  if (/\b(desconta|menos um|menos uma|tira um)\b/.test(t)) return 'uncount';
  if (/\b(conta|contar|mais um|mais uma|marca|marcar)\b/.test(t)) return 'count';
  if (/\b(repete|repetir|ler|le|leia|de novo|qual|repeat|read)\b/.test(t)) return 'read';
  if (/\b(pausa|pausar|parar|para|intervalo)\b/.test(t)) return 'pause';
  if (/\b(continua|continuar|comeca|comecar|retoma|retomar|voltei)\b/.test(t)) return 'resume';
  return null;
};

/** Escuta enquanto `enabled`; reinicia sozinho quando o navegador encerra a escuta. */
export const useVoiceCommands = (enabled: boolean, onCommand: (c: HandsFreeCommand) => void, onFail: (reason: string) => void): void => {
  const handler = useRef(onCommand);
  const fail = useRef(onFail);
  useEffect(() => {
    handler.current = onCommand;
    fail.current = onFail;
  });
  useEffect(() => {
    const Ctor = Recognition();
    if (!enabled || !Ctor) return;
    let stopped = false;
    let rec: RecognitionLike | null = null;
    let restartTimer = 0;
    const begin = () => {
      if (stopped) return;
      rec = new Ctor();
      rec.lang = 'pt-BR';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = e => {
        if (isAppSpeaking()) return;
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (!r.isFinal) continue;
          const cmd = commandFromSpeech(r[0].transcript);
          if (cmd) handler.current(cmd);
        }
      };
      rec.onerror = e => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          stopped = true;
          fail.current('O navegador não deixou usar o microfone. Libere o microfone para este site nas configurações.');
        } else if (e.error === 'network') {
          stopped = true;
          fail.current('Os comandos de voz precisam de internet neste aparelho.');
        }
      };
      rec.onend = () => {
        if (!stopped) restartTimer = window.setTimeout(begin, 300);
      };
      try {
        rec.start();
      } catch {
        restartTimer = window.setTimeout(begin, 1000);
      }
    };
    begin();
    return () => {
      stopped = true;
      window.clearTimeout(restartTimer);
      try {
        rec?.abort();
      } catch {
        /* já parado */
      }
    };
  }, [enabled]);
};

// ---------- Pedal e teclado ----------

const KEYS: Record<string, HandsFreeCommand> = {
  ArrowRight: 'next',
  PageDown: 'next',
  ' ': 'next',
  Enter: 'next',
  MediaTrackNext: 'next',
  n: 'next',
  ArrowLeft: 'prev',
  PageUp: 'prev',
  Backspace: 'prev',
  MediaTrackPrevious: 'prev',
  p: 'prev',
  ArrowUp: 'count',
  '+': 'count',
  '=': 'count',
  ArrowDown: 'uncount',
  '-': 'uncount',
  r: 'read',
  l: 'read',
  MediaPlayPause: 'read'
};

export const commandFromKey = (key: string): HandsFreeCommand | null => KEYS[key] ?? KEYS[key.toLowerCase()] ?? null;

/** Pedais Bluetooth de virar página mandam setas ou Page Up/Down, como um teclado. */
export const useKeyCommands = (enabled: boolean, onCommand: (c: HandsFreeCommand) => void): void => {
  const handler = useRef(onCommand);
  useEffect(() => {
    handler.current = onCommand;
  });
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return; // um modal aberto usa as teclas
      const cmd = commandFromKey(e.key);
      if (!cmd) return;
      e.preventDefault();
      // tira o foco do botão tocado antes: senão o espaço/Enter do pedal "clica" nele de novo
      (document.activeElement as HTMLElement | null)?.blur?.();
      handler.current(cmd);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
};

// ---------- Relógio e fone (botões de música) ----------

/** 1 segundo de silêncio em WAV: o navegador só mostra os controles de música enquanto algo toca. */
const silentWav = (): string => {
  const rate = 8000;
  const samples = rate;
  const buf = new ArrayBuffer(44 + samples);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + samples, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  w(36, 'data');
  v.setUint32(40, samples, true);
  for (let i = 0; i < samples; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
};

export const mediaSessionSupported = (): boolean => typeof navigator !== 'undefined' && 'mediaSession' in navigator;

const clearMediaSession = (): void => {
  if (!mediaSessionSupported()) return;
  (['nexttrack', 'previoustrack', 'play', 'pause', 'seekforward', 'seekbackward'] as MediaSessionAction[]).forEach(a => {
    try {
      navigator.mediaSession.setActionHandler(a, null);
    } catch {
      /* ação não suportada */
    }
  });
  navigator.mediaSession.metadata = null;
};

export interface MediaControls {
  start: () => Promise<boolean>; // precisa ser chamado num toque (o navegador exige)
  stop: () => void;
}

/**
 * Botões "próxima" e "anterior" do relógio, do fone ou da tela de bloqueio viram próxima carreira e voltar;
 * play/pause lê a carreira de novo. O título mostrado no relógio é a carreira atual.
 */
export const useMediaControls = (title: string, subtitle: string, onCommand: (c: HandsFreeCommand) => void): MediaControls & { on: boolean } => {
  const audio = useRef<HTMLAudioElement | null>(null);
  const handler = useRef(onCommand);
  const [on, setOn] = useState(false);
  useEffect(() => {
    handler.current = onCommand;
  });

  useEffect(() => {
    if (!on || !mediaSessionSupported()) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist: subtitle, album: 'LaPoli · modo crochê', artwork: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }] });
  }, [on, title, subtitle]);

  const stop = () => {
    audio.current?.pause();
    clearMediaSession();
    setOn(false);
  };

  const start = async (): Promise<boolean> => {
    if (!mediaSessionSupported()) return false;
    if (!audio.current) {
      audio.current = new Audio(silentWav());
      audio.current.loop = true;
    }
    try {
      await audio.current.play();
    } catch {
      return false;
    }
    const set = (a: MediaSessionAction, fn: () => void) => {
      try {
        navigator.mediaSession.setActionHandler(a, fn);
      } catch {
        /* ação não suportada neste aparelho */
      }
    };
    set('nexttrack', () => handler.current('next'));
    set('seekforward', () => handler.current('next'));
    set('previoustrack', () => handler.current('prev'));
    set('seekbackward', () => handler.current('prev'));
    // play/pause: continua tocando (para os botões seguirem valendo) e lê a carreira de novo
    set('pause', () => {
      audio.current?.play().catch(() => undefined);
      handler.current('read');
    });
    set('play', () => {
      audio.current?.play().catch(() => undefined);
      handler.current('read');
    });
    navigator.mediaSession.playbackState = 'playing';
    setOn(true);
    return true;
  };

  useEffect(() => () => {
    audio.current?.pause();
    audio.current = null;
    clearMediaSession();
  }, []);

  return { start, stop, on };
};
