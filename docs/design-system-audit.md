# Auditoria e progresso do Design System

## Lista de peças em Todos — 09/12/2026

- A ordenação por tamanho passa a abranger os cartões da Lista, além dos filtros e da grade. PP, P, M, G, GG, XG e XXG precedem as demais extensões e os tamanhos infantis. Dentro de um mesmo tamanho, preservam-se a ordem de entrada e o identificador original da peça. Não há regravação de dados ou alteração de exportações.
- Teste de regressão cobre cartões originalmente misturados, normalização, XXG, peças sem tamanho, estabilidade dentro do tamanho e preservação da lista original.

## Publicação do painel — 09/12/2026

- Integrado sobre `f945894`, preservando o modal de pedidos com abas e a remoção do crédito visível no shell. Verificação integrada: 145 testes de frontend, 10 de backend pertinentes e build aprovados.
- Ponto anterior preservado em `backup/dashboard-before-2026-12-09`. A publicação usa o workflow existente, com backups pré-deploy verificados e criptografados. Como esta alteração não migra o banco, uma reversão deve restaurar o código por revert do merge, sem restaurar o banco antigo nem apagar movimentações posteriores.

## Acabamento do modal de pedido — 09/12/2026

- Escopo em `OrderDetailsModal.css`: o diálogo e o backdrop não recebem contorno nativo; controles usam anel suave de foco apenas em `:focus-visible`, conforme a cor da empresa. Destaque de toque transparente, fonte `--oryon-font` em todo o modal e código com dígitos tabulares. O X usa SVG de 20 px, traço 2 e fica alinhado com Portal/Link também no celular.
- Botões ganharam estados coerentes de hover, active e disabled, respeitando movimento reduzido. A barra interna usa 4 px em navegadores WebKit/Chromium e a alternativa fina nativa no Firefox. O estado vazio da lista mantém somente o ícone do componente compartilhado.
- `orderDetails.js` define a ordem específica do modal: PP a XG, extensões XGG/EXG/G1/G2/G3, infantil de 2 a 16 anos e tamanhos restantes em ordem natural. Filtros e grade usam a mesma normalização. A grade mantém grupos Adulto, Infantil e Outros, preservando quantidades e sem alterar os helpers de corte ou impressão. Handlers, permissões e rotas permanecem iguais.
- Validação: build e 140 testes aprovados; testes cobrem a ordem completa, normalização, duplicatas e filtro de tamanho. No navegador, Atos/PD em 375, 390, 1366 e 1920 px: sem transbordamento, sem outline no clique, X alinhado, um SVG no vazio e tipografia uniforme. Confirmados o anel por teclado e a barra de 4 px. Revisão com dados locais somente leitura; nenhum handler de gravação foi executado.

## Detalhes do pedido — 08/12/2026

- `OrderDetailsModal.jsx` e seu CSS separam a apresentação de Pedidos. O `Modal` compartilhado ganhou slots opcionais de ações de cabeçalho e rodapé e classe de escopo; seus demais consumidores conservam a estrutura anterior. O modal de pedido sempre gerencia foco, Escape e retorno ao acionador.
- Produtos, Lista e Histórico são abas reais, com contadores, painel identificado e navegação por setas/Home/End. Cabeçalho, abas e ações inferiores permanecem fixos; apenas o conteúdo central rola. Abertura de outro pedido reinicia a aba e os filtros, enquanto uma atualização do mesmo pedido preserva a navegação.
- Produtos mantêm valores, grade ordenada infantil/adulto, acabamentos, observações e URL original da arte. A descrição elimina repetições de produto/tecido; uma falha da imagem é explícita, sem conteúdo substituto. A Lista filtra por nome/número e tamanhos existentes, mantém a posição original da peça e omite números ausentes, preservando o número zero. Histórico é uma timeline com eventos recentes primeiro.
- Os handlers de portal, cópia de link, ZIP, desbloqueio, retorno para orçamento e reset continuam em `Orders.jsx`, com endpoints, papéis e confirmações preservados. Não há alteração de servidor ou banco.
- Verificação: 139 testes de frontend, build e lint do modal, componente compartilhado, helpers e testes direcionados aprovados. Em `Orders.jsx`, a comparação com a base encontrou as mesmas 33 falhas e um aviso de lint preexistentes, sem novas ocorrências.
- Navegador: pedidos reais de uma cópia SQLite aberta somente leitura, incluindo 250 peças, múltiplos produtos e lista vazia. Foram conferidos os dois temas e as três abas em 375, 390, 1366 e 1920 px: 24 combinações sem transbordamento horizontal, com rodapé visível. Validados rolagem central sem deslocar cabeçalho/rodapé, busca sem resultados, filtro por tamanho, teclado, contenção e retorno de foco, estado vazio e visibilidade das ações por perfil. Duas ações de rodapé cabem lado a lado em 375 px.
- Limites: handlers foram apenas identificados na revisão isolada, sem executar gravações, reset ou liberação de edição. Imagens históricas indisponíveis no ambiente de revisão exibem o estado de falha. Abertura real de portal, download ZIP, confirmações na página completa e validação em aparelho físico permanecem fora desta revisão.

