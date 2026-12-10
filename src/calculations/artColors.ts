/**
 * Simulador de cores: troca as cores das ilustrações dos produtos. Cada ilustração tem tons de uma mesma
 * cor (corpo, barriga mais clara, sombra mais escura); trocar a cor principal leva os tons juntos.
 */

interface Hsl {
  h: number; // 0–360
  s: number; // 0–1
  l: number; // 0–1
}

const expand = (hex: string): string => {
  const h = hex.replace('#', '');
  return (h.length === 3 ? h.split('').map(c => c + c).join('') : h).toUpperCase();
};

export const normHex = (hex: string): string => `#${expand(hex)}`;

export const hexToHsl = (hex: string): Hsl => {
  const h = expand(hex);
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const hue = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: hue * 60, s, l };
};

export const hslToHex = ({ h, s, l }: Hsl): string => {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  const to = (v: number) => Math.round(Math.min(1, Math.max(0, v + m)) * 255).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`.toUpperCase();
};

export interface ArtPart {
  base: string; // a cor mais usada do grupo
  members: string[]; // todos os tons do grupo
}

// fundo, sombra, olhos e branco não mudam
const FIXED = new Set(['#000000', '#FFFFFF', '#2D2D2D']);
const COLOR_RE = /(fill|stroke)="(#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?)"/g;

/** Partes coloridas da ilustração: tons parecidos (matiz até 14° de diferença) formam uma parte. */
export const artParts = (svg: string): ArtPart[] => {
  const counts = new Map<string, number>();
  let background: string | null = null;
  for (const m of svg.matchAll(COLOR_RE)) {
    const hex = normHex(m[2]);
    if (background === null && m[1] === 'fill') {
      background = hex; // o primeiro retângulo é o fundo
      continue;
    }
    if (FIXED.has(hex) || hex === background) continue;
    counts.set(hex, (counts.get(hex) ?? 0) + 1);
  }
  const parts: ArtPart[] = [];
  [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .forEach(([hex]) => {
      const c = hexToHsl(hex);
      const part = parts.find(p => {
        const b = hexToHsl(p.base);
        const dh = Math.min(Math.abs(b.h - c.h), 360 - Math.abs(b.h - c.h));
        // mesmo matiz e claridade parecida: sombra do corpo fica junto; barriga clara e focinho escuro viram partes
        return dh <= 14 && Math.abs(b.s - c.s) < 0.45 && Math.abs(b.l - c.l) <= 0.12;
      });
      if (part) part.members.push(hex);
      else parts.push({ base: hex, members: [hex] });
    });
  return parts;
};

/** Novas cores de uma parte: o tom principal vira `to` e os outros tons mantêm a diferença de claro/escuro. */
export const recolorPart = (part: ArtPart, to: string): Record<string, string> => {
  const base = hexToHsl(part.base);
  const target = hexToHsl(to);
  const out: Record<string, string> = {};
  part.members.forEach(hex => {
    if (hex === part.base) return void (out[hex] = normHex(to));
    const c = hexToHsl(hex);
    const s = base.s > 0.02 ? Math.min(1, target.s * (c.s / base.s)) : target.s;
    out[hex] = hslToHex({ h: target.h + (c.h - base.h), s, l: Math.min(0.97, Math.max(0.05, target.l + (c.l - base.l))) });
  });
  return out;
};

/** A ilustração com as cores trocadas. */
export const applyScheme = (svg: string, scheme?: Record<string, string>): string => {
  if (!scheme || !Object.keys(scheme).length) return svg;
  return svg.replace(COLOR_RE, (all, attr: string, hex: string) => {
    const to = scheme[normHex(hex)];
    // só cor #RRGGBB: o valor vem do banco (e de backups) e entra no SVG da tela
    return typeof to === 'string' && /^#[0-9a-fA-F]{6}$/.test(to) ? `${attr}="${to}"` : all;
  });
};
