# Tudo no Verde — continuidade da gestão fiscal

## Retomada

Em 14/12/2026, etapas 01 a 12 e 14 implementadas e parte local da 13 validada. Continuar pela homologação externa da 03C/13 com credenciamento e A1 da empresa. Não ativar emissão ou autorizar notas automaticamente. A referência de código é origin/main. O checkout `D:\oryon` em codex/correcoes-financeiro tem alterações comerciais divergentes. Consultar [escopo técnico](fiscal.md).

## 02 — módulo opcional por empresa

- Painel do proprietário controla empresas gerenciadas. Menu e rota atualizam ao recarregar. API verifica cada solicitação. Bibliotecas fiscais carregam sob demanda.
- Testes locais de plataforma com duas empresas e sessão ativa, fiscal, pedidos e financeiro. Lint e build do cliente. Pendentes validação visual e implantação. Nenhuma ativação real.

## 03 — correções antes de ampliar a produção

03A concluída localmente com regressões permanentes em `server/test/fiscal.test.js`. Passaram 20 testes fiscais, 12 complementares do servidor, 128 do cliente, lint da tela e build. Testes em memória e transportes simulados. Sem implantação, conferência visual ou autorização oficial. Rascunhos vinculados antigos precisam de recriação. Ver migração do índice e recuperação em `docs/fiscal.md`.

| ID | Cenário | Resultado esperado |
|---|---|---|
| F01 | Consulta antiga termina após cancelamento | Cancelamento confirmado permanece |
| F02 | Pedido cancelado ou alterado após rascunho | Revalidar antes do envio e exigir revisão de divergências |
| F03 | Falha após reserva de número | Recuperar sem duplicar envio nem perder histórico da numeração |
| F04 | Cancelamento NF-e com retorno 135 | Preservar XML e protocolo do evento separadamente. O SDK instalado não devolve xmlEvento nesse método |
| F05 | Número da DPS diferente do número da NFS-e | Guardar ambos e mostrar o número oficial da nota |

03B implementada. Correção explícita em rascunho para códigos reconhecidos, preservação do original, consulta por chave/DPS e bloqueio de resultados incertos. Testes locais aprovados (26 fiscais, 12 complementares, 128 do cliente, lint da tela e build). Sem implantação nem autorização oficial. Validar em homologação certificados, cadeia TLS, mensagens dos provedores e interface. Ver controles de migração em `docs/fiscal.md`.

## Evidências e limites

03C em 13/12/2026. Bibliotecas atualizadas, novas DPS 1.02, competência local e correção da assinatura de textos com aspas. Aprovados 27 testes fiscais, 12 complementares e 14 XMLs assinados comparados com os XSD oficiais. OpenSSL temporário e PFX sintético. Reprodução em `docs/fiscal.md`. IBS/CBS apenas em amostras estruturais, sem perfis fiscais reais. Pendentes credenciamento, certificado real, TLS e autorização no ambiente oficial, implantação, carga, restauração e aparelho físico.

## 04 — configuração e certificado

Implementados indicadores de prontidão por documento, série e numeração previstas, alertas dentro do módulo, histórico de instalações e teste de conexão sem emissão. Testes locais com transportes controlados. Credenciamento e autorização com certificado da empresa seguem na homologação externa.

## Sequência do plano

05 perfis tributários → 06 pedidos → 07 rascunhos editáveis e revisão → 08 histórico paginado → 09 eventos e rejeições → 10 painel → 11 contabilidade → 12 automações opcionais → 13 expansão por operação homologada.

## 05 — Perfis tributários

Configuração por empresa, CNPJ e documento. Administrador pode criar, revisar, arquivar e copiar campos para um produto ou serviço. Nenhum enquadramento automático. 29 testes fiscais, lint e build aprovados.

## 06 — Pedidos vinculados

Atalho condicionado a modo ativo, administrador e acesso financeiro. Busca por código ou cliente, importação explícita da grade, valores e identificação. Revisar endereço e códigos. Desconto em NF-e e alterações desde a importação são bloqueados. 30 testes fiscais e lint.

## 07 — Edição e revisão

Revisão com dados do emitente, destinatário, itens, pagamento e totais. Apenas rascunhos podem ser editados e a versão revisada é obrigatória na API para emitir ou excluir. Atualizar clientes antigos. 31 testes fiscais e lint aprovados.

## 08 — Histórico paginado

25 documentos por página com busca e filtros de situação, ambiente, pedido e datas de criação em Fortaleza. Teste com 201 registros, 32 testes fiscais e lint aprovados.

## 09 — Eventos e rejeições

Linha do tempo, protocolos, mensagens de retorno e vínculo com a correção. Histórico antigo parcial. O modo histórico pode ler detalhes, sem acesso à correção. 33 testes fiscais e lint aprovados.

## 10 — Painel por ambiente

Indicadores de todas as páginas, com filtros rápidos e valores autorizados calculados em centavos por documento e ambiente. 34 testes fiscais e lint aprovados.

## 11 — Pacote contábil

Download ZIP por ambiente e tipo, com índice CSV, XMLs e cancelamentos disponíveis. Por padrão usa dhEmi da NF-e ou dCompet da NFS-e. A opção por criação é separada. Até 500 documentos e 20 MB. 35 testes fiscais e lint aprovados.

## 12 — Lembretes opcionais

Preferência desligada por padrão, separada por administrador, empresa e CNPJ. Consulta somente o banco local a cada cinco minutos com tela visível. Nenhuma emissão ou comunicação externa automática. 36 testes fiscais e lint aprovados.

## 13 — Evidências de homologação e validação local