## Painel — Fase 5 (08/12/2026)

- Corrigidos na auditoria: etapas existentes fora das sete padronizadas agora aparecem separadamente, sem reclassificar pedidos; o filtro identifica essas etapas. Consultas do painel têm limite de espera de 15 s.
- Validação com cópia local de `atos.db` de 02/12, em ambiente descartável restrito a loopback, com conta de teste somente na cópia. Caixa, contagem de pedidos e totais de peças/etapas conciliados independentemente; hash do banco original preservado. Nenhuma integração externa foi acionada.
- Navegador: 360, 390, 768, 1024, 1366 e 1920 px, com tokens Atos e PD, sem overflow horizontal indevido; gráfico/tabela também conferidos nas seis larguras. Capturas antes/depois locais, sem armazenar dados de clientes no Git. Sem erros/avisos de console na validação final.
- Fluxos: menu móvel/Escape/retorno do foco, recolhimento/tooltips, filtro por etapa/categoria e limpeza, abertura de detalhes, persistência/remoção da referência de capacidade, período financeiro e privacidade. Gráfico/tabela e textos monetários ausentes do DOM ao ocultar valores.
- Acessibilidade: rótulos, teclado, foco, alternativa tabular e regras de movimento reduzido conferidos; 33 textos medidos, contraste mínimo 6,47:1. Não houve teste com leitor de tela ou aparelho físico.
- Checks: 140 testes de frontend e 10 testes pertinentes de backend aprovados; build, sintaxe e lint de `Dashboard`, `DashboardFinance` e `utils/dashboard` aprovados. Lint global (incluindo Pedidos): mesmos 122 erros e 8 avisos da base `b035f8b`, sem acréscimos. Não há script de typecheck no projeto.
- Arquivos de interface nas cinco fases: `Dashboard.jsx`, `Dashboard.css`, `DashboardFinance.jsx`, `Orders.jsx`, `app-shell.css`, `utils/dashboard.js` e seu teste. API: `routes/orders.js`, `platform/moduleAccess.js`, `utils/dashboardFinance.js`, `utils/dashboardProduction.js` e respectivos testes; registros neste arquivo e na nota de Pedidos.
- Limites mantidos: capacidade pessoal no navegador; capacidade compartilhada e produção diária por peça dependem de persistência/apontamentos próprios. Sem migrações, dependências novas ou deploy. Resultados locais não comprovam os números atuais de produção.

## Painel — Fase 4 (08/12/2026)

- `DashboardFinance` carrega sob demanda apenas com acesso a `/finance/dashboard`; endpoint autenticado exige administrador e módulo `finance_dashboard`, com resposta sem cache. Duas consultas somente leitura reutilizam total efetivo de pedidos e exclusão de recebíveis cancelados/arquivados.
- Intervalo explícito de até 366 dias; comparação anterior de igual duração. Vendas por cadastro em Fortaleza, caixa por pagamento e pendências por vencimento são identificados separadamente. Ticket sem pedidos e comparativo sem base positiva ficam indisponíveis; custo/margem bruta exigem custo positivo em todos os pedidos.
- Privacidade também oculta comparativos, custos e margem, e remove gráfico/tabela monetários do DOM. Gráfico sem animação, expandido sob demanda, com alternativa tabular e filtros nativos. Sem migrações/dependências novas.
- Verificação: quatro testes adicionais com SQLite em memória cobrem períodos, isolamento por módulo, consultas, cancelamentos, data de pagamento, centavos e custos incompletos; lint dos componentes, sintaxe, CSS e build. Validação visual autenticada permanece para a fase 5.

