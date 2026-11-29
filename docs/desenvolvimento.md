# Desenvolvimento

## Pré-requisitos

- Node.js 24 LTS atualizado (os workflows usam a linha 24);
- pnpm 10.32.1;
- Docker com Compose, somente para o ambiente opcional da API de pagamentos.

## Comandos

```bash
pnpm install
pnpm dev
pnpm check
```

`pnpm dev` abre o aplicativo Electron em modo de desenvolvimento. `pnpm check`
executa lint da API, verificação de tipos, testes e builds separados de API e desktop.

## API de pagamentos — scaffold da Atividade 08

O aplicativo fiscal funciona sem a API ou o PostgreSQL. A API cuida das contas
de apoiador (US10) e das doações pelo Stripe (US09).

Depois de instalar as dependências, execute na raiz do repositório:

```bash
cp apps/api/.env.example apps/api/.env
# preencha JWT_SECRET no .env: openssl rand -base64 48
pnpm db:up
pnpm db:validate
pnpm --filter @motor/api prisma:generate
pnpm --filter @motor/api prisma:migrate-deploy
pnpm --filter @motor/api prisma:check-db
pnpm test:db
pnpm dev:api
```

`pnpm db:up` espera o healthcheck do PostgreSQL 16. A porta publicada é
`127.0.0.1:5433`; `PAYMENTS_DB_PORT` permite escolher outra porta, desde que a
`DATABASE_URL` em `apps/api/.env` seja ajustada também. A API responde
`{"data":{"status":"ok"}}` em `http://127.0.0.1:3000` e exige `JWT_SECRET` (32
caracteres ou mais). A documentação com o botão **Authorize** fica em
`http://127.0.0.1:3000/docs`: entre por `POST /auth/login` e cole o token.
O primeiro administrador é promovido à mão, de dentro de `apps/api`, com
`npx prisma studio` (tabela `users`, campo `role`). Com um token de ADMIN, a
rota `GET /admin/donation-orders` lista as doações; com o token de um
apoiador, ela responde 403.

`pnpm test:api` roda os testes unitários, de fronteiras e HTTP sem depender do
banco. `pnpm test:db` usa a `DATABASE_URL` para verificar a conexão e testar a
persistência de doações com o cliente gerado e a migration aplicada.
`prisma:check-db` usa a CLI Prisma para conferir que o schema `public` contém
apenas as tabelas de doação, de usuários e o histórico de migrations.

`pnpm db:down` remove o container exclusivo da API e conserva o volume. O banco
SQLite do aplicativo não é montado nem acessado por esse container.

Detalhes e adaptações acadêmicas: [Atividade 08](atividade-08.md).

## Mercado Pago em sandbox (US13)

