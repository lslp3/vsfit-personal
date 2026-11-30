/*
 * VSFIT Personal — Service Worker mínimo (Fase 1A)
 *
 * Objetivo: manter os critérios de instalação do Chrome/Android sem criar
 * estratégia de cache. Nenhuma resposta é armazenada: dados do Supabase,
 * sessão, tokens e fotos permanecem sempre na rede.
 *
 * Não há skipWaiting(): uma nova versão do SW entra em vigor quando as abas
 * forem fechadas, evitando trocar o bundle enquanto o app está em uso.
 */

self.addEventListener('install', function () {
  // Nada é pré-cacheado.
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function (event) {
  var request = event.request;

  // Apenas GETs da mesma origem. Requisições ao Supabase/MP e qualquer
  // origem externa seguem o fluxo normal do navegador, sem intercepção.
  if (request.method !== 'GET') return;

  var url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Sem cache: sempre rede, para não exibir dados desatualizados do usuário.
  event.respondWith(fetch(request));
});
