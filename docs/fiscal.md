# Emissão fiscal no Tudo no Verde

O módulo `/fiscal` usa `@brasil-fiscal/nfe` 2.0.9, `@brasil-fiscal/nfse` 1.4.0 e `@brasil-fiscal/core` 1.9.0 (MIT), com PDF local por `pdfkit` 0.17.2. Código e licenças em [NF-e](https://github.com/brasil-fiscal/nfe), [NFS-e](https://github.com/brasil-fiscal/nfse) e [core](https://github.com/brasil-fiscal/core).

## Disponibilidade por empresa

No [painel do proprietário](https://tudonoverde.com.br/platform?section=companies), use **Empresas → Notas fiscais** na empresa desejada, escolha o modo e clique em **Salvar acesso**. A produção exige a confirmação específica no botão **Notas fiscais** da empresa. Os outros modos também aparecem em **Editar dados** e **Plano e recursos**. O comando direto registra a escolha no perfil da empresa e na auditoria da plataforma. A decisão explícita do proprietário (`fiscalControl=owner`) vale nas instalações gerenciadas e externas vinculadas, independentemente das contas financeiras. Não habilita nenhum outro módulo. Novas empresas começam desativadas.

Antes de uma escolha explícita, mantém-se a regra anterior do plano e do perfil. Nas instalações externas sem escolha do proprietário, `FISCAL_MODULE_MODE` prevalece sobre o perfil se estiver definido. Instalações independentes sem vínculo com o painel continuam usando essa variável.

- `disabled` oculta o menu e bloqueia a API fiscal sem excluir registros.
- `history` permite ao administrador listar documentos e baixar XML e PDF disponíveis, sem alterações nem consulta ao autorizador.
- `enabled` corresponde a **Homologação** para as empresas controladas pelo proprietário. Não permite emissão real.
- `production` permite ao administrador selecionar **Produção** após uma autorização em homologação. Somente o proprietário pode conceder esse modo e apenas no comando dedicado. O ERP continua recebendo o acesso ao módulo como `enabled` e confere a autorização de produção separadamente no servidor.
- `auto` ou preferência ausente preserva acesso se já existir configuração fiscal da empresa. Sem configuração, oculta o módulo.

Recarregue a página para atualizar o menu. O servidor verifica o acesso nas novas requisições. Operações em andamento não são interrompidas.

## Instalação e configuração

A tela **Configuração fiscal** mostra dados salvos, numeração prevista e pendências por documento. O alerta do A1 aparece no módulo nas faixas de 30, 15, 7 e 1 dia e quando vencer. O histórico registra metadados das instalações futuras. O PFX anterior é substituído após a validação bem-sucedida do novo arquivo. O teste de NF-e consulta o status SEFAZ. O de NFS-e verifica a resposta HTTP do portal técnico da SEFIN. A autorização oficial em homologação é verificada em fluxo separado.

1. Instalar dependências com `npm ci --prefix server`, compilar o frontend e reiniciar o backend. As tabelas são criadas idempotentemente no banco da instalação, sem migrar dados comerciais existentes.
2. O servidor precisa de OpenSSL. Se não estiver no PATH, configurar `OPENSSL_PATH` com o caminho absoluto do executável. A senha do certificado passa ao subprocesso por variável de ambiente temporária, nunca por argumento de linha de comando.
3. Em **Configuração fiscal**, cadastrar emitente, endereço com código IBGE, inscrições, enquadramento, séries e próximas numerações. Conferir os números usados por outros emissores antes de iniciar. Cada rascunho preserva a configuração vigente na criação; se ela estiver errada, excluir o rascunho e criar outro.
4. Instalar o certificado A1 `.pfx`/`.p12` de até 48 KB e sua senha. O módulo confere validade e CNPJ do titular. Arquivo e senha são criptografados com AES-GCM no banco, usando a chave persistente da instalação já empregada nas credenciais do calendário. O módulo não exige conexão com Google Agenda.
5. Criar um rascunho de produto ou serviço, opcionalmente vinculado a um pedido real. Selecionar a tributação com o contador e confirmar explicitamente **Emitir teste sem valor fiscal**. Nenhuma emissão é automática ao salvar pedido, rascunho ou configuração.

**Produção começa desabilitada.** Em instalações vinculadas, a escolha do proprietário é lida no servidor, sem reiniciar o processo. A variável `FISCAL_PRODUCTION_ENABLED=1` fica restrita ao fluxo legado sem controle do proprietário, fora dos processos gerenciados. Ela não sobrepõe uma decisão explícita no painel.

### Etapa 14 — passagem para produção

1. No painel do proprietário, selecione **Homologação** em Empresas → Notas fiscais. O administrador do cliente salva a configuração em homologação, instala o A1 e confirma o envio de teste. A verificação de conexão não comprova autorização.
2. Confira o retorno oficial, XML, PDF, consulta e cancelamento, além do credenciamento, leiaute vigente, regime, tributação e numeração com a contabilidade. A verificação automática exige um documento de teste autorizado (inclusive se posteriormente cancelado), XML, chave e, para NF-e, protocolo da mesma empresa, CNPJ, município emissor e tipo. Essa evidência não certifica outras operações.
3. No comando **Notas fiscais** da empresa ativa, escolha **Produção**, confira a empresa e confirme. A permissão pode ser definida antes dos testes, mas o cliente só poderá selecionar produção após cumprir a verificação. Quando o CNPJ estiver informado no painel, deve corresponder ao emitente.
4. O administrador recarrega a página, acessa **Configuração fiscal**, seleciona **Produção**, confere série e próxima numeração e salva. Cria outro rascunho e confirma a emissão real após a revisão. Nenhuma nota de teste é convertida. A liberação do proprietário não transmite documentos.
5. Para revogar, use o mesmo comando. Ao retornar a homologação, a configuração de produção anterior fica bloqueada até salvar homologação. Produção revogada bloqueia novos envios, consultas externas e cancelamentos reais. Downloads permanecem disponíveis em histórico. Confira previamente operações pendentes. Uma requisição já transmitida não pode ser desfeita pela revogação.

## Escopo inicial e limites

- NF-e modelo 55: venda nacional a consumidor final não contribuinte, CRT 1, CSOSN 102/103/300/400 e CST PIS/COFINS 04/06/07/08/09. Sem frete, desconto, IPI ou tributos destacados. Não atribui NCM/CFOP/CSOSN/CST automaticamente nem calcula enquadramento. Operações fora desse escopo precisam de ampliação e validação fiscal antes do uso.
- NFS-e: emissão no padrão nacional, ME/EPP optante pelo Simples, serviço tributável sem retenção de ISS. Não implementa provedores municipais próprios. A adesão e disponibilidade do emissor nacional para o município devem ser verificadas. Não implementar retenções, regimes ou campos adicionais atribuindo valores fictícios para contornar rejeições.
- Interface: configuração, certificado, rascunhos, transmissão confirmada, consulta manual, cancelamento e download do XML autorizado/DANFE/DANFSe. Histórico exibe as últimas 200 notas de cada tipo. Rascunhos podem ser excluídos; documentos enviados preservam histórico. Não cria nem dá baixa em lançamentos financeiros.
- O rascunho exige configuração da empresa. A transmissão também exige certificado válido. Suporte atual restrito a CNPJ numérico.

## Persistência e recuperação

Pedidos vinculados exigem destinatário compatível (documento cadastrado ou nome), valor integral e, para NF-e, quantidade compatível com a grade disponível. Uma assinatura dos dados comerciais detecta alterações nas linhas, preços e cliente. Antes de transmitir, refaça rascunhos vinculados anteriores à etapa 03A ou com pedido modificado. A importação sugere a descrição comercial. O administrador deve revisá-la e completar o código e a classificação fiscal.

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

### Etapa 03C — verificação local em 13/12/2026

Novas DPS usam o leiaute 1.02. Em produção, a biblioteca usa a rota v2 para documentos novos e mantém a rota anterior para DPS armazenadas com versão 1.00 ou 1.01. Em produção restrita, os eventos usam 1.02. A competência padrão segue a data da emissão em UTC−03. Confirmar se a competência e o fuso atendem à operação. O SDK atualizado já agrupa os quatro CSOSNs suportados.

Para reproduzir a validação, usar Node com as dependências travadas do servidor, OpenSSL no PATH ou em `OPENSSL_PATH`, Python com `lxml` e `cryptography`. Obter os ZIPs oficiais sem alterar seu conteúdo.

- [NF-e PL 010h v1.03](https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=YhWikFoTxUo=) para NF-e 4.00.
- [NFS-e 1.02 de 08/12/2026](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/esquemas-xsd-v1.02-20261208.zip). O [pacote de produção restrita](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/producao-restrita/esquemas-xsd-producao-restrita-20261208.zip) apresentou o mesmo SHA-256.

```sh
python server/test/validateFiscal.py NFE_010h.zip NFSE_102.zip
```

O verificador confere os hashes antes de extrair os XSD. Gera certificados sintéticos em memória e valida carga, senha incorreta, vencimento e arquivo inválido. Verifica XSD, digest e assinatura RSA de 14 amostras locais, incluindo NF-e, DPS e pedido de cancelamento de NFS-e. Nenhuma requisição é enviada. As duas amostras de IBS/CBS exercitam o gerador com dados exclusivos de teste. O ERP ainda não calcula nem define CST, classificação, alíquotas ou incidência de IBS/CBS por operação.

Antes da liberação, confirmar o certificado A1 da instalação, a cadeia TLS e o credenciamento da UF e município. Em homologação, validar autorização, consulta da mesma chave/DPS, XML protocolado, PDF e cancelamento. Registrar resultados sem anexar dados sensíveis. Conferir regras tributárias com o responsável contábil e as [versões oficiais da NFS-e](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/). Não habilitar produção com base apenas nos testes locais.

## Operação das etapas 05 a 13

- **Perfis tributários** ficam em Configuração fiscal. A seleção no rascunho copia os campos tributários e a unidade, sem modificar preço, quantidade ou descrição. Uma edição posterior do perfil mantém os valores copiados. Os códigos continuam sujeitos à validação do responsável contábil.
- **Pedidos** oferece o atalho fiscal para administradores com permissão e módulo ativo. O vínculo filtra o histórico. Escolha NF-e ou NFS-e antes de abrir o rascunho. A importação preenche os dados comerciais disponíveis e precisa de revisão. O CEP e o endereço fiscal devem ser conferidos manualmente. Vendas com desconto ainda não são aceitas para NF-e vinculada.
- **Revisão** exige a mesma versão do rascunho para alterar, excluir ou emitir pela API. Ao publicar a atualização, recarregar sessões antigas. Alterações do pedido ou da configuração podem exigir recriação do rascunho. A correção preserva a ligação com a tentativa original.
- **Histórico e painel** usam a data de criação em UTC−03. Os indicadores cobrem todas as páginas filtradas e separam homologação e produção. O valor autorizado exclui canceladas. A linha do tempo registra as novas transições de estado e consultas. Registros antigos podem ser parciais. No modo histórico ficam disponíveis detalhes e downloads individuais, sem ações de emissão.
- **Contabilidade** gera localmente um ZIP por tipo e ambiente, com índice CSV, XMLs autorizados inclusive os cancelados e anexos de cancelamento identificados. Para NF-e o anexo pode ser a resposta SOAP do evento 135, separada da autorização. Ausência de comprovante é sinalizada no índice. A data de referência padrão é dhEmi para NF-e e dCompet para NFS-e no XML. Há opção explícita por criação. Máximo de 500 documentos e 20 MB de XML por lote. O arquivo contém dados pessoais. Não há envio a terceiros.
- **Lembretes** são individuais por empresa e CNPJ e vêm desativados. Atualizam pendências do ambiente atual, situação do A1 e rascunhos de sete dias ou mais a cada cinco minutos com o módulo visível. Não consultam autorizadores. A seleção do aviso abre o histórico da situação.
- **Homologação** lista até 50 testes autorizados com XML no mesmo CNPJ e município emissor. As informações de operação, consulta e cancelamento ajudam na revisão, sem habilitar produção. Antes de expandir, documentar UF, município, regime, códigos e cenário aprovados pela contabilidade, conferir autorização, consulta, totais, XML, PDF, evento de cancelamento e retorno em homologação oficial. Em caso de resultado incerto, consultar o mesmo documento. Não registrar dados sensíveis nas evidências.
- **Implantação** cria tabelas de perfis e preferências, índices de histórico e eventos e gatilho de transições na inicialização do serviço fiscal. Não modifica a estrutura de pedidos. Em caso de regressão, desativar ações pela opção de histórico, preservar bancos e reconciliar envios em andamento antes de reverter código. Não restaurar sequências antigas por cima de documentos posteriores.
