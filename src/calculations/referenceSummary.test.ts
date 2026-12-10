import { describe, expect, it } from 'vitest';
import { embedUrl, firstUrl, isVertical, keySentences, platformOf, screenTextLines, summarize, summaryLines } from './referenceSummary';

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
    expect(summaryLines(s)).toContain('Receita escrita: 3 carreiras');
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
    expect(s.materials).toEqual(['Fio Barroco 6 cores']);
    expect(s.hook).toBe('4 mm');
  });
});

describe('player do link', () => {
  it('monta o player oficial só com o id do vídeo', () => {
    expect(embedUrl('https://www.tiktok.com/@ateliê/video/7301234567890123456?lang=pt')).toBe('https://www.tiktok.com/player/v1/7301234567890123456?description=1&music_info=1');
    expect(embedUrl('https://www.instagram.com/reel/C9xYz_AbC12/?igsh=abc')).toBe('https://www.instagram.com/reel/C9xYz_AbC12/embed/captioned/');
    expect(embedUrl('https://www.instagram.com/reels/C9xYz_AbC12/')).toBe('https://www.instagram.com/reel/C9xYz_AbC12/embed/captioned/');
    expect(embedUrl('https://www.instagram.com/ana.croche/p/C9xYz_AbC12/')).toBe('https://www.instagram.com/p/C9xYz_AbC12/embed/captioned/');
    expect(embedUrl('https://youtu.be/dQw4w9WgXcQ')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(embedUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });

  it('link curto ou de outro site não vira player', () => {
    expect(embedUrl('https://vm.tiktok.com/ZMabc123/')).toBeNull();
    expect(embedUrl('https://www.pinterest.com/pin/123/')).toBeNull();
    expect(embedUrl('javascript:alert(1)//tiktok.com/video/12345678901')).toBe('https://www.tiktok.com/player/v1/12345678901?description=1&music_info=1');
    expect(embedUrl(undefined)).toBeNull();
  });

  it('reels e shorts são em pé; vídeo comum do YouTube é deitado', () => {
    expect(isVertical('https://www.instagram.com/reel/abc12/')).toBe(true);
    expect(isVertical('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe(true);
    expect(isVertical('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(false);
  });
});

describe('resumo por extração', () => {
  const caption = `Bolsa de crochê para o verão!
Hoje vou mostrar como fiz essa bolsa de praia com fio de algodão.
Usei agulha 4 mm e o fio de algodão 6 rendeu a bolsa inteira.
A alça é feita em ponto baixo, bem firme, para aguentar o peso.
Gostou? Salva para fazer depois.
C1: 6 pb no anel mágico (6)
#croche #bolsadecroche`;

  it('escolhe as frases que mais dizem sobre a peça, na ordem do texto', () => {
    const gist = keySentences(caption, 2);
    expect(gist).toHaveLength(2);
    expect(gist.join(' ')).toMatch(/agulha 4 mm/);
    expect(gist.join(' ')).not.toMatch(/Salva para fazer/);
    expect(gist.join(' ')).not.toMatch(/C1:/);
    expect(caption.indexOf(gist[0])).toBeLessThan(caption.indexOf(gist[1]));
  });

  it('texto curto não ganha resumo (a legenda já é curta)', () => {
    expect(keySentences('Polvinho de crochê 🐙 agulha 3mm fio 4/8')).toEqual([]);
    expect(summarize('Polvinho de crochê 🐙 agulha 3mm fio 4/8').gist).toEqual([]);
  });

  it('o resumo aparece nas linhas do cartão', () => {
    expect(summaryLines(summarize(caption)).some(l => l.startsWith('Em resumo: '))).toBe(true);
  });
});

describe('texto lido nos quadros do vídeo', () => {
  it('tira ruído e repetições, mesmo com uma letra lida diferente', () => {
    const ocr = ['PASSO 1: ANEL MÁGICO', '~ — |', 'C1: 6 pb no AM (6)', 'ee', '', 'PASSO 1: ANEL MAGICO', 'C1: 6 pb no AM (6)', 'C3: (1 pb, 1 aum) x6 (18)', 'C3: (1 pb, 1 aum) x6 (1B)', 'agulha 3,5 mm'].join('\n');
    expect(screenTextLines(ocr)).toEqual(['PASSO 1: ANEL MÁGICO', 'C1: 6 pb no AM (6)', 'C3: (1 pb, 1 aum) x6 (18)', 'agulha 3,5 mm']);
  });

  it('o texto do vídeo entra no resumo junto com a legenda', () => {
    const s = summarize(['Coelhinho 🐰', 'C1: 6 pb no AM (6)\nC2: 6 aum (12)\nC3: (1 pb, 1 aum) x6 (18)\nagulha 2,5 mm'].join('\n'));
    expect(s.hasPattern).toBe(true);
    expect(s.hook).toBe('2,5 mm');
  });
});

describe('materiais sem repetir a agulha', () => {
  it('"agulha 2,5 mm" sozinha não vira material (já está em Agulha)', () => {
    const s = summarize('Coelhinho\nagulha 2,5 mm\nfio algodão 4/8');
    expect(s.hook).toBe('2,5 mm');
    expect(s.materials).toEqual(['fio algodão 4/8']);
  });
});
