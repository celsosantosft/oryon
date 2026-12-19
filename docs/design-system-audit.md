# Auditoria e progresso do Design System

## Entregas da Semana no desktop

- O desktop agrupa cliente, produto e código, coloca prazo ao lado da produção e diferencia as ações de detalhes e entrega. Busca, período e Google Agenda continuam visíveis. O painel Filtros reúne etapa e situação do prazo.
- Validação local com respostas simuladas de 1000 a 1920 px, incluindo busca, filtros, histórico, agenda, sucesso e erro da confirmação de entrega. Contraste mínimo medido de 6,47:1 no tema claro e 5,71:1 no escuro. Capturas móveis idênticas em 390 e 430 px.

## Plano atual na sidebar

- O card voltou ao desenho anterior, com Plano atual, bolinha de situação à direita e barra de prazo. A revisão local conferiu o indicador e o link para Meu plano, além do fechamento do drawer ao navegar.
- O menu em telas de toque abre como painel com nomes visíveis, mesmo com a preferência de recolhimento salva. O Chrome validou o drawer com toque em 360, 390, 430, 1024 e 1180 px, incluindo rolagem e navegação. Os controles preservam alvos de 44 px no painel móvel.
- O rodapé completo voltou à versão anterior, incluindo os rótulos de tema e saída, o espaçamento do perfil e a rolagem da navegação. O drawer ainda abre expandido em telas de toque.
- O teste no Chrome conferiu os limites de prazo, a barra de 4 px, a navegação recolhida, o tema e o logout.
- Fluxo verificado no Chrome de 360 a 1920 px com respostas locais. A solicitação foi conferida até o formulário de suporte, sem enviar um chamado.

## Notificações e suporte — 16/12/2026

- Dashboard e Suporte usam NotificationBell e MobileHeaderAction. O menu do ERP abre Suporte e o painel do proprietário usa SupportDesk para atender chamados e publicar comunicados.
- Fluxo verificado no Chrome com banco temporário, do envio à resposta e leitura, em 390 px. Revisão de largura de 360 a 1920 px. Sem teste em aparelho físico ou envio para empresas reais.

## Limpar junto à busca de pedidos — 15/12/2026

- `Orders.jsx` posiciona o mesmo botão Limpar imediatamente após a busca, antes do status e das datas. `OrdersPreview.css` mantém o controle na mesma linha no celular, com alvo de 44 px. Condição de exibição e handler de limpeza preservados.
- Build aprovado. Revisão isolada do trecho real em 360, 390, 430, 768, 1280 e 1920 px: botão a 8–10 px da busca, sem overflow; limpeza de busca, status e datas conferida. Sem gravação operacional ou mudança de lógica.

## Feedback de ações e contexto de pedidos — 12/12/2026

- `Button` compartilha indicador de progresso, `busyLabel`, bloqueio nativo, resposta de toque e movimento reduzido. `ConfirmDialog` bloqueia fechar/cancelar enquanto ocupado; `Modal` recebe `closeDisabled` para envio em andamento. Sem dependências novas.
- Em Pedidos, o envio usa o botão compartilhado e impede fechamento enquanto salva, preservando a trava e as validações existentes. Detalhes protege Portal/Link/ZIP/liberação/reset/reversão contra cliques repetidos e mostra a ação em andamento. Confirmações, erros, permissões e endpoints preservados.
- Reabrir o mesmo pedido mantém aba, busca, tamanho e rolagem por aba enquanto a página estiver montada; outro pedido inicia em Produtos, sem filtros. Recarregar após uma ação não reabre um diálogo fechado. Não persiste dados em storage nem altera filtros da tabela.
- Build e 141 testes aprovados; lint dos componentes compartilhados limpo, Orders mantém as 33 falhas e um aviso preexistentes. Navegador em revisão isolada sem API: clique duplo gera uma chamada, conclusão libera controles, confirmação ocupada bloqueia Escape/fechar/cancelar, retorno de foco e contexto preservados. Atos/PD em 360, 390, 430, 768, 1280 e 1920 px sem overflow; controles móveis conferidos com pelo menos 44 px. Nenhuma gravação operacional executada; aparelho físico e envio real fora da revisão.

## Cabeçalhos dos módulos no celular — 11/12/2026

- `PageHeader` reutiliza o slot mobile do Layout para SVG e título; `MobileHeaderAction` reapresenta o mesmo controle, preservando handlers, permissões e estados. Adotado em Pedidos, Orçamentos, Clientes, Equipe, Produtos/Malhas, painel, lançamentos, notas fiscais e bancos. Os demais cabeçalhos compartilhados recebem o padrão automaticamente. WhatsApp usa seu próprio slot e mantém sua navegação.
- CSS exclusivo abaixo de 768 px: barra branca de 56 px, safe area, ações compactas, títulos longos com elipse e descrição acessível, ações secundárias preservadas. Orçamentos/lançamentos sem card externo nos filtros; Clientes com seletor nativo de segmento em 44×44 px. Sem mudança em consultas, banco ou dependências.
- Validação: build, 141 testes e comparação de lint sem novas ocorrências. 54 verificações de 18 módulos em 360/768/1366 px, mais painel e WhatsApp; SVG único, altura, overflow e retorno do cabeçalho original a partir de 768 px. Confirmadas aberturas dos formulários, troca Produto/Malha, filtro de segmento, menu e atalho do painel para novo pedido, sem salvar registros. Integração externa de WhatsApp indisponível na revisão local; iPhone físico não validado.

