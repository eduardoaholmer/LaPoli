import { describe, expect, it } from 'vitest';
import { applyScheme, artParts, hexToHsl, hslToHex, normHex, recolorPart } from './artColors';
import { PRODUCT_ART } from '../components/productArtData';

describe('simulador de cores', () => {
  it('converte cores ida e volta', () => {
    ['#C99A6B', '#EFA7B5', '#26365E', '#808080'].forEach(hex => expect(hslToHex(hexToHsl(hex))).toBe(hex));
    expect(normHex('#abc')).toBe('#AABBCC');
  });

  it('separa as partes da ilustração e deixa fundo, sombra e olhos de fora', () => {
    const svg = '<rect fill="#F1E4D3"/><ellipse fill="#000"/><ellipse fill="#C99A6B"/><ellipse fill="#B98655"/><ellipse fill="#C99A6B"/><circle fill="#2D2D2D"/><circle fill="#5C86C7"/>';
    const parts = artParts(svg);
    expect(parts).toEqual([
      { base: '#C99A6B', members: ['#C99A6B', '#B98655'] },
      { base: '#5C86C7', members: ['#5C86C7'] }
    ]);
  });

  it('mesmo matiz com claridade bem diferente vira outra parte (corpo, barriga, focinho)', () => {
    const parts = artParts(PRODUCT_ART.capivara);
    const partOf = (hex: string) => parts.findIndex(p => p.members.includes(hex));
    expect(partOf('#C99A6B')).toBe(partOf('#B98655'));
    expect(partOf('#E9D3B4')).not.toBe(partOf('#C99A6B'));
    expect(partOf('#5B3F2B')).not.toBe(partOf('#C99A6B'));
  });

  it('troca a cor principal e leva os tons junto, mais claro ou mais escuro como antes', () => {
    const part = { base: '#C99A6B', members: ['#C99A6B', '#E9D3B4', '#5B3F2B'] };
    const out = recolorPart(part, '#EFA7B5');
    expect(out['#C99A6B']).toBe('#EFA7B5');
    expect(hexToHsl(out['#E9D3B4']).l).toBeGreaterThan(hexToHsl('#EFA7B5').l);
    expect(hexToHsl(out['#5B3F2B']).l).toBeLessThan(hexToHsl('#EFA7B5').l);
  });

  it('aplica as cores novas na ilustração, sem mexer no resto', () => {
    const svg = '<rect fill="#F1E4D3"/><path stroke="#c99a6b" fill="none"/>';
    expect(applyScheme(svg, { '#C99A6B': '#EFA7B5' })).toBe('<rect fill="#F1E4D3"/><path stroke="#EFA7B5" fill="none"/>');
    expect(applyScheme(svg)).toBe(svg);
    // valor estranho (backup adulterado) não entra no desenho
    expect(applyScheme(svg, { '#C99A6B': '"/><script>alert(1)</script>' })).toBe(svg);
  });

  it('todas as ilustrações têm ao menos uma parte para colorir', () => {
    Object.entries(PRODUCT_ART).forEach(([, svg]) => expect(artParts(svg).length).toBeGreaterThan(0));
  });
});
