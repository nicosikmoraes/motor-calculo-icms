# Product Requirements Document (PRD)

**Projeto:** ContabiliNico
**Versão:** 0.6.0 — pagamento por cartão (US13) entregue
**Última atualização:** 29/11/2026

> Este documento apresenta o que o produto faz em formato acadêmico. As regras
> fiscais completas continuam em [Regras de negócio](regras-de-negocio.md), sem
> serem substituídas ou simplificadas por este resumo.

## 1. Visão Geral e Objetivo

**O problema:** escritórios contábeis recebem lotes de notas fiscais e precisam
conferir, item por item, se o ICMS declarado corresponde às regras aplicáveis. A
conferência manual é repetitiva, sujeita a inconsistências e difícil de auditar.

**A solução:** uma aplicação local na qual o contador mantém empresas, perfis e
regras fiscais. O usuário envia XMLs de NF-e/NFC-e; o sistema valida os documentos,
seleciona regras vigentes, recalcula os componentes do ICMS, identifica
divergências e produz um relatório com memória de cálculo e pendências.
Como fluxo independente do tratamento fiscal, a aplicação permite doações
básicas pelo Stripe em ambiente de testes, feitas por quem entrou com uma conta
de apoiador.

**Como saberemos que deu certo:** para um lote homologado, cada item terá um
resultado calculado ou uma pendência explícita; o usuário conseguirá rastrear a
regra utilizada, comparar declarado e calculado e exportar o resultado sem
preencher manualmente os dados tributários de cada nota.

## 2. Glossário Ubíquo

| Termo | Significa | Não confundir com |
| :--- | :--- | :--- |
| Organização | Contexto do escritório; uma organização por instalação no MVP | Conta em servidor ou tenant em nuvem |
| Empresa | Pessoa jurídica analisada nas notas de um lote | Escritório responsável pela instalação |
| Produto de fornecedor | Produto identificado por CNPJ do fornecedor e seu código | Perfil fiscal reutilizável |
| Lote | Um envio confirmado de XMLs, pasta ou ZIP, com identidade e histórico próprios | Uma única nota fiscal |
| Ocorrência | Uma aparição de um arquivo dentro de um lote, inclusive quando repetido | Documento fiscal deduplicado |
| Nota | NF-e modelo 55 ou NFC-e modelo 65 representada pelo XML | DANFE ou PDF |
| Item | Produto ou operação detalhada dentro da nota e unidade básica do cálculo | Total consolidado da nota |
| Regra fiscal | Condições e parâmetros aprovados para um cálculo em determinada vigência | Valor declarado no XML |
| Perfil fiscal | Classificação reutilizável que agrupa produtos com tratamento semelhante | Produto específico do fornecedor |
| Valor declarado | Base, alíquota ou imposto informado pelo emissor no XML | Resultado recalculado pelo motor |
| Valor calculado | Resultado obtido pela regra fiscal selecionada | Cópia do valor declarado |
| Pendência | Situação que impede uma conclusão segura ou um total definitivo | Erro técnico necessariamente fatal |
| Memória de cálculo | Evidência da regra, fórmula, entradas e etapas usadas no resultado | Apenas o total final |
| Resultado definitivo | Resultado completo e elegível para consolidação | Subtotal provisório ou diagnóstico |
| Reprocessamento | Nova execução após mudança autorizada, preservando a anterior | Alteração do XML original |
| Execução de cálculo | Registro identificado de uma tentativa de cálculo de um documento | Sobrescrita do resultado anterior |
| Resultado do item | Valores, estado e memória produzidos para um item em uma execução | Valor declarado pelo emissor |
| Pedido de doação | Intenção identificada de doar um valor em BRL | Pagamento confirmado |
| Pagamento | Tentativa no gateway, com identificador e estado próprios | Um campo booleano no pedido |
| Conta de apoiador | E-mail e senha que identificam quem doa, só na API de doações | Organização local ou acesso às funções fiscais |
| Papel | Permissão na API de doações: apoiador (`SUPPORTER`) ou administrador (`ADMIN`) | Responsabilidade de negócio dos atores fiscais |

