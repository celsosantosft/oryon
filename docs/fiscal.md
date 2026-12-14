# Emissão fiscal no Oryon

O módulo `/fiscal` aparece como **Notas fiscais** no menu de administradores. Usa `@brasil-fiscal/nfe` 2.0.7, `@brasil-fiscal/nfse` 1.3.6 e `@brasil-fiscal/core` 1.6.0 (MIT), com PDF local por `pdfkit` 0.17.2. Código e licenças: [NF-e](https://github.com/brasil-fiscal/nfe), [NFS-e](https://github.com/brasil-fiscal/nfse), [core](https://github.com/brasil-fiscal/core).

## Disponibilidade por empresa

Em Empresas → Configurar → Notas fiscais, o proprietário escolhe o acesso de cada empresa gerenciada. Novas empresas começam desativadas. Instalações independentes usam `FISCAL_MODULE_MODE` no próprio servidor e precisam reiniciar o processo após alteração.

- `disabled` oculta o menu e bloqueia a API fiscal sem excluir registros.
- `history` permite ao administrador listar documentos e baixar XML e PDF disponíveis, sem alterações nem consulta ao autorizador.
- `enabled` habilita o módulo para administradores. A trava de produção continua independente.
- `auto` ou preferência ausente preserva acesso se já existir configuração fiscal da empresa. Sem configuração, oculta o módulo.

Recarregue a página para atualizar o menu. O servidor verifica o acesso nas novas requisições. Operações em andamento não são interrompidas.

## Instalação e configuração

1. Instalar dependências com `npm ci --prefix server`, compilar o frontend e reiniciar o backend. As tabelas são criadas idempotentemente no banco da instalação, sem migrar dados comerciais existentes.
2. O servidor precisa de OpenSSL. Se não estiver no PATH, configurar `OPENSSL_PATH` com o caminho absoluto do executável. A senha do certificado passa ao subprocesso por variável de ambiente temporária, nunca por argumento de linha de comando.
3. Em **Configuração fiscal**, cadastrar emitente, endereço com código IBGE, inscrições, enquadramento, séries e próximas numerações. Conferir os números usados por outros emissores antes de iniciar. Cada rascunho preserva a configuração vigente na criação; se ela estiver errada, excluir o rascunho e criar outro.
4. Instalar o certificado A1 `.pfx`/`.p12` de até 48 KB e sua senha. O módulo confere validade e CNPJ do titular. Arquivo e senha são criptografados com AES-GCM no banco, usando a chave persistente da instalação já empregada nas credenciais do calendário. O módulo não exige conexão com Google Agenda.
5. Criar um rascunho de produto ou serviço, opcionalmente vinculado a um pedido real. Selecionar a tributação com o contador e confirmar explicitamente **Emitir teste sem valor fiscal**. Nenhuma emissão é automática ao salvar pedido, rascunho ou configuração.

**Produção permanece desabilitada por padrão.** A autorização real na SEFAZ/SEFIN não foi testada sem certificado e credenciamento da empresa. Não habilitar `FISCAL_PRODUCTION_ENABLED=1` antes de validar o leiaute vigente (incluindo IBS/CBS e notas técnicas aplicáveis), credenciamento, município, tributação, numeração e uma emissão autorizada em homologação. Essa variável somente libera a escolha de produção; notas de teste continuam sem validade fiscal e não são convertidas em notas reais.

## Escopo inicial e limites

- Na versão publicada, o acesso acompanha **Contas a Pagar/Receber** (`finance_transactions`) e exige administrador. O link aparece tanto no menu principal quanto no submenu financeiro, preservando o controle de módulos da assinatura.

- NF-e modelo 55: venda nacional a consumidor final não contribuinte, CRT 1, CSOSN 102/103/300/400 e CST PIS/COFINS 04/06/07/08/09. Sem frete, desconto, IPI ou tributos destacados. Não atribui NCM/CFOP/CSOSN/CST automaticamente nem calcula enquadramento. Operações fora desse escopo precisam de ampliação e validação fiscal antes do uso.
- NFS-e: emissão no padrão nacional, ME/EPP optante pelo Simples, serviço tributável sem retenção de ISS. Não implementa provedores municipais próprios. A adesão e disponibilidade do emissor nacional para o município devem ser verificadas. Não implementar retenções, regimes ou campos adicionais atribuindo valores fictícios para contornar rejeições.
- Interface: configuração, certificado, rascunhos, transmissão confirmada, consulta manual, cancelamento e download do XML autorizado/DANFE/DANFSe. Histórico exibe as últimas 200 notas de cada tipo. Rascunhos podem ser excluídos; documentos enviados preservam histórico. Não cria nem dá baixa em lançamentos financeiros.
- Sem certificado ou configuração válida, o rascunho pode ser salvo; a transmissão fica bloqueada com orientação explícita.

## Persistência e recuperação

Pedidos vinculados exigem destinatário compatível (documento cadastrado ou nome), valor integral e, para NF-e, quantidade compatível com a grade disponível. Uma assinatura dos dados comerciais detecta alterações nas linhas, preços e cliente. Antes de transmitir, refaça rascunhos vinculados anteriores à etapa 03A ou com pedido modificado. A descrição fiscal de cada item ainda é manual.

**Encerrar tentativa** preserva o registro e libera o vínculo para outro rascunho apenas em falhas anteriores ao envio. Se a preparação foi interrompida, atualize o histórico após dois minutos. Essa ação não inutiliza a numeração. Confira os números reservados com a contabilidade.

O histórico identifica a NFS-e por `nNFSe` no XML autorizado e exibe número e série da DPS em separado. Os novos cancelamentos de NF-e preservam os envelopes SOAP e o protocolo do evento em `fiscal_events`. Não há reconstrução automática de eventos antigos ausentes.

Na primeira inicialização fiscal, o índice parcial `fiscal_current_order` substitui `fiscal_order_once` e `fiscal_active_order`. O gatilho `fiscal_reserve_number` vincula a sequência à tentativa de preparação na mesma operação SQLite. Antes de implantar, preservar backup consistente. Após encerramento ou correção e novo vínculo, a versão antiga não consegue recriar o índice anterior. Em caso de reversão, manter a regra do índice novo e reconciliar qualquer envio posterior ao backup antes de retomar emissões.

`fiscal_settings`, `fiscal_sequences` e `fiscal_documents` pertencem ao banco de cada instalação e filtram também `tenant_key`. Somente administradores acessam todas as rotas `/api/fiscal/*`; credenciais e documentos não ficam em uploads públicos.

A sequência é atômica por empresa, CNPJ, ambiente, tipo e série. A próxima numeração configurada funciona como piso; números reservados nunca são reutilizados. Confirmar uma emissão duas vezes não transmite duas vezes. Por pedido, há no máximo uma nota ativa de cada tipo e ambiente; emissão parcial não está implementada.

O XML e a chave NF-e/identificador DPS são persistidos antes do envio. Em **Conferir autorização**, usar **Consultar** na mesma chave/DPS. Timeout, duplicidade, retorno desconhecido, documento ainda não localizado ou resposta incompleta não liberam nova emissão. Consultas inconclusivas geram eventos privados `consult_pending`. Uma interrupção durante o envio permite consulta depois de dois minutos. Tentativas antigas em conferência não são reclassificadas pelo texto da mensagem.

**Corrigir** abre os dados de uma rejeição reconhecida. Salvar cria um rascunho com o mesmo pedido, emitente, tipo e ambiente. O original permanece arquivado com XML e motivo. Excluir o rascunho devolve a opção de correção ao original. Somente a confirmação de emissão reserva outro número. A regularização do número anterior exige conferência contábil.

- [Regras da NF-e](https://moc.sped.fazenda.pr.gov.br/NFe_NFCe/RegrasDeValida%C3%A7%C3%A3o.html). Só são elegíveis 215, 610, 629, 732, 733 e 778 com protocolo de rejeição individual identificado pela chave, ambiente e código, sem número de autorização. Rejeição apenas do lote permanece em conferência.
- [Perguntas frequentes da NFS-e nacional](https://www.gov.br/nfse/pt-br/perguntas-frequentes/perguntas-frequentes-nfs-e-v1-4-20261118.pdf). Só são elegíveis respostas HTTP 400 ou 422 com erros estruturados exclusivamente E0037, E0039, E0312 ou E0540. Lista conservadora em `server/services/fiscalRecovery.js`. Outros retornos exigem análise e consulta.
- Validar em homologação a cadeia de confiança TLS do servidor para os autorizadores. NF-e exige verificação do certificado remoto e NFS-e interrompe a requisição após 30 segundos. Falhas de confiança exigem corrigir a configuração do servidor.

Conservar backups consistentes do banco e da chave `.calendar-encryption-key` da instalação (ou da variável `CALENDAR_TOKEN_ENCRYPTION_KEY`, se configurada), separadamente de código e logs. Perder a chave impede recuperar o certificado. O XML autorizado é o documento preservado; gerar PDF local não exige senha ou nova transmissão. Na reconciliação NF-e, sem XML protocolado recuperável, a interface mantém o download indisponível.

## Verificação

`node --test server/test/fiscal.test.js` verifica geração de XML pelas bibliotecas instaladas, validações fiscais básicas, isolamento, criptografia, permissões, concorrência, sequência, bloqueio de reenvio, recuperação por consulta e cancelamento. Os testes usam banco em memória e respostas controladas, sem transmitir documentos reais.

Validação em 02/12/2026: 109 testes de servidor e 126 de frontend passaram; lint de `Fiscal.jsx` e build passaram. Os 10 testes fiscais incluem os SDKs reais com assinatura sintética, transporte controlado e geração local de DANFE em PDF. Não equivalem a autorização real na SEFAZ/SEFIN.

A conferência no Chrome com banco isolado cobriu configuração persistida, criação/exclusão de rascunho de produto, bloqueio sem certificado, abertura do formulário de serviço e fechamento por Escape. Configuração e modal passaram por 24 verificações de reflow em Atos/PD nas larguras 360, 390, 430, 768, 1280 e 1920 px. Aparelho físico e autorização com certificado da empresa permanecem pendentes.

Integração sobre a versão atual da `main`, em 02/12/2026: 107 testes do servidor, 126 do frontend, lint dos arquivos novos/alterados de acesso, build e as 24 verificações de reflow passaram. Foram preservados os planos, a cobrança, o controle de módulos e a navegação já publicados. Publicar o módulo no site não habilita a emissão real.

XMLs de NF-e dos quatro CSOSNs disponíveis passaram na validação estrutural contra o XSD distribuído pelo pacote instalado. O adaptador corrige o agrupamento XML de CSOSN 103/300/400 em `ICMSSN102`, incorreto no builder 2.0.7. A classificação selecionada é preservada. Isso não valida regras tributárias da operação nem substitui a homologação do leiaute vigente.
