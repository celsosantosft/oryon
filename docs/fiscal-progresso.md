# Tudo no Verde — continuidade da gestão fiscal

## Retomada

Auditoria local de 13/12/2026 sobre `0645c26`. Etapa 02 implementada no código. Próxima entrega é a etapa 03A (F01 a F05). Consultar [escopo técnico](fiscal.md) e verificar apenas mudanças relevantes.

## 02 — módulo opcional por empresa

- Painel do proprietário controla empresas gerenciadas. Menu e rota atualizam ao recarregar. API verifica cada solicitação. Bibliotecas fiscais carregam sob demanda.
- Testes locais de plataforma com duas empresas e sessão ativa, fiscal, pedidos e financeiro. Lint e build do cliente. Pendentes validação visual e implantação. Nenhuma ativação real.

## 03 — correções antes de ampliar a produção

Adicionar testes de regressão em `server/test/fiscal.test.js` antes de corrigir `server/services/fiscal.js`. Cenários reproduzidos em memória com respostas simuladas, ainda sem testes permanentes específicos.

| ID | Cenário | Resultado esperado |
|---|---|---|
| F01 | Consulta antiga termina após cancelamento | Cancelamento confirmado permanece |
| F02 | Pedido cancelado ou alterado após rascunho | Revalidar antes do envio e exigir revisão de divergências |
| F03 | Falha após reserva de número | Recuperar sem duplicar envio nem perder histórico da numeração |
| F04 | Cancelamento NF-e com retorno 135 | Preservar XML e protocolo do evento separadamente. O SDK instalado não devolve xmlEvento nesse método |
| F05 | Número da DPS diferente do número da NFS-e | Guardar ambos e mostrar o número oficial da nota |

Separar rejeição definitiva de comunicação incerta. Consultar a mesma chave ou DPS antes de qualquer nova tentativa incerta. Validar certificado vencido, erros do OpenSSL e concorrência.

## Evidências e limites

Passaram 10 testes fiscais e 9 complementares de pedidos, orçamentos e financeiro. Sem emissão externa. DPS gerada com versão 1.00. Conferir esquemas vigentes e IBS/CBS nos portais oficiais de [NFS-e](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/) e [NF-e](https://www.nfe.fazenda.gov.br/) antes de homologar. Pendentes testes com certificado, homologação oficial, regressão completa, carga, restauração e aparelho físico.

## Sequência posterior

04 configuração e A1 → 05 perfis tributários → 06 pedidos → 07 rascunhos editáveis e revisão → 08 histórico paginado → 09 eventos e rejeições → 10 painel → 11 contabilidade → 12 automações opcionais → 13 expansão por operação homologada.
