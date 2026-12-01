# Entrega 3 · Frontend, Pagamento e Deploy

A versão **v1.0.0** é a primeira do ContabiliNico em produção. Os links de código
apontam para a tag `v1.0.0`; os endereços públicos estão no [README](../README.md#em-produção)
e a arquitetura do deploy em [Deploy público](deploy.md).

| Peça | Endereço |
| --- | --- |
| Landing (Vue, Render Static Site) | https://contabilinico.onrender.com |
| API NestJS (Render Web Service) | https://contabilinico-api.onrender.com |
| Swagger | https://contabilinico-api.onrender.com/docs |
| Banco de produção | PostgreSQL no Neon (região AWS US East 2, a mesma do Render) |

## Conferência em produção

Conferido em 30/11/2026, numa janela anônima, do cadastro até o pagamento:

1. A landing carrega e chama a API pública (CORS liberado só para a origem da landing;
   preflight `204` com `Access-Control-Allow-Origin: https://contabilinico.onrender.com`).
2. Cadastro e login pela landing; rota protegida sem token responde `401`.
3. Escolha de R$ 10,00 → pedido criado **no servidor** → Card Payment Brick do Mercado Pago.
4. Pagamento com cartão de teste (titular `APRO`). O pedido mudou de "Aguardando pagamento"
   para **"Pago"** quando o webhook chegou. Log da API no Render:
   `[MercadoPagoWebhookController] Notificação … do pagamento 1328966582: conferida com o pedido`.
5. Notificação **sem assinatura** enviada ao webhook público: `401 Assinatura do webhook inválida`.

## Mapa dos 7 indicadores

| ID | Evidência no ContabiliNico |
| --- | --- |
| ID15 | [Landing em Vue](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/apps/web/src/App.vue#L21-L46) com [seção de apoio](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/apps/web/src/sections/SupportSection.vue#L138-L220) e a [tela de entrada do desktop](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/apps/desktop/src/renderer/views/auth/SignInView.vue), derivadas do [protótipo público](https://contabilinico-prototipo.balmygrove128.chatgpt.site) e dos [protótipos de design gerados com IA](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/apps/desktop/design-prototypes/README.md). Publicada em https://contabilinico.onrender.com. |
| ID16 | [Cliente HTTP da landing](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/apps/web/src/api/client.ts#L33-L77): `fetch` assíncrono, JWT guardado na `sessionStorage` e enviado como `Authorization: Bearer`, 401 limpa a sessão. [Testes do cliente](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/apps/web/test/api-client.test.ts). No desktop, o token fica no [processo main](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/apps/desktop/src/main/modules/accounts/adapters/http/api-session.ts#L28-L36). |
| ID17 | [Variáveis do Render com `sync: false`](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/render.yaml#L20-L38) (valores só no painel; `JWT_SECRET` gerado pelo Render), [`.env` ignorado](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/.gitignore#L13-L15), [`ConfigModule` global](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/apps/api/src/app.module.ts#L15) e [`DATABASE_URL` lida pelo `ConfigService`](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/apps/api/src/common/prisma/prisma.module.ts#L13). |
| ID18 | [CI em todo Pull Request](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/.github/workflows/ci.yml#L3-L7) com [testes e build da landing](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/.github/workflows/ci.yml#L63-L68), testes e lint da API; `testes`, `windows` e `explicacao` são obrigatórias no ruleset da `main`. [Execução na main](https://github.com/nicosikmoraes/motor-calculo-icms/actions/runs/46558416457) e [checagens do PR #64](https://github.com/nicosikmoraes/motor-calculo-icms/pull/64/checks). |
| ID19 | [Blueprint do Render](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/render.yaml) (API + landing, deploy automático a cada merge na `main`), [migrations pela conexão direta do Neon](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/apps/api/prisma.config.ts#L6-L11) e [guia do deploy](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/docs/deploy.md). Endereços públicos na tabela acima. |
| ID20 | [Pedido e pagamento modelados](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/apps/api/prisma/schema.prisma#L45-L99) (`DonationOrder` 1:N `Payment`), [pedido criado no servidor e cobrança por token](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/apps/api/src/http/controllers/donations/donation-orders.controller.ts#L56-L110) e [spec da US13](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/specs/060-pagar-doacao-mercado-pago/spec.md). Pagamento sandbox conferido em produção. |
| ID21 | [Verificação da assinatura `x-signature`](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/apps/api/src/donations/application/mercado-pago-webhook.ts#L39-L60) antes de qualquer consulta, [401 no controller](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/apps/api/src/http/controllers/donations/mercado-pago-webhook.controller.ts#L30-L50) e [testes de consistência do estado](https://github.com/nicosikmoraes/motor-calculo-icms/blob/v1.0.0/apps/api/test/db/mercado-pago-webhook.db-spec.ts#L121-L210) (repetição, divergência, regressão e estorno). Chaves só nas variáveis do Render. |

## Tópicos para o ensaio individual

1. **Sistema em produção.** Abrir a landing numa janela anônima (ou no celular), criar conta,
   apoiar com cartão de teste e mostrar o pedido mudando para "Pago" pela notificação.
2. **Por onde passa cada dado.** Navegador → API (JWT) → Mercado Pago (token do cartão) →
   webhook assinado → banco no Neon → página consulta a API e mostra o novo estado.
3. **Defesa.** Para cada ID, explicar com suas palavras o conceito, a escolha no projeto,
   o trecho de código e o que muda se ele for retirado.

| ID | Demonstração para ensaiar |
| --- | --- |
| ID15 | Mostrar a landing e a tela de entrada do desktop ao lado do protótipo. O que veio do PRD e o que mudou na implementação. |
| ID16 | Abrir o DevTools → Network: o cabeçalho `Authorization: Bearer` nas chamadas e o 401 sem token. Por que `sessionStorage` e não `localStorage`. |
| ID17 | Mostrar que nenhum segredo está no repositório e onde cada um vive (Render, Neon, Mercado Pago). O que acontece se `JWT_SECRET` faltar (a API não sobe). |
| ID18 | Abrir um PR e mostrar as três checagens obrigatórias. O que a `explicacao` impede. |
| ID19 | Um merge na `main` dispara o deploy no Render. Por que a URL com pooling para a API e a direta para as migrations. |
| ID20 | Por que o pedido nasce no servidor e o valor nunca sai do navegador; por que o cartão vira token no Brick. |
| ID21 | Por que a página nunca decide "pago"; o 401 do webhook sem assinatura; a mesma notificação repetida muda o pedido uma vez só. |
