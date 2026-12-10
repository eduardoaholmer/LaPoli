import React, { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Camera, Check, FileText, Languages, Play, Save } from 'lucide-react';
import { db } from '../data/db';
import { productService } from '../data/services';
import { looksEnglish, parsePattern, translatePattern, type PatternStep } from '../calculations/pattern';
import { textFromFile, tidyOcr } from '../utils/importText';
import { useLeaveWarning } from '../utils/leaveWarning';
import { notify } from '../utils/notify';
import { ScreenLayout } from '../components/ScreenLayout';
import { Button } from '../components/Button';
import { TextArea } from '../components/Input';
import { Alert } from '../components/ui';
import { GlossaryText } from '../components/GlossaryText';
import { SkeletonGrid } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import { EmptyBoxIllustration } from '../components/Illustrations';

const EXAMPLE = `Material: fio amigurumi 125 m, agulha 2,5 mm, olhos 9 mm, enchimento

Cabeça
C1: 6 pb no AM (6)
C2: 6 aum (12)
C3: (1 pb, 1 aum) x6 (18)
C4 a C8: 18 pb (18)
Encha a cabeça.
C9: (1 pb, 1 dim) x6 (12)
C10: 6 dim (6)
Arremate.

Braços (faça 2)
C1: 5 pb no AM (5)
C2 a C6: 5 pb (5)`;

const StepLine: React.FC<{ step: PatternStep }> = ({ step }) => (
  <li className={`recipe-step ${step.kind}`}>
    <span className="lbl">{step.kind === 'row' ? step.label : '•'}</span>
    <span className="grow">
      <GlossaryText text={step.text || '—'} />
      {step.span && <span className="faint small"> · {step.span.n}ª de {step.span.of} iguais</span>}
    </span>
    {step.total !== undefined && <span className="num small muted">({step.total})</span>}
  </li>
);

/**
 * Receita do produto: cola o texto (ou abre um PDF, ou tira foto da página), confere como o app entendeu
 * e grava. O modo crochê lê esta receita passo a passo.
 */