## Painel — Fase 3 (08/12/2026)

- Resumo produtivo reutiliza as grades efetivas, agrega pedidos/peças por etapa sem duplicar linhas e preserva grades ausentes. Fila por prazo, maior fila como possível gargalo, peças prontas/carga ativa, atrasos reais e risco estimado permanecem diferenciados.
- Capacidade de referência é pessoal, salva por origem/usuário neste navegador, sem valor padrão. Estimativa em dias corridos, iniciando hoje, exclui peças prontas e exige grades pendentes completas. Configuração compartilhada e produção diária por peça dependem de persistência/apontamentos ainda não autorizados.
- Atualização a cada minuto apenas com página visível, ao voltar e manualmente, sem requisições sobrepostas; preserva a última consulta com erro explícito. Entregas mostram quantidade/etapa/hoje/amanhã e abrem detalhes somente com acesso a Pedidos.
- Verificação: 12 testes de distribuição, planejamento, agregação e acesso; lint, comparação dos apontamentos legados de Pedidos, sintaxe do servidor, CSS e build. Sem migrações/dependências. Conferência visual autenticada permanece pendente; fases 4–5 aguardam autorização.

## Painel — Fase 2 (08/12/2026)

- `Dashboard`, `Orders`, utilitário/testes de dashboard e resumo em `routes/orders.js`: total de peças, categorias por quantidade, participação e barras exatas sobre o total; acesso aos pedidos ativos por IDs deduplicados, respeitando acesso ao módulo. O resumo mantém as grades e regras existentes, sem novas consultas.
- O cabeçalho distingue operação atual de um filtro de período inexistente. Cálculos financeiros e ocultação de valores permanecem preservados.
- Verificação: sete testes de distribuição/acesso, lint do dashboard/utilitário, sintaxe do servidor, CSS e build. `Orders.jsx` conserva 33 erros e um aviso de lint anteriores, sem aumento. Validação autenticada e capturas permanecem pendentes; fases 3–5 aguardam autorização.

## Painel — Fase 1 (08/12/2026)

- Refinamento pontual em `Dashboard.jsx`, `Dashboard.css` e `app-shell.css`: contexto dos KPIs, etapas em azul, estado sem atrasos em verde, skeletons, reflow e navegação. Dados, privacidade financeira, permissões e integrações preservados.
- Verificação: cinco testes de dashboard/acesso, ESLint do componente, compilação Vite, parsing CSS e contraste dos tokens padrão. Sem migrações ou dependências novas.
- Pendente: capturas antes/depois, console e conferência visual autenticada nas seis larguras solicitadas; a sessão de produção estava em uso e não havia sessão local. Não representa certificação WCAG. Fases 2–5 aguardam autorização.

Revisão de 25/11/2026 a partir de `9006969`. Capturas do app rodando em navegador, com banco local isolado. O conjunto inicial contém 42 capturas de 21 rotas em 1280 e 390 px. As telas vazias retratam a disponibilidade de dados no ambiente de teste.

## Rotas e achados

| Superfície | Evidência observada | Próxima migração |
| --- | --- | --- |
| Painel e visão (`/`, `/visao`) | Cards, fluxo de produção e entregas têm densidades e títulos diferentes. | Alinhar títulos, métricas, seções, ícones e tamanhos de toque. |
| Pedidos, orçamentos e entregas | Pedidos já usa cartões móveis com ações visíveis. Orçamentos tem abas roláveis. A lista de entregas corta colunas em 390 px. | Preservar a experiência aprovada e alinhar ações, pesquisa, abas, estados e paginação. Converter entregas em cartões ou definir uma tabela com rolagem localizada. |
| Clientes, catálogo e equipe | Tabelas de desktop ocupam mais que a largura de um celular. Busca, criação e estados vazios têm estilos próprios. | Migrar campos, ações e tabelas com suas permissões atuais. |
| Criação, produção e corte | O título de Criação quebra em várias linhas perto da ação principal. Kanbans e a fila de Corte apresentam navegações e cartões próprios. | Padronizar cabeçalhos, situação e feedback sem mudar os movimentos do Kanban ou os controles de corte. |
| Financeiro | Caixa e Marketing usavam cabeçalhos altos e filtros duplicados. Plano de contas, Objetivos, Transações e Saídas tinham hierarquias distintas. | Primeira adoção feita nos seis caminhos. Migrar estados e detalhes internos restantes, incluindo gráficos, formulários secundários e diálogos existentes. |
| Relatórios legados | `/reports` usa blocos de métricas próprios e contém texto de funcionalidade futura. | Rever apresentação e disponibilidade com o time. |
| WhatsApp | A base local mostrou o módulo sem conexão, com logo desproporcional nesse estado. A jornada com integração ativa não foi verificada. | Conferir estados de conexão e carregamento com dados autorizados antes de alterar o módulo. |
| Portal e login | Os dois usam um shell separado. Foram conferidas as telas de entrada. | Conferir acesso, erro e fluxos internos do portal executados por perfil antes de migrar. |