## 3. Atores e Permissões

No aplicativo fiscal local, as atividades não criam perfis técnicos de acesso
distintos: todos os usuários da instalação podem executá-las, sem conta e sem
rede. A separação abaixo descreve responsabilidades de negócio.

A API de doações, a única parte com servidor, tem contas e papéis técnicos
desde a US10: todo cadastro é **apoiador** (`SUPPORTER`), e o **administrador**
(`ADMIN`) é o mantenedor do projeto, promovido manualmente no banco. O que cada
papel pode fazer na API é definido pela US11: o apoiador só alcança os próprios
pedidos, e só o administrador lista todos.

| Ator | Quem é | Pode | Não pode |
| :--- | :--- | :--- | :--- |
| Usuário operacional | Pessoa que recebe e organiza documentos | Criar lote, acompanhar processamento, consultar resultados e exportar relatório | Inventar valores para completar uma nota ou alterar o XML original |
| Contador responsável | Profissional que configura e revisa o tratamento fiscal | Cadastrar empresas, perfis e regras; resolver pendências; aprovar versões e reprocessar | Alterar retroativamente uma regra publicada ou apagar silenciosamente resultados históricos |
| Responsável pela instalação | Pessoa que mantém os dados locais | Configurar retenção, exportar/importar configurações e realizar backup quando disponível | Mesclar bancos de instalações ou expor documentos fiscais sem autorização |
| Apoiador | Pessoa com conta na API de doações | Criar conta, entrar, doar e consultar ou retomar as próprias doações | Escolher o próprio papel; ver ou retomar doações de outras pessoas; ver a lista geral |
| Administrador | Mantenedor do projeto, promovido no banco | Consultar todas as doações, com o e-mail de quem doou; doar como qualquer apoiador | Ser criado ou promovido por uma rota da API; alterar ou reembolsar pedidos |

## 4. Escopo Funcional — User Stories

> As histórias com critérios definidos foram promovidas para `🟡 Ready` por
> solicitação do autor. US04 permanece `⚪ Draft` até ser dividida por componente fiscal.

<a id="us01"></a>
### US01 — Manter empresas e perfis fiscais · `Must Have` · `M` · Status: `🟡 Ready`

**Como** contador responsável, **eu quero** cadastrar empresas e perfis fiscais
**para que** o motor conheça o contexto utilizado na seleção das regras.

**Critérios de aceite:**

- [ ] **Dado** um cadastro válido, **quando** o contador o confirma, **então** a empresa ou perfil fica disponível com sua vigência.
- [ ] **Dado** um CNPJ, UF ou vigência inválida, **quando** o contador tenta confirmar, **então** o cadastro não é aceito e o campo problemático é indicado.
- [ ] **Dado** um cadastro iniciado a partir de um XML, **quando** o contador o
  revisa, **então** CNPJ, razão social e UF aparecem pré-preenchidos, o CNPJ não
  pode ser trocado nesse fluxo e o nome fantasia permanece opcional.
- [ ] **Dado** um perfil já utilizado, **quando** ele precisa mudar, **então** o histórico anterior permanece rastreável.

**Regras relacionadas:** RN-006, RN-014, RN-015 a RN-019.

<a id="us02"></a>
### US02 — Criar e versionar regras fiscais · `Must Have` · `M` · Status: `🟡 Ready`

**Como** contador responsável, **eu quero** cadastrar e publicar regras fiscais
com vigência e fundamento **para que** os cálculos sejam consistentes e auditáveis.

**Critérios de aceite:**

- [ ] **Dado** uma regra com condições, resultados, vigência e fundamento, **quando** ela é publicada, **então** recebe uma versão imutável.
- [ ] **Dado** uma regra publicada, **quando** o contador precisa corrigi-la, **então** uma nova versão é criada sem alterar cálculos históricos.
- [ ] **Dado** regras empatadas em nível, especificidade e prioridade, **quando** o motor tenta selecionar uma delas, **então** o item recebe a pendência `REGRA_AMBIGUA`.