export const RecipeEditorScreen: React.FC = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const product = useLiveQuery(() => db.products.get(id), [id], null);
  // null = ainda igual ao que está gravado no produto
  const [text, setText] = useState<string | null>(null);
  const [sourceEdit, setSource] = useState<{ value?: string } | null>(null);
  const [busy, setBusy] = useState<{ message: string; fraction?: number } | null>(null);
  const [uk, setUk] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const value = text ?? product?.pattern ?? '';
  const source = sourceEdit ? sourceEdit.value : product?.patternSource;
  const parsed = useMemo(() => parsePattern(value), [value]);
  const dirty = !!product && (value !== (product.pattern ?? '') || source !== product.patternSource);
  useLeaveWarning(dirty);
  const english = useMemo(() => looksEnglish(value), [value]);

  if (product === null) {
    return (
      <ScreenLayout title="Receita">
        <SkeletonGrid count={2} />
      </ScreenLayout>
    );
  }
  if (!product) {
    return <EmptyState icon={<EmptyBoxIllustration size={112} />} title="Produto não encontrado" description="Ele pode ter sido excluído." action={{ label: 'Voltar aos produtos', onClick: () => navigate('/products') }} />;
  }

  const importFile = async (file?: File) => {
    if (!file) return;
    try {
      setBusy({ message: 'Abrindo o arquivo…' });
      const { text: read, how } = await textFromFile(file, (message, fraction) => setBusy({ message, fraction }));
      const clean = how === 'ocr' ? tidyOcr(read) : read.trim();
      if (!clean) {
        notify({ type: 'warning', message: 'Não encontrei texto neste arquivo', detail: 'Tente uma foto mais nítida, com a página reta e bem iluminada.' });
        return;
      }
      setText(value.trim() ? `${value.trim()}\n\n${clean}` : clean);
      setSource({ value: how === 'ocr' ? `Foto: ${file.name}` : file.name });
      notify({ type: 'success', message: how === 'ocr' ? 'Texto lido da imagem' : 'Texto do PDF copiado', detail: 'Confira ao lado como ficou e corrija o que precisar antes de salvar.' });
    } catch (e) {
      console.error(e);
      notify({ type: 'error', message: 'Não deu para ler o arquivo', detail: navigator.onLine ? 'O arquivo pode estar protegido ou corrompido.' : 'Para ler fotos, a primeira vez precisa de internet (baixa o leitor de texto).' });
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
      if (cameraRef.current) cameraRef.current.value = '';
    }
  };

  const save = async () => {
    const patch: Partial<typeof product> = { pattern: value.trim() || undefined, patternSource: source };
    if (!product.needleSize && parsed.info.hook) patch.needleSize = parsed.info.hook;
    await productService.update(product.id, patch);
    // volta a seguir o produto (o texto salvo já vem sem os espaços das pontas)
    setText(null);
    setSource(null);
    notify({ type: 'success', message: 'Receita salva', detail: patch.needleSize ? `A agulha ${patch.needleSize} foi anotada no produto.` : undefined });
  };

  const info = parsed.info;
  const infoItems = [
    info.hook && `Agulha ${info.hook}`,
    info.yarnWeight && `Fio ${info.yarnWeight}`,
    info.yardage && `Metragem ${info.yardage}`,
    info.gauge && `Amostra: ${info.gauge}`
  ].filter(Boolean) as string[];

  return (
    <ScreenLayout
      title={`Receita · ${product.name}`}
      subtitle={parsed.steps.length ? `${parsed.rows} carreiras${parsed.steps.length > parsed.rows ? ` e ${parsed.steps.length - parsed.rows} instruções` : ''}${parsed.sections.filter(s => s.name).length ? ` em ${parsed.sections.filter(s => s.name).length} partes` : ''}` : 'Cole a receita ou abra um PDF'}
      action={
        <>
          <Button variant="secondary" icon={<Save size={18} />} onClick={save} disabled={!dirty}>
            {dirty ? 'Salvar receita' : 'Salva'}
          </Button>
          <Button
            icon={<Play size={18} />}
            disabled={!parsed.steps.length}
            onClick={async () => {
              if (dirty) await save();
              navigate(`/croche/produto/${product.id}`);
            }}
          >
            Modo crochê
          </Button>
        </>
      }
    >
      <div className="grid g-main-side">
        <div className="stack">
          <div className="card">
            <div className="row-wrap mb-16">
              <input ref={fileRef} type="file" accept="application/pdf,image/*,text/plain,.txt" hidden onChange={e => importFile(e.target.files?.[0])} />
              <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={e => importFile(e.target.files?.[0])} />
              <Button variant="secondary" size="sm" icon={<FileText size={16} />} onClick={() => fileRef.current?.click()} disabled={!!busy}>
                Abrir PDF ou imagem
              </Button>
              <Button variant="secondary" size="sm" icon={<Camera size={16} />} onClick={() => cameraRef.current?.click()} disabled={!!busy}>
                Fotografar a receita
              </Button>
              {!value.trim() && (
                <button type="button" className="link-btn" onClick={() => setText(EXAMPLE)}>
                  Ver um exemplo
                </button>
              )}
            </div>
            {busy && (
              <div className="import-progress" role="status">
                <span>{busy.message}</span>
                {busy.fraction !== undefined && <progress max={1} value={busy.fraction} />}
              </div>
            )}
            {english && (
              <Alert
                tone="info"
                icon={<Languages size={20} />}
                title="Parece uma receita em inglês (Ravelry, Etsy…)"
                className="mb-16"
                actions={
                  <>
                    <button type="button" className="link-btn" onClick={() => setText(translatePattern(value, { uk }))}>
                      Trocar siglas para português
                    </button>
                    <label className="small row" style={{ gap: 6 }}>
                      <input type="checkbox" checked={uk} onChange={e => setUk(e.target.checked)} />
                      Receita britânica (UK: dc = pb)
                    </label>
                  </>
                }
              >
                sc vira pb, inc vira aum, Rnd vira C… O app entende as duas formas; trocar só ajuda na leitura em voz alta.
              </Alert>
            )}
            <TextArea
              label="Texto da receita"
              rows={18}
              value={value}
              onChange={e => setText(e.target.value)}
              placeholder={'Cabeça\nC1: 6 pb no AM (6)\nC2: 6 aum (12)\nC3: (1 pb, 1 aum) x6 (18)\nC4 a C8: 18 pb (18)'}
              help="Uma carreira por linha: C1, C2… (ou R1, Rnd 1, Carreira 1). “C4 a C8” vira 5 carreiras; “Braços (faça 2)” repete a parte. Linhas sem número viram instruções (Encha, Arremate)."
              className="mono"
              fullWidth
            />
            {source && <p className="small muted mt-8">Origem: {source}</p>}
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <div className="card-head">
              <h2>Como o app entendeu</h2>
            </div>
            {infoItems.length > 0 && (
              <div className="chips mb-16">
                {infoItems.map(i => (
                  <span key={i} className="chip">{i}</span>
                ))}
              </div>
            )}
            {info.materials.length > 0 && (
              <div className="mb-16">
                <span className="eyebrow">Materiais</span>
                <ul className="plain-list small">
                  {info.materials.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
            {parsed.warnings.length > 0 && (
              <Alert tone="warning" icon={<AlertTriangle size={20} />} title="Confira estas contas" className="mb-16">
                {parsed.warnings.slice(0, 4).join(' ')}
              </Alert>
            )}
            {parsed.steps.length === 0 ? (
              <p className="muted small">A lista de passos aparece aqui enquanto você escreve.</p>
            ) : (
              <div className="stack-sm recipe-preview">
                {parsed.sections.map((sec, i) => {
                  const steps = parsed.steps.slice(sec.first, sec.first + sec.count / sec.copies);
                  return (
                    <div key={i}>
                      {sec.name && (
                        <h3 className="recipe-sec">
                          {sec.name}
                          {sec.copies > 1 && <span className="faint small"> · faça {sec.copies}</span>}
                        </h3>
                      )}
                      <ol className="recipe-steps">
                        {steps.map(s => (
                          <StepLine key={s.index} step={s} />
                        ))}
                      </ol>
                    </div>
                  );
                })}
              </div>
            )}
            <p className="small muted mt-16">
              <Check size={13} style={{ verticalAlign: -2 }} /> Toque numa sigla (pb, aum…) para ver como se faz o ponto.
            </p>
          </div>
          <Link className="small link-btn" to={`/products/${product.id}`}>
            Voltar ao produto
          </Link>
        </div>
      </div>
    </ScreenLayout>
  );
};

export default RecipeEditorScreen;