1. Em [Suas integrações](https://www.mercadopago.com.br/developers), crie uma
   aplicação com **Checkout Transparente** e a API de **Pagamentos**.
2. Em `apps/api/.env`, preencha `PAGAMENTO_PUBLIC_KEY` e
   `PAGAMENTO_ACCESS_TOKEN` com as credenciais **de teste** (`TEST-…`), do mesmo
   par, e `PAGAMENTO_WEBHOOK_SECRET` com a assinatura secreta do webhook.
   Compare chaves só pelo começo e pelo fim; nunca as cole em chat, issue ou print.
3. Suba a API (`pnpm dev:api`) e um túnel para ela, por exemplo `ngrok http 3000`.
4. Em **Webhooks → Configurar notificações**, no modo de teste, informe
   `https://<endereço-do-túnel>/webhooks/mercadopago`, marque só **Pagamentos**
   e salve sem gerar outra assinatura. **Simular notificação** com um `data.id`
   qualquer deve passar da assinatura (qualquer resposta diferente de `401`).
5. No aplicativo, entre com uma conta cujo e-mail **não** seja o da conta do
   Mercado Pago e pague com um [cartão de teste](https://www.mercadopago.com.br/developers/pt/docs/checkout-api/integration-test/test-cards):
   o titular `APRO` aprova, `OTHE` recusa e `CONT` fica em análise (CPF `12345678909`).

## Exportação Excel

`createExcelWorkbook(report)` e `generateExcelReport(report)` exportam o modelo
simples aprovado: uma aba Produtos, sete colunas e uma linha por item, sem filtros
ou painéis congelados. O IPC de lote e o mensal usam esse padrão. Os valores vêm
do snapshot da conferência; o exportador não recalcula imposto nem confirma dados.
O subtotal simples soma os valores monetários arredondados exibidos nas linhas.

Ferramentas que precisam das evidências detalhadas podem solicitar
`{ layout: 'AUDIT' }` como segundo argumento. Esse layout conserva resumo,
memória, pendências, eventos e decisões e a antecipação mensal exata antes do
arredondamento. Não é o arquivo padrão do usuário.

O teste local `local-simple-excel.test.ts` é opt-in por
`CONTABILINICO_EXCEL_VALIDATION_MANIFEST`: caminho de um JSON local com `sources`
(caminhos de XML), `outputDirectory` e `expectedItems`. Ele importa os originais
em banco temporário, aplica a conferência automática, exporta pelo handler IPC e
compara todas as linhas reabertas com os valores salvos. Fontes e resultados reais
permanecem fora do repositório. Esse teste não homologa enquadramentos fiscais.

`XML_ARITHMETIC_2` admite CST 00/modBC 3 com IPI usando somente a base explícita
vBC para conferir o imposto. Não reconstrói nem homologa essa base; a memória
mantém o IPI como `UNDECIDED` e compara apenas o imposto. Sem IPI, a reconstrução
e a comparação da base continuam disponíveis. Memórias v1 e revisões manuais
são preservadas. Pendências antigas exibem o motivo atual, sem alterar o histórico.

## Estrutura

```text
apps/desktop/       Electron + preload seguro + interface Vue
apps/api/           scaffold NestJS isolado para futuros pagamentos
packages/contracts/ contratos IPC compartilhados
packages/domain/    estados e conceitos de negócio
packages/tax-engine seleção de regras e, futuramente, cálculo fiscal
packages/nfe-parser porta de ingestão e normalização
packages/database/  SQLite local, migrations e repositórios
packages/reporting/ porta de geração de relatórios
```

O [guia do desktop](../apps/desktop/README.md) mostra onde encontrar as rotas IPC,
os casos de uso e os adaptadores de cada área.

Os schemas oficiais usados pelo parser ficam em `packages/nfe-parser/schemas`,
com pacote, origem e hashes registrados. Eles são lidos localmente; o parser não
consulta a internet durante o processamento.

Os testes de ingestão usam apenas dados sintéticos. A fixture XML mínima fica em
`packages/nfe-parser/test/fixtures` e o `NfeXmlFixtureBuilder` em
`packages/nfe-parser/test/support`. O builder cria NF-e/NFC-e determinísticas,
múltiplos itens, ICMS declarado e variações controladas com campos ausentes ou
`DOCTYPE`. Valores recebidos pelo builder são escapados antes de entrar no XML.

O inventário em `packages/nfe-parser/src/file-inventory.ts` calcula SHA-256 em
streaming, normaliza caminhos relativos e ordena ocorrências sem depender da ordem
de seleção. Seu contrato está em `docs/contrato-inventario-arquivos.md`.

A inspeção em `packages/nfe-parser/src/zip-security.ts` valida XML inseguro, Zip
Slip, corrupção e expansão excessiva sem escrever entradas no disco. Os testes
geram os arquivos ZIP em memória com `yazl`; essa biblioteca é dependência apenas
de desenvolvimento.

O pacote `database` usa `node:sqlite`, habilita chaves estrangeiras e mantém uma
única conexão controlada pelo processo principal. O arquivo
`motor-icms.sqlite` fica em `app.getPath('userData')`. Migrations seguem o formato
`0001_nome.sql`, são aplicadas em transações e registram checksum em
`schema_migrations`. Ao evoluir um banco que já contém schema de usuário, o
executor cria e valida um backup antes da primeira migration pendente. A primeira
migration de domínio, `0001_nucleo_persistencia.sql`, cria organização, empresa,
lote e ocorrência de arquivo. O SQL é importado como recurso bruto e incorporado
ao bundle do processo principal.

As migrations seguintes acrescentam cancelamento retomável, diagnósticos de
ingestão, snapshots normalizados de NF-e/NFC-e e itens, ambiente confirmado do
lote e elegibilidade de cada documento. Campos usados em busca ficam em colunas;
o contrato normalizado completo também é preservado como JSON validado pelo
SQLite.

As portas ainda sem implementação são intencionais. Elas impedem que escolhas
pendentes — como biblioteca decimal e contrato XLSX — sejam incorporadas
silenciosamente à arquitetura.

## Primeiro incremento implementado

- shell desktop navegável;
- renderer sem acesso direto ao Node.js;
- seleção de XML/ZIP via IPC restrito;
- vocabulário inicial de estados do domínio;
- seleção determinística de regra por nível, especificidade e prioridade;
- detecção explícita de regra inexistente e ambígua;
- testes unitários da precedência aprovada;
- parser NF-e/NFC-e 4.00, catálogo de severidades, normalização e builders de XML
  sintético;
- classificação determinística de repetições e conflitos de conteúdo;
- conexão SQLite local e executor versionado de migrations;
- persistência de organização, empresa, lote, ocorrência, diagnóstico, documento
  fiscal normalizado e item.

## Cadastro de condições de regras

`RULE_CONDITION_FIELDS`, no pacote `tax-engine`, define o vocabulário comum do
formulário e da validação no processo principal. Condições usam igualdade exata;
NCM, CEST e CFOP preservam zeros e não aceitam pontuação. Campos enumerados usam
seletores. Identificadores de cadastros permanecem referências textuais locais.
Salvar ou aprovar uma regra exige condições válidas; rascunhos anteriores podem
ser corrigidos antes da aprovação. Versões já aprovadas e avaliações históricas
não são reescritas. A validação de formato não homologa uma regra fiscal.

Resultados tributários, fórmulas, base e arredondamento continuam pendentes de
MD-05/MD-06. A aprovação local habilita seleção, sem liberar cálculo de ICMS.

## Preparação de relatórios

O pacote `reporting` exporta `ReportData` e `buildReportData`. A construção usa
somente um snapshot de `BatchDetail`, valida referências e preserva textos
decimais, datas fiscais, memórias e avaliações registradas. A descrição está em
[Modelo de dados do relatório](modelo-de-dados-relatorio.md). Essa preparação não
adiciona exportação XLSX nem consolidação fiscal de totais.

## Intercâmbio de cadastros

`packages/interchange` contém o codec inicial de `.icmspack`: criação de manifesto,
serialização canônica e validação de schema, referências, contagens e SHA-256.
O codec não acessa SQLite. A tela `InterchangeView` usa IPC restrito e diálogos
nativos; `SqliteInterchangeRepository` coordena snapshot, reconciliação de conflitos,
revisões e auditorias na conexão única. A importação revalida o pacote e o catálogo
local antes da escrita, que ocorre em uma única transação.
O contrato e os limites estão em [ICMSPACK v1](contrato-icmspack-v1.md).

## Desempenho e recuperação de importações

O build principal gera `index.js` e `batch-import-worker.js`. A confirmação de lote
usa o worker e uma conexão SQLite própria de curta duração; IPC continua no processo
principal. `xmllint-wasm` fica externo ao bundle e deve acompanhar a distribuição.
Checkpoints em `userData/import-recovery` conservam preparação interrompida.

Após `pnpm build`, rode uma medição sintética independente dos dados do usuário:

```bash
node scripts/benchmark-import.mjs 1000
node scripts/benchmark-import.mjs 1000 --recover
```

O segundo comando termina o worker depois de aproximadamente 50 entradas e retoma
com a mesma identidade do lote. Ambos verificam a contagem final no SQLite e medem
tempo, RSS do processo e atraso de um heartbeat de 20 ms no processo principal.
O heartbeat é um indicador de disponibilidade do event loop, não uma medição da
renderização Vue nem uma homologação do instalador Windows. Os arquivos temporários
sintéticos são removidos após cada execução. Resultados estão em
`docs/desempenho-recuperacao-lotes.md`.

## Restauração e retenção

`backup-restore.ts` valida manifestos v1, hashes, integridade e histórico de
migrations; prepara uma cópia migrada, cria snapshot anterior e usa journal para
recuperar uma troca interrompida na abertura. `backup-retention.ts` limita expurgo
a cópias automáticas da instalação identificada e limpa somente temporários
reconhecidos. Operações de banco ficam bloqueadas durante a restauração.

Verificação deste incremento: `pnpm check` aprovado; os 12 testes de restauração,
retenção e handlers IPC também passaram no runtime Electron instalado, via
`ELECTRON_RUN_AS_NODE=1 .../electron node_modules/vitest/vitest.mjs run`.
Testes incluem cancelamento da confirmação, interrupção na troca, corrupção,
schema futuro, migration de cópia antiga, isolamento de instalação e preservação
de checkpoints pendentes. Isso não substitui homologação da interface e do
filesystem no Windows.
