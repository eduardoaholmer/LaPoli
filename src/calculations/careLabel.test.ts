import { describe, expect, it } from 'vitest';
import { careUrl, compositionFrom, decodeCare, encodeCare } from './careLabel';

describe('etiqueta com QR Code', () => {
  it('o link guarda nome, cuidados, composição e recado (com acento) e volta igual', () => {
    const data = encodeCare('Capivara Ção', { instructions: ['mao', 'fria', 'inexistente'], composition: '100% algodão', note: 'Feito à mão ❤' }, 'Ateliê');
    expect(data).toMatch(/^[\w-]+$/); // seguro para URL
    expect(decodeCare(data)).toEqual({ n: 'Capivara Ção', c: ['mao', 'fria'], m: '100% algodão', r: 'Feito à mão ❤', a: 'Ateliê' });
  });

  it('link estragado ou adulterado não quebra a página', () => {
    expect(decodeCare(null)).toBeNull();
    expect(decodeCare('%%%')).toBeNull();
    expect(decodeCare(btoa(JSON.stringify({ n: 1, c: [] })))).toBeNull();
    const evil = btoa(JSON.stringify({ n: 'x'.repeat(500), c: ['mao', { a: 1 }], m: 5 })).replace(/=+$/, '');
    expect(decodeCare(evil)).toEqual({ n: 'x'.repeat(60), c: ['mao'], m: undefined, r: undefined, a: undefined });
  });

  it('monta o endereço da página pública e a composição pelas fibras', () => {
    expect(careUrl('abc', 'https://lapoli.exemplo.dev/')).toBe('https://lapoli.exemplo.dev/#/etiqueta?d=abc');
    expect(compositionFrom(['Algodão', 'algodão', ''])).toBe('100% algodão');
    expect(compositionFrom(['algodão', 'acrílico', 'lã'])).toBe('algodão, acrílico e lã');
    expect(compositionFrom([])).toBeUndefined();
  });
});
