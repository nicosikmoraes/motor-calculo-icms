---
issue: 60
status: implementada
---

# US13 — Pagar doação por cartão com Mercado Pago

[Issue #60](https://github.com/nicosikmoraes/motor-calculo-icms/issues/60).
Atividade 14, requisitos ID20 e ID21. Aprovada pelo autor no chat em 26/11/2026.
Reaproveita pedidos e tentativas da
[US09](../012-fazer-doacao-stripe/spec.md) e a autenticação e propriedade da
[US10](../052-entrar-no-sistema/spec.md) e da [US11](../053-quem-pode-o-que/spec.md).

## História

Como apoiador autenticado, quero pagar uma doação com cartão no checkout do
ContabiliNico para acompanhar o resultado da cobrança no próprio aplicativo.

## Fluxo e limites

- A área **Apoiar o ContabiliNico** lista opções de apoio cadastradas no
  PostgreSQL. Para começar, R$ 10, R$ 25 e R$ 50. A tela envia o ID da opção.
  A API grava uma cópia do valor e da moeda no pedido. Alterações posteriores
  na opção afetam somente os novos pedidos. Os rascunhos da US12 mantêm um
  ciclo de vida próprio.
- O pedido nasce `pendente`, com o dono identificado pelo JWT e com o gateway
  definido na criação. Pedidos anteriores continuam vinculados ao Stripe.
  A consulta e a cobrança de um pedido exigem a sessão do dono. A regra vale
  também para quem tem papel `ADMIN` nessas rotas.
- O Card Payment Brick usa a Public Key fornecida pela API e o e-mail da
  sessão. Os campos do cartão pertencem ao Mercado Pago. A aplicação recebe
  o token, o meio de pagamento, o emissor quando aplicável e a identificação
  necessária à cobrança. O servidor busca o e-mail da conta e o valor do
  pedido e fixa uma parcela. Número do cartão, código de segurança, token do
  cartão e CPF ficam fora dos registros e logs do ContabiliNico.
- A tela apresenta o resultado da API. Para uma tentativa em análise, mostra
  **Estamos confirmando o pagamento** e atualiza a situação consultando o
  pedido. Uma recusa permite pagar o mesmo pedido com outra tentativa.
- O sandbox usa apenas o par de credenciais de teste da mesma aplicação
  Mercado Pago. A Public Key chega ao checkout pela API. O Access Token e
  o segredo do webhook ficam no ambiente do servidor.
- O recorte inclui cartão em uma parcela, doação em BRL e reconhecimento de
  estorno integral comunicado pelo gateway. Pix, parcelamento, botão para
  iniciar estorno, conversão de rascunho e deploy público ficam fora desta
  história.

## Estado e confirmação

| Estado do pedido | Resultado confirmado pelo gateway | Próximo estado |
| --- | --- | --- |
| `pendente` | `approved` da tentativa correspondente | `pago` |
| `pendente` | `pending` ou `in_process` | `em_analise` |
| `pendente` | `rejected` | `pendente`, com tentativa recusada |
| `pendente` | `cancelled` da tentativa ativa | `pendente`, com tentativa expirada |
| `em_analise` | `approved` da tentativa correspondente | `pago` |
| `em_analise` | `rejected` da tentativa ativa | `pendente`, com tentativa recusada |
| `em_analise` | `cancelled` da tentativa ativa | `pendente`, com tentativa expirada |
| `pago` | `refunded` integral do pagamento que confirmou o pedido | `estornado` |

Uma resposta da cobrança recebida pelo servidor ou a consulta autenticada
após webhook assinado pode autorizar a transição. Resultado incerto por
timeout fica na tentativa e bloqueia outra cobrança enquanto não houver
conciliação. Uma atualização antiga de aprovação, recusa ou análise não
regride `pago` ou `estornado`. Uma recusa atrasada de tentativa anterior não
muda o estado da tentativa atual. Estados do gateway fora da tabela são
registrados para conciliação e não confirmam o pedido.

## Critérios de aceite

1. **Dado** que há uma opção de apoio ativa, **quando** o dono cria um pedido
   com seu ID e envia um token para pagar, **então** a API cobra o valor em BRL
   gravado no pedido, inclusive se o checkout enviar outro `transaction_amount`.
   Uma opção inexistente ou desativada não cria pedido.
2. **Dado** um pedido da conta A, **quando** alguém tenta consultar ou pagar,
   **então** a API retorna `401` sem sessão e `404` para a conta B, inclusive
   se B for `ADMIN`. Nenhuma dessas chamadas alcança o gateway.
3. **Dado** um checkout aberto em modo de teste, **quando** o dono digita o
   cartão, **então** o Brick o tokeniza e a API usa os campos necessários à
   cobrança. A API entrega a Public Key e banco e logs ficam sem número do
   cartão, código de segurança, token ou CPF.
4. **Dada** uma cobrança com clique duplo ou resposta perdida, **quando** a
   mesma operação é repetida, **então** ela mantém a mesma tentativa e chave
   no gateway. Reusar a chave com dados de outra operação dá conflito. Após
   reiniciar a tela, o usuário vê a cobrança em verificação até a conciliação.
5. **Dada** uma recusa confirmada, **quando** o dono envia outro cartão,
   **então** é criada uma tentativa com chave nova e a tentativa recusada
   continua no histórico.
6. **Dado** um pagamento aprovado ou em análise, **quando** o servidor recebe
   a resposta da cobrança, **então** o pedido fica `pago` ou `em_analise`,
   respectivamente. Enquanto em análise, a tela impede nova cobrança. Se a
   consulta pelo webhook confirmar aprovação, a tela passa a mostrar **Pago**.
7. **Dada** uma notificação com assinatura ausente ou inválida, **quando**
   chega ao webhook, **então** a API retorna `401` antes de consultar o
   Mercado Pago e o banco permanece sem alterações.
8. **Dada** uma notificação assinada, **quando** o gateway devolve referência,
   valor, moeda ou ambiente divergente, **então** o pedido permanece no
   mesmo estado. O ID e o status usados na conciliação vêm da consulta ao
   gateway, a partir do ID assinado na URL.
9. **Dada** a mesma confirmação chegando pela resposta e pelo webhook ou em
   webhooks concorrentes, **quando** a API os processa, **então** uma única
   tentativa fica vinculada ao ID externo, o pedido muda uma única vez e a
   transição é registrada na mesma transação. A inversão da ordem de chegada
   produz o mesmo resultado. Uma atualização atrasada de análise ou de
   recusa não regride o estado pago.
10. **Dado** um pedido pago, **quando** um webhook válido leva a uma consulta
    que confirma o estorno integral do pagamento correspondente, **então** o
    pedido passa a `estornado` uma vez.
11. **Dado** um banco já migrado pelas US09–US12, **quando** a migration da
    US13 é aplicada, **então** pedidos e tentativas do Stripe mantêm dados,
    propriedade e vínculos. O fluxo histórico do Stripe continua passando
    na suíte automatizada.

## Evidência de entrega

CI com PostgreSQL descartável, gateway simulado e notificação HTTP assinada
com segredo de teste. Usar cartões de sandbox com `APRO`, `OTHE` e `CONT` e
registrar a entrega do webhook pelo túnel. Se o túnel estiver indisponível,
demonstrar as cobranças e entregar o teste assinado agora. Registrar a entrega
do webhook em endereço público na Atividade 15.

Entregar no Moodle o link do PR mesclado, a captura do pedido **Pago** e um
texto de 4 a 6 linhas sobre a autoridade do servidor, a assinatura do webhook
e o valor definido a partir do banco.
