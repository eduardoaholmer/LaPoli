import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, CheckCircle, ClipboardList, Layers } from 'lucide-react';
import type { Product } from '../types';
import { formatQuantity, materialKey, packageEquivalent, unitShort, type MaterialGroup, type Reservation } from '../calculations/materials';
import { groupSpec, isYarn, lotAdvice, percentText, specText, swapOptions } from '../calculations/yarn';
import { Modal } from './Modal';
import { Input } from './Input';

const fmt = (n: number, d = 0) => n.toLocaleString('pt-BR', { maximumFractionDigits: d });

/**
 * Planejar N peças: o que tem livre de cada material, se um lote de fio dá a quantidade toda (sem dois tons)
 * e quais fios do estoque substituem o da receita.
 */
export const YarnPlanner: React.FC<{ product: Product; groups: MaterialGroup[]; reserved: Map<string, Reservation> }> = ({ product, groups, reserved }) => {
  const [pieces, setPieces] = useState(1);
  const [swapFor, setSwapFor] = useState<string | null>(null);

  const lines = useMemo(() => {
    const byKey = new Map<string, { key: string; material: string; unit: string; perPiece: number; type: string }>();
    product.materials.forEach(m => {
      if (!m.material.trim() || !(m.quantityUsed > 0)) return;
      const key = materialKey(m.material);
      const cur = byKey.get(key) ?? { key, material: m.material, unit: m.unit, perPiece: 0, type: m.type };
      cur.perPiece += m.quantityUsed;
      byKey.set(key, cur);
    });
    return [...byKey.values()].map(l => {
      const group = groups.find(g => g.key === l.key);
      const need = l.perPiece * pieces;
      const free = group ? group.remaining - (reserved.get(l.key)?.quantity ?? 0) : 0;
      const yarn = group ? isYarn(group) : l.type === 'fio' || l.type === 'linha';
      return {
        ...l,
        group,
        need,
        free,
        yarn,
        advice: group && yarn && need > 0 ? lotAdvice(group, need, group.unit, group.packageName ?? 'novelo', group.packageSize) : null,
        spec: group ? groupSpec(group) : null
      };
    });
  }, [product.materials, groups, reserved, pieces]);

  if (!lines.length) return null;
  const swapLine = lines.find(l => l.key === swapFor);
  const options = swapLine?.spec ? swapOptions(swapLine.spec, swapLine.need, groups, swapLine.key) : [];

  return (
    <section className="card">
      <div className="card-head">
        <h2>
          <ClipboardList size={20} /> Planejar peças
        </h2>
        <div style={{ width: 150 }}>
          <Input aria-label="Quantas peças" type="number" min={1} step={1} inputMode="numeric" value={pieces} onChange={e => setPieces(Math.max(1, parseInt(e.target.value, 10) || 1))} suffix={pieces === 1 ? 'peça' : 'peças'} />
        </div>
      </div>
      <ul className="plan-list">
        {lines.map(l => {
          const ok = l.group && l.free + 1e-9 >= l.need;
          const eq = l.group ? packageEquivalent(l.need, l.group.packageName, l.group.packageSize) : null;
          return (
            <li key={l.key}>
              <div className="row between" style={{ alignItems: 'flex-start' }}>
                <div className="grow">
                  <b>{l.group?.name ?? l.material}</b>
                  <span className="small muted" style={{ display: 'block' }}>
                    precisa {formatQuantity(l.need, l.unit)}
                    {eq && ` (≈ ${eq})`} · livre {l.group ? formatQuantity(Math.max(0, l.free), l.group.unit) : 'nada no estoque'}
                    {l.spec && ` · ${specText(l.spec)}`}
                  </span>
                </div>
                {ok ? (
                  <span className="pos small row" style={{ gap: 4 }}>
                    <CheckCircle size={16} /> tem
                  </span>
                ) : (
                  <span className="neg small">faltam {formatQuantity(l.need - Math.max(0, l.free), l.group?.unit ?? l.unit)}</span>
                )}
              </div>
              {l.advice && (
                <p className={`small mt-8 ${l.advice.enough ? 'muted' : 'warn-text'}`}>
                  <Layers size={13} style={{ verticalAlign: -2 }} /> {l.advice.text}
                </p>
              )}
              {l.yarn && l.spec && unitShort(l.unit) === 'g' && (
                <button type="button" className="link-btn" onClick={() => setSwapFor(l.key)}>
                  <ArrowLeftRight size={14} /> Trocar por outro fio do estoque
                </button>
              )}
              {l.yarn && !l.spec && l.group && (
                <p className="small muted mt-8">
                  Para sugerir trocas, anote peso e metragem do novelo em <Link to={`/stock/${encodeURIComponent(l.group.key)}`}>{l.group.name}</Link> (Editar compra › Mais detalhes).
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <Modal isOpen={!!swapLine} onClose={() => setSwapFor(null)} title={`Trocar ${swapLine?.group?.name ?? ''}`} size="md">
        {swapLine?.spec && (
          <div className="stack">
            <p className="small muted">
              A receita usa {formatQuantity(swapLine.need, swapLine.unit)} ≈ <b>{fmt(swapLine.need * swapLine.spec.metersPerGram)} m</b> ({specText(swapLine.spec)}). Fios com espessura até 25% diferente:
            </p>
            {options.length === 0 ? (
              <p>Nenhum fio do estoque com espessura parecida e etiqueta preenchida (peso e metragem).</p>
            ) : (
              <ul className="plan-list">
                {options.map(o => (
                  <li key={o.group.key}>
                    <div className="row between" style={{ alignItems: 'flex-start' }}>
                      <div className="grow">
                        <b>{o.group.name}</b>
                        <span className="small muted" style={{ display: 'block' }}>
                          {fmt(o.grams)} g{o.packages ? ` (${o.packages} ${o.group.packageName ?? 'novelo'}${o.packages > 1 ? 's' : ''})` : ''} para a mesma metragem · {specText(o.spec)}
                          {o.spec.fiber && ` · ${o.spec.fiber}`}
                        </span>
                        <span className="small" style={{ display: 'block' }}>
                          {Math.abs(o.sizeChange) < 0.02 ? 'A peça fica do mesmo tamanho.' : `A peça fica cerca de ${percentText(o.sizeChange)} ${o.sizeChange > 0 ? 'maior' : 'menor'}.`}
                          {o.hookNote && ` Atenção: ${o.hookNote}.`}
                          {!o.sameFiber && o.spec.fiber && swapLine.spec?.fiber && ' Fibra diferente: o caimento e o brilho mudam.'}
                        </span>
                      </div>
                      <span className={`small ${o.enough ? 'pos' : 'neg'}`}>{o.enough ? 'tem no estoque' : `tem ${fmt(o.group.remaining)} g`}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Modal>
    </section>
  );
};
