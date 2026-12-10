import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ExternalLink, PlayCircle, Search } from 'lucide-react';
import { db } from '../data/db';
import { SETTINGS_ID, settingsService } from '../data/services';
import { GLOSSARY, videoUrl, youtubeId, type GlossaryTerm } from '../calculations/glossary';
import { ScreenLayout } from '../components/ScreenLayout';
import { Input } from '../components/Input';
import { notify } from '../utils/notify';

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const TermCard: React.FC<{ term: GlossaryTerm; videos: Record<string, string> }> = ({ term, videos }) => {
  const [editing, setEditing] = useState(false);
  const [link, setLink] = useState(videos[term.id] ?? '');
  const custom = videos[term.id];
  const yt = youtubeId(custom);

  const saveLink = async () => {
    const value = link.trim();
    if (value && !/^https?:\/\//i.test(value)) {
      notify({ type: 'warning', message: 'Cole o link completo do vídeo', detail: 'Ele começa com https://' });
      return;
    }
    const next = { ...videos };
    if (value) next[term.id] = value;
    else delete next[term.id];
    await settingsService.update({ glossaryVideos: next });
    setEditing(false);
    notify({ type: 'success', message: value ? 'Vídeo guardado' : 'Vídeo removido', detail: value ? `Aparece quando você tocar em “${term.abbr}” numa receita.` : undefined });
  };

  return (
    <article className="card glossary-card" id={`ponto-${term.id}`}>
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <div>
          <h2 className="glossary-name">
            {term.name} <span className="abbr">{term.abbr}</span>
          </h2>
          <p className="small muted">Em inglês: {term.en.join(', ')}</p>
        </div>
        {term.produces !== undefined && term.produces !== 1 && !term.ignoreInCount && <span className="tag-soft small">{term.produces === 2 ? '+1 ponto' : term.produces === 0 ? 'não conta ponto' : ''}</span>}
      </div>
      <p className="mt-8">{term.description}</p>
      {yt && (
        <div className="video-embed mt-16">
          <iframe src={`https://www.youtube-nocookie.com/embed/${yt}`} title={`Vídeo: ${term.name}`} allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" />
        </div>
      )}
      <div className="row-wrap mt-16">
        <a className="btn btn-secondary btn-sm" href={videoUrl(term, videos)} target="_blank" rel="noopener noreferrer">
          {custom ? <PlayCircle size={16} /> : <ExternalLink size={16} />}
          {custom ? 'Abrir o vídeo' : 'Buscar vídeos'}
        </a>
        <button type="button" className="link-btn" onClick={() => setEditing(e => !e)}>
          {custom ? 'Trocar vídeo' : 'Guardar um vídeo'}
        </button>
      </div>
      {editing && (
        <div className="row-wrap mt-8" style={{ alignItems: 'flex-end' }}>
          <div className="grow">
            <Input label="Link do vídeo" type="url" inputMode="url" value={link} onChange={e => setLink(e.target.value)} placeholder="https://youtu.be/…" help="Vídeos do YouTube aparecem aqui dentro; os outros abrem no app do site." fullWidth />
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={saveLink}>
            Salvar
          </button>
        </div>
      )}
    </article>
  );
};

/** Glossário: o que é cada sigla, como se escreve em inglês e um vídeo do ponto. */
export const GlossaryScreen: React.FC = () => {
  const settings = useLiveQuery(() => db.settings.get(SETTINGS_ID), []);
  const [q, setQ] = useState('');
  const videos = settings?.glossaryVideos ?? {};
  const list = useMemo(() => {
    const t = strip(q.trim());
    if (!t) return GLOSSARY;
    return GLOSSARY.filter(term => strip([term.name, term.abbr, ...term.aliases, ...term.en, term.description].join(' ')).includes(t));
  }, [q]);

  return (
    <ScreenLayout title="Glossário de pontos" subtitle="Toque numa sigla dentro de qualquer receita para abrir o ponto aqui explicado.">
      <div className="stack">
        <Input aria-label="Procurar ponto" icon={<Search size={18} />} placeholder="Procurar: pb, aumento, sc, magic ring…" value={q} onChange={e => setQ(e.target.value)} fullWidth />
        <div className="glossary-grid">
          {list.map(term => (
            <TermCard key={`${term.id}-${videos[term.id] ?? ''}`} term={term} videos={videos} />
          ))}
        </div>
        {!list.length && <p className="muted">Nenhum ponto com “{q}”.</p>}
      </div>
    </ScreenLayout>
  );
};

export default GlossaryScreen;
