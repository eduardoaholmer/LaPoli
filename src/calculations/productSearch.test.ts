import { describe, expect, it } from 'vitest';
import { matchesSearch, parseSearch } from './productSearch';
import type { Product } from '../types';

const product = (over: Partial<Product>): Product => ({
  id: over.name ?? 'p',
  name: 'Peça',
  category: 'Amigurumi',
  description: '',
  size: '',
  suggestedPrice: 0,
  usualPrice: 0,
  active: true,
  materials: [],
  createdAt: new Date(),
  updatedAt: new Date(),
  ...over
});

const mat = (material: string, quantityUsed: number, unit = 'gramas') => ({ id: material, materialId: '', material, type: 'fio' as const, unit, quantityUsed, unitCost: 0, totalCost: 0 });

const CATS = ['Amigurumi', 'Chaveiro', 'Bolsa'];
const capivara = product({ name: 'Capivara', level: 'iniciante', estimatedTime: 3, usualPrice: 80, materials: [mat('Fio caramelo', 60), mat('Olhos', 2, 'unidades')], pattern: 'C1: 6 pb' });
const bolsa = product({ name: 'Bolsa praia', category: 'Bolsa', level: 'intermediário', estimatedTime: 8, usualPrice: 150, materials: [mat('Barbante rosa', 400)] });
const chaveiro = product({ name: 'Chaveiro coração', category: 'Chaveiro', estimatedTime: 1, usualPrice: 15, materials: [mat('Fio rosa', 10)] });
const all = [capivara, bolsa, chaveiro];
const search = (q: string) => all.filter(p => matchesSearch(p, parseSearch(q, CATS))).map(p => p.name);

describe('busca por frase nos produtos', () => {
  it('entende categoria, nível e peso', () => {
    const s = parseSearch('amigurumi iniciante com menos de 100 g', CATS);
    expect(s.filters.map(f => f.label)).toEqual(['até 100 g de material', 'Iniciante', 'Amigurumi']);
    expect(s.terms).toEqual([]);
    expect(search('amigurumi iniciante com menos de 100 g')).toEqual(['Capivara']);
  });

  it('entende horas, preço e cor', () => {
    expect(search('até 3 h')).toEqual(['Capivara', 'Chaveiro coração']);
    expect(search('até R$ 50')).toEqual(['Chaveiro coração']);
    expect(search('menos de 100 reais rosa')).toEqual(['Chaveiro coração']);
    expect(search('mais de 100 reais')).toEqual(['Bolsa praia']);
    expect(search('rosa')).toEqual(['Bolsa praia', 'Chaveiro coração']);
  });

  it('plural, acento e atalhos ("rápido", "com receita", "fácil")', () => {
    expect(search('bolsas')).toEqual(['Bolsa praia']);
    expect(search('chaveiros rapidos')).toEqual(['Chaveiro coração']);
    expect(search('com receita')).toEqual(['Capivara']);
    expect(search('fácil')).toEqual(['Capivara']);
    expect(search('coracao')).toEqual(['Chaveiro coração']);
  });

  it('sem filtro nenhum, tudo aparece; palavra que não existe, nada', () => {
    expect(search('')).toHaveLength(3);
    expect(search('girafa')).toEqual([]);
  });
});
