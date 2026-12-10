import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ExternalLink, Film, Link2, PlayCircle, Plus, ScanText, ScrollText, Search, Share2, Trash2 } from 'lucide-react';
import { db } from '../data/db';
import { productService, settingsService } from '../data/services';
import { generateId, type Reference } from '../types';
import { PLATFORM_LABEL, embedUrl, firstUrl, isVertical, platformOf, summarize, summaryLines } from '../calculations/referenceSummary';
import { screenText } from '../utils/videoText';
import { ScreenLayout } from '../components/ScreenLayout';
import { Button } from '../components/Button';
import { Input, TextArea } from '../components/Input';
import { Modal, ConfirmDialog } from '../components/Modal';
import { Alert } from '../components/ui';
import { notify } from '../utils/notify';

interface Draft {
  id?: string;
  url: string;
  title: string;
  text: string;
  notes: string;
  file?: File | Blob & { name?: string };
}

const emptyDraft = (): Draft => ({ url: '', title: '', text: '', notes: '' });
/** Legenda e texto lido no vídeo, juntos, para o resumo e a receita. */
const fullText = (r: Reference) => [r.text, r.screenText].filter(Boolean).join('\n');
const MB = 1024 * 1024;

/** Título e legenda pelo oEmbed público (TikTok e YouTube). Instagram não tem sem conta: cole a legenda. */
const fetchOembed = async (url: string): Promise<{ title?: string; author?: string; canonical?: string } | null> => {
  const platform = platformOf(url);
  const endpoint = platform === 'tiktok' ? `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}` : platform === 'youtube' ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}` : null;
  if (!endpoint) return null;
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(endpoint, { signal: ctrl.signal, credentials: 'omit' });
    if (!res.ok) return null;
    const json = (await res.json()) as { title?: unknown; author_name?: unknown; html?: unknown };
    // o TikTok devolve o link completo do vídeo no "cite" do html: serve para o player quando o link era curto (vm.tiktok.com)
    const cite = typeof json.html === 'string' ? json.html.match(/cite="(https:\/\/www\.tiktok\.com\/@[^"]+\/video\/\d+)"/)?.[1] : undefined;
    return { title: typeof json.title === 'string' ? json.title : undefined, author: typeof json.author_name === 'string' ? json.author_name : undefined, canonical: cite };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
};

/** Vídeo guardado no aparelho (carrega só quando a referência é aberta). */
const StoredVideo: React.FC<{ id: string }> = ({ id }) => {
  const [src, setSrc] = useState<string | null | undefined>(undefined);
  const [type, setType] = useState('');
  useEffect(() => {
    let url: string | null = null;
    db.inspirationFiles.get(id).then(f => {
      if (!f) return setSrc(null);
      url = URL.createObjectURL(f.blob);
      setType(f.type);
      setSrc(url);
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  if (src === undefined) return null;
  if (src === null) return <p className="small muted">O vídeo foi salvo em outro aparelho (vídeos não vão para a nuvem).</p>;
  return type.startsWith('image/') ? <img className="ref-media" src={src} alt="Imagem da referência" /> : <video className="ref-media" src={src} controls playsInline preload="metadata" />;
};

/** Player oficial da rede (carrega só quando a pessoa toca: até lá, nada é pedido ao Instagram ou ao TikTok). */
const LinkPlayer: React.FC<{ url: string; platform: Reference['platform'] }> = ({ url, platform }) => {
  const [on, setOn] = useState(false);
  const src = embedUrl(url);
  if (!src) return null;
  if (!on) {
    return (
      <Button variant="secondary" size="sm" icon={<PlayCircle size={16} />} onClick={() => setOn(true)}>
        Tocar o vídeo aqui
      </Button>
    );
  }
  return (
    <iframe
      className={`ref-embed ${isVertical(url) ? '' : 'wide'}`}
      src={src}
      title={`Vídeo do ${PLATFORM_LABEL[platform]}`}
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      allowFullScreen
      loading="lazy"
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
};

/**
 * Referências: posts e vídeos do Instagram, TikTok, YouTube… com um resumo feito no aparelho, sem IA paga
 * (agulha, pontos, carreiras, medidas e as frases principais). Pelo link, o vídeo toca no player oficial;
 * anexado ou compartilhado, fica guardado neste aparelho e o texto escrito nele entra no resumo.
 */
export const ReferencesScreen: React.FC = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const refs = useLiveQuery(() => db.inspirations.orderBy('createdAt').reverse().toArray(), []);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Reference | null>(null);
  const [howTo, setHowTo] = useState(false);
  const [reading, setReading] = useState<{ id: string; message: string; fraction?: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // chegou pelo "Compartilhar" (Android) ou por um Atalho do iPhone (?url=&text=)
  useEffect(() => {
    const url = params.get('url');
    const text = params.get('text');
    const title = params.get('title');
    if (url || text) {
      const link = url || firstUrl(text ?? '') || '';
      setDraft({ ...emptyDraft(), url: link, text: (text ?? '').replace(link, '').trim(), title: title ?? '' });
      setParams({}, { replace: true });
      return;
    }
    if (params.get('compartilhado') !== '1' || !('caches' in window)) return;
    (async () => {
      const cache = await caches.open('lapoli-share');
      const metaRes = await cache.match('/share/meta');
      setParams({}, { replace: true });
      if (!metaRes) return;
      const meta = (await metaRes.json()) as { title: string; text: string; url: string; files: { key: string; name: string; type: string }[] };
      const fileMeta = meta.files[0];
      const fileRes = fileMeta ? await cache.match(fileMeta.key) : undefined;
      const blob = fileRes ? await fileRes.blob() : undefined;
      await Promise.all([cache.delete('/share/meta'), ...meta.files.map(f => cache.delete(f.key))]);
      const link = meta.url || firstUrl(meta.text) || '';
      setDraft({
        ...emptyDraft(),
        url: link,
        title: meta.title,
        text: meta.text.replace(link, '').trim(),
        file: blob ? Object.assign(blob, { name: fileMeta.name }) : undefined
      });
    })().catch(() => setParams({}, { replace: true }));
  }, [params, setParams]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (refs ?? []).filter(r => !t || [r.title, r.text, r.notes, r.url].join(' ').toLowerCase().includes(t));
  }, [refs, q]);

  const lookUp = async (url: string) => {
    if (!url || !draft) return;
    const info = await fetchOembed(url);
    if (!info) return;
    setDraft(d => {
      if (!d) return d;
      const next = { ...d };
      if (info.canonical && !embedUrl(d.url)) next.url = info.canonical;
      if (info.title && !d.text) {
        next.text = info.title;
        next.title = d.title || (info.author ? `${PLATFORM_LABEL[platformOf(url)]} de ${info.author}` : '');
      }
      return next;
    });
  };

  const save = async () => {
    if (!draft) return;
    const url = draft.url.trim() || firstUrl(draft.text) || undefined;
    if (url && !/^https?:\/\//i.test(url)) {
      notify({ type: 'warning', message: 'O link precisa começar com https://' });
      return;
    }
    const summary = summarize(draft.text, draft.title);
    const now = new Date();
    const id = draft.id ?? generateId();
    const existing = draft.id ? await db.inspirations.get(draft.id) : undefined;
    const ref: Reference = {
      ...(existing ?? { createdAt: now }),
      id,
      url,
      platform: platformOf(url),
      title: draft.title.trim() || summary.title || PLATFORM_LABEL[platformOf(url)],
      text: draft.text.trim() || undefined,
      notes: draft.notes.trim() || undefined,
      hasVideo: existing?.hasVideo || !!draft.file,
      videoName: draft.file?.name ?? existing?.videoName,
      videoSize: draft.file?.size ?? existing?.videoSize,
      updatedAt: now
    } as Reference;
    try {
      await db.transaction('rw', db.inspirations, db.inspirationFiles, async () => {
        await db.inspirations.put(ref);
        if (draft.file) await db.inspirationFiles.put({ id, blob: draft.file, name: draft.file.name ?? 'video', type: draft.file.type || 'video/mp4' });
      });
      setDraft(null);
      setOpen(id);
      notify({ type: 'success', message: 'Referência salva', detail: draft.file ? 'O vídeo ficou guardado neste aparelho.' : undefined });
    } catch (e) {
      console.error(e);
      notify({ type: 'error', message: 'Não deu para salvar', detail: draft.file ? 'O aparelho pode estar sem espaço para o vídeo.' : undefined });
    }
  };

  const toRecipe = async (r: Reference) => {
    const settings = await settingsService.initializeDefault();
    const all = fullText(r);
    const s = summarize(all, r.title);
    const category = settings.productCategories.find(c => c.toLowerCase() === (s.kind ?? '').toLowerCase()) ?? settings.productCategories[0] ?? 'Outro';
    const product = await productService.create({
      name: r.title.slice(0, 60),
      category,
      description: '',
      size: s.sizes[0] ?? '',
      needleSize: s.hook,
      recipeLink: r.url,
      pattern: all,
      patternSource: r.url ? `${PLATFORM_LABEL[r.platform]}: ${r.url}` : PLATFORM_LABEL[r.platform],
      suggestedPrice: 0,
      usualPrice: 0,
      active: true,
      materials: []
    });
    await db.inspirations.update(r.id, { productId: product.id, updatedAt: new Date() });
    notify({ type: 'success', message: 'Produto criado com a receita', detail: 'Confira a receita e depois complete materiais e preço.' });
    navigate(`/products/${product.id}/receita`);
  };

  /** Lê o texto que aparece no vídeo guardado (ou na imagem) e junta ao resumo. */
  const readScreen = async (r: Reference) => {
    const file = await db.inspirationFiles.get(r.id);
    if (!file) {
      notify({ type: 'warning', message: 'O vídeo não está neste aparelho', detail: 'Leia o texto no aparelho onde o vídeo foi salvo.' });
      return;
    }
    setReading({ id: r.id, message: 'Abrindo o vídeo…' });
    try {
      const text = await screenText(file.blob, (message, fraction) => setReading({ id: r.id, message, fraction }));
      await db.inspirations.update(r.id, { screenText: text || undefined, updatedAt: new Date() });
      const lines = text ? text.split('\n').length : 0;
      notify(
        lines
          ? { type: 'success', message: `Li ${lines} ${lines === 1 ? 'linha' : 'linhas'} de texto no vídeo`, detail: 'O resumo já inclui o que estava escrito na tela.' }
          : { type: 'info', message: 'Não achei texto escrito no vídeo', detail: 'Se a receita é falada, escreva o principal na anotação.' }
      );
    } catch (e) {
      console.error(e);
      notify({ type: 'error', message: 'Não deu para ler o vídeo', detail: navigator.onLine ? (e instanceof Error ? e.message : undefined) : 'Na primeira vez, o leitor de texto precisa de internet para ser baixado.' });
    } finally {
      setReading(null);
    }
  };

  const remove = async (r: Reference) => {
    await db.transaction('rw', db.inspirations, db.inspirationFiles, async () => {
      await db.inspirations.delete(r.id);
      await db.inspirationFiles.delete(r.id);
    });
    setRemoving(null);
    notify({ type: 'success', message: 'Referência apagada' });
  };

  const draftSummary = draft ? summaryLines(summarize(draft.text, draft.title)) : [];

  return (
    <ScreenLayout
      title="Referências"
      subtitle="Posts e vídeos de crochê para consultar depois, com um resumo do que importa."
      action={
        <>
          <Button variant="secondary" icon={<Share2 size={18} />} onClick={() => setHowTo(true)}>
            Salvar do celular
          </Button>
          <Button icon={<Plus size={18} />} onClick={() => setDraft(emptyDraft())}>
            Nova referência
          </Button>
        </>
      }
    >
      <div className="stack">
        {(refs?.length ?? 0) > 3 && <Input aria-label="Procurar referência" icon={<Search size={18} />} placeholder="Procurar por título, legenda ou anotação" value={q} onChange={e => setQ(e.target.value)} fullWidth />}
        {refs && refs.length === 0 && (
          <div className="card">
            <p>
              Cole o link de um post ou vídeo e a legenda: o vídeo toca aqui dentro e o app separa agulha, pontos, carreiras e medidas. Se a receita estiver na legenda ou escrita no vídeo, ela vira um produto com o modo crochê.
            </p>
            <Button className="mt-16" icon={<Plus size={18} />} onClick={() => setDraft(emptyDraft())}>
              Salvar a primeira referência
            </Button>
          </div>
        )}
        <div className="ref-grid">
          {list.map(r => {
            const s = summarize(fullText(r), r.title);
            const lines = summaryLines(s);
            const busy = reading?.id === r.id;
            const expanded = open === r.id;
            return (
              <article key={r.id} className="card ref-card">
                <div className="row between" style={{ alignItems: 'flex-start' }}>
                  <div className="grow">
                    <span className={`tag-soft plat-${r.platform}`}>{PLATFORM_LABEL[r.platform]}</span>
                    {r.hasVideo && <span className="tag-soft"><Film size={12} /> vídeo salvo</span>}
                    <h2 className="ref-title">{r.title}</h2>
                  </div>
                  <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label="Apagar referência" onClick={() => setRemoving(r)}>
                    <Trash2 size={16} />
                  </button>
                </div>
                {lines.length > 0 ? (
                  <ul className="plain-list small">
                    {lines.map(l => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="small muted">Sem legenda para resumir.</p>
                )}
                {s.hashtags.length > 0 && <p className="small faint">{s.hashtags.join(' ')}</p>}
                {expanded && (
                  <div className="stack-sm mt-8">
                    {r.hasVideo ? <StoredVideo id={r.id} /> : r.url && <LinkPlayer url={r.url} platform={r.platform} />}
                    {r.hasVideo && (
                      <div>
                        <Button variant="secondary" size="sm" icon={<ScanText size={16} />} onClick={() => readScreen(r)} disabled={!!reading}>
                          {busy ? 'Lendo o vídeo…' : r.screenText ? 'Ler o texto do vídeo de novo' : 'Ler o texto que aparece no vídeo'}
                        </Button>
                        {busy ? (
                          <p className="small muted mt-8" role="status">
                            {reading.message}
                            {reading.fraction !== undefined && ` ${Math.round(reading.fraction * 100)}%`}
                          </p>
                        ) : (
                          !r.screenText && <p className="small faint mt-8">Letreiros e receita escrita na tela entram no resumo. Lido aqui no aparelho.</p>
                        )}
                      </div>
                    )}
                    {r.screenText && (
                      <div>
                        <span className="eyebrow">Escrito no vídeo</span>
                        <p className="ref-text small">{r.screenText}</p>
                      </div>
                    )}
                    {r.text && <p className="ref-text small">{r.text}</p>}
                    {r.notes && (
                      <p className="small">
                        <b>Anotação:</b> {r.notes}
                      </p>
                    )}
                  </div>
                )}
                <div className="row-wrap mt-8">
                  <button type="button" className="link-btn" onClick={() => setOpen(expanded ? null : r.id)}>
                    {expanded ? 'Fechar' : r.hasVideo || embedUrl(r.url) ? 'Ver vídeo e legenda' : 'Ver legenda'}
                  </button>
                  {r.url && (
                    <a className="link-btn" href={r.url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink size={14} /> Abrir no {PLATFORM_LABEL[r.platform]}
                    </a>
                  )}
                  <button type="button" className="link-btn" onClick={() => setDraft({ id: r.id, url: r.url ?? '', title: r.title, text: r.text ?? '', notes: r.notes ?? '' })}>
                    Editar
                  </button>
                  {r.productId ? (
                    <button type="button" className="link-btn" onClick={() => navigate(`/products/${r.productId}/receita`)}>
                      <ScrollText size={14} /> Ver receita
                    </button>
                  ) : (
                    s.hasPattern && (
                      <button type="button" className="link-btn" onClick={() => toRecipe(r)}>
                        <ScrollText size={14} /> Virar receita
                      </button>
                    )
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <Modal
        isOpen={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Editar referência' : 'Nova referência'}
        size="md"
        confirmClose={!!draft && !!(draft.text || draft.url || draft.file)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={!draft || !(draft.url.trim() || draft.text.trim() || draft.file)}>
              Salvar
            </Button>
          </>
        }
      >
        {draft && (
          <div className="stack">
            <Input label="Link do post ou vídeo" type="url" inputMode="url" icon={<Link2 size={18} />} value={draft.url} onChange={e => setDraft({ ...draft, url: e.target.value })} onBlur={() => lookUp(draft.url.trim())} placeholder="https://www.instagram.com/reel/…" fullWidth />
            <TextArea label="Legenda, descrição ou receita" optional rows={6} value={draft.text} onChange={e => setDraft({ ...draft, text: e.target.value })} help="No Instagram e no TikTok: toque em ··· › Copiar legenda (ou segure o texto) e cole aqui." fullWidth />
            <Input label="Título" optional value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} placeholder="O app usa a primeira linha da legenda" fullWidth />
            <TextArea label="Sua anotação" optional rows={2} value={draft.notes} onChange={e => setDraft({ ...draft, notes: e.target.value })} fullWidth />
            <div>
              <input ref={fileRef} type="file" accept="video/*,image/*" hidden onChange={e => setDraft({ ...draft, file: e.target.files?.[0] })} />
              <Button variant="secondary" size="sm" icon={<Film size={16} />} onClick={() => fileRef.current?.click()}>
                {draft.file ? `Trocar arquivo (${draft.file.name ?? 'vídeo'}, ${Math.round((draft.file.size / MB) * 10) / 10} MB)` : 'Anexar o vídeo salvo no aparelho'}
              </Button>
              <p className="small muted mt-8">
                Com o link, o vídeo toca aqui dentro pelo player da rede (com internet). Para guardar o arquivo neste aparelho e o app ler o que está escrito no vídeo, salve pela rede ou pela galeria e anexe aqui: o Instagram e o TikTok não deixam outros apps baixarem pelo link.
              </p>
              {draft.file && draft.file.size > 300 * MB && <Alert tone="warning" title="Vídeo grande">Arquivos acima de 300 MB podem não caber no espaço do navegador.</Alert>}
            </div>
            {draftSummary.length > 0 && (
              <div className="card sand flat pad-sm">
                <span className="eyebrow">Resumo</span>
                <ul className="plain-list small">
                  {draftSummary.map(l => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove(removing)}
        title="Apagar esta referência?"
        confirmLabel="Apagar"
        danger
      >
        <p>{removing?.hasVideo ? 'O vídeo guardado neste aparelho também será apagado.' : 'O link e a legenda saem da lista.'}</p>
      </ConfirmDialog>

      <Modal isOpen={howTo} onClose={() => setHowTo(false)} title="Salvar do celular" size="md">
        <ShareHowTo />
      </Modal>
    </ScreenLayout>
  );
};

const ShareHowTo: React.FC = () => {
  const base = `${window.location.origin}${window.location.pathname}`.replace(/\/?$/, '/');
  return (
    <div className="stack small">
      <p className="muted">Com o link, o vídeo toca aqui dentro pelo player da rede. Com o vídeo salvo no aparelho, o app também lê o que está escrito nele e junta ao resumo.</p>
      <div>
        <b>Android (tablet Samsung)</b>
        <ol className="plain-list numbered">
          <li>Instale o LaPoli: no Chrome, menu ⋮ › Adicionar à tela inicial.</li>
          <li>No Instagram ou no TikTok, toque em Compartilhar › LaPoli. O link e a legenda chegam aqui.</li>
          <li>Para guardar o vídeo: salve o vídeo na galeria (no TikTok, “Salvar vídeo”) e compartilhe o arquivo com o LaPoli.</li>
        </ol>
      </div>
      <div>
        <b>iPhone</b>
        <p className="muted">O Safari não deixa sites aparecerem no menu Compartilhar. Crie um Atalho (app Atalhos), uma vez só:</p>
        <ol className="plain-list numbered">
          <li>Atalhos › + › Adicionar ação › “Abrir URLs”.</li>
          <li>
            Na URL, escreva <code>{base}#/croche/referencias?url=</code> e toque em “Variável” › “Entrada do Atalho”.
          </li>
          <li>Nos detalhes (ⓘ), ligue “Mostrar na Planilha de Compartilhamento” e escolha “URLs” e “Texto”.</li>
          <li>No Instagram ou no TikTok: Compartilhar › Mais (ou “Compartilhar via…”) › o nome do seu atalho.</li>
        </ol>
        <p className="muted">O vídeo: salve na galeria (Fotos) e anexe na referência pelo botão “Anexar o vídeo”.</p>
      </div>
    </div>
  );
};

export default ReferencesScreen;
