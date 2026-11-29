# Revisão final da US13 — dois revisores independentes

Os dois revisores foram subagentes de leitura, sem acesso à conversa de
implementação, sobre o diff inteiro contra `origin/main`, depois da
demonstração em sandbox. Nenhum dos dois rodou `test:db` (rodado depois, na
correção).

Os dois concordaram que não há defeito alto no caminho do dinheiro: o valor vem
do banco, a assinatura é conferida antes de tudo, a cobrança paralela é
bloqueada, as transições são condicionais e o `mercado_pago_id` é único.
Nenhum vazamento de Access Token, segredo do webhook, CPF ou token do cartão.

| # | Apontamento (revisor) | Sev. | Triagem | Correção |
| --- | --- | --- | --- | --- |
| 1 | Depois de resposta incerta, o "envie de novo" gerava token novo e levava a 409; se a cobrança nem chegou ao gateway, o pedido ficava travado para sempre (ambos) | média | procede | A janela encerra o envio e pede para atualizar a situação; a consulta concilia e, sem cobrança encontrada depois da janela de reenvio + 5 min, a tentativa vira `expirada` e o pedido destrava. O teste do desktop que reenviava o mesmo token foi corrigido (provado que o teste de destravar falha sem a correção) |
| 2 | Estados fora da tabela não eram registrados, como a spec promete; chargeback de pedido pago sumia (ambos) | média | procede | Evento sem transição `ESTADO_GATEWAY_<STATUS>`, uma vez |
| 3 | Segunda cobrança real da mesma tentativa, ou cobrança fora da tentativa ativa, ignorada em silêncio (código) | baixa | procede | Registradas como `COBRANCA_DUPLICADA_<id>` e `COBRANCA_FORA_DA_TENTATIVA_ATIVA` para estorno manual |
| 4 | Pagamento da conta sem os metadados do ContabiliNico respondia 503 para sempre (ambos) | baixa | procede | 200 sem efeito |
| 5 | Tentativa `pendente` aparecia como "Aguardando pagamento", com botão de pagar (ambos) | baixa | procede | Aparece como "Estamos confirmando o pagamento" |
| 6 | Janela de checkout sem tratador de permissões; `ws://` do servidor de dev na CSP de produção (código) | baixa | procede | Permissões negadas na sessão do checkout; `ws://` removido |
| 7 | Segredo do webhook no CI não era usado pelo teste (conformidade) | baixa | procede | O teste usa o segredo do ambiente quando existe |
| 8 | Faltavam testes: webhook antes da resposta da cobrança; `rejected`/`cancelled` a partir de `em_analise` (conformidade) | baixa | procede | Testes novos |
| 9 | Remoção da criação pelo Stripe na tela não estava registrada (conformidade) | info | procede | Nota no plano |
| 10 | Webhook assinado pode ser reenviado à vontade e gastar consultas (código) | baixa | procede em parte | Sem tolerância de tempo, pela unidade do `ts` (documentado); limitar requisições fica para o deploy da Atividade 15 |
| 11 | CA3 sem teste de ausência de CPF e token em `payment_events` e logs (conformidade) | baixa | registrado | O código só grava ids e motivos; o teste existente cobre `payments` e `donation_operations` |