**Regras relacionadas:** RN-006 a RN-014, RN-028 a RN-031.

<a id="us03"></a>
### US03 — Importar um lote de documentos fiscais · `Must Have` · `M` · Status: `🟡 Ready`

**Como** usuário operacional, **eu quero** enviar XMLs ou um ZIP **para que** as
notas sejam inventariadas, validadas e preparadas para cálculo em conjunto.

**Critérios de aceite:**

- [ ] **Dado** um conjunto de NF-e/NFC-e 4.00, **quando** o envio é confirmado, **então** um lote com identidade própria registra cada ocorrência e seu hash.
- [ ] **Dado** um arquivo inválido, inseguro ou não suportado, **quando** o lote é analisado, **então** o problema é registrado sem interromper os demais arquivos seguros.
- [ ] **Dado** o mesmo conjunto em outra ordem, **quando** ele é inventariado, **então** a ordem canônica e o hash do inventário permanecem iguais.
- [ ] **Dado** um ZIP com uma entrada individual insegura, **quando** ele é
  inspecionado, **então** a entrada é rejeitada com motivo explícito e as demais
  entradas seguras são preservadas; violação estrutural ou de limite global
  rejeita o ZIP inteiro.
- [ ] **Dado** um CNPJ candidato ainda não cadastrado, **quando** o lote é preparado,
  **então** o sistema solicita a criação e confirmação da empresa antes do
  processamento, sem cadastrá-la automaticamente.

**Regras relacionadas:** RN-001, RN-003, RN-032 a RN-035 e DT-018 a DT-022.

<a id="us04"></a>
### US04 — Recalcular o ICMS por item · `Must Have` · `L` · Status: `⚪ Draft`

**Como** contador responsável, **eu quero** que cada item seja recalculado pela
regra vigente **para que** eu possa comparar o imposto esperado com o declarado.

**Critérios de aceite:**

- [ ] **Dado** um item com contexto e regra suficientes, **quando** o lote é processado, **então** ICMS próprio e componentes aplicáveis são calculados separadamente com memória de cálculo.
- [ ] **Dado** um valor declarado, **quando** falta parâmetro na regra, **então** o valor declarado não é usado para completar o cálculo.
- [ ] **Dado** um item sem regra ou com dados insuficientes, **quando** o processamento termina, **então** ele recebe uma pendência explícita e não produz resultado definitivo.

**Regras relacionadas:** RN-001 a RN-005, RN-020 a RN-027.

> **Atenção:** esta história é obrigatória e grande. Antes de promovê-la para
> `Ready`, deve ser dividida verticalmente por componente fiscal homologável.

<a id="us05"></a>
### US05 — Investigar e resolver pendências · `Must Have` · `M` · Status: `🟡 Ready`

**Como** contador responsável, **eu quero** visualizar o motivo de cada pendência
e complementar dados autorizados **para que** eu possa solicitar um novo cálculo
sem modificar o XML.

**Critérios de aceite:**

- [ ] **Dado** um item pendente, **quando** o contador abre seus detalhes, **então** vê o dado ausente ou conflitante, as regras consideradas e uma ação possível.
- [ ] **Dado** um campo autorizado ausente, **quando** o contador informa um valor e reprocessa, **então** o complemento, sua origem e a nova execução ficam auditáveis.
- [ ] **Dado** uma pendência não resolvida, **quando** o relatório é consolidado, **então** a nota não participa do total definitivo.

**Regras relacionadas:** RN-003, RN-004, RN-024, RN-032, RN-033 e RN-035.

<a id="us06"></a>
### US06 — Tratar ocorrências repetidas e conflitantes · `Must Have` · `M` · Status: `🟡 Ready`

**Como** usuário operacional, **eu quero** ser avisado sobre notas repetidas ou
conflitantes **para que** o lote não duplique valores nem esconda documentos.

**Critérios de aceite:**

