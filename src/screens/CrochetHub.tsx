import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, Camera, ChevronRight, Hand, Link2, Play, ScrollText } from 'lucide-react';
import { db } from '../data/db';
import { parsePattern, stepTitle } from '../calculations/pattern';
import type { CrochetProgress, Order, Product } from '../types';
import { ScreenLayout } from '../components/ScreenLayout';
import { ProductArt } from '../components/ProductArt';
import { Modal } from '../components/Modal';
import { HandsFreeHelp } from './CrochetMode';

const FINAL: Order['status'][] = ['Produção concluída', 'Aguardando entrega', 'Entregue', 'Cancelado'];

const where = (product: Product, progress?: CrochetProgress, pieces = 1): string => {
  const steps = parsePattern(product.pattern ?? '').steps;
  if (!progress) return `${steps.length} passos · ainda não começou`;
  if (progress.step >= steps.length) return 'Receita concluída';
  const s = steps[progress.step];
  const piece = pieces > 1 ? `Peça ${progress.piece ?? 1} de ${pieces} · ` : '';
  return `${piece}${s ? stepTitle(s) : ''} · passo ${progress.step + 1} de ${steps.length}`;
};

/** Crochê: continuar de onde parou, receitas, glossário, referências e ferramentas. */
export const CrochetHubScreen: React.FC = () => {
  const products = useLiveQuery(() => db.products.toArray(), []);
  const orders = useLiveQuery(() => db.orders.toArray(), []);
  const [help, setHelp] = useState(false);

  const withPattern = useMemo(() => (products ?? []).filter(p => p.pattern?.trim()), [products]);
  const openOrders = useMemo(
    () =>
      (orders ?? [])
        .filter(o => o.productId && !FINAL.includes(o.status) && withPattern.some(p => p.id === o.productId))
        .sort((a, b) => Number(!!b.progress) - Number(!!a.progress) || new Date(a.deadline).getTime() - new Date(b.deadline).getTime()),
    [orders, withPattern]
  );

  return (
    <ScreenLayout title="Crochê" subtitle="Receita passo a passo, com contador, voz alta, pedal e relógio.">
      <div className="grid g-main-side">
        <div className="stack">
          <section className="card">
            <div className="card-head">
              <h2>
                <Play size={20} /> Continuar
              </h2>
            </div>
            {openOrders.length === 0 && !withPattern.some(p => p.progress) ? (
              <p className="muted small">
                Os pedidos em aberto aparecem aqui quando o produto tem receita. Abra um produto e toque em <b>Receita</b> para colar ou importar a receita.
              </p>
            ) : (
              <ul className="hub-list">
                {openOrders.map(o => {
                  const p = withPattern.find(x => x.id === o.productId)!;
                  return (
                    <li key={o.id}>
                      <Link to={`/croche/pedido/${o.id}`} className="hub-item">
                        <ProductArt product={p} size="sm" />
                        <span className="grow">
                          <b>{p.name}</b>
                          <span className="small muted">
                            Pedido de {o.clientName} · {where(p, o.progress, o.quantity)}
                          </span>
                        </span>
                        <ChevronRight size={18} />
                      </Link>
                    </li>
                  );
                })}
                {withPattern
                  .filter(p => p.progress)
                  .map(p => (
                    <li key={p.id}>
                      <Link to={`/croche/produto/${p.id}`} className="hub-item">
                        <ProductArt product={p} size="sm" />
                        <span className="grow">
                          <b>{p.name}</b> · sem pedido
                          <span className="small muted">{where(p, p.progress)}</span>
                        </span>
                        <ChevronRight size={18} />
                      </Link>
                    </li>
                  ))}
              </ul>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <h2>
                <ScrollText size={20} /> Receitas
              </h2>
              <Link className="link-btn" to="/products">
                Ver produtos
              </Link>
            </div>
            {withPattern.length === 0 ? (
              <p className="muted small">Nenhum produto com receita ainda.</p>
            ) : (
              <ul className="hub-list">
                {withPattern.map(p => (
                  <li key={p.id} className="hub-item static">
                    <ProductArt product={p} size="sm" />
                    <span className="grow">
                      <b>{p.name}</b>
                      <span className="small muted">{parsePattern(p.pattern ?? '').rows} carreiras{p.patternSource ? ` · ${p.patternSource}` : ''}</span>
                    </span>
                    <Link className="btn btn-ghost btn-sm" to={`/products/${p.id}/receita`}>
                      Receita
                    </Link>
                    <Link className="btn btn-secondary btn-sm" to={`/croche/produto/${p.id}`}>
                      <Play size={16} /> Fazer
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="stack">
          <Link className="quick-btn" to="/croche/glossario">
            <BookOpen size={22} />
            <span className="grow">
              <b>Glossário de pontos</b>
              <span className="small muted" style={{ display: 'block' }}>Siglas em português e inglês, com vídeo</span>
            </span>
          </Link>
          <Link className="quick-btn" to="/croche/referencias">
            <Link2 size={22} />
            <span className="grow">
              <b>Referências</b>
              <span className="small muted" style={{ display: 'block' }}>Vídeos e posts do Instagram e TikTok, com resumo</span>
            </span>
          </Link>
          <Link className="quick-btn" to="/croche/contar-na-foto">
            <Camera size={22} />
            <span className="grow">
              <b>Contar pontos na foto</b>
              <span className="small muted" style={{ display: 'block' }}>Toque em cada ponto e o app soma</span>
            </span>
          </Link>
          <button type="button" className="quick-btn" onClick={() => setHelp(true)}>
            <Hand size={22} />
            <span className="grow">
              <b>Mãos ocupadas</b>
              <span className="small muted" style={{ display: 'block' }}>Pedal, voz, relógio e tela acesa</span>
            </span>
          </button>
        </div>
      </div>
      <Modal isOpen={help} onClose={() => setHelp(false)} title="Mãos ocupadas" size="md">
        <HandsFreeHelp />
      </Modal>
    </ScreenLayout>
  );
};

export default CrochetHubScreen;
