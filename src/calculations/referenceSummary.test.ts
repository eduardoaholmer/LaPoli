import { describe, expect, it } from 'vitest';
import { firstUrl, platformOf, summarize, summaryLines } from './referenceSummary';

const CAPTION = `Capivara amigurumi para iniciantes 🧶
Material: fio amigurumi 125 m, agulha 2,5 mm, olhos 9 mm
C1: 6 pb no AM (6)
C2: 6 aum (12)
C3: (1 pb, 1 aum) x6 (18)
Dica: use marcador de ponto no início de cada carreira!
Fica com 15 cm de altura.
#crochê #amigurumi #receitagratis @atelie.exemplo`;

describe('referências: resumo por regras', () => {
  it('reconhece a rede pelo link', () => {
    expect(platformOf('https://www.instagram.com/reel/abc/')).toBe('instagram');
    expect(platformOf('https://vm.tiktok.com/ZM123/')).toBe('tiktok');
    expect(platformOf('https://youtu.be/xyz')).toBe('youtube');
    expect(platformOf('https://br.pinterest.com/pin/1')).toBe('pinterest');
    expect(platformOf('https://exemplo.com')).toBe('outro');
    expect(platformOf()).toBe('outro');
  });

  it('acha o link dentro do texto compartilhado', () => {
    expect(firstUrl('Olha que lindo https://vm.tiktok.com/ZM123/.')).toBe('https://vm.tiktok.com/ZM123/');
    expect(firstUrl('sem link')).toBeUndefined();
  });

  it('separa título, tipo, agulha, pontos, carreiras, medidas, hashtags e dicas', () => {
    const s = summarize(CAPTION);
    expect(s.title).toBe('Capivara amigurumi para iniciantes 🧶');
    expect(s.kind).toBe('Amigurumi');
    expect(s.hook).toBe('2,5 mm');
    expect(s.stitches).toEqual(['Ponto baixo', 'Anel mágico', 'Aumento']);
    expect(s.rows).toBe(3);
    expect(s.hasPattern).toBe(true);
    expect(s.sizes).toEqual(['15 cm']);
    expect(s.hashtags).toEqual(['#crochê', '#amigurumi', '#receitagratis']);
    expect(s.mentions).toEqual(['@atelie.exemplo']);
    expect(s.highlights).toEqual(['Dica: use marcador de ponto no início de cada carreira!']);
    expect(summaryLines(s)).toContain('Receita na legenda: 3 carreiras');
  });

  it('legenda vazia usa o título de reserva', () => {
    expect(summarize('', 'Vídeo do TikTok').title).toBe('Vídeo do TikTok');
    expect(summarize('#croche #bolsa').title).toBe('Referência sem título');
  });
});

describe('resumo de legenda de uma linha só', () => {
  it('menção com acento sai inteira e o material não repete o título', () => {
    const s = summarize('Polvinho de crochê 🐙 agulha 3mm fio 4/8 #amigurumi #croche @ateliê');
    expect(s.mentions).toEqual(['@ateliê']);
    expect(s.title).toBe('Polvinho de crochê 🐙 agulha 3mm fio 4/8');
    expect(s.materials).toEqual(['agulha 3mm fio 4/8']);
  });

  it('lista de materiais curta fica como está, sem o marcador', () => {
    const s = summarize('Bolsa de praia\n- Fio Barroco 6 cores\n- Agulha 4 mm');
    expect(s.materials).toEqual(expect.arrayContaining(['Fio Barroco 6 cores', 'Agulha 4 mm']));
  });
});
