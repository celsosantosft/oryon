# Financeiro · prévia para revisão

Base visual: estado local anterior às modificações desta rodada, sobre `9006969`. O anexo recebido continha o briefing, sem os seis arquivos de imagem mencionados. A comparação usa novas capturas do app em desktop (1280 px) e mobile (390 px), com a cópia local real `server/atos.db` aberta somente leitura. Essa cópia retrata o período registrado nela e não permite conclusões sobre produção.

## Matriz da auditoria

| Rota | Divergência anterior | Tratamento na prévia |
| --- | --- | --- |
| Visão geral e DRE | Cabeçalho ainda vinha dentro de card e trazia seletor de cor individual. Destaques e cartões de seção usavam efeitos diferentes. | O título identifica o caixa realizado. Cabeçalho compacto, cor de marca, mesmas superfícies e filtro de Marketing. Aviso de conciliação preservado. |
| Contas a pagar e receber | Já havia reflow por cartões, mas o título, a seleção em lote e a ação principal usavam linguagem e cores próprias. | “Novo lançamento”, espaçamento comum e ações alinhadas com o restante. Seleção, baixa e detalhes preservam o fluxo. |
| Relatório de despesas | Métrica principal escura, cartões com bordas coloridas, atalhos de 42 px e rótulos abreviados. | Métricas do catálogo, destaque de marca, botões de 44 px, rótulos de situação e pagamento. A distribuição por categoria tem barra acessível. |
| Plano de contas | Ações de editar e excluir pequenas, modal com cor fixa e sem gerenciamento de foco. | Alvos de 44 px, nomes acessíveis, confirmação compartilhada e foco gerenciado na edição. |
| Marketing e tráfego | Cartões soltos em uma coluna, ações de cobrança em estilos locais, cor por página e animações com efeito de elevação. | Indicadores compactos e superfícies comuns. Ações e diálogos seguem as variantes já usadas. |
| Metas e objetivos | Cartões de métrica com cores por indicador, diálogos locais, letra maiúscula em ações. O percentual de qualidade podia ser lido como índice absoluto. | Métrica e progresso compartilhados, nome “Atingimento da meta de qualidade”, sobreposições com foco e rótulos em capitalização de frase. |

## Fórmulas e fontes conferidas

| Indicador | Fonte e cálculo atuais | Resultado da investigação |
| --- | --- | --- |
| Faturamento em Metas | `/api/orders`: soma o valor efetivo dos pedidos que não estão Cancelados, agrupados pelo ano/mês de criação e, na falta deste, entrega. | Os 109 pedidos de 2026 somam R$ 83.805,60 pela API e R$ 81.151,10 pelo valor armazenado. O valor efetivo pode incorporar grade submetida e pagamentos. Comparam-se pedidos registrados e dinheiro baixado apenas após alinhar período e critério. |
| Entradas e saldo de caixa | `/api/finance/transactions` e `/api/finance/cash-summary`: soma de receitas pagas menos despesas pagas com data de baixa válida. | Na cópia, R$ 70.705,48 de entradas menos R$ 12.501,27 de saídas dão R$ 58.204,21 de movimento líquido histórico. Novembro de 2026 não tem baixas válidas na cópia. A medida não inclui saldo inicial bancário e não confirma saldo de conta. |
| Margem e resultado | `calculateRangeInsights`: (entradas − saídas) ÷ entradas quando há entrada. O endpoint legado `/dre` conserva `lucro_operacional` e `margem` como aliases do caixa realizado. | O indicador mede variação de caixa; não reconhece receitas e despesas por competência. O percentual é indisponível sem entradas. |
| Lucro médio por pedido | Marketing mostra receita paga vinculada aos pedidos dividida pela quantidade de pedidos distintos com receita paga. | É recebimento médio. Na cópia, 105 pedidos têm receita paga com data válida e nenhum tem despesa paga vinculada. Faltam custos atribuídos para apurar lucro. |
| ROAS | Marketing exibe receita paga de pedidos ÷ despesas de mídia pagas no período. | A receita inclui pedidos sem atribuição. O texto separa essa razão do ROAS por campanha, que requer receita atribuída e gasto correspondente. |
| Qualidade acima de 100% | `Goals.jsx`: índice base = (pedidos do mês − atrasados) ÷ pedidos × 100, arredondado, com 100 quando vazio. Cartão = índice ÷ meta × 100. | Com índice 100% e meta 95%, o cartão arredonda o atingimento para 105%. A prévia separa índice, meta e atingimento. Aceitar 100% no mês sem pedidos é uma regra atual a revisar separadamente. |
| Categorias duplicadas | Agrupamento de `chart_of_accounts` por tipo e nome com espaços externos removidos e sem distinção de maiúsculas. | Um grupo com um registro excedente na cópia. Verificar referências e acréscimos no cadastro antes de mesclar. |
| Despesas sem categoria | `transactions` de tipo Despesa sem conta válida por `LEFT JOIN`. | Sete despesas pagas somam R$ 4.923,64 no histórico da cópia. Separadamente, duas despesas pagas sem data válida somam R$ 3.368,83. |
| Objetivos vencidos | `finance_objectives`: objetivo ativo com `due_date` anterior a 25/11/2026. | Um dos dois objetivos ativos tem prazo vencido. Status ativo e prazo são campos independentes. A revisão de encerramento cabe à operação. |

