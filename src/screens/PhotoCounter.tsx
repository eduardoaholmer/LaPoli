import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, RotateCcw, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { ScreenLayout } from '../components/ScreenLayout';
import { Button } from '../components/Button';
import { Segmented } from '../components/ui';

type Kind = 'ponto' | 'carreira';
interface Mark {
  id: number;
  x: number; // 0–1 na largura da foto
  y: number;
  kind: Kind;
}

/**
 * Contar pontos numa foto: toque em cada ponto (ou carreira) e o app numera e soma. Sem inteligência
 * artificial: quem conta é você, o app só não deixa perder a conta. A foto fica só na memória.
 */
export const PhotoCounterScreen: React.FC = () => {
  const [src, setSrc] = useState<string | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [kind, setKind] = useState<Kind>('ponto');
  const [zoom, setZoom] = useState(1);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(1);

  useEffect(() => () => {
    if (src) URL.revokeObjectURL(src);
  }, [src]);

  const open = (file?: File) => {
    if (!file) return;
    setSrc(URL.createObjectURL(file));
    setMarks([]);
    setZoom(1);
  };

  const add = (e: React.MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    setMarks(m => [...m, { id: nextId.current++, x, y, kind }]);
    if (navigator.vibrate) navigator.vibrate(10);
  };

  const count = (k: Kind) => marks.filter(m => m.kind === k).length;
  const numberOf = (mark: Mark) => marks.filter(m => m.kind === mark.kind && m.id <= mark.id).length;

  return (
    <ScreenLayout title="Contar pontos na foto" subtitle="Toque em cada ponto da foto; toque num número para desmarcar.">
      <div className="stack">
        <div className="row-wrap">
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => open(e.target.files?.[0])} />
          <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={e => open(e.target.files?.[0])} />
          <Button variant={src ? 'secondary' : 'primary'} icon={<Camera size={18} />} onClick={() => camRef.current?.click()}>
            Tirar foto
          </Button>
          <Button variant="secondary" icon={<ImagePlus size={18} />} onClick={() => fileRef.current?.click()}>
            Escolher foto
          </Button>
        </div>

        {src && (
          <>
            <div className="counter-bar card pad-sm">
              <Segmented<Kind>
                value={kind}
                onChange={setKind}
                options={[
                  { value: 'ponto', label: `Pontos · ${count('ponto')}` },
                  { value: 'carreira', label: `Carreiras · ${count('carreira')}` }
                ]}
                label="O que marcar"
              />
              <div className="row" style={{ gap: 6 }}>
                <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label="Diminuir zoom" onClick={() => setZoom(z => Math.max(1, z - 0.5))} disabled={zoom <= 1}>
                  <ZoomOut size={18} />
                </button>
                <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label="Aumentar zoom" onClick={() => setZoom(z => Math.min(4, z + 0.5))} disabled={zoom >= 4}>
                  <ZoomIn size={18} />
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMarks(m => m.slice(0, -1))} disabled={!marks.length}>
                  <RotateCcw size={16} /> Desfazer
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMarks([])} disabled={!marks.length}>
                  <Trash2 size={16} /> Limpar
                </button>
              </div>
            </div>
            <div className="photo-count-scroll">
              <div className="photo-count" style={{ width: `${zoom * 100}%` }} onClick={add} role="application" aria-label={`Foto: ${count('ponto')} pontos e ${count('carreira')} carreiras marcados`}>
                <img src={src} alt="Foto do trabalho" draggable={false} />
                {marks.map(m => (
                  <button
                    key={m.id}
                    type="button"
                    className={`mark ${m.kind}`}
                    style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }}
                    onClick={e => {
                      e.stopPropagation();
                      setMarks(list => list.filter(x => x.id !== m.id));
                    }}
                    aria-label={`Desmarcar ${m.kind} ${numberOf(m)}`}
                  >
                    {numberOf(m)}
                  </button>
                ))}
              </div>
            </div>
            <p className="display-num" aria-live="polite">
              {count('ponto')} pontos{count('carreira') ? ` · ${count('carreira')} carreiras` : ''}
            </p>
          </>
        )}
        {!src && <p className="muted">Fotografe a peça bem de perto, com boa luz. Use o zoom para tocar ponto por ponto; os números ajudam a não contar duas vezes.</p>}
      </div>
    </ScreenLayout>
  );
};

export default PhotoCounterScreen;
