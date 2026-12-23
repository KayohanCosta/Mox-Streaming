# MOX — PWA e próximos passos nativos

## Testar a versão instalável

`npm run build` gera `dist/sw.js` com uma lista exata e versionada dos arquivos estáticos do build e do shell. `npm run preview -- --host 127.0.0.1 --port 4173` serve a versão final para teste. Abra `http://localhost:4173` (localhost é tratado como contexto seguro). O dev de Vite não registra o service worker, para não interferir no HMR. Em um celular real, use HTTPS no domínio publicado; HTTP com IP local normalmente não permite service workers.

No rodapé há Instalar MOX (navegadores compatíveis) ou instruções para adicionar à tela inicial. Após a primeira visita online e instalação do service worker, desligue a rede e atualize uma rota do app: a página offline explica a necessidade de conexão e permite tentar novamente. Não há downloads de filmes nem cache de chamadas de catálogo, credenciais, vídeo, HLS ou outros domínios. A lista usa o armazenamento local já existente, não um cache do service worker.

O cache não recebe gravações durante o uso; apenas os recursos estáticos do build são preenchidos no evento de instalação. As navegações consultam a rede. Um novo build altera o hash do cache e o script; uma atualização em espera pode ser aplicada pelo botão Atualizar MOX ou automaticamente quando as abas antigas fecharem. O novo worker remove somente os caches antigos da família `mox-shell-`. O botão deve ser usado fora da reprodução, pois recarrega a aba. Não há reload forçado durante um filme. A configuração da Vercel exclui o worker, manifesto e arquivos públicos da reescrita SPA e solicita revalidação do worker e do HTML. Não é necessário instalar nenhuma biblioteca.

## Preparação para Android e iOS

- `src/lib/tmdb.ts` já concentra os contratos de metadados; `src/hooks/useHomeCatalog.ts` concentra o carregamento da Home e `src/hooks/useTitleTrailer.ts` isola a busca de trailers. `src/lib/watch-providers.ts` organiza disponibilidade de serviços e é independente da UI. O frontend preserva rotas, armazenamento local e o player.
- Próxima etapa, mediante aprovação: escolher Capacitor ou outra camada nativa; definir IDs de pacote, assinatura, ícones/splash e configuração de build Android/iOS. Validar WebView, gestos, teclado, safe areas, rede HTTPS/CORS, persistência de perfis e lista, links profundos e ciclo de vida do app. Testar os dispositivos físicos e as exigências das lojas, especialmente direitos de distribuição e reprodução. Não instalar nada nesta fase.
- Para TV: escolher os destinos (Android/Google TV, Samsung Tizen, LG webOS), validar os respectivos motores, codecs e requisitos de reprodução; testar setas, Enter, Voltar, foco, overscan e teclado. Criar pacotes e certificados apropriados de cada plataforma. O modo de TV web existente serve como base, mas não equivale a apps nativos certificados.
- Compartilhamento: o HTML estático tem metadados gerais e imagem da MOX; a rota de detalhes atualiza título, descrição e imagem no navegador. Bots que não executam JS verão a prévia geral; prévias individuais para todos os bots exigem renderização no servidor ou pré-geração, fora do escopo desta fase.
- Créditos: TMDB (aviso e logo em Créditos) e JustWatch na disponibilidade de serviços. Consulte [atribuição TMDB](https://developer.themoviedb.org/docs/faq).