Conferência de até 50 documentos autorizados de teste por emitente e município. Aprovados 138 testes do servidor (38 fiscais), 145 do cliente, lint direcionado, build e 14 XMLs com XSD e assinatura. Edge com SQLite temporário verificou os dois temas em 360, 390, 430, 768, 1280 e 1920 px, teclado, edição, perfil, importação, lembretes, ZIP, histórico e módulo desligado. Nenhum envio real. Falta homologar operações com A1 e credenciamento, conferir em aparelho físico e validar com a contabilidade antes de expandir regimes ou liberar produção.

## Publicação de 14/12/2026

Código em main `ddb52e8` e adaptação local `e66e8aa`. [Implantação concluída](https://github.com/celsosantosft/oryon/actions/runs/49218100646), com backup criptografado. As duas instalações responderam HTTP 200 no login e 401 na API fiscal sem autenticação. Os novos recursos estão no pacote publicado e o modo permaneceu desativado em ambas. A cópia de trabalho legada passou em 38 testes fiscais, 128 do cliente e build. Os 34 diagnósticos de lint anteriores em Orders.jsx permaneceram iguais. Na retomada, usar origin/main e conferir a seção de homologação em docs/fiscal.md.

## Controle do proprietário — 14/12/2026

Acesso direto em Empresas → Notas fiscais e também em Plano e recursos. A nova escolha explícita vale por empresa vinculada, inclusive externa, sem liberar contas financeiras nem alterar o ambiente de emissão. O administrador da empresa recarrega a página para atualizar o menu. Decisões anteriores preservadas até o proprietário agir. Testado em ambiente isolado com duas empresas, painel desktop e celular, recarga, menu administrativo nos três modos e reimportação.

## 14 — produção por empresa

Acesso com quatro modos no painel do proprietário. A empresa pode selecionar produção por tipo com evidência de autorização em homologação para o mesmo CNPJ e município emissor. A permissão é relida antes do envio. Revogação preserva documentos, numeração e histórico. A troca não emite nem converte notas. Testes com transporte simulado, duas empresas, sessão ativa, revogação durante preparação, permissão concorrente e painel no navegador a 390 e 1440 px. Sem liberação de empresas ou transmissão real. Seguir a sequência em [fiscal.md](fiscal.md) para homologação externa.

Publicação em 14/12/2026. Código em main `f420c81`, adaptação local `29f4c37`. [Publicação e retenção de backups confirmadas](https://github.com/celsosantosft/oryon/actions/runs/49308994031). 142 testes do servidor, 146 do cliente, 14 XMLs assinados, lint direcionado e build aprovados. A cópia legada passou em 46 testes direcionados, lint e build. O painel e os dois ERPs serviram os novos arquivos com HTTP 200 e as APIs protegidas exigiram autenticação. Erros HTTP 404 e 502 temporários durante a atualização da segunda instalação, normalizados na verificação final. O acesso público ao módulo permaneceu enabled nas duas empresas. Esse dado não indica autorização de produção. Nenhuma mudança de permissão em empresas reais nesta entrega.

## Primeiro acesso ao módulo fiscal · 14/12/2026

Em `Fiscal.jsx` e `Fiscal.css`, a empresa sem cadastro fiscal vê apenas a ação Configurar empresa. O histórico é consultado após o cadastro ou no modo somente histórico. Ao salvar pela primeira vez, o foco segue para o certificado A1. Sem mudanças no servidor, nas permissões ou no painel do proprietário.

Verificação isolada em seis larguras de 360 a 1920 px, duas marcas, modos claro e escuro, teclado, falha e nova tentativa, pedido vinculado, primeiro cadastro, consulta e módulo desativado. Lint, build e testes do cliente aprovados (146 em main e 128 na versão local). Sem emissão ou instalação de certificado real.

Primeiro cadastro fiscal. O formulário inicial salva em homologação com séries e próximos números em 1. Ambiente e numeração aparecem após salvar os dados. O fluxo de emissão real mantém as condições de liberação existentes. Build, lint e navegador aprovados. A verificação incluiu teclado, modos claro e escuro, seis larguras e a confirmação dos valores persistidos no primeiro cadastro.

## Homologação externa 03C/13 — preparação do piloto

- Base verificada em main `dc65edf`. Os 42 testes de `server/test/fiscal.test.js` passaram com transporte controlado, incluindo assinatura, consulta após falha, cancelamento, isolamento entre empresas e bloqueio de produção.
- Os endereços de teste foram conferidos no [Portal da NF-e/SVRS](https://dfe-portal.svrs.rs.gov.br/Nfe/Servicos) e no [Portal Nacional da NFS-e](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/apis-prod-restrita-e-producao). A sondagem a partir da estação de trabalho, sem A1, foi inconclusiva. Na NF-e, Node não validou a cadeia local e curl retornou 403. Na NFS-e, Node retornou 403 e curl encerrou a conexão sem resposta. Repetir pelo ERP da empresa com o A1 instalado e verificar a cadeia do servidor caso a conexão falhe.
- Para retomar, o proprietário escolhe uma empresa e o primeiro tipo, NF-e de produto ou NFS-e de serviço, e confere o acesso em Homologação. O administrador da empresa salva os dados fiscais e instala o A1 na própria tela. Confirmar credenciamento na UF para NF-e ou disponibilidade no padrão nacional para o município e emitente de NFS-e. Usar operação e tributação revisadas com a contabilidade.
- No piloto, rodar o teste de conexão, confirmar uma transmissão em homologação, consultar o mesmo documento, conferir XML e PDF e testar o cancelamento em homologação. Se o envio ficar incerto, consultar o mesmo documento antes de tentar outra emissão. Registrar só o tipo, UF/município, etapa, situação e códigos de retorno. Guardar XML e PDF no ambiente autorizado da empresa.
- Pendente escolher o piloto, instalar/confirmar o A1 e obter o retorno oficial. Nenhuma transmissão realizada nesta preparação.