## Progresso e arquivos

- `FinancePageLayout.jsx`, `finance-preview.css` e `financePreview.js`: layout, navegação, escopo visual e bloqueio de gravação no cliente. A prévia monta as mesmas rotas e usa as consultas existentes. As rotas oficiais mantêm a apresentação anterior à rodada.
- `FinanceOverviewHeader.jsx`, `FinanceOverlay.jsx`, `oryon/ui.jsx` e `Sidebar.jsx`: cabeçalho compacto, estados de navegação, modais e componentes compartilhados. O catálogo e os tokens continuam em arquivos únicos.
- As seis páginas usam o mesmo ponto de entrada de leitura e ativam a nova apresentação somente no caminho da prévia. A migração do cache de Metas fica desabilitada quando a sessão está na prévia.
- `.agents/skills/oryon-design-system`: orientação reaproveitável para próximas sessões.
- Validação em navegador: 72 verificações de largura (360, 390, 430, 768, 1280 e 1920 px nas seis rotas com temas Atos e PD). Foram testados autenticação, navegação, foco, Escape e abertura de diálogos. O tema PD foi aplicado à mesma cópia autorizada, sem usar dados de outra instalação. Teclado virtual e recortes de tela ainda requerem aparelho físico.
- Verificações do projeto: 123 testes no frontend, 95 no backend e compilação aprovados. O lint direcionado dos arquivos novos passou; o lint global mantém falhas legadas. O frontend não tem typecheck configurado.
- Aprovação pendente para incorporar a prévia nas rotas oficiais. A auditoria é técnica e local. APIs, banco e fórmulas não foram alterados.

## Atualização visual — 02/12/2026

A padronização global autorizada incorporou cabeçalhos, ícones, escalas tipográficas e cards compartilhados também nas rotas operacionais. As prévias permanecem somente leitura; fontes e cálculos continuam os mesmos. O registro anterior descreve a comparação inicial. Consulte [Padronização visual global](ui-standardization.md) para o estado atual e a validação.

## Revisão com Unslop — 08/12/2026

- A prévia de Visão geral agora usa `FinanceDashboardPreview.jsx` e `finance-dashboard-preview.css`, recebendo os indicadores já calculados por `FinanceDashboard.jsx`. A apresentação operacional permanece separada. Consultas, fórmulas, permissões e bloqueio de gravações não foram alterados.
- Movimento líquido tem prioridade visual. O período usa uma barra compacta, o resumo substitui a rosca, categorias usam barras proporcionais e os movimentos ganham tabela ampla com adaptação móvel. A análise anual é recolhível, mantendo ano, séries e metas. Os gráficos oferecem tabelas de valores para leitura alternativa. Percentuais usam pt-BR.
- `FinancePeriodFilter` recebeu uma opção compacta, restrita ao novo painel. O CSS da prévia corrige a célula de cliente que usava flex no desktop de Contas a pagar e receber, preservando o alinhamento das linhas da tabela. O botão de criação já usa o componente compartilhado no código local.
- Referência de acabamento: Unslop de Damir Sokolovsky (@heydamir), CC BY 4.0; crédito preservado no componente. A identidade Atos/PD e os tokens do projeto prevalecem.
- Verificação: lint dos três arquivos JSX, compilação e 126 testes do frontend aprovados. Revisão visual do componente montado isoladamente com consultas SQLite em modo somente leitura à cópia local: composição desktop e móvel, alternância Atos/PD, ausência de transbordamento nas seis larguras de quadro (360, 390, 430, 768, 1280 e 1920 px), campos de data com 44 px e estados vazio/erro. Nos quadros menores, a barra de rolagem interna reduz a largura útil em 15 px.
- A análise anual foi aberta por teclado e a seleção do ano atualizou o contexto exibido. O foco do intervalo personalizado é aplicado após a montagem dos campos, evitando depender de um quadro de animação.
- Limites: a revisão isolada não valida autenticação, navegação ou ações de consulta na rota completa; a aplicação do intervalo personalizado precisa ser conferida nessa rota. O ajuste da tabela de Contas a pagar e receber não recebeu nova captura preenchida. Uso em aparelho físico e publicação em produção permanecem pendentes.

## Incorporação ao financeiro — 08/12/2026

- A nova composição passa a atender `/finance/dashboard` e a prévia. A prévia continua somente leitura; a rota oficial conserva a navegação para os lançamentos operacionais.
- A publicação foi preparada sobre a `main` atual, sem incorporar as demais alterações da branch histórica de financeiro. Foram preservados a identidade dinâmica por empresa, o shell e as integrações atuais.
- A API anual continua sendo `/api/finance/dre`, disponível em produção. Os cálculos atuais permanecem; o percentual de variação recebe o valor já calculado pelo módulo, ficando indisponível quando não há entradas. A legenda identifica movimentações pagas e não declara lucro ou saldo bancário.
- O componente legado do painel foi substituído pela composição revisada, retirando os estilos e gráficos antigos que deixariam de ser usados. Não há alteração de servidor, banco ou permissões nesta publicação.
- Validação sobre a base atual de produção: 135 testes do frontend, lint direcionado e build aprovados. O deploy usa o workflow de produção existente, incluindo seus backups anteriores à atualização.
