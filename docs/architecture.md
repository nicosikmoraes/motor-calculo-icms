# Arquitetura do ContabiliNico

> Para a estrutura atual do código e regras para novas alterações, consulte o
> [Guia de arquitetura do código](arquitetura-do-codigo.md).

**Versão:** 0.7.0 — pagamento por cartão com Mercado Pago

**Última atualização:** 29/11/2026

Este documento liga o vocabulário do [PRD](prd.md), as [jornadas](user-flows.md)
e o modelo de dados existente. A aplicação desktop continua processando XMLs,
cálculos, regras e histórico localmente. O backend acadêmico NestJS é uma nova
fronteira, limitada à criação de doações e à confirmação de pagamentos Stripe;
nenhum XML, dado fiscal ou resultado de cálculo é enviado a ele. Essa divisão
atende à stack exigida pela atividade sem transformar o processamento fiscal em
um serviço remoto.

## 1. Fontes e direcionadores

- `docs/prd.md`: atores, histórias, glossário e regras do produto.
- `docs/user-flows.md`: fluxos de importação e resolução de pendências.
- `docs/design-tokens.md`: decisões visuais da interface.
- `docs/modelo-de-dados.md` e `docs/decisoes-tecnicas.md`: persistência local e
  decisões fiscais já aprovadas.
- A atividade acadêmica fixa NestJS, Prisma e PostgreSQL e permite escolher
  React, Angular ou Vue para a interface.

Direcionadores mantidos: dados fiscais locais, cálculo determinístico e
reproduzível, regras versionadas, memória de cálculo auditável, falhas isoladas
por arquivo e nenhum serviço externo obrigatório para a conferência fiscal.

## 2. Stack

- **Interface desktop — Electron 38+ e Vue 3+:** a interface existente já usa Vue; a escolha reduz a troca de contexto e mantém o app instalável.
- **Linguagem — TypeScript 5.9 no desktop/pacotes e 6 na API:** ferramentas fixadas por aplicação; a adição da API não atualiza o compilador fiscal.
- **Backend — NestJS 12.2, ESM:** scaffold REST em `apps/api`, reservado ao fluxo independente de doações e pagamentos; atualmente expõe somente a demonstração do gerador.
- **Persistência da API — Prisma ORM 7.10 e PostgreSQL 16:** infraestrutura instalada; schema sem modelos e banco vazio na Atividade 08. Os dados de pagamento serão acrescentados por histórias com spec aprovada.
- **Persistência fiscal local — SQLite:** mantém empresas, lotes, XMLs normalizados, regras, cálculos e histórico na instalação.
- **Integração de pagamento planejada — Stripe API e webhooks:** processará a doação sem guardar dados de cartão e sem enviar dados fiscais; ainda não instalada.
- **Gerenciador de pacotes — pnpm 10+:** já organiza o monorepo e seus pacotes de domínio.
- **Testes — Vitest 3 no desktop/pacotes e Vitest 4.1 na API:** suítes separadas, orquestradas pela raiz; e2e da API usam Supertest.
- **Lint — Oxlint 1.89:** instalado na API; `pnpm lint` chama esse workspace sem ampliar o lint aos pacotes fiscais.

Decisões ratificadas na Atividade 08:

- Gerador oficial `@nestjs/cli` 12.0.10, com `--skip-git --skip-install --package-manager pnpm --no-observe`.
- ESM e Vitest vieram do template oficial; o TypeScript 6 da API permanece isolado do TypeScript 5.9 do desktop.
- SWC preserva os metadados de decorators nos testes NestJS; o transformador padrão do Vitest não preservava a injeção no próprio teste do gerador.
- O plugin de aliases do template foi removido: não há aliases na API e seu peer de TypeScript 5 era incompatível com o template TypeScript 6.
- `@nestjs/observe` não foi instalado; o comando e a dependência de deploy `@nestjs/mau` do template foram removidos, pois o deploy não faz parte desta etapa.
- O pnpm 10.32.1 e o frontend existente em `apps/desktop` são adaptações explícitas do roteiro npm + `apps/web`; não foi criado outro frontend.
- Node.js 24 LTS atualizado é a referência de desenvolvimento e dos workflows; o runtime embarcado do Electron permanece o da versão instalada do aplicativo.
- PostgreSQL 16 usa a porta local 5433 para evitar o PostgreSQL já existente na 5432; somente loopback é publicado.

Dependências presentes na API: NestJS, `@nestjs/config`, Prisma CLI,
`@prisma/client`, `@prisma/adapter-pg`, `pg` e `dotenv`. O cliente Prisma será
produzido quando existir o primeiro modelo aprovado. Swagger, DTOs de negócio,
`class-validator`, `class-transformer` e Stripe permanecem planejados.

Não há autenticação de usuário no MVP fiscal: a instalação local não possui
contas ou papéis, e a futura doação não criará uma conta. O futuro webhook
validará a assinatura do gateway.

## 3. Organização do repositório e camadas

