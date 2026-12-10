import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, ChevronLeft, ChevronRight, Coffee, Keyboard, ListOrdered, Mic, MicOff, Minus, Pause, Play, RotateCcw, Sun, Volume2, VolumeX, Watch } from 'lucide-react';
import { db } from '../data/db';
import { SETTINGS_ID } from '../data/services';
import { generateId, type CrochetProgress, type Order } from '../types';
import { parsePattern, stepTitle } from '../calculations/pattern';
import {
  breakDue,
  countUp,
  currentStepSeconds,
  durationText,
  emptyProgress,
  forecast,
  goToStep,
  isFinished,
  nextStep,
  paceText,
  pauseProgress,
  previousStep,
  rhythm,
  startProgress,
  stepSpeech
} from '../calculations/crochet';
import { speak, speechSupported, stopSpeaking, useKeyCommands, useMediaControls, useVoiceCommands, useWakeLock, voiceSupported, wakeLockSupported, mediaSessionSupported, type HandsFreeCommand } from '../utils/handsFree';
import { notify } from '../utils/notify';
import { GlossaryText } from '../components/GlossaryText';
import { Modal } from '../components/Modal';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { EmptyBoxIllustration } from '../components/Illustrations';
import { SkeletonGrid } from '../components/Skeleton';

const AUTO_READ_KEY = 'lapoli.croche.lerSozinho';

const isNewer = (a: CrochetProgress, b: CrochetProgress) => new Date(a.updatedAt).getTime() >= new Date(b.updatedAt).getTime();

const fmtTime = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const fmtDay = (d: Date) => d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });

/**
 * Modo crochê: a receita uma carreira por vez, em letra grande, para o tablet no apoio.
 * Próxima/voltar por toque, pedal, voz ou relógio; contador da carreira; tela sempre acesa;
 * cronômetro (no pedido, vira horas no acerto), ritmo, previsão de término e lembrete de pausa.
 * O progresso fica gravado no pedido (ou no produto) e passa de um aparelho para o outro pela nuvem.
 */
