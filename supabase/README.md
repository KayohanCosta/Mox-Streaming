# Supabase

| Caminho | Conteúdo |
| --- | --- |
| `schemas/01_profiles.sql` | Perfis, lista e progresso, com RLS |
| `schemas/02_payments.sql` | Pedidos e assinaturas |
| `schemas/03_playback.sql` | Títulos licenciados e telas ativas |
| `functions/mox-payments` | Checkout e webhook da InfinitePay |
| `functions/mox-play` | Reprodução protegida |

## Configurar um projeto

1. Execute os arquivos de `schemas/` na ordem, pelo SQL Editor.
2. Defina o segredo da InfinitePay:

   ```sh
   supabase secrets set INFINITEPAY_HANDLE=<sua-tag>
   ```

3. Publique as funções:

   ```sh
   supabase functions deploy mox-payments
   supabase functions deploy mox-play
   ```

4. Preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` no `.env`.

As duas funções usam `verify_jwt = false` porque validam a sessão internamente: uma recebe webhooks e a outra atende o elemento de vídeo, que não envia o cabeçalho de login.

A `service_role` existe apenas no ambiente das funções. Nunca a coloque no repositório nem em variáveis `VITE_`.
