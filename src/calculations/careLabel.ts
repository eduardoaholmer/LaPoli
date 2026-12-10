import type { CareLabel } from '../types';

/**
 * Etiqueta de cuidados com QR Code. O QR leva a uma página do app que mostra só o que está no próprio
 * link (nome da peça, cuidados, composição, recado): quem escaneia não vê nada do ateliê e nada fica
 * guardado em servidor.
 */

export const CARE_OPTIONS: { id: string; label: string; icon: string }[] = [
  { id: 'mao', label: 'Lavar à mão', icon: '🫧' },
  { id: 'fria', label: 'Água fria (até 30 °C)', icon: '❄️' },
  { id: 'maquina-delicada', label: 'Pode lavar na máquina, ciclo delicado, dentro de um saquinho', icon: '🧺' },
  { id: 'sabao-neutro', label: 'Sabão neutro, sem amaciante', icon: '🧴' },
  { id: 'nao-torcer', label: 'Não torcer: aperte com uma toalha', icon: '🚫' },
  { id: 'secar-deitado', label: 'Secar deitado, à sombra', icon: '🌤️' },
  { id: 'nao-secadora', label: 'Não usar secadora', icon: '⛔' },
  { id: 'nao-alvejante', label: 'Não usar alvejante', icon: '⚠️' },
  { id: 'nao-passar', label: 'Não passar a ferro', icon: '🔥' },
  { id: 'enchimento', label: 'Tem enchimento: lavar com cuidado e secar bem por dentro', icon: '🧸' },
  { id: 'bebe', label: 'Olhos com trava de segurança; mesmo assim, brincar com um adulto por perto', icon: '👶' },
  { id: 'tirar-pelinhos', label: 'Bolinhas que aparecerem saem com um tira-bolinhas', icon: '✂️' }
];

export const DEFAULT_CARE = ['mao', 'fria', 'nao-torcer', 'secar-deitado', 'nao-alvejante'];

export interface CarePayload {
  n: string; // nome da peça
  c: string[]; // ids dos cuidados
  m?: string; // composição
  r?: string; // recado
  a?: string; // ateliê
}

const toBase64Url = (s: string): string => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  bytes.forEach(b => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (s: string): string => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
};

const clip = (s: string | undefined, n: number) => (s ? s.trim().slice(0, n) : undefined) || undefined;

export const encodeCare = (name: string, care: CareLabel, atelier = 'LaPoli'): string =>
  toBase64Url(
    JSON.stringify({
      n: clip(name, 60) ?? 'Peça de crochê',
      c: care.instructions.filter(id => CARE_OPTIONS.some(o => o.id === id)),
      m: clip(care.composition, 80),
      r: clip(care.note, 160),
      a: clip(atelier, 40)
    } satisfies CarePayload)
  );

/** Lê o link. Qualquer coisa estranha vira `null` (o link pode ter sido digitado ou cortado). */
export const decodeCare = (data: string | null | undefined): CarePayload | null => {
  if (!data) return null;
  try {
    const raw = JSON.parse(fromBase64Url(data)) as Partial<CarePayload>;
    if (typeof raw.n !== 'string' || !Array.isArray(raw.c)) return null;
    return {
      n: raw.n.slice(0, 60),
      c: raw.c.filter((id): id is string => typeof id === 'string' && CARE_OPTIONS.some(o => o.id === id)),
      m: typeof raw.m === 'string' ? raw.m.slice(0, 80) : undefined,
      r: typeof raw.r === 'string' ? raw.r.slice(0, 160) : undefined,
      a: typeof raw.a === 'string' ? raw.a.slice(0, 40) : undefined
    };
  } catch {
    return null;
  }
};

/** Endereço que o QR abre: a página pública da etiqueta, no mesmo site do app. */
export const careUrl = (payload: string, origin = `${window.location.origin}${window.location.pathname}`): string => `${origin.replace(/\/?$/, '/')}#/etiqueta?d=${payload}`;

/** Composição a partir das fibras dos fios da peça ("algodão e acrílico"). */
export const compositionFrom = (fibers: string[]): string | undefined => {
  const list = [...new Set(fibers.map(f => f.trim().toLowerCase()).filter(Boolean))];
  if (!list.length) return undefined;
  if (list.length === 1) return `100% ${list[0]}`;
  return `${list.slice(0, -1).join(', ')} e ${list[list.length - 1]}`;
};
