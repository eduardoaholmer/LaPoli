import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Mic, Send, Trash2 } from 'lucide-react';
import { db } from '../data/db';
import { SETTINGS_ID, settingsService } from '../data/services';
import type { Settings } from '../types';
import { ask, SUGGESTIONS, type Answer, type ConsultData } from '../calculations/consultant';
import { ScreenLayout } from '../components/ScreenLayout';
import { Button, IconButton } from '../components/Button';
import { listenOnce, voiceSupported } from '../utils/handsFree';
import { notify } from '../utils/notify';

interface Turn {
  id: number;
  question: string;
  answer: Answer;
}

// a conversa sobrevive a ir numa tela pelo link da resposta e voltar (até fechar o app)
const KEY = 'lapoli_consultor';
const loadTurns = (): Turn[] => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? (saved as Turn[]) : [];
  } catch {
    return [];
  }
};

/**
 * Consultor: perguntas em português sobre os dados e sobre como usar o app. Responde no aparelho,
 * sem internet e sem inteligência artificial (calculations/consultant.ts).
 */
export const ConsultantScreen: React.FC = () => {
  const live = useLiveQuery(
    () => Promise.all([db.orders.toArray(), db.products.toArray(), db.purchases.toArray(), db.transactions.toArray(), db.settings.get(SETTINGS_ID)]),
    []
  );
  // configurações padrão enquanto não há nenhuma gravada
  const [defaults, setDefaults] = useState<Settings | null>(null);
  useEffect(() => {
    let alive = true;
    void settingsService.initializeDefault().then(s => {
      if (alive) setDefaults(s);
    });
    return () => {
      alive = false;
    };
  }, []);
  const data: ConsultData | null = useMemo(() => {
    if (!live) return null;
    const [orders, products, purchases, transactions, saved] = live;
    const settings = saved ?? defaults;
    return settings ? { orders, products, purchases, transactions, settings } : null;
  }, [live, defaults]);

  const [turns, setTurns] = useState<Turn[]>(loadTurns);
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const stopListening = useRef<(() => void) | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(turns.slice(-30)));
    } catch {
      /* sem espaço: a conversa só não fica guardada */
    }
  }, [turns]);
  useEffect(() => {
    if (turns.length) end.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [turns.length]);
  useEffect(() => () => stopListening.current?.(), []);

  const send = (question: string) => {
    const q = question.trim();
    if (!q || !data) return;
    setTurns(t => [...t, { id: Date.now(), question: q, answer: ask(q, data) }]);
    setText('');
  };

  const listen = () => {
    if (listening) {
      stopListening.current?.();
      return;
    }
    const stop = listenOnce(
      heard => send(heard),
      error => {
        setListening(false);
        stopListening.current = null;
        if (error) notify({ type: 'warning', message: 'Não deu para ouvir', detail: error });
      }
    );
    if (stop) {
      stopListening.current = stop;
      setListening(true);
    }
  };

  return (
    <ScreenLayout
      title="Consultor"
      subtitle="Pergunte sobre pedidos, dinheiro, estoque e produtos, ou como usar o app. As respostas saem dos seus dados, aqui no aparelho, sem internet."
      action={
        turns.length ? (
          <Button variant="secondary" icon={<Trash2 size={18} />} onClick={() => setTurns([])}>
            Limpar conversa
          </Button>
        ) : undefined
      }
    >
      <div className="consult">
        {!turns.length && (
          <div className="card consult-intro">
            <p className="small muted">Experimente perguntar:</p>
            <div className="chips">
              {SUGGESTIONS.map(s => (
                <button type="button" className="chip" key={s} onClick={() => send(s)} disabled={!data}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="consult-log" aria-live="polite">
          {turns.map((t, i) => (
            <React.Fragment key={t.id}>
              <p className="consult-q">{t.question}</p>
              <AnswerCard answer={t.answer} onAsk={send} last={i === turns.length - 1} />
            </React.Fragment>
          ))}
          <div ref={end} />
        </div>
        <form
          className="consult-composer"
          onSubmit={e => {
            e.preventDefault();
            send(text);
          }}
        >
          <input
            className="input"
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder={listening ? 'Ouvindo…' : 'Escreva sua pergunta'}
            aria-label="Sua pergunta"
            enterKeyHint="send"
            autoComplete="off"
          />
          {voiceSupported() && (
            <IconButton
              variant="secondary"
              className={listening ? 'consult-mic on' : 'consult-mic'}
              label={listening ? 'Parar de ouvir' : 'Falar a pergunta'}
              aria-pressed={listening}
              icon={<Mic size={20} />}
              onClick={listen}
              disabled={!data}
            />
          )}
          <IconButton type="submit" variant="primary" label="Perguntar" icon={<Send size={20} />} disabled={!text.trim() || !data} />
        </form>
      </div>
    </ScreenLayout>
  );
};

const AnswerCard: React.FC<{ answer: Answer; onAsk: (q: string) => void; last: boolean }> = ({ answer, onAsk, last }) => (
  <div className="consult-a">
    <p className="lead">{answer.text}</p>
    {answer.items?.length ? (
      <ul>
        {answer.items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    ) : null}
    {answer.note && <p className="note">{answer.note}</p>}
    {answer.links?.length ? (
      <div className="links">
        {answer.links.map(l => (
          <Link key={`${l.to}-${l.label}`} className="btn btn-secondary btn-sm" to={l.to}>
            {l.label}
            <ChevronRight size={16} />
          </Link>
        ))}
      </div>
    ) : null}
    {last && answer.followUps?.length ? (
      <div className="chips mt-16">
        {answer.followUps.map(f => (
          <button type="button" className="chip" key={f} onClick={() => onAsk(f)}>
            {f}
          </button>
        ))}
      </div>
    ) : null}
  </div>
);

export default ConsultantScreen;
