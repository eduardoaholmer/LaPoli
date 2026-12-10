import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ExternalLink, Printer, Save } from 'lucide-react';
import { db } from '../data/db';
import { productService } from '../data/services';
import { CARE_OPTIONS, DEFAULT_CARE, careUrl, compositionFrom, encodeCare } from '../calculations/careLabel';
import { materialKey, purchaseName } from '../calculations/materialName';
import type { CareLabel } from '../types';
import { ScreenLayout } from '../components/ScreenLayout';
import { Button } from '../components/Button';
import { Input, TextArea } from '../components/Input';
import { SkeletonGrid } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import { EmptyBoxIllustration } from '../components/Illustrations';
import { notify } from '../utils/notify';

const ATELIER_KEY = 'lapoli.etiqueta.atelie';

/** Etiqueta de cuidados com QR Code para imprimir e costurar (ou amarrar) na peça. */
export const CareLabelEditorScreen: React.FC = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const product = useLiveQuery(() => db.products.get(id), [id], null);
  const purchases = useLiveQuery(() => db.purchases.toArray(), []);
  const [careEdit, setCare] = useState<CareLabel | null>(null);
  const [atelier, setAtelier] = useState(() => localStorage.getItem(ATELIER_KEY) ?? 'LaPoli');
  const [copies, setCopies] = useState(6);
  const [qr, setQr] = useState('');

  // fibras dos fios da receita, para sugerir a composição
  const suggested = useMemo(() => {
    if (!product || !purchases) return undefined;
    const keys = new Set(product.materials.filter(m => m.type === 'fio' || m.type === 'linha').map(m => materialKey(m.material)));
    return compositionFrom(purchases.filter(p => keys.has(materialKey(purchaseName(p))) || keys.has(materialKey(p.material))).map(p => p.fiber ?? ''));
  }, [product, purchases]);

  // até a primeira mudança, vale o que está gravado no produto (ou o padrão, com a composição sugerida)
  const care = useMemo<CareLabel | null>(
    () => careEdit ?? (product ? (product.care ?? { instructions: DEFAULT_CARE, composition: suggested, note: 'Feito à mão com carinho.' }) : null),
    [careEdit, product, suggested]
  );

  const url = useMemo(() => (product && care ? careUrl(encodeCare(product.name, care, atelier)) : ''), [product, care, atelier]);

  useEffect(() => {
    if (!url) return;
    let alive = true;
    import('qrcode')
      .then(QR => QR.toDataURL(url, { margin: 1, width: 320, errorCorrectionLevel: 'M', color: { dark: '#2D2D2D', light: '#FFFFFF' } }))
      .then(data => alive && setQr(data))
      .catch(() => alive && setQr(''));
    return () => {
      alive = false;
    };
  }, [url]);

  if (product === null || !care) {
    return (
      <ScreenLayout title="Etiqueta">
        <SkeletonGrid count={2} />
      </ScreenLayout>
    );
  }
  if (!product) {
    return <EmptyState icon={<EmptyBoxIllustration size={112} />} title="Produto não encontrado" description="Ele pode ter sido excluído." action={{ label: 'Voltar aos produtos', onClick: () => navigate('/products') }} />;
  }

  const toggle = (opt: string) => setCare({ ...care, instructions: care.instructions.includes(opt) ? care.instructions.filter(x => x !== opt) : [...care.instructions, opt] });
  const save = async () => {
    await productService.update(product.id, { care });
    localStorage.setItem(ATELIER_KEY, atelier);
    notify({ type: 'success', message: 'Etiqueta salva no produto' });
  };

  const label = (key: number) => (
    <div className="care-label" key={key}>
      {qr ? <img src={qr} alt="QR Code com os cuidados da peça" /> : <div className="qr-ph" />}
      <div>
        <b>{atelier || 'Feito à mão'}</b>
        <span>{product.name}</span>
        {care.composition && <span>{care.composition}</span>}
        <span className="small">Aponte a câmera: cuidados com a peça</span>
      </div>
    </div>
  );

  return (
    <ScreenLayout
      title={`Etiqueta · ${product.name}`}
      subtitle="O QR Code abre uma página com os cuidados. Quem escaneia não vê nada do seu ateliê."
      action={
        <>
          <Button variant="secondary" icon={<Save size={18} />} onClick={save}>
            Salvar
          </Button>
          <Button icon={<Printer size={18} />} onClick={() => window.print()} disabled={!qr}>
            Imprimir
          </Button>
        </>
      }
    >
      <div className="grid g-main-side">
        <div className="stack">
          <section className="card">
            <div className="card-head">
              <h2>Cuidados</h2>
            </div>
            <div className="care-options">
              {CARE_OPTIONS.map(o => (
                <label key={o.id} className="care-opt">
                  <input type="checkbox" checked={care.instructions.includes(o.id)} onChange={() => toggle(o.id)} />
                  <span aria-hidden="true">{o.icon}</span> {o.label}
                </label>
              ))}
            </div>
          </section>
          <section className="card">
            <div className="form-grid">
              <Input label="Composição" optional value={care.composition ?? ''} onChange={e => setCare({ ...care, composition: e.target.value })} placeholder="100% algodão" help={suggested && suggested !== care.composition ? `Pelas fibras dos fios da receita: ${suggested}.` : undefined} fullWidth />
              <Input label="Nome do ateliê na etiqueta" value={atelier} onChange={e => setAtelier(e.target.value)} fullWidth />
              <div className="full">
                <TextArea label="Recado para quem recebe" optional rows={2} maxLength={160} value={care.note ?? ''} onChange={e => setCare({ ...care, note: e.target.value })} fullWidth />
              </div>
            </div>
          </section>
        </div>
        <div className="stack">
          <section className="card">
            <div className="card-head">
              <h2>Como fica</h2>
              <a className="link-btn" href={url} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={14} /> Abrir a página
              </a>
            </div>
            {label(0)}
            <div className="mt-16" style={{ maxWidth: 200 }}>
              <Input label="Etiquetas na folha" type="number" min={1} max={24} value={copies} onChange={e => setCopies(Math.min(24, Math.max(1, parseInt(e.target.value, 10) || 1)))} />
            </div>
            <p className="small muted mt-8">Imprima em papel adesivo ou cartão, recorte e prenda na peça. O QR não expira: o conteúdo está no próprio código.</p>
          </section>
          <Link className="small link-btn" to={`/products/${product.id}`}>
            Voltar ao produto
          </Link>
        </div>
      </div>
      <div className="print-area" aria-hidden="true">
        {Array.from({ length: copies }, (_, i) => label(i))}
      </div>
    </ScreenLayout>
  );
};

export default CareLabelEditorScreen;
