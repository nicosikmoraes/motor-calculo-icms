# Deploy público (Entrega 3)

O ContabiliNico tem duas peças na nuvem e uma no computador do usuário:

```mermaid
flowchart LR
  V[Visitante no navegador] -->|HTTPS| L[Landing Vue<br/>Render Static Site]
  L -->|fetch + JWT| A[API NestJS<br/>Render Web Service]
  A -->|Prisma + pooling| N[(PostgreSQL<br/>Neon)]
  L -->|Card Payment Brick| MP[Mercado Pago sandbox]
  A -->|cobra com o token do cartão| MP
  MP -->|webhook assinado| A
  L -->|baixa o instalador| R[GitHub Releases]
  R --> D[App desktop Windows<br/>SQLite local]
```

- **Landing (`apps/web`)**: site estático em Vue. Explica o produto, baixa o instalador e recebe o
  apoio por cartão. Não tem banco: tudo o que guarda é o JWT na `sessionStorage` da aba.
- **API (`apps/api`)**: a mesma API NestJS das entregas anteriores, agora pública. Guarda contas,
  pedidos e pagamentos no Neon.
- **Desktop (`apps/desktop`)**: baixado pela landing; processa as notas localmente, sem servidor.

## Variáveis de ambiente

Nenhum segredo fica no repositório. O `render.yaml` só declara as chaves; os valores são colados no
painel do Render (`sync: false`) ou gerados por ele (`JWT_SECRET`). A API lê tudo pelo `ConfigModule`.

| Serviço | Chave | Valor |
| --- | --- | --- |
| API | `DATABASE_URL` | URL do Neon **com pooling** (host com `-pooler`) |
| API | `DIRECT_URL` | URL do Neon **direta**, usada só pelas migrations |
| API | `JWT_SECRET` | gerado pelo Render |
| API | `PAGAMENTO_ACCESS_TOKEN`, `PAGAMENTO_PUBLIC_KEY` | credenciais de **teste** do Mercado Pago (`TEST-…`) |
| API | `PAGAMENTO_WEBHOOK_SECRET` | assinatura secreta do webhook, no painel do Mercado Pago |
| API | `CORS_ORIGINS` | endereço público da landing |
| Landing | `VITE_API_URL` | endereço público da API |

## Passo a passo

1. **Neon**: criar o projeto e copiar as duas URLs (pooled e direct) da tela *Connection details*.
2. **Render → New → Blueprint**: apontar para este repositório. O Render lê o `render.yaml` e cria
   `contabilinico-api` e `contabilinico`. Preencher as variáveis da tabela.
3. Depois do primeiro deploy, conferir os endereços gerados e ajustar `CORS_ORIGINS` (API) e
   `VITE_API_URL` (landing). A landing precisa de um novo deploy para o `VITE_API_URL` entrar no build.
4. **Mercado Pago → Suas integrações → Webhooks (modo teste)**: URL
   `https://<api>/webhooks/mercadopago`, evento *Pagamentos*. Copiar a assinatura secreta para
   `PAGAMENTO_WEBHOOK_SECRET`.
5. **Release**: criar a tag `v1.0.0`; a esteira `windows.yml` gera o instalador, testa e o anexa à release.
   O job `publicar` anexa `ContabiliNico-Setup-x64.exe` e o `.sha256`; o botão "Baixar" da landing
   aponta para `releases/latest/download/ContabiliNico-Setup-x64.exe`.

## Conferência de ponta a ponta

Numa janela anônima (ou no celular), abrir a landing, criar uma conta, escolher um valor e pagar com um
cartão de teste do Mercado Pago. O pedido sai de "Aguardando pagamento" e, quando o webhook chega à
API, muda para "Pago" sozinho na tela (a página consulta a API a cada 5 s enquanto o pagamento está em
confirmação). A documentação interativa da API fica em `https://<api>/docs`.

> O plano gratuito do Render hiberna após inatividade: a primeira visita pode levar ~1 minuto.
> Acesse a landing e a API alguns minutos antes de gravar o vídeo.