## Cabeçalho e filtros mobile de Pedidos — 11/12/2026

- Complemento solicitado: ícone SVG compartilhado de Pedidos junto ao título mobile, com o mesmo fundo suave dos cabeçalhos do site; barra de 56 px e desktop preservados.
- `Layout.jsx`, `MobileHeaderSlotContext.js`, `Orders.jsx`, `app-shell.css` e `OrdersPreview.css`: barra compartilhada de 56 px com menu, título e Novo; abas sem card e busca/filtro nativo na mesma linha, exclusivamente abaixo de 768 px. Handlers e ações em lote preservados. `index.html` e `index.css` usam topo branco mobile e safe area.
- Build e 14 testes pertinentes aprovados; lint do Layout/contexto limpo e mesmas ocorrências preexistentes em Orders. Navegador sem erros: busca, status/limpeza, abas, menu, abertura de pedido e ações em lote. Sem overflow em 360, 390, 768, 1024 e 1366 px; cabeçalho original a partir de 768 px. Em 390×844, primeiro card em y=193 px, controles alinhados a 16 px. Conferência local com cópia de dados, sem gravações; Safari/PWA em iPhone físico ainda não validado. Sem banco ou dependências novos.

## Numeração visual da lista — 09/12/2026

- Os cartões agora exibem #01, #02, #03… conforme a posição visível após ordenar por tamanho e aplicar filtros. O índice original permanece apenas interno; o número estampado da camisa e os dados do pedido não são alterados. Teste de renderização confirma a sequência visual e a preservação dos números das camisas.

## Reversão do painel — 09/12/2026

- A pedido do usuário, revertida a publicação `323fee1` para restaurar o visual e comportamento anteriores do dashboard. Preservada a ordenação recente dos cartões de camisas (`81e2133`). Reversão somente de código, sem restaurar ou apagar o banco de dados.

## Lista de peças em Todos — 09/12/2026

- A ordenação por tamanho passa a abranger os cartões da Lista, além dos filtros e da grade. PP, P, M, G, GG, XG e XXG precedem as demais extensões e os tamanhos infantis. Dentro de um mesmo tamanho, preservam-se a ordem de entrada e o identificador original da peça. Não há regravação de dados ou alteração de exportações.
- Teste de regressão cobre cartões originalmente misturados, normalização, XXG, peças sem tamanho, estabilidade dentro do tamanho e preservação da lista original.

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

## Entregas da Semana

- O Painel de Controle exibe o calendário mensal de entregas pendentes abaixo de Produtos em Produção. Os dias com pedidos mostram a quantidade e abrem a lista do dia.

- Em `WeeklyDeliveries.jsx`, o botão Histórico abre as mudanças de status na própria janela e mostra as três últimas ao passar o mouse. `OrderHistory` compartilha a linha do tempo com Pedidos. Chrome isolado cobriu prévia, teclado, retorno aos detalhes e histórico vazio nos temas Atos e PD.
- Em 15/12/2026, `WeeklyDeliveries.jsx` e `WeeklyDeliveries.css` receberam ações compactas no desktop, detalhes em duas colunas, confirmação com `ConfirmDialog` e aviso com `Toast`. Em larguras intermediárias, código e produto ficam junto ao cliente. O envio bloqueia apenas o pedido afetado.
- Teste em Chrome isolado de 320 a 1920 px com Atos claro e PD escuro, incluindo movimento reduzido, foco, Escape, cancelamento, busca vazia e respostas simuladas de erro e sucesso. A validação do toque foi feita no navegador.
- A tabela respeita a largura disponível na área de conteúdo. Sua tipografia acompanha Pedidos no cabeçalho, nos dados, no status e nos valores.