export const CrochetModeScreen: React.FC = () => {
  const { kind = 'produto', id = '' } = useParams();
  const navigate = useNavigate();
  const isOrder = kind === 'pedido';
  const order = useLiveQuery(() => (isOrder ? db.orders.get(id) : undefined), [isOrder, id], null);
  const productId = isOrder ? (order ? order.productId : undefined) : id;
  const product = useLiveQuery(() => (productId ? db.products.get(productId) : undefined), [productId], null);
  const settings = useLiveQuery(() => db.settings.get(SETTINGS_ID), []);

  const parsed = useMemo(() => parsePattern(product?.pattern ?? ''), [product?.pattern]);
  const steps = parsed.steps;
  const pieces = isOrder ? Math.max(1, order?.quantity ?? 1) : 1;
  const saved = (isOrder ? order?.progress : product?.progress) ?? null;
  // o último passo gravado por esta tela vale até o banco devolver um igual ou mais novo:
  // assim dois toques seguidos no pedal avançam duas carreiras, e não uma
  const [pending, setPending] = useState<CrochetProgress | null>(null);
  const progress: CrochetProgress = pending && (!saved || isNewer(pending, saved)) ? pending : (saved ?? emptyProgress());

  const [now, setNow] = useState(() => Date.now());
  const [autoRead, setAutoRead] = useState(() => localStorage.getItem(AUTO_READ_KEY) === '1');
  const [voiceOn, setVoiceOn] = useState(false);
  const [keepAwake, setKeepAwake] = useState(true);
  const [listOpen, setListOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [workingSince, setWorkingSince] = useState<number | null>(null);
  const awake = useWakeLock(keepAwake);

  // o relógio da tela anda a cada segundo enquanto o cronômetro está ligado
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), progress.runningSince ? 1000 : 30000);
    return () => window.clearInterval(t);
  }, [progress.runningSince]);

  // pausa: conta desde que o cronômetro foi ligado nesta tela (ou desde que a tela abriu com ele ligado);
  // ajustado durante a renderização, com o relógio da tela, em vez de num efeito
  if (progress.runningSince && workingSince === null) setWorkingSince(now);
  if (!progress.runningSince && workingSince !== null) setWorkingSince(null);

  const latest = useRef({ progress, order, product });
  useEffect(() => {
    latest.current = { progress, order, product };
  });

  const save = useCallback(
    async (next: CrochetProgress, extra: Partial<Order> = {}) => {
      latest.current = { ...latest.current, progress: next };
      setPending(next);
      if (isOrder) await db.orders.update(id, { progress: next, ...extra });
      else await db.products.update(id, { progress: next });
    },
    [isOrder, id]
  );

  const finished = isFinished(progress, steps);
  const step = steps[Math.min(progress.step, Math.max(0, steps.length - 1))];
  const following = steps[progress.step + 1];

  const sayStep = useCallback((p: CrochetProgress) => {
    const s = steps[p.step];
    if (!s) return speak('Receita concluída. Parabéns!');
    speak(stepSpeech(s, steps[p.step - 1]));
  }, [steps]);

  /** Liga o cronômetro do modo crochê e, no pedido, o cronômetro de horas do pedido junto. */
  const startTimer = useCallback(async () => {
    const { progress: p, order: o } = latest.current;
    const extra: Partial<Order> = isOrder && o && !o.timerStartedAt ? { timerStartedAt: new Date() } : {};
    await save(startProgress(p), extra);
  }, [isOrder, save]);

  /** Pausa; no pedido, as horas desde que o cronômetro do pedido ligou viram uma anotação de horas. */
  const pauseTimer = useCallback(async () => {
    const { progress: p, order: o } = latest.current;
    const extra: Partial<Order> = {};
    if (isOrder && o?.timerStartedAt) {
      const hours = Math.max(0.05, Math.round(((Date.now() - new Date(o.timerStartedAt).getTime()) / 3600000) * 20) / 20);
      extra.timerStartedAt = undefined;
      extra.log = [...(o.log ?? []), { id: generateId(), date: new Date(), type: 'horas', quantity: hours, text: 'Modo crochê' }];
    }
    await save(pauseProgress(p), extra);
  }, [isOrder, save]);

  const run = useCallback(
    async (cmd: HandsFreeCommand) => {
      const p = latest.current.progress;
      let next: CrochetProgress | null = null;
      if (cmd === 'next') next = isFinished(p, steps) ? null : nextStep(p, steps, pieces);
      else if (cmd === 'prev') next = previousStep(p, steps);
      else if (cmd === 'count') next = countUp(p, 1);
      else if (cmd === 'uncount') next = countUp(p, -1);
      else if (cmd === 'read') return sayStep(p);
      else if (cmd === 'pause') {
        await pauseTimer();
        return speak('Cronômetro pausado.');
      } else if (cmd === 'resume') {
        await startTimer();
        return sayStep(p);
      }
      if (!next || next === p) return;
      if (navigator.vibrate) navigator.vibrate(cmd === 'count' ? 15 : 30);
      await save(next);
      if (cmd === 'count' || cmd === 'uncount') {
        if (autoRead || voiceOn) speak(String(next.count));
        return;
      }
      if (autoRead || voiceOn) sayStep(next);
    },
    [steps, pieces, save, sayStep, autoRead, voiceOn, pauseTimer, startTimer]
  );

  useKeyCommands(steps.length > 0, run);
  useVoiceCommands(voiceOn, run, reason => {
    setVoiceOn(false);
    notify({ type: 'warning', message: 'Comandos de voz desligados', detail: reason });
  });
  const title = step ? `${step.kind === 'row' ? step.label : 'Instrução'} · ${step.text}` : 'Receita concluída';
  const media = useMediaControls(title, product?.name ?? 'Crochê', run);

  useEffect(() => () => stopSpeaking(), []);

  const toggleAutoRead = () => {
    const v = !autoRead;
    setAutoRead(v);
    localStorage.setItem(AUTO_READ_KEY, v ? '1' : '0');
    if (v && step) sayStep(progress);
    else stopSpeaking();
  };

  const loading = (isOrder && order === null) || product === null;
  if (loading) {
    return (
      <div className="crochet">
        <SkeletonGrid count={2} />
      </div>
    );
  }
  if (!product || (isOrder && !order)) {
    return <EmptyState icon={<EmptyBoxIllustration size={112} />} title={isOrder ? 'Pedido não encontrado' : 'Produto não encontrado'} description={isOrder && order && !order.productId ? 'Este pedido é uma peça sob medida, sem produto do catálogo. Cadastre o produto com a receita para usar o modo crochê.' : 'Ele pode ter sido excluído.'} action={{ label: 'Voltar', onClick: () => navigate(-1) }} />;
  }
  if (!steps.length) {
    return (
      <EmptyState
        icon={<EmptyBoxIllustration size={112} />}
        title="Este produto ainda não tem receita"
        description="Cole a receita (ou abra o PDF) e o app separa as carreiras para você seguir uma por vez."
        action={{ label: 'Adicionar receita', onClick: () => navigate(`/products/${product.id}/receita`) }}
      />
    );
  }

  const r = rhythm(progress);
  const pace = paceText(r);
  const hoursPerDay = settings?.hoursPerDay || 3;
  const f = forecast(progress, steps, pieces, hoursPerDay, now);
  const stepSecs = currentStepSeconds(progress, now);
  const running = !!progress.runningSince;
  const everyMin = settings?.breakEveryMinutes ?? 45;
  const breakTime = running && breakDue(workingSince, everyMin, now);
  const piece = progress.piece ?? 1;
  const doneInPiece = Math.min(progress.step, steps.length);
  const percent = Math.round(((piece - 1) * steps.length + doneInPiece) / (pieces * steps.length) * 100);
  const backTo = isOrder ? `/orders/${id}` : `/products/${id}`;

  const finishText = f
    ? f.days <= 1 && new Date(f.finishDate).toDateString() === new Date(now).toDateString()
      ? `termina hoje por volta das ${fmtTime(f.finishDate)}`
      : `faltam ${durationText(f.remainingSeconds)} · ${Math.ceil(f.days)} dia${Math.ceil(f.days) > 1 ? 's' : ''} de crochê (${hoursPerDay} h/dia), até ${fmtDay(f.finishDate)}`
    : null;

  return (
    <div className="crochet">
      <header className="crochet-top">
        <Link className="btn btn-ghost btn-sm" to={backTo} aria-label="Sair do modo crochê">
          <ArrowLeft size={18} />
          <span className="hide-sm">Sair</span>
        </Link>
        <div className="grow crochet-name">
          <b>{product.name}</b>
          <span className="small muted">
            {isOrder && order ? `Pedido de ${order.clientName}` : 'Sem pedido'}
            {pieces > 1 && ` · peça ${Math.min(piece, pieces)} de ${pieces}`}
          </span>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setListOpen(true)}>
          <ListOrdered size={18} />
          <span className="hide-sm">Receita</span>
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setHelpOpen(true)} aria-label="Pedal, voz e relógio">
          <Keyboard size={18} />
        </button>
      </header>

      <div className="crochet-progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Andamento da receita">
        <i style={{ width: `${percent}%` }} />
      </div>

      {finished ? (
        <section className="crochet-card done">
          <h1 className="crochet-instr">Receita concluída!</h1>
          <p className="muted">{progress.done.length} passos registrados{pace ? ` · ritmo de ${pace}` : ''}.</p>
          <div className="row-wrap" style={{ justifyContent: 'center' }}>
            {isOrder && (
              <Button onClick={async () => {
                if (running) await pauseTimer();
                navigate(`/orders/${id}`);
              }}>
                Ir para o pedido e marcar a peça como pronta
              </Button>
            )}
            <Button variant="secondary" icon={<RotateCcw size={18} />} onClick={() => save({ ...emptyProgress(), done: progress.done, runningSince: progress.runningSince })}>
              Recomeçar a receita
            </Button>
          </div>
        </section>
      ) : (
        <section className="crochet-card" aria-live="polite">
          <div className="crochet-where">
            <span className="eyebrow">{stepTitle(step)}</span>
            {step.span && <span className="tag-soft">{step.span.n}ª de {step.span.of} carreiras iguais</span>}
          </div>
          <div className="crochet-instr">
            <GlossaryText text={step.text || '—'} />
          </div>
          {step.total !== undefined && (
            <p className="crochet-total">
              Total: <b className="num">{step.total}</b> pontos
            </p>
          )}

          <div className="crochet-counter">
            <button type="button" className="btn btn-secondary btn-icon" aria-label="Diminuir contador" onClick={() => run('uncount')} disabled={progress.count <= 0}>
              <Minus size={22} />
            </button>
            <button type="button" className={`count-btn ${step.repeats && progress.count >= step.repeats ? 'ok' : ''}`} onClick={() => run('count')} aria-label="Contar mais um">
              <span className="num">{progress.count}</span>
              <span className="small">{step.repeats ? `de ${step.repeats} repetições` : 'toque para contar'}</span>
            </button>
          </div>

          {following && (
            <p className="crochet-next small muted">
              Depois: <b>{following.kind === 'row' ? following.label : 'instrução'}</b> · {following.text}
            </p>
          )}
        </section>
      )}

      <nav className="crochet-nav" aria-label="Passos">
        <button type="button" className="btn btn-secondary nav-prev" onClick={() => run('prev')} disabled={progress.step <= 0 && piece <= 1}>
          <ChevronLeft size={28} />
          Voltar
        </button>
        <button type="button" className="btn btn-primary nav-next" onClick={() => run('next')} disabled={finished}>
          {step?.kind === 'note' ? 'Feito' : 'Próxima carreira'}
          <ChevronRight size={28} />
        </button>
      </nav>

      <div className="crochet-status">
        <button type="button" className={`btn ${running ? 'btn-secondary' : 'btn-primary'} btn-sm`} onClick={() => (running ? pauseTimer() : startTimer())}>
          {running ? <Pause size={16} /> : <Play size={16} />}
          {running ? 'Pausar' : 'Começar a contar o tempo'}
        </button>
        <span className="small">
          {running || stepSecs > 0 ? <>Nesta carreira: <b className="num">{durationText(stepSecs)}</b></> : 'Cronômetro parado'}
          {pace && <> · ritmo <b>{pace}</b></>}
          {finishText && <> · {finishText}</>}
          {!pace && <span className="muted"> · o ritmo e a previsão aparecem depois de algumas carreiras com o cronômetro ligado</span>}
        </span>
      </div>

      <div className="crochet-tools" role="group" aria-label="Mãos livres">
        {speechSupported() && (
          <button type="button" className={`chip ${autoRead ? 'on' : ''}`} aria-pressed={autoRead} onClick={toggleAutoRead}>
            {autoRead ? <Volume2 size={16} /> : <VolumeX size={16} />} Ler cada carreira
          </button>
        )}
        {speechSupported() && (
          <button type="button" className="chip" onClick={() => sayStep(progress)}>
            <Volume2 size={16} /> Ler agora
          </button>
        )}
        {voiceSupported() && (
          <button type="button" className={`chip ${voiceOn ? 'on' : ''}`} aria-pressed={voiceOn} onClick={() => setVoiceOn(v => !v)}>
            {voiceOn ? <Mic size={16} /> : <MicOff size={16} />} Comandos de voz
          </button>
        )}
        {mediaSessionSupported() && (
          <button
            type="button"
            className={`chip ${media.on ? 'on' : ''}`}
            aria-pressed={media.on}
            onClick={async () => {
              if (media.on) return media.stop();
              const ok = await media.start();
              notify(ok ? { type: 'success', message: 'Relógio e fone ligados', detail: 'Use “próxima música” para avançar e “anterior” para voltar.' } : { type: 'warning', message: 'Não deu para ligar os controles de música neste aparelho' });
            }}
          >
            <Watch size={16} /> Relógio / fone
          </button>
        )}
        {wakeLockSupported() && (
          <button type="button" className={`chip ${keepAwake ? 'on' : ''}`} aria-pressed={keepAwake} onClick={() => setKeepAwake(v => !v)}>
            <Sun size={16} /> Tela acesa{keepAwake && !awake ? ' (aguardando)' : ''}
          </button>
        )}
      </div>

      <Modal isOpen={breakTime} onClose={() => setWorkingSince(Date.now() - Math.max(0, everyMin - 10) * 60000)} title="Hora de uma pausa" size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setWorkingSince(Date.now() - Math.max(0, everyMin - 10) * 60000)}>Mais 10 minutos</Button>
            <Button onClick={async () => {
              await pauseTimer();
              setWorkingSince(null);
            }}>Pausar agora</Button>
          </>
        }
      >
        <BreakReminder minutes={everyMin} />
      </Modal>

      <Modal isOpen={listOpen} onClose={() => setListOpen(false)} title="Ir para um passo" size="md">
        <ol className="recipe-steps jump">
          {steps.map(s => (
            <li key={s.index} className={`recipe-step ${s.kind} ${s.index === progress.step ? 'here' : ''}`}>
              <button type="button" onClick={async () => {
                await save(goToStep(progress, s.index, steps));
                setListOpen(false);
              }}>
                <span className="lbl">{s.kind === 'row' ? s.label : '•'}</span>
                <span className="grow">{s.section && <span className="faint small">{s.section}{s.copy ? ` ${s.copy.n}/${s.copy.of}` : ''} · </span>}{s.text}</span>
                {s.total !== undefined && <span className="num small muted">({s.total})</span>}
              </button>
            </li>
          ))}
        </ol>
        <p className="small mt-16">
          <Link to={`/products/${product.id}/receita`}>Editar a receita</Link>
        </p>
      </Modal>

      <Modal isOpen={helpOpen} onClose={() => setHelpOpen(false)} title="Mãos ocupadas" size="md">
        <HandsFreeHelp />
      </Modal>
    </div>
  );
};