O monorepo pnpm existente contém o aplicativo fiscal e o scaffold da API como
workspaces independentes. A API não importa os pacotes fiscais. Testes de
arquitetura verificam os imports e as dependências declaradas dessa fronteira.

A estrutura abaixo distingue a API já gerada do pacote de contratos ainda
planejado. O desktop existente mantém seu histórico anterior à revisão acadêmica.

```text
apps/
  desktop/            Electron, Vue, preload e processo principal
  api/                scaffold NestJS; futuro serviço de doações/pagamentos
packages/
  contracts/          contratos IPC existentes e tipos compartilhados seguros
  domain/             conceitos fiscais e estados independentes da interface
  nfe-parser/         inventário, segurança, parsing, XSD e normalização
  tax-engine/         seleção de regras e cálculo determinístico
  database/           persistência fiscal local em SQLite
  reporting/          modelo e exportação XLSX
  interchange/        importação e exportação de configurações
  payments/           PLANEJADO: contratos do fluxo de doação, sem dados fiscais
docs/                 PRD, jornadas, arquitetura e decisões
```

Fluxo fiscal: componente Vue → serviço da interface → IPC restrito → preload →
processo principal/workers → parser e domínio → motor fiscal → repositório SQLite
local → serviço de relatório. Componentes de interface não acessam o banco e não
falam diretamente com o servidor.

Fluxo de doação planejado: componente Vue → serviço de doações → API REST NestJS → módulo
de doações/pagamentos → serviço Stripe e repositório Prisma → PostgreSQL. O
webhook Stripe entra pelo módulo de pagamentos, valida a assinatura e registra o
evento de forma idempotente. A API recebe somente identificador do pedido, valor,
moeda, estado e identificadores do gateway.