- `WeeklyDeliveries.jsx` reaproveita a estrutura dos cartões de Pedidos com os estilos compartilhados de `OrdersPreview.css`. `WeeklyDeliveries.css` ajusta a distribuição do prazo, do produto, do saldo e das ações. Em telas amplas, os mesmos dados e controles aparecem na tabela.
- O período inicial inclui atrasos e entregas até sete dias à frente. A busca filtra o período selecionado por cliente ou código. A confirmação da entrega identifica o pedido e o cliente.
- Chrome com dados de teste cobriu Atos e PD em 360, 390, 430, 768, 1280 e 1920 px, incluindo busca, períodos, saldo, falha e nova tentativa, fechamento dos detalhes por Escape e confirmação. A validação em aparelho físico está pendente.
- Os cartões no celular mostram o saldo ao lado do cliente e mantêm as duas ações com 44 px de altura. Produtos com descrição longa aparecem por extenso nos detalhes. O Google Agenda fica ao lado da busca e distingue falhas de sincronização de uma autorização que precisa ser renovada.
- A janela do Google Agenda reúne estado e reconexão no bloco da conta. A edição de lembretes abre sob demanda, e o resumo de sincronização fica visível. O Chrome foi testado de 320 a 1920 px nos dois temas, com reconexão, lembretes, novas consultas e navegação por teclado simulados.

## Fundo da tela no celular

- Em `index.css`, a cor do documento acompanha a superfície que estiver aberta. Os módulos internos continuam com o fundo da empresa. WhatsApp, login, portal e painel do desenvolvedor mantêm suas próprias cores. O documento e os módulos de tela inteira usam a altura dinâmica da janela.
- A rolagem do ERP fica contida na área principal. Foram conferidas 39 rotas e estados em cada tema no Chrome com dados simulados, incluindo mudanças de altura da janela. A validação da barra nativa do Safari permanece pendente em iPhone físico.

## Criação no celular

- `DesignDashboard.jsx` e `DesignDashboard.css` empilham as cinco etapas no celular. O menu permanece no topo da fila e leva à etapa tocada. Em telas amplas, o quadro mantém cinco colunas. O modal de notificações permanece dentro da área visível, e o formulário se ajusta a uma coluna em telas estreitas.
- Os detalhes permitem mudar de etapa ou subir na fila por toque. Esses controles usam as mesmas permissões e operações do quadro de Criação.
- Validação no Chrome entre 320 e 1920 px nos temas Atos e PD, com notificações, reordenação, mudança de etapa, formulário e histórico simulados. Falta conferir gestos no Safari em aparelho físico.
- Criação e Produção compartilham a prévia opaca de arraste em `boardDragPreview.js`. Movimentação e tamanho da prévia foram conferidos no Chrome em 390 e 1280 px. A composição do arraste nativo deve ser conferida no Safari físico.
- Produção tem 16 px entre o cabeçalho mobile e a primeira linha de indicadores, conferidos no Chrome nos temas Atos e PD. A partir de 768 px, vale o espaçamento do cabeçalho desktop.
- Corte PCP usa 16 px de respiro acima dos indicadores em `/corte` e `/corte-preview` no celular. A regra foi conferida nos dois temas e termina no breakpoint desktop de 768 px.

## Clientes no celular

- `Clients.jsx` e `Clients.css` reorganizam a tabela em cartões até 860 px, com nome, dados cadastrados e ações de toque. A busca aceita nomes sem acentos e telefones com ou sem pontuação. O filtro ativo indica o segmento e pode ser limpo com um toque.
- Validação no Chrome de 320 a 1920 px, com os temas Atos e PD, busca, filtro, nova tentativa de consulta, edição e confirmação de exclusão simuladas. Falta validar em um iPhone físico.

## Produtos e Malhas no celular

- `Products.jsx` usa cartões abaixo de 768 px nas duas abas e exibe as tabelas a partir desse ponto. Os cartões usam os botões de ícone do Design System e reservam espaço após o último item.
- A lista de Produtos separa os acabamentos em badges e evita informações repetidas nos cartões e na coluna Estrutura. Foram conferidos no Chrome de 320 a 1920 px os temas Atos e PD, a busca, as janelas de edição e a exibição com campos vazios. Falta validar em um iPhone físico.

## 13/12/2026 — Aparência clara e escura

- Preferência por navegador antes da montagem. `useTheme` e `ThemeToggle` integram a navegação existente, WhatsApp e plataforma. O editor mostra o contraste nos dois modos. A cor original e o tema da barra lateral permanecem salvos no perfil.
- Build, 144 testes do cliente e Chrome local com respostas isoladas. Menu em 360, 390, 430, 768, 1280 e 1920 px, mudança do sistema, persistência, modal, painel e cores escuras e claras. Sem gravações externas ou validação exaustiva em aparelho físico.

### Revisão de contraste e preferência inicial

- Sem escolha válida, o sistema começa no claro. A troca de tema não anima a cor do botão, e o hover usa o texto da própria barra. Verificadas alternâncias sucessivas com ponteiro sobre o controle em 360, 390 e 1280 px.
- Chrome em 1366 e 390 px, builds Atos e PD, 37 rotas por instalação com respostas isoladas, estados vazios e formulários. A revisão mede cores calculadas, inclusive fundos translúcidos e opacidade. Foram ajustados textos, links, abas, cartões, botões e modais no ERP, portal e financeiro. Prévia da marca e amostras de cor preservam as cores escolhidas.
- A verificação não cobre todas as combinações de registros, fotos, degradês, interações nativas ou modelos de aparelho.
