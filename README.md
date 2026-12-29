# MOX Streaming

[![CI](https://github.com/KayohanCosta/Mox-Streaming/actions/workflows/ci.yml/badge.svg)](https://github.com/KayohanCosta/Mox-Streaming/actions/workflows/ci.yml)
[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-8b5cf6.svg)](LICENSE)

Plataforma web para descobrir filmes e séries, com perfis, assinaturas e reprodução protegida. Funciona em desktop, celular, tablet e navegador de Smart TV.

**Demo:** [mox-streaming.vercel.app](https://mox-streaming.vercel.app)

React · TypeScript · Vite · Tailwind CSS · TanStack Query · HLS.js · Supabase · Vitest · Vercel

## O que o projeto faz

- **Catálogo:** início, busca, categorias e páginas de sete plataformas (Netflix, Prime Video, Apple TV+, Disney+, HBO Max, Globoplay e Claro TV+), com dados do TMDB.
- **Detalhes do título:** sinopse, elenco, classificação indicativa, trailer, recomendações e onde assistir oficialmente no Brasil.
- **Temporadas e episódios:** só aparecem episódios já lançados, pela data de Brasília.
- **Contas e perfis:** cadastro, recuperação de senha, até cinco perfis, PIN e perfil infantil com catálogo restrito.
- **Sincronização:** perfis, lista e histórico ficam no navegador e são sincronizados com o Supabase.
- **Player próprio:** HLS e MP4, com qualidade, áudio, velocidade, atalhos e retomada de onde parou.
- **Séries no player:** próximo episódio com contagem regressiva, troca automática de temporada e painel de episódios com progresso.
- **Assinaturas:** três planos, checkout da InfinitePay e limite de telas por plano.
- **Celular:** destaques e carrosséis por gesto, com indicador de posição no lugar das setas.
- **Smart TV e PWA:** navegação por controle remoto, foco visível, instalação e página offline.

## Conteúdo e licenciamento

A MOX só reproduz vídeos com licença para isso. Hoje são dois curtas da Blender Foundation, em CC BY 3.0: *Big Buck Bunny* e *Tears of Steel*. Em qualquer título, "Assistir" abre um deles como demonstração do player. As plataformas oficiais de cada título ficam em "Detalhes".

## Destaques técnicos

- **O link original do vídeo não vai para o navegador.** A função `mox-play` confere assinatura e limite de telas, assina um token HMAC de curta duração e faz o proxy do vídeo, inclusive dos segmentos HLS.
- **O preço é definido no servidor.** O navegador envia só o plano e o período. Um teste garante que a tabela da interface e a do servidor são iguais.
- **Row Level Security** nas tabelas de perfis, lista e histórico: cada conta só acessa os próprios dados.
- **Foco espacial para TV**, com suporte às teclas de controles Tizen e webOS.

Os detalhes estão em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Como rodar

Requisito: Node.js 20 ou mais recente.

```sh
git clone https://github.com/KayohanCosta/Mox-Streaming.git
cd Mox-Streaming
npm install
cp .env.example .env
npm run dev
```

Abra `http://localhost:8080`. O catálogo funciona sem configuração. Login, assinaturas e reprodução precisam de um projeto Supabase: veja [supabase/README.md](supabase/README.md).

| Comando | Função |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm test` | Testes com Vitest e Testing Library |
| `npm run lint` | ESLint |
| `npm run typecheck` | Verificação de tipos |
| `npm run build` | Build de produção em `dist/` |

O CI executa lint, tipos, testes e build em cada pull request.

## Estrutura

```text
src/
  components/   Interface, player e navegação para TV
  hooks/        Catálogo, progresso, trailer e lista
  lib/          Regras de negócio e integrações
  pages/        Rotas da aplicação
api/            Função serverless de checkout (Vercel)
build/          Plugin do Vite que gera o service worker
supabase/       Esquemas SQL e Edge Functions
docs/           Arquitetura e PWA
```

## Limitações e próximos passos

- Os termos de uso e a política de privacidade ainda são provisórios.
- O PIN é uma trava de conveniência do perfil, não uma autenticação.
- Os anúncios do plano Essencial são internos, sem rede de anúncios.
- A área de TV ao vivo está em construção.
- Estão planejados o licenciamento de mais títulos e os apps para Android, iOS e Smart TV.

## Créditos e licença

Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB. Os dados de disponibilidade são do JustWatch. Marcas e logos pertencem aos respectivos donos.

O código está sob a [licença MIT](LICENSE). Ela não cobre marcas, logos, imagens de avatares nem outros materiais de terceiros.

Desenvolvido por [Kayohan Costa](https://github.com/KayohanCosta).
