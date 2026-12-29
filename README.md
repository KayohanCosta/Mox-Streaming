<div align="center">
  <img src="./docs/capturas/logo.webp" alt="MOX Streaming" width="300" />

  # MOX. — Streaming

  **Plataforma web de filmes e séries com perfis, assinaturas e player próprio.**

  Desktop · Celular · Tablet · Smart TV

  [Ver o site](https://mox-streaming.vercel.app) · [Arquitetura](./docs/ARCHITECTURE.md) · [Segurança](./SECURITY.md) · [Changelog](./CHANGELOG.md)

  [![CI](https://github.com/KayohanCosta/Mox-Streaming/actions/workflows/ci.yml/badge.svg)](https://github.com/KayohanCosta/Mox-Streaming/actions/workflows/ci.yml)
</div>

---

## Sobre o projeto

A **MOX.** reúne em um só lugar a descoberta de filmes e séries, a informação de onde assistir e um player próprio. Cada conta tem perfis, lista e histórico, e o acesso ao vídeo depende de uma assinatura ativa.

Este repositório contém a aplicação completa: o site em **React + TypeScript**, as funções de servidor no **Supabase** e o esquema do banco de dados.

> **Escopo real:** a MOX só reproduz vídeos com licença para isso. Hoje são dois curtas da Blender Foundation em CC BY 3.0, *Big Buck Bunny* e *Tears of Steel*. Em qualquer título, "Assistir" abre um deles como demonstração do player. As plataformas oficiais de cada título ficam em "Detalhes".

## Galeria

### Início

[![Página inicial com destaque em tela larga e fileira de títulos em alta](./docs/capturas/inicio.webp)](./docs/capturas/inicio.webp)

### Detalhes do título

[![Página de uma série com sinopse, ações e lista de episódios](./docs/capturas/detalhes-do-titulo.webp)](./docs/capturas/detalhes-do-titulo.webp)

### Player e episódios

[![Player com o painel de episódios aberto sobre os controles](./docs/capturas/player-e-episodios.webp)](./docs/capturas/player-e-episodios.webp)

### Celular

<div align="center">
  <a href="./docs/capturas/celular.webp"><img src="./docs/capturas/celular.webp" alt="Catálogo no celular com destaque por gesto e indicador de posição" width="340" /></a>
</div>

**Mais capturas** · [Catálogo de séries](./docs/capturas/catalogo-de-series.webp) · [Qualidade de vídeo](./docs/capturas/qualidade-de-video.webp) · [Apresentação e planos](./docs/capturas/apresentacao-e-planos.webp)

## Funcionalidades

| Capacidade | Implementação |
| --- | --- |
| Catálogo | Início, busca, acervo com filtros, cinco categorias e sete plataformas, com dados do TMDB |
| Detalhes | Sinopse, elenco, classificação, trailer, recomendações e onde assistir no Brasil |
| Player | HLS e MP4, com qualidade, áudio, velocidade, atalhos e retomada de onde parou |
| Séries | Próximo episódio com contagem regressiva, troca de temporada e painel com progresso |
| Contas | Cadastro, login e recuperação de senha pelo Supabase Auth |
| Perfis | Até cinco por conta, com avatar, PIN e perfil infantil de catálogo restrito |
| Sincronização | Perfis, lista e histórico gravados no navegador e enviados ao Supabase |
| Assinaturas | Três planos, checkout da InfinitePay e limite de telas simultâneas |
| Celular | Destaques e carrosséis por gesto, com indicador de posição |
| Smart TV | Navegação por controle remoto e foco visível |
| PWA | Instalação, atualização controlada e página offline |

**Importante:** o progresso dos vídeos de demonstração fica só no navegador, sem sincronização.

## Tecnologias

- **React 18 + TypeScript 5** — interface e contratos tipados.
- **Vite 5** — desenvolvimento, build e geração do service worker.
- **Tailwind CSS 3 + CSS** — identidade visual e responsividade.
- **TanStack Query** — cache e paginação dos catálogos de plataforma.
- **HLS.js** — vídeo adaptativo, com alternativa nativa.
- **Supabase** — autenticação, PostgreSQL com RLS e Edge Functions.
- **InfinitePay** — cobrança das assinaturas.
- **Vitest + Testing Library** — testes automatizados.
- **Vercel** — hospedagem e prévias por pull request.

As versões instaladas são resolvidas pelo `package-lock.json`.

## Arquitetura

~~~text
.
├── src/
│   ├── components/           # Interface, player e navegação para TV
│   ├── hooks/                # Catálogo, episódios, progresso e lista
│   ├── lib/                  # Regras de negócio e integrações
│   ├── pages/                # Rotas da aplicação
│   └── App.tsx               # Roteamento e provedores
├── supabase/
│   ├── functions/
│   │   ├── mox-play/         # Reprodução protegida
│   │   └── mox-payments/     # Checkout e webhook
│   └── schemas/              # Tabelas, políticas e gatilhos
├── api/                      # Checkout alternativo na Vercel
├── build/                    # Plugin que gera o service worker
├── docs/                     # Arquitetura, PWA e capturas
├── public/                   # Ícones, avatares e logos
└── .github/workflows/        # CI
~~~

`src/lib/tmdb.ts` concentra os metadados, `src/lib/demo-titles.ts` define os vídeos licenciados e `supabase/functions/mox-play` decide quem pode assistir. O [documento de arquitetura](./docs/ARCHITECTURE.md) traz os fluxos e o custo de cada decisão.

## Configuração local

**Pré-requisitos:** Node.js 22 LTS (recomendado; mínimo 20), npm e Git.

~~~bash
git clone https://github.com/KayohanCosta/Mox-Streaming.git
cd Mox-Streaming
npm ci
cp .env.example .env.local
npm run dev
~~~

No PowerShell, copie o arquivo usando `Copy-Item .env.example .env.local`.

Acesse **http://localhost:8080**. O catálogo funciona sem configuração. Login, assinaturas e reprodução exigem um projeto Supabase: siga o [guia do Supabase](./supabase/README.md).

### Variáveis de ambiente

| Variável | Finalidade | Padrão |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Endereço do projeto Supabase | Sem ela, o app roda sem login |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Chave publicável do Supabase | Sem ela, o app roda sem login |
| `VITE_TMDB_API_KEY` | Chave v3 do TMDB | Chave pública do projeto |
| `VITE_TOP_STREAMING_MANIFEST_URL` | Rankings por plataforma | Desativado |
| `VITE_STREMIO_CATALOG_BASE_URL` | Fonte alternativa de rankings | Desativado |
| `VITE_OPENSUBTITLES_MANIFEST_URL` | Legendas externas | Desativado |
| `INFINITEPAY_API_KEY` | Checkout alternativo, só no servidor | Não definido |

**Atenção:** variáveis com prefixo `VITE_` vão para o navegador. Nunca as use para segredos nem versione arquivos `.env.local`.

## Scripts

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Compilação para produção |
| `npm run preview` | Servir o build existente |
| `npm run lint` | ESLint |
| `npm run typecheck` | Verificação estática com TypeScript |
| `npm test` | Testes com Vitest |

O workflow em `.github/workflows/ci.yml` valida lint, tipos, testes e build em pull requests e em pushes na `main`.

## Rotas

| Rota | Objetivo |
| --- | --- |
| `/` | Início; sem login, apresentação e planos |
| `/category/:categoria` | Filmes, séries, animes, doramas, novelas e plataformas |
| `/details/:tipo/:id` | Página do título |
| `/search` | Busca |
| `/acervo` | Catálogo com filtros |
| `/my-list` | Lista do perfil |
| `/demo/:video` | Player |
| `/profiles` | Escolha e edição de perfis |
| `/tv` | TV ao vivo, em construção |
| `/termos` · `/privacidade` · `/contato` | Páginas institucionais, provisórias |

## Decisões de engenharia

**O endereço do vídeo não chega ao navegador.** A função `mox-play` confere sessão, assinatura e telas ativas, assina um token HMAC de 20 minutos e entrega o vídeo por proxy, inclusive cada segmento HLS.

**O preço é definido no servidor.** O navegador envia só o plano e o período. Um teste garante que a tabela da interface e a do servidor são iguais.

**O pagamento é confirmado na fonte.** O webhook não libera a conta sozinho: o servidor consulta a InfinitePay antes de ativar a assinatura.

**Cada conta vê só os próprios dados.** Row Level Security protege perfis, lista e histórico no banco.

**O navegador responde primeiro.** Mudanças são gravadas localmente e entram em uma fila de sincronização, para tolerar queda de rede.

**Vídeo e API ficam fora do cache offline.** O service worker guarda apenas arquivos estáticos do build.

## Qualidade e produção

Uma alteração candidata a produção deve passar por:

1. `npm run lint` e `npm run typecheck`.
2. `npm test` e `npm run build`.
3. Verificação visual em desktop e celular, navegação por teclado e por controle remoto.
4. Teste de login, reprodução e troca de episódio na prévia da Vercel.
5. Aprovação do pull request e plano de reversão.

### Próximas melhorias

- Licenciar mais títulos para reprodução.
- Publicar os termos de uso e a política de privacidade definitivos.
- Trocar o proxy de vídeo por uma CDN com URLs assinadas quando houver escala.
- Medir Core Web Vitals e reduzir o pacote inicial de JavaScript.
- Criar testes de ponta a ponta para login, pagamento e player.
- Desenvolver apps para Android, iOS e Smart TV.

Esses itens estão **planejados**, não devem ser interpretados como funcionalidades concluídas.

## Segurança e direitos de uso

Consulte [SECURITY.md](./SECURITY.md) para relatar uma vulnerabilidade. **Não publique informações sensíveis em issues públicas.**

O código está sob a [licença MIT](./LICENSE). Ela não cobre a marca MOX., logos, avatares, pôsteres nem outros materiais de terceiros, que pertencem aos respectivos donos.

Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB. Os dados de disponibilidade são do JustWatch.

---

<div align="center">
  <strong>MOX. Streaming</strong><br/>
  Histórias que ficam com você.<br/>
  Desenvolvido por <a href="https://github.com/KayohanCosta">Kayohan Costa</a> · Fortaleza, Ceará — Brasil
</div>
