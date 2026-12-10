import { describe, expect, it } from 'vitest';
import { commandFromKey, commandFromSpeech } from './handsFree';

describe('mãos livres', () => {
  it('pedal e teclado', () => {
    expect(commandFromKey('ArrowRight')).toBe('next');
    expect(commandFromKey('PageDown')).toBe('next');
    expect(commandFromKey(' ')).toBe('next');
    expect(commandFromKey('MediaTrackNext')).toBe('next');
    expect(commandFromKey('PageUp')).toBe('prev');
    expect(commandFromKey('ArrowUp')).toBe('count');
    expect(commandFromKey('R')).toBe('read');
    expect(commandFromKey('Shift')).toBeNull();
  });

  it('comandos de voz em português, com ou sem acento', () => {
    expect(commandFromSpeech('Próxima')).toBe('next');
    expect(commandFromSpeech('pronto')).toBe('next');
    expect(commandFromSpeech('volta uma')).toBe('prev');
    expect(commandFromSpeech('mais um')).toBe('count');
    expect(commandFromSpeech('menos um')).toBe('uncount');
    expect(commandFromSpeech('repete por favor')).toBe('read');
    expect(commandFromSpeech('pausa')).toBe('pause');
    expect(commandFromSpeech('continua')).toBe('resume');
    expect(commandFromSpeech('que dia lindo')).toBeNull();
  });
});