- [ ] **Dado** mesma chave e mesmo conteúdo no lote, **quando** as ocorrências são processadas, **então** todas são preservadas, as posteriores recebem `REPETIDA` e apenas a primeira elegível pode participar dos totais.
- [ ] **Dado** mesma chave com conteúdos diferentes, **quando** o lote é consolidado, **então** todas recebem alerta e ficam fora dos totais até resolução justificada.
- [ ] **Dado** a mesma nota em lotes diferentes, **quando** o lote novo é processado, **então** uma nova ocorrência e uma nova execução são preservadas no histórico correspondente.

**Regras relacionadas:** DT-019 e regras de estado da seção 9 de `regras-de-negocio.md`.

<a id="us07"></a>
### US07 — Exportar relatório auditável · `Must Have` · `M` · Status: `🟡 Ready`

**Como** usuário operacional, **eu quero** exportar um XLSX consolidado **para que**
eu possa analisar, compartilhar e arquivar os resultados do lote.

**Critérios de aceite:**

- [ ] **Dado** um lote concluído, **quando** o usuário exporta, **então** o arquivo distingue resumo, itens, pendências, regras aplicadas e erros XML.
- [ ] **Dado** um resultado provisório, diagnóstico ou excluído, **quando** ele aparece no XLSX, **então** seu caráter e o motivo ficam explícitos.
- [ ] **Dado** os itens definitivos, **quando** o resumo é totalizado, **então** seus valores reconciliam com o detalhamento.

**Regras relacionadas:** RN-002 a RN-005 e seção 10 de `regras-de-negocio.md`.

<a id="us08"></a>
### US08 — Exportar e importar configurações · `Should Have` · `M` · Status: `🟡 Ready`

**Como** responsável pela instalação, **eu quero** transportar cadastros e regras
em um pacote controlado **para que** outra instalação possa reutilizar a
configuração sem mesclar bancos.

**Critérios de aceite:**

- [ ] **Dado** um conjunto selecionado de configurações, **quando** ele é exportado, **então** o pacote informa versão, origem e integridade sem incluir XMLs ou relatórios.
- [ ] **Dado** um pacote válido, **quando** ele é importado, **então** registros novos, existentes e conflitantes são apresentados antes da confirmação.
- [ ] **Dado** uma falha durante a importação, **quando** a operação termina, **então** a instalação mantém o estado anterior.

**Regras relacionadas:** manual, seções 10 e 11.

<a id="us09"></a>
### US09 — Fazer doação pelo Stripe · `Must Have` · `M` · Status: `🟢 Live`

**Como** apoiador do projeto, **eu quero** fazer uma doação pelo Stripe
**para que** eu possa contribuir com o ContabiliNico de forma simples.

**Critérios de aceite:**

- [ ] **Dado** um valor positivo em BRL, **quando** o apoiador confirma a intenção,
  **então** o sistema cria um pedido de doação identificável e uma sessão do Stripe
  Checkout em ambiente de testes, inicialmente com pagamento pendente.
- [ ] **Dado** um pagamento concluído, **quando** o webhook válido do Stripe é
  recebido, **então** o pedido é marcado como pago uma única vez, mesmo que o
  evento seja entregue novamente.
- [ ] **Dado** cancelamento, falha ou retorno à página sem confirmação do webhook,
  **quando** o apoiador consulta o pedido, **então** ele não aparece como pago.
- [ ] **Dado** qualquer doação, **quando** seus dados são persistidos, **então**
  o sistema guarda apenas identificadores, valor, moeda e estado necessários à
  conciliação; dados de cartão não são armazenados e dados fiscais não são
  enviados ao Stripe.

**Escopo:** fluxo independente do cálculo de ICMS; Stripe em ambiente de testes.

<a id="us10"></a>
### US10 — Entrar no sistema · `Must Have` · `M` · Status: `🟢 Live`

**Como** apoiador do projeto, **eu quero** criar uma conta e entrar no
ContabiliNico **para que** as minhas doações fiquem ligadas a mim e só eu
consiga consultá-las.

**Critérios de aceite:** os 14 critérios numerados estão na
[spec da US10](../specs/052-entrar-no-sistema/spec.md). Em resumo:

- [x] **Dado** um e-mail novo e uma senha de 8 a 72 bytes, **quando** a pessoa
  se cadastra, **então** a conta nasce como apoiador e a senha é guardada só
  como hash bcrypt, que nunca aparece numa resposta.
- [x] **Dado** e-mail e senha corretos, **quando** a pessoa entra, **então**
  recebe um token válido por 2 horas; senha errada e e-mail inexistente
  recebem a mesma resposta.
- [x] **Dado** uma rota da API que não foi declarada pública, **quando** ela é
  chamada sem token ou com token adulterado ou expirado, **então** responde 401.
- [x] **Dado** o aplicativo, **quando** a pessoa abre "Apoiar o projeto" sem
  sessão ou com a sessão expirada, **então** vê a tela de entrar; as telas
  fiscais continuam sem conta.

**Escopo:** API de doações e tela "Apoiar o projeto"; o fluxo fiscal local não
pede conta.

<a id="us11"></a>
### US11 — Quem pode o quê · `Must Have` · `M` · Status: `🟢 Live`

**Como** mantenedor do projeto, **eu quero** que cada papel só alcance o que
lhe cabe **para que** um apoiador nunca veja nem altere a doação de outro e só
o administrador consulte todas.

**Critérios de aceite:** os 11 critérios numerados estão na
[spec da US11](../specs/053-quem-pode-o-que/spec.md). Em resumo:

- [x] **Dado** um apoiador autenticado, **quando** ele chama a lista geral de
  doações, **então** recebe 403; sem token, recebe 401; o administrador recebe
  a lista com o e-mail de quem doou.
- [x] **Dado** um pedido de outra pessoa, **quando** um apoiador o consulta ou
  retoma, mesmo com a chave de intenção certa, **então** recebe a mesma
  resposta de pedido inexistente, e nada muda.
- [x] **Dado** os pedidos criados antes do login, **quando** a migration
  acrescenta o dono, **então** eles continuam lá, sem dono, visíveis só ao
  administrador.
- [x] **Dado** o aplicativo, **quando** um apoiador olha o menu, **então** não
  vê "Doações recebidas"; o administrador vê.

**Escopo:** API de doações e tela "Doações recebidas" (só ADMIN); sem rota de
promoção de papéis.

<a id="us12"></a>
### US12 — Gerenciar rascunhos de doação · `Must Have` · `S` · Status: `🟢 Live`

**Como** apoiador autenticado, **eu quero** guardar, consultar, editar e
descartar propostas de doação **para** decidir quanto doar antes de abrir
o checkout.

