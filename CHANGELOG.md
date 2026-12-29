# Changelog

## 1.0.0 - 2026-12-29

### Adicionado

- Páginas de catálogo para sete plataformas de streaming, com destaque, filtros e rankings.
- Contas, perfis com PIN, perfil infantil e sincronização com o Supabase.
- Assinaturas com InfinitePay e reprodução protegida com limite de telas.
- Player próprio com HLS, qualidade, áudio, velocidade e retomada.
- Próximo episódio com contagem regressiva e painel de episódios por temporada.
- Troca de destaque por gesto e indicador de posição nos carrosséis do celular.
- Navegação por controle remoto, PWA instalável e página offline.
- Integração contínua com lint, tipos, testes e build.
- Documentação no padrão MOX, com galeria, arquitetura, política de segurança e licença MIT.

### Alterado

- "Assistir" abre um dos dois curtas licenciados como demonstração do player.
- O botão dos destaques passou de "Descobrir agora" para "Ver detalhes".
- No celular, os carrosséis perderam as setas e vão até a borda da tela.
- As listas mostram apenas episódios com data de lançamento confirmada.
- `IPTVPlayer` passou a se chamar `VideoPlayer`.
- Os esquemas SQL foram organizados em `supabase/schemas/`, sem duplicação.

### Removido

- Integrações com fontes de vídeo sem licenciamento confirmado e ferramentas relacionadas.
- Componentes, dependências e testes de exemplo herdados do template.
- Lockfile duplicado do Bun. O projeto usa apenas npm.

### Corrigido

- Três testes da página de detalhes que não acompanhavam a regra de lançamento dos episódios.
