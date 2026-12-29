# Política de segurança — MOX Streaming

## Escopo

Esta política cobre o código da branch `main`, o site [mox-streaming.vercel.app](https://mox-streaming.vercel.app) e as funções `mox-play` e `mox-payments`. Versões antigas, forks e serviços de terceiros não estão incluídos.

## Como relatar uma vulnerabilidade

**Não abra uma issue pública com detalhes de vulnerabilidades ainda não corrigidas.**

Envie um e-mail para [moxdesenvolvimentotech@gmail.com](mailto:moxdesenvolvimentotech@gmail.com?subject=MOX%20Streaming%20-%20Relato%20de%20vulnerabilidade) com:

- A função ou URL afetada e o risco.
- Os passos para reproduzir o problema.
- Evidências sem dados pessoais, tokens ou senhas reais.

Cada relato será avaliado conforme o impacto. **Não garantimos um prazo específico de resposta ou correção.**

## Divulgação responsável

- Não faça testes destrutivos nem que afetem a disponibilidade do serviço.
- Não acesse contas ou dados de outras pessoas.
- Não faça pagamentos de teste em produção.
- Não divulgue detalhes enquanto o relato estiver em avaliação.

## Segredos

A `service_role` do Supabase e as chaves da InfinitePay existem apenas no ambiente do servidor. Se encontrar um segredo exposto, trate como vulnerabilidade e use o canal acima.
