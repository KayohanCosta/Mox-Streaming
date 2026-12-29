# Arquitetura técnica — MOX. Streaming

## Contexto

O site é uma aplicação React servida pela Vercel. Metadados vêm do TMDB direto para o navegador; contas, assinaturas e vídeo passam pelo Supabase.

## Responsabilidades

| Módulo | Responsabilidade |
| --- | --- |
| `src/pages` | Rotas e composição das telas |
| `src/components` | Interface, player, painel de episódios e foco para TV |
| `src/hooks` | Catálogo, episódios, progresso, lista e trailer |
| `src/lib` | Regras de negócio, TMDB, contas, perfis e sincronização |
| `supabase/functions/mox-play` | Autorização e entrega do vídeo |
| `supabase/functions/mox-payments` | Pedidos, checkout e confirmação de pagamento |
| `supabase/schemas` | Tabelas, políticas de acesso e gatilhos |
| `build` | Service worker com a lista de arquivos do build |

## Visão geral

```mermaid
flowchart LR
  UI[App React] -->|metadados| TMDB
  UI -->|login, perfis, lista, histórico| DB[(Supabase com RLS)]
  UI -->|pedido de reprodução| PLAY[mox-play]
  PLAY -->|assinatura e telas ativas| DB
  PLAY -->|proxy| MEDIA[Vídeo licenciado]
  UI -->|plano e período| PAY[mox-payments]
  PAY --> IP[InfinitePay]
  IP -->|webhook| PAY
  PAY -->|libera assinatura| DB
```

## Reprodução protegida

1. O app chama `POST /play` com o título e o identificador do aparelho.
2. `mox-play` valida a sessão, a assinatura e o limite de telas: 1 no Essencial, 2 no Premium e 4 no Família.
3. A função devolve um link com token HMAC válido por 20 minutos. O endereço original não é exposto.
4. Em `/stream`, token e assinatura são conferidos a cada pedido. Playlists HLS são reescritas para que os segmentos passem pela mesma verificação, e só o servidor do próprio título é aceito.
5. Durante a reprodução, o app envia um sinal a cada 30 segundos. Uma tela sem sinal por 90 segundos deixa de contar no limite.

`src/lib/demo-titles.ts` define os vídeos licenciados. Em qualquer título, "Assistir" abre um deles como demonstração. O perfil infantil recebe só o de classificação livre.

## Séries e episódios

O endereço `/demo/<vídeo>?serie=<id>&t=<temporada>&e=<episódio>` guarda o contexto da série. O vídeo é um dos curtas licenciados, que se alternam por episódio; nome, lista e progresso são os da série.

`useEpisodeGuide.ts` carrega as temporadas, filtra os episódios já lançados e calcula o próximo, inclusive na virada de temporada. Nos 15 segundos finais o player oferece o próximo episódio e avança sozinho, a menos que a pessoa escolha ver os créditos. O progresso é salvo por episódio, só neste navegador.

`EpisodePanel.tsx` mostra a lista e a escolha de temporada. Os menus de qualidade e áudio exibem apenas as opções que o vídeo tem.

## Dados do usuário

O navegador é a primeira camada: perfis, lista e progresso são gravados localmente e entram em uma fila de sincronização. Com uma conta ativa, `profile-cloud.ts` envia a fila ao Supabase. As políticas de RLS restringem cada linha ao dono, e um trigger limita a conta a cinco perfis.

## Pagamentos

O preço vem sempre do servidor. O webhook não libera a conta sozinho: `mox-payments` confirma o pagamento na InfinitePay antes de ativar a assinatura.

## Smart TV

`tv-navigation.ts` detecta a TV e traduz as teclas dos controles. `DeviceNavigation.tsx` escolhe o próximo elemento focável na direção pressionada.

## Decisões

| Decisão | Motivo | Custo |
| --- | --- | --- |
| Metadados do TMDB no navegador | Não exige backend para o catálogo | A chave v3 do TMDB fica pública |
| Proxy de vídeo em Edge Function | Permite cortar o acesso quando a assinatura vence | Consome banda da função; em escala, pede uma CDN com URLs assinadas |
| Gravação local antes da nuvem | A interface responde na hora e tolera queda de rede | Exige fila e reconciliação |
| Service worker sem cache de vídeo ou de API | Evita guardar dados de conta ou conteúdo protegido | Offline mostra apenas uma página de aviso |
