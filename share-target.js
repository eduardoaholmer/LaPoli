/*
 * Compartilhar com o LaPoli (Android, com o app instalado): o Instagram, o TikTok ou a galeria mandam
 * link, legenda e arquivo para /share-target. O service worker guarda tudo no cache "lapoli-share" e abre
 * a tela de referências, que lê o cache e apaga em seguida. Nada sai do aparelho.
 */
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'POST' || url.pathname !== '/share-target') return;
  event.respondWith(
    (async () => {
      try {
        const form = await event.request.formData();
        const cache = await caches.open('lapoli-share');
        const files = form.getAll('media').filter(f => f && typeof f === 'object' && 'size' in f && f.size > 0);
        const meta = {
          title: String(form.get('title') || ''),
          text: String(form.get('text') || ''),
          url: String(form.get('url') || ''),
          files: files.map((f, i) => ({ key: `/share/file-${i}`, name: f.name || `arquivo-${i}`, type: f.type || 'application/octet-stream' })),
          date: Date.now()
        };
        await Promise.all(files.map((f, i) => cache.put(`/share/file-${i}`, new Response(f, { headers: { 'Content-Type': meta.files[i].type } }))));
        await cache.put('/share/meta', new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }));
      } catch {
        // sem o arquivo, a tela abre mesmo assim e pede para colar o link
      }
      return Response.redirect('/#/croche/referencias?compartilhado=1', 303);
    })()
  );
});