Uma conta pode ter vários rascunhos. Só o dono pode consultar, editar ou
excluir um rascunho. Excluir um rascunho preserva os pedidos e pagamentos.
A história cobre o CRUD na API. Veja os
[critérios de aceite](../specs/057-rascunhos-de-doacao/spec.md) e a
[Issue #57](https://github.com/nicosikmoraes/motor-calculo-icms/issues/57).

<a id="us13"></a>
### US13 — Pagar doação por cartão com Mercado Pago · `Must Have` · `L` · Status: `🟢 Live`

**Como** apoiador autenticado, **eu quero** pagar uma doação com cartão no
checkout do ContabiliNico **para** acompanhar a confirmação no próprio
aplicativo.

A pessoa escolhe uma opção de apoio e digita o cartão no formulário do
Mercado Pago, em sandbox. O valor vem do banco; o estado do pedido só muda
pelo que o gateway disse ao servidor (resposta da cobrança ou webhook
assinado). Veja os [critérios de aceite](../specs/060-pagar-doacao-mercado-pago/spec.md)
e a [Issue #60](https://github.com/nicosikmoraes/motor-calculo-icms/issues/60).

## 5. Regras de Negócio Consolidadas

| ID | Regra |
| :--- | :--- |
| RN-001 | O cálculo ocorre por item. |
| RN-002 | O resultado da nota é a soma dos resultados válidos dos itens. |
| RN-003 | Nota com item pendente não recebe resultado definitivo. |
| RN-006 | Apenas regras aprovadas e vigentes na emissão podem ser aplicadas. |
| RN-009 | A seleção respeita nível, especificidade e prioridade, nessa ordem. |
| RN-012 | Empate persistente gera `REGRA_AMBIGUA`, sem cálculo presumido. |
| RN-014 | Alterar regra publicada cria nova versão e preserva o histórico. |
| RN-015 | Produto é reconhecido prioritariamente por fornecedor e código informado por ele. |
| RN-020 | Cálculo por dentro somente ocorre quando a regra determinar. |
| RN-022 | Arredondamento ocorre por item; a nota soma valores já arredondados. |
| RN-024 | Valor declarado nunca completa parâmetro ausente da regra. |
| RN-025 | A tolerância de comparação é configurável por componente. |
| RN-032 | Situação documental, cálculo, caráter do resultado e inclusão no total são armazenados separadamente. |
| RN-035 | Complemento manual autorizado não altera o XML e gera nova execução auditável. |
| RN-036 | Doação exige valor positivo em BRL; criar o pedido não confirma o pagamento. |
| RN-037 | Somente webhook válido confirma o pagamento, uma única vez por confirmação do gateway. |
| RN-038 | Cancelamento, recusa ou retorno do Checkout sem webhook não tornam o pedido pago; uma nova tentativa não apaga a anterior. |
| RN-039 | Doações armazenam apenas identificadores, valor, moeda e estado; não incluem cartão, XML ou dados fiscais. |
| RN-040 | A senha nunca é armazenada: a API guarda só o hash bcrypt, e o papel de quem se cadastra é sempre definido pelo servidor. |
| RN-041 | Toda rota da API exige token, exceto as declaradas públicas; o login não revela se um e-mail está cadastrado. |
| RN-042 | Cada pedido de doação tem no máximo um dono, definido pelo servidor a partir do token; só o dono o consulta ou retoma, e só o administrador lista todos. |
| RN-043 | Cada rascunho de doação pertence a uma conta. Só o dono pode listar, consultar, editar ou excluir seus rascunhos. |
| RN-044 | O valor cobrado é o gravado no pedido a partir da opção de apoio; nenhum valor enviado pela tela é usado. |
| RN-045 | O estado de um pedido pago por cartão só muda pela resposta da cobrança ou pela consulta ao gateway depois de um webhook com assinatura válida; transições para trás são recusadas. |

O catálogo fiscal RN-001 a RN-035 está em
[Regras de negócio detalhadas](regras-de-negocio.md). RN-036 a RN-039 resumem
os critérios de doação já definidos na US09.

## 6. Fora de Escopo

- consulta automática à SEFAZ no MVP, porque a entrada inicial são arquivos do usuário;
- interpretação de DANFE/PDF como fonte fiscal, porque o XML é a fonte estruturada;
- validação criptográfica da assinatura digital no MVP, registrada como não verificada;
- editor livre de fórmulas ou execução de código fornecido pelo usuário;
- sincronização automática entre instalações e edição multiusuário em tempo real;
- atualização automática de legislação sem homologação do responsável fiscal;
- protocolos e eventos na primeira entrega do parser, preservados para incremento posterior.

## 7. Requisitos Não Funcionais

- **Auditabilidade:** toda regra e resultado deve conservar versão, origem e memória.
- **Determinismo:** mesma entrada e mesmas versões devem produzir o mesmo resultado.
- **Segurança local:** XMLs e dados comerciais permanecem sob as permissões da instalação.
- **Precisão:** valores fiscais não usam ponto flutuante binário.
- **Resiliência do lote:** a falha de um arquivo não interrompe os demais.
- **Segurança de entrada:** DTD, entidades externas, Zip Slip e ZIP expansivo são bloqueados.
- **Responsividade:** processamento pesado não deve bloquear a interface.
- **Explicabilidade:** pendência e exclusão devem apresentar motivo acionável.

## 8. Dúvidas e Portões em Aberto

| # | Decisão pendente | Responsável |
| :--- | :--- | :--- |
| 1 | Confirmar se o tema é único na turma | Autor, consultando a planilha do Moodle |
| 2 | Confirmar com o professor a adequação acadêmica do pedido de doação e da confirmação via Stripe | Autor e professor |
| 3 | Dividir US04 em fatias fiscais menores antes de promover a história acadêmica para Ready | Autor |

O autor informou em 25/09/2026 que o tema ContabiliNico foi aprovado pelo
professor e definiu Stripe básico para doações como fluxo de pagamento.

## Rastreabilidade da Entrega 1

[Kanban público](https://github.com/users/nicosikmoraes/projects/2).
Cada Issue aponta para a âncora estável da história; os critérios permanecem
neste PRD. Os estados do quadro são de planejamento acadêmico e não certificam
a cobertura do código desktop preexistente.

- **US01 → Issue #5 → Visão geral / cadastro e perfil:** `companies`, `tax_profiles`.
- **US02 → Issue #6 → Jornada 2 → Regras fiscais:** `tax_rules`; rascunho não calcula e publicação preserva versões.
- **US03 → Issue #7 → Jornada 1 → Novo lote:** `batches`, `file_occurrences`, `fiscal_documents`.
- **US04 → Draft → Jornada 1 → Conferência:** `document_items`, `calculation_runs`, `item_results`; interação ilustrativa, sem fórmula homologada no protótipo.
- **US05 → Issue #8 → Jornada 1 → Conferência / Pendências:** `issues`, nova `calculation_runs`; XML e execução anterior preservados.
- **US06 → Issue #9 → Jornada 1 → Conferência / Arquivos e conflitos:** hash da ocorrência, exclusão dos totais e decisão justificada.
- **US07 → Issue #10 → Jornada 1 → Conferência / prévia do XLSX:** resultados, pendências, versões aplicadas e erros; somente elegíveis no resumo.
- **US08 → Issue #11:** transporte de configurações; `Should Have`, permanece fora das cinco telas principais desta revisão.
- **US09 → Issue #12 → Jornada 3 → Apoiar o projeto:** `donation_orders`, `payments`; recusa, tentativa e confirmação são estados distintos.
- **US10 → Issue #52 → Jornada 3 → Entrar antes de apoiar:** `users`; token JWT no processo main do desktop.
- **US11 → Issue #53 → Jornada 3 e Doações recebidas:** `donation_orders.user_id` (1:N com `users`); 403 na lista do administrador.
- **US13 → Issue #60 → Jornada 3 → Apoiar o projeto:** `donation_options`, `payments.mercado_pago_id`; webhook assinado e checkout em janela isolada.

Protótipo: [ContabiliNico — cinco telas](https://contabilinico-prototipo.balmygrove128.chatgpt.site).
US04 e a política completa de campos complementares continuam exigindo decisão
fiscal. A tela demonstra a interação esperada, não prova uma implementação.

## 9. Histórico

| Data | Versão | O que mudou |
| :--- | :--- | :--- |
| 16/09/2026 | 0.1.0 | Rascunho acadêmico organizado a partir das decisões documentadas no projeto |
| 25/09/2026 | 0.2.0 | Aceite do tema informado pelo autor; histórias US01–US03 e US05–US09 promovidas a Ready; doação Stripe definida como fluxo independente |
| 11/10/2026 | 0.3.0 | Revisão da rastreabilidade; âncoras estáveis por história; glossário de cadastros e doações; RN-036 a RN-039 explicitam US09; vínculo do protótipo às jornadas |
| 17/11/2026 | 0.4.0 | US10 (Entrar no sistema) entregue e US11 registrada; contas e papéis na API de doações; atores Apoiador e Administrador; RN-040 e RN-041 |
| 18/11/2026 | 0.5.0 | US11 (Quem pode o quê) entregue: 403 por papel, regra de dono e menu por papel; RN-042 |
| 29/11/2026 | 0.6.0 | US13 (Pagar doação por cartão com Mercado Pago) entregue: checkout em sandbox, webhook assinado e máquina de estados; RN-044 e RN-045 |
