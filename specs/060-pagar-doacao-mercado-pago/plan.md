# Plano da US13 · Cartão com Mercado Pago

Plano inicial da [spec](spec.md) da [Issue #60](https://github.com/nicosikmoraes/motor-calculo-icms/issues/60).
Base verificada da `main`: `d52fa51`. Branch de trabalho:
`codex/atividade-14-mercado-pago`.

## 1. Preparar sandbox e validar o formulário · CA3

- Na aplicação de teste, confirmar o par de credenciais e a disponibilidade
  da Payments API (`/v1/payments`). Configurar o evento **Pagamentos** para
  o endpoint do túnel quando o webhook estiver pronto.
- Declarar `PAGAMENTO_ACCESS_TOKEN`, `PAGAMENTO_PUBLIC_KEY` e
  `PAGAMENTO_WEBHOOK_SECRET` sem valores em `apps/api/.env.example`. Manter o
  Stripe e a API atual utilizáveis sem configuração do Mercado Pago.
- Provar a renderização e submissão do Brick em uma superfície de checkout
  isolada no Electron, inclusive no app empacotado. Usar o SDK JS v2 e um
  preload dedicado, sem acesso à ponte fiscal. O processo principal continua
  responsável pelo JWT e expõe somente as operações de checkout necessárias.

## 2. Modelar o pedido e expor o contrato HTTP · CA1, CA2, CA11

- Testar primeiro criação pelo ID da opção, cópia do valor exato, opção
  desabilitada, propriedade e leitura de um pedido criado antes da migration.
- Acrescentar as opções de apoio e identificar o provedor nos pedidos. A
  migration preserva IDs, operações e restrições do Stripe. Manter valor,
  moeda, gateway e opção imutáveis depois da criação.
- Expor `GET /donation-options`, `POST /donation-orders/mercadopago` e
  `GET /donation-orders/mercadopago/:id`. Reusar a consulta do pedido com
  filtro por gateway, o guard global, a chave de intenção, o contrato de
  propriedade e o envelope HTTP da API. Documentar as rotas no Swagger.

Validação da etapa: os seis testes HTTP com PostgreSQL falharam antes da
implementação (`e60a51b`) e passaram após a migration. A migration também foi
testada sobre dois pedidos Stripe inseridos com o schema anterior, um deles
com uma tentativa paga. Os identificadores e os estados foram preservados.

## 3. Cobrar e conciliar o resultado · CA1, CA4, CA5, CA6, CA9, CA10

- Expor `GET /payments/mercadopago/configuration` e
  `POST /donation-orders/:id/card-attempts`.
- Reusar `Payment`, `DonationOperation` e `PaymentEvent`. Acrescentar a
  restrição de unicidade do identificador do Mercado Pago e a trava durável
  de uma tentativa ativa por pedido.
- Testar primeiro aprovação, recusa, análise, repetição concorrente e perda
  da resposta do gateway. Exercitar a mesma operação em requisições separadas
  com PostgreSQL real e substituir somente o adaptador do provedor.
- Criar o adaptador tipado de cobrança e consulta do Mercado Pago. Persistir
  a tentativa antes da chamada. Usar o UUID da tentativa como
  `X-Idempotency-Key`, o UUID do pedido como `external_reference` e o UUID da
  tentativa nos metadados do pagamento.
- Diferenciar a chave de operação da aplicação, usada para retomar o envio,
  da chave usada no gateway. Em reenvio, exigir os mesmos dados da tentativa.
  Preservar o token somente em memória enquanto o envio estiver aberto. Se a
  tela for reiniciada sem resposta, retomar pela consulta e pela conciliação
  com o gateway. Manter o bloqueio se o resultado continuar inconclusivo.
- Aplicar as transições com atualização condicional e gravar a mudança do
  pagamento, do pedido e do histórico na mesma transação. A recusa libera a
  próxima tentativa e o estorno integral encerra o pedido.

A implementação abre uma janela local de dez minutos para reenvio idêntico.
Quando a tentativa anterior tem resultado incerto, pesquisa pela referência
do pedido e confere os metadados da tentativa. Uma correspondência única é
consultada pelo ID do gateway antes de aplicar qualquer transição. Se houver
dúvida sobre a associação, o pedido segue em verificação. Depois da janela, a
recuperação continua pela consulta, sem um novo envio da cobrança.

Os seis cenários iniciais falharam antes da implementação (`0f239c9`). A
suíte passou com dez cenários HTTP e de persistência usando transporte
simulado. Ela cobre também unicidade do ID externo, recuperação de timeout,
transição concorrente para pago, estorno integral e estados atrasados.

## 4. Receber webhook assinado · CA6 a CA10

- Testar primeiro a rota HTTP com um manifesto assinado pelo teste via HMAC.
  Cobrir assinatura inválida, ID divergente, confirmação concorrente,
  estorno e chegada do webhook antes da resposta da cobrança.
- Publicar `POST /webhooks/mercadopago` com `@Public()`. Validar
  `x-signature`, `x-request-id` e `data.id` da query com o validador oficial.
  Depois, consultar a Payments API pelo ID assinado e conferir tentativa,
  `external_reference`, valor, moeda e modo de teste.
- Aplicar o resultado pela mesma rotina transacional da cobrança. Devolver
  `200` após tratar a entrega, inclusive quando ela repete uma transição já
  aplicada. Em falha transitória de consulta ou persistência, devolver erro
  que permita a reentrega pelo gateway.

Implementado em `efa4073`: sete cenários HTTP com PostgreSQL e notificações
assinadas pelo teste (inválida, repetida e simultânea, divergente, atrasada,
estorno, gateway fora do ar, outro tipo). O validador oficial do SDK é usado sem
`toleranceSeconds`, porque o SDK trata o `ts` em segundos e o Mercado Pago o
documenta em milissegundos.

## 5. Concluir a jornada em Apoiar o ContabiliNico · CA2 a CA6

- Mostrar as opções de apoio e o valor do pedido. Montar e desmontar o Brick
  junto com a tela, enviar os campos de cobrança permitidos e bloquear
  submissões simultâneas.
- Exibir recusa com ação de nova tentativa, resultado em análise com consulta
  de status e confirmação paga. Validar a retomada do pedido ao voltar à tela.

Implementado em `628f23b` e `215e4ad`, junto com a etapa 1: janela isolada
`checkout.html` com preload próprio, sessão separada e CSP dos domínios do
Mercado Pago; o processo main trava o clique duplo e controla a chave de
operação; a tela de apoio lista as opções e mostra a situação vinda da API.
Ao rodar o app, um import em tempo de execução no preload do checkout fez o
build separar um chunk que o preload com sandbox não carrega; o preload agora
importa só tipos, com teste. Falta ver o Brick renderizando com a Public Key.

Mudança de escopo registrada: a tela de apoio deixou de criar doações pelo
Stripe. Ela mostra só um pedido Stripe anterior; as novas doações vão pelo
cartão do Mercado Pago. A API do Stripe continua intacta.

## 6. CI, demonstração e fechamento · CA1 a CA11

- Rodar lint, build, tipagem, testes HTTP e persistência. Incluir o segredo
  descartável de webhook no CI e verificar as regressões do Stripe.
- Simular uma notificação no painel e executar `APRO`, `OTHE` e `CONT` com
  cartões de teste. Guardar a captura do pedido **Pago** e registrar a entrega
  do webhook. Em caso de túnel indisponível, registrar a limitação e repetir
  a entrega real pelo endereço público da Atividade 15.
- Atualizar `docs/architecture.md` com os estados permitidos e proibidos,
  a origem das confirmações e as duas garantias de idempotência. Concluir a
  spec e os IDs 20 e 21 quando houver evidência. Revisar o PR, incluir
  `Closes #60` e mover a história para `Live` após a entrega.
