# Changelog

## 1.0.0 (não lançado)

### Adicionado

- Páginas de catálogo para sete plataformas de streaming, com destaque, filtros e rankings.
- Contas, perfis com PIN, perfil infantil e sincronização com o Supabase.
- Assinaturas com InfinitePay e reprodução protegida com limite de telas.
- Player próprio com HLS, qualidade, áudio, velocidade e retomada.
- Navegação por controle remoto, PWA instalável e página offline.
- Integração contínua com lint, tipos, testes e build.
- Documentação de arquitetura, guia do Supabase e licença MIT.

### Alterado

- A página de detalhes oferece "Assistir" só em títulos licenciados. Nos demais, a ação principal é "Onde assistir".
- As listas mostram apenas episódios com data de lançamento confirmada.
- `IPTVPlayer` passou a se chamar `VideoPlayer`.
- Os esquemas SQL foram organizados em `supabase/schemas/`, sem duplicação.

### Removido

- Integrações com fontes de vídeo sem licenciamento confirmado e ferramentas relacionadas.
- Componentes, dependências e testes de exemplo herdados do template.
- Lockfile duplicado do Bun. O projeto usa apenas npm.

### Corrigido

- Três testes da página de detalhes que não acompanhavam a regra de lançamento dos episódios.