const BreakReminder: React.FC<{ minutes: number }> = ({ minutes }) => {
  useEffect(() => {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    speak('Hora de uma pausa. Solte a agulha, abra e feche as mãos e alongue os punhos.');
  }, []);
  return (
    <div className="stack-sm">
      <p>
        <Coffee size={18} style={{ verticalAlign: -3 }} /> Você está há <b>{minutes} minutos</b> crochetando sem parar.
      </p>
      <ul className="plain-list small">
        <li>Solte a agulha e abra e feche as mãos 10 vezes.</li>
        <li>Estique o braço com a palma para a frente e puxe os dedos de leve para trás, 15 segundos em cada mão.</li>
        <li>Gire os ombros e olhe para longe por um minuto.</li>
      </ul>
      <p className="small muted">O intervalo do lembrete fica em Configurações.</p>
    </div>
  );
};

/** Como usar pedal, voz e relógio em cada aparelho. */
export const HandsFreeHelp: React.FC = () => (
  <div className="stack small">
    <div>
      <b>Pedal Bluetooth ou teclado</b>
      <p className="muted">Pedais de virar página funcionam como teclado. Pareie o pedal no tablet e abra o modo crochê.</p>
      <ul className="plain-list">
        <li><kbd>→</kbd> <kbd>Page Down</kbd> <kbd>Espaço</kbd>: próxima carreira</li>
        <li><kbd>←</kbd> <kbd>Page Up</kbd>: voltar</li>
        <li><kbd>↑</kbd> / <kbd>↓</kbd>: contador +1 / −1</li>
        <li><kbd>R</kbd>: ler a carreira em voz alta</li>
      </ul>
    </div>
    <div>
      <b>Comandos de voz</b>
      <p className="muted">Diga “próxima”, “volta”, “conta”, “repete”, “pausa” ou “continua”. No iPhone e no Android o reconhecimento de fala usa a internet (o áudio vai para o serviço de voz da Apple ou do Google). O app não obedece ao que ele mesmo lê.</p>
    </div>
    <div>
      <b>Relógio ou fone</b>
      <p className="muted">Toque em “Relógio / fone”: o app toca um áudio silencioso e os botões de música passam a valer. “Próxima música” avança, “anterior” volta e play/pause lê a carreira de novo. No relógio Xiaomi ou Huawei, use o controle de música do celular (iPhone): o progresso vai para o tablet pela nuvem, se você entrou com sua conta. Música de outro app pode pausar enquanto isso estiver ligado.</p>
    </div>
    <div>
      <b>Tela acesa</b>
      <p className="muted">Enquanto o modo crochê está aberto, a tela não apaga. Some se você trocar de app; volta quando você retorna.</p>
    </div>
  </div>
);

export default CrochetModeScreen;
