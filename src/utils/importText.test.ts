import { describe, expect, it } from 'vitest';
import { linesFromItems, tidyOcr } from './importText';

describe('texto de PDF e de foto', () => {
  it('junta os pedaços de texto do PDF em linhas, de cima para baixo e da esquerda para a direita', () => {
    const item = (str: string, x: number, y: number) => ({ str, transform: [1, 0, 0, 1, x, y] });
    expect(linesFromItems([item('(6)', 200, 700), item('C1: 6 pb no AM', 50, 701), item('C2: 6 aum (12)', 50, 680), item('Cabeça', 50, 720), item('', 0, 0)])).toEqual(['Cabeça', 'C1: 6 pb no AM (6)', 'C2: 6 aum (12)']);
  });

  it('arruma erros comuns de leitura de foto', () => {
    expect(tidyOcr('Cl: 6 pb no AM\nCI: 6 aum\nC1O: 24 pb\nC o: x\nfa-\nzendo   o\n\n\n\nfim')).toBe('C1: 6 pb no AM\nC1: 6 aum\nC10: 24 pb\nC o: x\nfazendo o\n\nfim');
  });
});
