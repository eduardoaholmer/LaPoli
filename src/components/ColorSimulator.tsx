import React, { useMemo, useState } from 'react';
import type { Product } from '../types';
import { PRODUCT_ART, artKeyFor } from './productArtData';
import { artParts, recolorPart } from '../calculations/artColors';
import { YARN_COLORS, isHexColor } from '../calculations/colors';
import type { MaterialGroup } from '../calculations/materials';
import { ProductArt } from './ProductArt';
import { Modal } from './Modal';
import { Button } from './Button';

/**
 * Simulador de cores: a ilustração do produto com as cores dos fios que você tem (ou da paleta).
 * Mostra como a peça fica antes de começar; a escolha fica salva no produto.
 */
export const ColorSimulator: React.FC<{ product: Product; groups: MaterialGroup[]; isOpen: boolean; onClose: () => void; onSave: (scheme?: Record<string, string>) => Promise<void> }> = ({ product, groups, isOpen, onClose, onSave }) => {
  const svg = PRODUCT_ART[artKeyFor(product)] ?? PRODUCT_ART.novelo;
  const parts = useMemo(() => artParts(svg), [svg]);
  const [choice, setChoice] = useState<Record<string, string>>(() => {
    // cor escolhida de cada parte (a cor nova do tom principal)
    const saved = product.colorScheme ?? {};
    return Object.fromEntries(parts.filter(p => saved[p.base]).map(p => [p.base, saved[p.base]]));
  });
  const [active, setActive] = useState(0);

  const stockColors = useMemo(() => {
    const seen = new Map<string, string>();
    groups
      .filter(g => g.type === 'fio' || g.type === 'linha')
      .forEach(g => g.variants.forEach(v => v.hex && isHexColor(v.hex) && v.remaining > 0 && !seen.has(v.hex.toUpperCase()) && seen.set(v.hex.toUpperCase(), `${v.name || g.name}`)));
    groups
      .filter(g => (g.type === 'fio' || g.type === 'linha') && g.variants.length <= 1 && g.colorHex && isHexColor(g.colorHex) && g.remaining > 0)
      .forEach(g => !seen.has(g.colorHex!.toUpperCase()) && seen.set(g.colorHex!.toUpperCase(), g.color || g.name));
    return [...seen.entries()].map(([hex, name]) => ({ hex, name }));
  }, [groups]);

  const scheme = useMemo(() => Object.assign({}, ...parts.filter(p => choice[p.base]).map(p => recolorPart(p, choice[p.base]))) as Record<string, string>, [parts, choice]);
  const part = parts[active];
  const pick = (hex: string) => part && setChoice(c => ({ ...c, [part.base]: hex.toUpperCase() }));

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Simular cores"
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={() => setChoice({})}>
            Cores originais
          </Button>
          <Button
            onClick={async () => {
              await onSave(Object.keys(scheme).length ? scheme : undefined);
              onClose();
            }}
          >
            Salvar no produto
          </Button>
        </>
      }
    >
      <div className="color-sim">
        <div className="color-sim-art">
          <ProductArt product={product} scheme={scheme} illustration size="wide" alt={`Simulação de cores de ${product.name}`} />
        </div>
        <div className="stack-sm">
          <span className="eyebrow">Parte da peça</span>
          <div className="chips">
            {parts.map((p, i) => (
              <button key={p.base} type="button" className={`chip ${i === active ? 'on' : ''}`} aria-pressed={i === active} onClick={() => setActive(i)}>
                <i className="sw" style={{ background: choice[p.base] ?? p.base }} /> Parte {i + 1}
              </button>
            ))}
          </div>
          {stockColors.length > 0 && (
            <>
              <span className="eyebrow mt-8">Fios do seu estoque</span>
              <div className="swatches">
                {stockColors.map(c => (
                  <button key={c.hex} type="button" className="swatch-btn" style={{ background: c.hex }} title={c.name} aria-label={c.name} onClick={() => pick(c.hex)} />
                ))}
              </div>
            </>
          )}
          <span className="eyebrow mt-8">Paleta</span>
          <div className="swatches">
            {YARN_COLORS.map(c => (
              <button key={c.hex} type="button" className="swatch-btn" style={{ background: c.hex }} title={c.name} aria-label={c.name} onClick={() => pick(c.hex)} />
            ))}
          </div>
          {product.photo && <p className="small muted">A simulação usa a ilustração do produto; a foto não muda.</p>}
        </div>
      </div>
    </Modal>
  );
};