## Inventário de duplicações

| Família | Exemplos no código e na auditoria | Padronização |
| --- | --- | --- |
| Títulos, botões, ícones e ações | Títulos em H1 e H2, cabeçalhos com gradiente ou ícones, botões indigo, azul, verde de exportação e roxo de objetivos. Ícones SVG aparecem em módulos e no catálogo existente. | `PageHeader`, `Button`, `IconButton` e ícones do catálogo compartilhado. |
| Cards, bordas, sombras e estados | Caixa, Marketing, Objetivos, Produção e relatórios tinham cartões diferentes para métricas. Situações aparecem em badges ou texto com maiúsculas. | `Card`, `MetricCard` e `StatusBadge` com tokens semânticos. |
| Campos, filtros, pesquisa e abas | Caixa e Marketing repetiam o mesmo filtro de período e inputs de data dentro de botões. Saídas tinha botão de aplicar fora do padrão. | `FilterBar`, `Tabs`, `SearchInput`, `Input`, `Select` e `DatePicker`. O período comum agora usa campos nativos rotulados. |
| Tabelas, paginação e vazio | Listas próprias e diferentes soluções de reflow. Estados vazios variavam entre linhas de tabela e cartões. | `DataTable`, `Pagination` e `EmptyState`. Contas a Pagar e a Receber já usa tabela e apresentação móvel compartilhando os mesmos dados. |
| Modais, menus e animações | Há base Modal reaproveitada, variações de diálogo e múltiplas chamadas a SweetAlert. O menu lateral fechado podia receber foco fora da visão principal. | Modal e Drawer na mesma base, fechamento por Escape, retorno de foco e menu inerte quando fechado. Usar `ConfirmDialog` nos próximos fluxos que forem migrados. |
| Carregamento, mensagens e feedback | Texto simples de carregamento, alertas e pop-ups independentes. | `Skeleton`, `Toast` e estilo de erro semântico. O shell já usa o Toast compartilhado. |

## Retomada

1. A base, o catálogo e a primeira aplicação Financeiro estão no diff local. Nenhum arquivo de servidor ou banco foi alterado por esta rodada.
2. A validação em browser fez 84 verificações de largura, cobrindo o catálogo e os seis caminhos financeiros em Atos e PD a 360, 390, 430, 768, 1280 e 1920 px. Foram testados teclado, foco, sobreposições, dropdown, toast, paginação, filtro de período e registro de uma transação na base local PD.
3. A migração seguinte é Pedidos, Orçamentos e Entregas. Depois, Clientes, Catálogo e Equipe. Repita a auditoria das interações que forem migradas e confira um aparelho físico.
4. Passaram 121 testes de frontend, 95 de servidor e a compilação do frontend. A comparação do lint nos arquivos tocados com a base não apontou erros novos. O lint global tem falhas preexistentes, e o repositório não define typecheck para o frontend JavaScript.
5. A captura inicial é um recorte de navegação. Ainda é necessário validar dados representativos, permissões, o portal autenticado, integrações ativas e um aparelho físico.

## Padronização global — 02/12/2026

Cabeçalhos, containers, SVGs, tipografia e KPIs foram migrados para a base compartilhada, com Produção como referência. Painel, Criação, Produção, Corte, Comercial, Entregas, Equipe, WhatsApp, Financeiro e shells públicos foram conferidos. Detalhes, validação e lista exata de arquivos em [Padronização visual global](ui-standardization.md).