A API organiza casos de uso, portas e integração externa nos módulos `auth` e
`donations`. Os controllers ficam juntos no adaptador de entrada HTTP, em
`apps/api/src/http/controllers/`, agrupados em `auth/`, `donations/` e `health/`.
Cada módulo NestJS registra seus controllers
e conecta suas portas aos adaptadores concretos. A rota pública `GET /` responde
`{"data":{"status":"ok"}}` para indicar que o processo HTTP está no ar.
O [README da API](../apps/api/README.md#rotas) lista os endpoints.

Padrões que valem para a API inteira (`apps/api/src/http/`, registrados no
`AppModule` para valerem também nos testes de ponta a ponta):
- `TransformInterceptor` (`APP_INTERCEPTOR`): toda resposta de sucesso sai como
  `{ data: ... }`. Rotas que escrevem a resposta com `@Res()` sem `passthrough`
  (a página HTML de retorno do Checkout) ficam de fora.
- `AllExceptionsFilter` (`APP_FILTER`): todo erro sai como
  `{ error: { statusCode, message, ... } }`. `HttpException` mantém o que declarou;
  Prisma `P2002` vira 409 e `P2025` vira 404 com mensagem própria; qualquer outro
  erro vira 500 genérico, e o detalhe fica só no log.
- `ValidationPipe` (`APP_PIPE`) com `transform`, `whitelist` e
  `forbidNonWhitelisted`.
- O controller converte erros da aplicação em respostas HTTP usando os erros
  definidos em `http/errors/`; os casos de uso têm seus próprios erros.
- `main.ts`: `app.useSecurityHeaders()` (cabeçalhos de segurança, sem
  `X-Powered-By`) e Swagger em `/docs`, gerado dos controllers com o plugin do
  `nest-cli.json`. O
servidor confirmará pagamentos por webhook; o desktop consultará o estado.
Indisponibilidade desse serviço não bloqueará o uso fiscal local.

Comandos da raiz: `pnpm dev` inicia o desktop; `pnpm dev:api` inicia apenas a API;
`pnpm test` executa os testes de ferramentas e todos os workspaces; `pnpm check`
agrega lint da API, tipagem, testes e os builds separados de API e desktop.
`pnpm db:up`, `pnpm db:validate` e `pnpm test:db` verificam o banco opcional da API.

Arquivos adicionados: `docker-compose.yml`, `apps/api/prisma.config.ts`,
`apps/api/prisma/schema.prisma`, testes de infraestrutura/fronteiras e workflows
`api.yml`/`explicacao.yml`. O Prisma 7.10 gerou `prisma7.config.ts`; ele foi
renomeado para o nome convencional `prisma.config.ts`, aceito pela CLI e usado
no roteiro. O cliente terá saída em `apps/api/generated/prisma`, ignorada pelo Git.

## 4. Frontend

Vue 3+ permanece como framework de interface, dentro do renderer Electron. A
escolha se apoia na interface já implementada e na experiência acumulada no
projeto. Vue Router organiza a navegação. Os stores Pinia compartilham a
sessão, os cadastros e os resumos de lotes entre telas. A lógica de interface
reutilizável fica em `concerns/`. Cada arquivo `.vue` guarda seus estilos, com
a base visual compartilhada em `App.vue`. Regras fiscais, cálculos e
persistência ficam nas camadas do backend.

Electron mantém `contextIsolation` habilitado e Node.js indisponível no renderer.
O preload expõe apenas operações IPC explicitamente tipadas. A tela de doação usa
serviços Vue dedicados (`services/donations.ts` e `services/auth.ts`); telas
fiscais não recebem cliente da API nem credenciais do Stripe. Componentes não
falam com o servidor: as chamadas HTTP saem do processo main.

**Onde o token mora (US10).** O token JWT fica numa variável em memória do
processo main (`apps/desktop/src/main/modules/accounts/adapters/http/api-session.ts`), e não no `localStorage`
do renderer. O motivo é o risco que o `localStorage` aceita: qualquer
JavaScript que rode na página o lê, inclusive código injetado por XSS. Como as
chamadas à API já saem do main, guardar o token ali não custa nada e o deixa
fora do alcance do renderer, que só recebe `{ email }`. O preço é que fechar o
aplicativo encerra a sessão. Esse mesmo módulo é o único que anexa
`Authorization: Bearer` e que trata o 401 no meio do uso: descarta o token e
avisa a janela, que volta para "entrar" com o aviso de sessão expirada. A
proteção de verdade é o Guard da API; esconder a tela é conveniência.

## 5. Dados e ambientes

Os dados fiscais e o histórico pertencem ao SQLite de cada instalação. O
PostgreSQL é reservado às contas de apoiador, aos pedidos de doação e aos
pagamentos. Os dois armazenamentos não são mesclados nem sincronizados. Valores monetários são decimais exatos; o
estado `pago` só é confirmado por webhook válido. Uma repetição do evento não
cria uma segunda confirmação.

Ambientes da API:

- **Local:** PostgreSQL 16 no Compose exclusivo `contabilinico-payments-dev`, em `127.0.0.1:5433`; `DATABASE_URL` em `apps/api/.env` fora do Git. Volume próprio, sem acesso ao SQLite fiscal do aplicativo.
- **CI:** PostgreSQL 16 descartável no GitHub Actions; `DATABASE_URL` de teste é definida pelo workflow. Testes fazem conexão TCP e conferem que o schema contém só as tabelas esperadas (doações e `users`); a CLI Prisma também executa uma verificação sem alterar o banco.
- **Produção planejada:** Neon, região São Paulo; `DATABASE_URL` em secret da plataforma. Sem deploy ou credencial de produção nesta atividade.

O `.env.example` documenta a conexão descartável do Compose local e só o nome
de `JWT_SECRET`; o valor real, gerado com `openssl rand -base64 48`, fica no
`.env` fora do Git, e o CI usa um valor descartável próprio. Credenciais
reais e futuras chaves do Stripe vivem fora do Git. `ConfigModule.forRoot({
isGlobal: true })` carrega o ambiente da API; `dotenv` carrega o ambiente da CLI
Prisma. XMLs, CNPJ,
regras, memória de cálculo e relatórios fiscais nunca são enviados à API.

### Glossário técnico e modelo conceitual

Os nomes em inglês descrevem entidades e contratos alvo. O esquema físico
SQLite preexistente mantém nomes em português documentados em
`modelo-de-dados.md`; a correspondência conceitual não renomeia migrations nem
dados instalados. Essa compatibilidade deve ser preservada ao implementar novos
contratos. Os diagramas representam o recorte acadêmico inicial; detalhes de
eventos e auditoria existentes continuam no modelo físico.

- **Organização — `organizations` (SQLite):** `id`, `name`, `installationId`.
- **Empresa — `companies` (SQLite):** `id`, `organizationId`, `cnpj`, `legalName`, `state`, `status`.
- **Perfil fiscal — `tax_profiles` (SQLite):** `id`, `organizationId`, `name`, `category`, `ncm`, `cest`, `validFrom`, `validTo`, `status`, `version`.
- **Produto de fornecedor — `supplier_products` (SQLite):** `id`, `supplierCnpj`, `supplierCode`, `taxProfileId`, `status`.
- **Regra fiscal — `tax_rules` (SQLite):** `id`, `organizationId`, `taxProfileId` opcional, `version`, `validFrom`, `validTo`, `status`, `legalBasis`.
- **Lote — `batches` (SQLite):** `id`, `organizationId`, `companyId`, `status`, `receivedAt`.
- **Ocorrência de arquivo — `file_occurrences` (SQLite):** `id`, `batchId`, `contentHash`, `position`, `ingestionStatus`.
- **Nota/documento fiscal — `fiscal_documents` (SQLite):** `id`, `batchId`, `fileOccurrenceId`, `accessKey`, `issuerCnpj`, `documentStatus`, `calculationStatus`, `resultKind`, `includedInTotals`, `exclusionReason`.
- **Item da nota — `document_items` (SQLite):** `id`, `documentId`, `productCode`, `declaredValues`.
- **Execução de cálculo — `calculation_runs` (SQLite):** `id`, `documentId`, `previousRunId`, `engineVersion`, `status`.
- **Resultado do item — `item_results` (SQLite):** `id`, `calculationRunId`, `itemId`, `taxRuleId`, `calculatedValues`, `calculationMemory`.
- **Pendência — `issues` (SQLite):** `id`, `batchId`, `documentId`, `itemId`, `type`, `status`, `resolution`.
- **Pedido de doação — `donation_orders` (PostgreSQL):** `id`, `userId` (dono, opcional), `amount`, `currency`, `status`, `createdAt`.
- **Pagamento — `payments` (PostgreSQL):** `id`, `donationOrderId`, `gatewayId`, `status`, `confirmedAt`.
- **Usuário — `users` (PostgreSQL):** `id`, `email`, `passwordHash`, `role` (`SUPPORTER` ou `ADMIN`), `createdAt`.

“Valor declarado” é um atributo do item; “memória de cálculo” é uma evidência do
resultado; “resultado definitivo” é um estado e uma condição de elegibilidade.
Nenhum deles precisa de uma entidade independente neste recorte. Reprocessamento
é uma ação que cria outra `calculation_runs` vinculada à anterior. Cancelamentos
documentais são eventos no modelo físico; não são uma entidade genérica de
cancelamento de doação. O aplicativo fiscal não cadastra usuários nem papéis;
só a API de doações tem contas (`users`) desde a US10.
Pedido e pagamento permanecem separados porque um pedido pode receber nova
tentativa sem apagar a recusa anterior; o estado definitivo depende do gateway.

### Cadastros fiscais

```mermaid
---
config:
  theme: base
  themeVariables:
    darkMode: true
    background: "#0b1220"
    primaryColor: "#0f172a"
    primaryTextColor: "#f8fafc"
    primaryBorderColor: "#94a3b8"
    lineColor: "#cbd5e1"
    textColor: "#f8fafc"
  er:
    theme: base
    fill: "#0f172a"
    stroke: "#94a3b8"
    fontSize: 16
---
erDiagram
    ORGANIZATIONS ||--o{ COMPANIES : possui
    ORGANIZATIONS ||--o{ TAX_PROFILES : mantém
    ORGANIZATIONS ||--o{ TAX_RULES : mantém
    TAX_PROFILES |o--o{ SUPPLIER_PRODUCTS : classifica
    TAX_PROFILES |o--o{ TAX_RULES : orienta

    ORGANIZATIONS {
        string id PK
    }
    COMPANIES {
        string id PK
    }
    TAX_PROFILES {
        string id PK
        string status
        date validFrom
    }
    SUPPLIER_PRODUCTS {
        string id PK
    }
    TAX_RULES {
        string id PK
        string version
        string status
    }
```

- **`ORGANIZATIONS`:** `id` (PK), `name`, `installationId`; possui empresas, perfis fiscais e regras.
- **`COMPANIES`:** `id` (PK), `organizationId` (FK), `cnpj`, `legalName`, `state`; pertence a uma organização.
- **`TAX_PROFILES`:** `id` (PK), `organizationId` (FK), `name`, `ncm`, `cest`, `validFrom`, `validTo`, `status`, `version`; pertence a uma organização e pode classificar produtos e regras.
- **`SUPPLIER_PRODUCTS`:** `id` (PK), `supplierCnpj`, `supplierCode`, `taxProfileId` (FK); vincula produto de fornecedor a um perfil fiscal.
- **`TAX_RULES`:** `id` (PK), `organizationId` (FK), `taxProfileId` (FK), `version`, `validFrom`, `validTo`, `status`; pertence à organização e pode seguir um perfil fiscal.

### Ingestão fiscal

```mermaid
---
config:
  theme: base
  themeVariables:
    darkMode: true
    background: "#0b1220"
    primaryColor: "#0f172a"
    primaryTextColor: "#f8fafc"
    primaryBorderColor: "#94a3b8"
    lineColor: "#cbd5e1"
    textColor: "#f8fafc"
  er:
    theme: base
    fill: "#0f172a"
    stroke: "#94a3b8"
    fontSize: 16
---
erDiagram
    ORGANIZATIONS ||--o{ BATCHES : recebe
    COMPANIES ||--o{ BATCHES : analisada_em
    BATCHES ||--|{ FILE_OCCURRENCES : contém
    FILE_OCCURRENCES ||--o| FISCAL_DOCUMENTS : origina
    FISCAL_DOCUMENTS ||--|{ DOCUMENT_ITEMS : detalha

    ORGANIZATIONS {
        string id PK
    }
    COMPANIES {
        string id PK
    }
    BATCHES {
        string id PK
    }
    FILE_OCCURRENCES {
        string id PK
        string contentHash
        string ingestionStatus
    }
    FISCAL_DOCUMENTS {
        string id PK
        boolean includedInTotals
        string exclusionReason
    }
    DOCUMENT_ITEMS {
        string id PK
    }
```

- **`BATCHES`:** `id` (PK), `organizationId` (FK), `companyId` (FK), `status`, `receivedAt`; pertence a uma organização e empresa e contém ocorrências de arquivo.
- **`FILE_OCCURRENCES`:** `id` (PK), `batchId` (FK), `contentHash`, `position`, `ingestionStatus`; pertence a um lote e pode originar um documento fiscal.
- **`FISCAL_DOCUMENTS`:** `id` (PK), `batchId` (FK), `fileOccurrenceId` (FK), `accessKey`, `issuerCnpj`, `documentStatus`, `calculationStatus`, `resultKind`, `includedInTotals`, `exclusionReason`; separa situação documental, cálculo e inclusão nos totais, conforme RN-032.
- **`DOCUMENT_ITEMS`:** `id` (PK), `documentId` (FK), `productCode`, `declaredValues`; pertence a um documento fiscal.

### Cálculo e pendências

```mermaid
---
config:
  theme: base
  themeVariables:
    darkMode: true
    background: "#0b1220"
    primaryColor: "#0f172a"
    primaryTextColor: "#f8fafc"
    primaryBorderColor: "#94a3b8"
    lineColor: "#cbd5e1"
    textColor: "#f8fafc"
  er:
    theme: base
    fill: "#0f172a"
    stroke: "#94a3b8"
    fontSize: 16
---
erDiagram
    FISCAL_DOCUMENTS ||--o{ CALCULATION_RUNS : reprocessa
    CALCULATION_RUNS ||--|{ ITEM_RESULTS : produz
    DOCUMENT_ITEMS ||--o{ ITEM_RESULTS : recebe
    TAX_RULES ||--o{ ITEM_RESULTS : fundamenta
    FISCAL_DOCUMENTS ||--o{ ISSUES : apresenta

    FISCAL_DOCUMENTS {
        string id PK
    }
    DOCUMENT_ITEMS {
        string id PK
    }
    CALCULATION_RUNS {
        string id PK
        string previousRunId FK
    }
    ITEM_RESULTS {
        string id PK
        string calculationMemory
    }
    TAX_RULES {
        string id PK
    }
    ISSUES {
        string id PK
        string type
        string status
    }
```

- **`FISCAL_DOCUMENTS`:** `id` (PK), `accessKey`, `documentStatus`, `calculationStatus`, `includedInTotals`; documento processado nas execuções de cálculo.
- **`DOCUMENT_ITEMS`:** `id` (PK), `documentId` (FK), `productCode`; item ao qual o resultado se refere.
- **`CALCULATION_RUNS`:** `id` (PK), `documentId` (FK), `previousRunId` (FK), `engineVersion`, `status`; registra uma execução de um documento e pode suceder outra execução.
- **`ITEM_RESULTS`:** `id` (PK), `calculationRunId` (FK), `itemId` (FK), `taxRuleId` (FK), `calculatedValues`, `calculationMemory`; resultado e memória do cálculo do item.
- **`TAX_RULES`:** `id` (PK), `version`, `status`; regra fiscal usada no cálculo do item.
- **`ISSUES`:** `id` (PK), `documentId` (FK), `type`, `status`, `resolution`; registra uma pendência relacionada ao documento.

### Doações e pagamentos

```mermaid
---
config:
  theme: base
  themeVariables:
    darkMode: true
    background: "#0b1220"
    primaryColor: "#0f172a"
    primaryTextColor: "#f8fafc"
    primaryBorderColor: "#94a3b8"
    lineColor: "#cbd5e1"
    textColor: "#f8fafc"
  er:
    theme: base
    fill: "#0f172a"
    stroke: "#94a3b8"
    fontSize: 16
---
erDiagram
    USERS |o--o{ DONATION_ORDERS : faz
    DONATION_ORDERS ||--o{ PAYMENTS : recebe
    PAYMENTS ||--o{ DONATION_OPERATIONS : origina
    DONATION_OPERATIONS ||--o| DONATION_OPENING_RESERVATIONS : reserva
    PAYMENTS ||--o{ PAYMENT_EVENTS : registra

    USERS {
        uuid id PK
        string email UK
        enum role
    }
    DONATION_ORDERS {
        uuid id PK
        uuid userId FK "opcional"
        string intentKeyHash UK
        numeric amount
        enum currency
        enum status
        timestamp confirmedAt
    }
    PAYMENTS {
        uuid id PK
        uuid orderId FK
        enum status
        string checkoutSessionId UK
        string paymentIntentId UK
        string stripeIdempotencyKey UK
        string reason
        timestamp confirmedAt
    }
    DONATION_OPERATIONS {
        uuid orderId PK
        string operationKey PK
        uuid paymentId FK
        string fingerprint
        string resultCode
    }
    DONATION_OPENING_RESERVATIONS {
        uuid orderId PK
        string operationKey FK
    }
    PAYMENT_EVENTS {
        uuid id PK
        uuid paymentId FK
        string stripeEventId UK
        enum origin
        enum toStatus
        timestamp occurredAt
    }
```

- **`DONATION_ORDERS`:** pedido identificado pelo hash da intenção (`intentKeyHash`), com `amount` exato, `currency` e `status`; recebe uma ou mais tentativas.
- **`PAYMENTS`:** tentativa vinculada ao pedido, com a sessão do Checkout, o PaymentIntent, a chave de idempotência enviada ao Stripe e `confirmedAt`.
- **`DONATION_OPERATIONS`:** operação idempotente (`Idempotency-Key`) que criou ou retomou uma tentativa; `fingerprint` impede reaproveitar a chave com outro valor.
- **`DONATION_OPENING_RESERVATIONS`:** reserva única por pedido enquanto um Checkout está sendo aberto, evitando duas aberturas concorrentes.
- **`PAYMENT_EVENTS`:** histórico de mudanças da tentativa; `stripeEventId` único deduplica webhooks repetidos.

### Contas, papéis e dono do pedido (US10 e US11)

```mermaid
erDiagram
    USERS |o--o{ DONATION_ORDERS : faz
    USERS {
        uuid id PK
        string email UK
        string passwordHash
        enum role
        timestamp createdAt
    }
    DONATION_ORDERS {
        uuid id PK
        uuid userId FK "opcional"
    }
```

Um usuário tem muitos pedidos; cada pedido é de no máximo um usuário. O dono é
opcional porque a tabela já tinha pedidos quando o login chegou: a migration da
US11 acrescentou `user_id` sem `NOT NULL`, sem valor padrão e sem apagar nada,
e a chave estrangeira não apaga em cascata. Pedidos antigos ficam sem dono e só
aparecem na lista do administrador.

| Decisão | Escolha e motivo |
| --- | --- |
| Senha | Hash bcrypt de custo 12, salt próprio por hash; senha de 8 a 72 bytes porque o bcrypt ignora o que passa de 72. O campo se chama `passwordHash` e o repositório só o lê no login. |
| Token | JWT HS256 com `sub` e `role`, válido por **2 horas**: curto o bastante para um papel rebaixado deixar de valer logo, longo o bastante para não derrubar quem está no meio do Checkout. Sem refresh token e sem revogação no servidor. |
| Segredo | `JWT_SECRET` via `ConfigModule` e `JwtModule.registerAsync`, sem valor de reserva; com menos de 32 caracteres a API não sobe. |
| Tranca | `AuthGuard` global (`APP_GUARD`), seguro por padrão. Públicas, uma a uma com `@Public()`: `POST /auth/register`, `POST /auth/login`, `GET /`, `POST /webhooks/stripe` (provado pela assinatura do Stripe) e `GET /donations/return`. Um teste percorre as rotas registradas e falha se aparecer outra rota aberta. |
| Login | Mesma resposta 401 para e-mail inexistente e senha errada; o e-mail inexistente compara a senha com um hash fictício de mesmo custo, para o tempo não denunciar a diferença. |
| Papéis | `SUPPORTER` em todo cadastro (o DTO não aceita `role`); `ADMIN` só por alteração manual no banco, sem rota de promoção. |
| Dois Guards | `AuthGuard` e depois `RolesGuard`, nessa ordem na lista de `APP_GUARD`: primeiro "quem é você" (401), depois "você pode" (403). Numa rota com `@Roles` sem usuário anexado, o `RolesGuard` responde 403, nunca 500. |
| `@Roles` e o ADMIN | A comparação é exata: `@Roles('ADMIN')` só deixa passar ADMIN, e `ADMIN` **não** passa em `@Roles('SUPPORTER')`. Nenhuma rota usa `@Roles('SUPPORTER')`: as de doação não exigem papel (qualquer pessoa autenticada) e são protegidas pela regra de dono; por isso o administrador também doa. |
| Dono | O dono vem do `sub` do token, nunca do corpo. Consultar, ver o pedido atual e retomar filtram por `user_id` na mesma consulta da chave de intenção. Pedido de outra pessoa responde 404, igual a inexistente, para não revelar que ele existe; o 403 é reservado ao papel. Chave de intenção de outra pessoa na criação responde 409, sem dados do pedido. |
| Papel no token | O papel viaja no token: rebaixar um ADMIN só vale quando o token dele expira (até 2 h). Consultar o banco a cada requisição daria efeito imediato, mas devolveria à API a dependência do banco em toda chamada; para este projeto, a validade curta resolve. |
| Menu | O desktop recebe `{ email, role }` e só mostra "Doações recebidas" para ADMIN. Esconder é conveniência; quem protege é o `RolesGuard`. Um 403 na tela mostra a mensagem de permissão e não derruba a sessão. |

### Pagamento por cartão com Mercado Pago (US13)

O pagamento acontece em parte fora do ContabiliNico: a pessoa digita o cartão
num formulário do gateway (Card Payment Brick, Checkout Transparente, sandbox),
o gateway cobra, e o servidor fica sabendo do resultado por ele.

```mermaid
sequenceDiagram
    autonumber
    participant T as Tela de apoio
    participant J as Janela do checkout
    participant M as Processo main
    participant A as API
    participant G as Mercado Pago
    T->>M: opção escolhida (só o id)
    M->>A: POST /donation-orders/mercadopago (optionId)
    A-->>M: pedido pendente, valor copiado da opção no banco
    M->>J: abre a janela isolada (Public Key, e-mail, valor só para exibir)
    J->>G: cartão digitado nos iframes do gateway
    G-->>J: token de uso único
    J->>M: token, bandeira, emissor, CPF (sem valor)
    M->>A: POST /donation-orders/:id/card-attempts (Idempotency-Key)
    A->>G: POST /v1/payments (valor do pedido, X-Idempotency-Key = id da tentativa)
    G-->>A: approved / rejected / in_process (prova 1)
    G->>A: POST /webhooks/mercadopago assinado (prova 2)
    A->>G: GET /v1/payments/{id assinado}
    G-->>A: status, valor, moeda, external_reference
```

**Quem decide que o pedido foi pago: o servidor, ouvindo o gateway.** Só dois
canais mudam o estado, e os dois são conversas servidor a servidor: a resposta
da cobrança (pedida pela API, com o Access Token) e a consulta
`GET /v1/payments/{id}` feita depois de um webhook com assinatura válida. A
tela e a janela do checkout nunca informam estado: elas mostram o que a API
respondeu. Um "aprovado" forjado no desktop ou no navegador não chega ao banco.

**O valor vem do banco.** A tela escolhe uma opção pelo id; a API copia valor e
moeda da opção para o pedido na criação, e a cobrança usa o valor gravado. O
`transaction_amount` que o Brick devolve é descartado em três pontos: no preload
do checkout, na sessão de checkout do processo main e no DTO da API.

#### Máquina de estados

| Estado do pedido | Resultado confirmado pelo gateway | Próximo estado | Tentativa |
| --- | --- | --- | --- |
| `pendente` | `approved` | `pago` | `paga` |
| `pendente` | `pending` ou `in_process` | `em_analise` | `em_analise` |
| `pendente` | `rejected` | `pendente` | `recusada`; libera nova tentativa |
| `pendente` | `cancelled` | `pendente` | `expirada`; libera nova tentativa |
| `em_analise` | `approved` | `pago` | `paga` |
| `em_analise` | `rejected` ou `cancelled` | `pendente` | `recusada` ou `expirada` |
| `pago` | `refunded` integral do pagamento que confirmou | `estornado` | `estornada` |

Transições **proibidas** (a notícia é aceita e não muda nada):

- `pago` ou `estornado` → qualquer estado anterior. Uma notificação de análise
  ou de recusa que chega atrasada não regride o pedido.
- `pago` → `pago`: a mesma confirmação pela resposta e pelo webhook, ou dois
  webhooks iguais, gravam uma única transição.
- Estado vindo de uma tentativa que não é a ativa do pedido (por exemplo, a
  recusa atrasada de uma tentativa anterior).
- Pagamento cujo `external_reference`, tentativa nos metadados, valor, moeda
  ou ambiente (`live_mode`) não batem com o pedido.
- Estado do gateway fora da tabela (por exemplo `authorized` ou um
  `charged_back` depois de pago): não muda nada e fica **registrado para
  conciliação** como evento sem transição (`ESTADO_GATEWAY_<STATUS>`), uma vez.
- Cobrança aprovada numa tentativa que já não é a ativa, ou um segundo id do
  gateway para a mesma tentativa (idempotência do gateway falhando): não
  confirma o pedido e fica registrada (`COBRANCA_FORA_DA_TENTATIVA_ATIVA`,
  `COBRANCA_DUPLICADA_<id>`) para estorno manual.

Resultado incerto (timeout na cobrança) deixa a tentativa `indeterminada` e
bloqueia outra cobrança até a conciliação, que consulta o gateway pela
referência do pedido ao consultar o pedido. Se, passados a janela de reenvio
(10 min) e mais 5 min de margem para a indexação da busca, nenhuma cobrança for
encontrada, a tentativa vira `expirada` (`COBRANCA_NAO_ENCONTRADA`) e o pedido
volta a aceitar pagamento, em vez de ficar travado. O desktop não reenvia nesse
caso: o Brick geraria um token novo, que seria outra operação; a pessoa fecha a
janela e atualiza a situação.

#### Idempotência, dos dois lados

| Lado | Repetição | Garantia |
| --- | --- | --- |
| Servidor → gateway | A API repete a cobrança (clique duplo, timeout) | `X-Idempotency-Key` = id da tentativa, criada no banco antes da chamada. A mesma operação do desktop (`Idempotency-Key`) reusa a tentativa; o gateway devolve o resultado da primeira cobrança em vez de cobrar de novo. Uma nova tentativa (outro cartão, depois de recusa) recebe outra chave. |
| Gateway → servidor | A mesma notícia chega pela resposta e pelo webhook, ou o webhook chega repetido ou simultâneo | `payments.mercado_pago_id` com restrição de unicidade; a transição é uma atualização condicional (`WHERE status = <anterior>`) dentro de uma transação com o pedido bloqueado (`FOR NO KEY UPDATE`). Os efeitos (estado do pedido, liberação da reserva, histórico) só acontecem quando a atualização mudou uma linha, ou seja, numa transição permitida. |

#### Webhook

- `POST /webhooks/mercadopago` é `@Public()`: o gateway não tem conta nem token.
  "Público" quer dizer "não exige login"; a tranca é a assinatura.
- A assinatura é conferida antes de tudo, com o `WebhookSignatureValidator`
  oficial do SDK `mercadopago` (HMAC-SHA256 do manifesto
  `id:[data.id];request-id:[x-request-id];ts:[ts];`, comparação em tempo
  constante), com o segredo `PAGAMENTO_WEBHOOK_SECRET`. O `data.id` vem da
  query string. Sem assinatura, de outro segredo ou de outro id: `401`, sem
  consultar o gateway e sem tocar no banco.
- Sem `toleranceSeconds`: o SDK trata o `ts` em segundos e o Mercado Pago o
  documenta em milissegundos; errar a unidade recusaria notificações legítimas.
  Uma notificação regravada só provoca uma nova consulta ao gateway, cujo
  resultado é a fonte de verdade.
- Falha ao consultar o gateway ou ao gravar responde `503`, para o gateway
  reenviar. Tudo o mais responde `200`, inclusive repetição, notícia sem efeito,
  pagamento inexistente (o "Enviar teste" do painel) e pagamento da conta que
  não veio do ContabiliNico (sem referência e metadados).
- Uma notificação válida pode ser regravada e reenviada; cada reenvio só custa
  uma consulta ao gateway. Limitar requisições fica para o deploy (Atividade 15).

#### Desktop

O formulário do cartão roda numa janela própria (`checkout.html`), e não na
janela principal, porque ela carrega o SDK de `sdk.mercadopago.com`:

- preload exclusivo com três funções (contexto, envio, fechar), sem a ponte
  fiscal; os canais `checkout:*` só respondem à janela que os abriu;
- sessão do Electron separada que nega todas as permissões, sandbox, sem
  popups nem navegação, e uma CSP que libera só os domínios do Mercado Pago;
- o processo main guarda o JWT, gera a chave de operação e trava o clique
  duplo; a janela recebe só a Public Key (que pode ir ao navegador), o e-mail
  da conta e o valor para exibir;
- o preload do checkout importa só tipos de `@motor/contracts`: um import em
  tempo de execução faria o build separar código compartilhado num chunk, que
  um preload com sandbox não carrega, e o app abriria em branco.

Chaves: `PAGAMENTO_PUBLIC_KEY` e `PAGAMENTO_ACCESS_TOKEN` (de teste, `TEST-`,
do mesmo par) e `PAGAMENTO_WEBHOOK_SECRET` ficam no `.env` da API, fora do
Git; o `.env.example` tem só os nomes e o CI usa um segredo de webhook
descartável.

### Como as regras aparecem nos dados

- RN-003 e RN-032: `includedInTotals` e `exclusionReason` impedem que uma nota pendente entre silenciosamente no resumo definitivo.
- RN-014: `tax_rules.version` e `status` preservam a versão publicada e distinguem rascunhos.
- RN-035: `calculation_runs.previousRunId` liga o reprocessamento à execução anterior; `item_results.calculationMemory` conserva a evidência.
- US06: `file_occurrences.contentHash` identifica repetições e conteúdos conflitantes sem apagar ocorrências.
- RN-036 a RN-039: `donation_orders.status`, `payments.status` e a relação 1:N permitem recusa e nova tentativa sem confundir intenção com confirmação.
- RN-040: `users.password_hash` guarda só o hash; `users.role` tem padrão `SUPPORTER` no banco.
- RN-042: `donation_orders.user_id` (opcional, com FK sem cascata) liga o pedido ao dono; as consultas do apoiador filtram por ele.

As tabelas reúnem os domínios conceituais; as tabelas fiscais ficam no SQLite
local, enquanto `DONATION_ORDERS` e `PAYMENTS` ficam no PostgreSQL da API. O
modelo fiscal detalhado e suas restrições permanecem em
[`modelo-de-dados.md`](modelo-de-dados.md).

## 6. Mapa de domínios e comandos


## 7. Histórico

| Data | Versão | O que mudou |
| :--- | :--- | :--- |
| 17/11/2026 | 0.5.0 | Contas e autenticação na API (US10): `users`, JWT de 2 h, Guard global, rotas públicas explícitas e token guardado no processo main do desktop |
| 18/11/2026 | 0.6.0 | Papéis e dono do pedido (US11): `RolesGuard` depois do `AuthGuard`, comparação exata de papel, `donation_orders.user_id` (1:N), 404 para pedido de outra pessoa e menu por papel |
| 29/11/2026 | 0.7.0 | Pagamento por cartão com Mercado Pago (US13): máquina de estados com transições proibidas, quem decide o status, idempotência dos dois lados, webhook assinado e checkout em janela isolada |
