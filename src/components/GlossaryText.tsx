import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ExternalLink, PlayCircle } from 'lucide-react';
import { db } from '../data/db';
import { SETTINGS_ID } from '../data/services';
import { splitGlossary, videoUrl, youtubeId, type GlossaryTerm } from '../calculations/glossary';
import { Modal } from './Modal';

/** O ponto explicado: descrição, siglas e o vídeo (o escolhido em Glossário, ou uma busca no YouTube). */
// vai direto no <body>: dentro do título do passo, o modal herdaria a letra grande da receita
export const TermModal: React.FC<{ term: GlossaryTerm | null; onClose: () => void }> = ({ term, onClose }) =>
  term ? createPortal(<TermModalBody term={term} onClose={onClose} />, document.body) : null;

// só o modal aberto lê as Configurações (uma receita tem dezenas de siglas na tela)
const TermModalBody: React.FC<{ term: GlossaryTerm; onClose: () => void }> = ({ term, onClose }) => {
  const settings = useLiveQuery(() => db.settings.get(SETTINGS_ID), []);
  const custom = settings?.glossaryVideos?.[term.id];
  const url = videoUrl(term, settings?.glossaryVideos);
  const yt = youtubeId(custom);
  return (
    <Modal isOpen onClose={onClose} title={`${term.name} (${term.abbr})`} size="md">
      <div className="stack">
        <p>{term.description}</p>
        <p className="small muted">
          Em receitas em inglês: <b>{term.en.join(', ')}</b>
          {term.aliases.length > 1 && <> · também escrito {term.aliases.filter(a => a !== term.abbr.toLowerCase()).slice(0, 3).join(', ')}</>}
        </p>
        {yt && (
          <div className="video-embed">
            <iframe src={`https://www.youtube-nocookie.com/embed/${yt}`} title={`Vídeo: ${term.name}`} allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" />
          </div>
        )}
        <a className="btn btn-secondary" href={url} target="_blank" rel="noopener noreferrer">
          {custom ? <PlayCircle size={18} /> : <ExternalLink size={18} />}
          {custom ? 'Abrir o vídeo' : 'Ver vídeos deste ponto no YouTube'}
        </a>
        {!custom && <p className="small muted">Achou um vídeo bom? Guarde o link em Crochê › Glossário e ele aparece aqui.</p>}
      </div>
    </Modal>
  );
};

/** Texto da receita com as siglas tocáveis: "6 pb" → toque em "pb" e veja o ponto baixo. */
export const GlossaryText: React.FC<{ text: string; className?: string }> = ({ text, className }) => {
  const [open, setOpen] = useState<GlossaryTerm | null>(null);
  return (
    <span className={className}>
      {splitGlossary(text).map((p, i) =>
        p.term ? (
          <button key={i} type="button" className="term" onClick={() => setOpen(p.term!)} title={p.term.name}>
            {p.text}
          </button>
        ) : (
          <React.Fragment key={i}>{p.text}</React.Fragment>
        )
      )}
      <TermModal term={open} onClose={() => setOpen(null)} />
    </span>
  );
};
