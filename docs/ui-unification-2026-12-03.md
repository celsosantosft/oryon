# Padronização visual — 03/12/2026

## Ordem executada

1. Sidebar recolhida de 104 px; logo Tudo no Verde junto à marca do cliente; cor de fundo gera combinação para texto, seleção, bordas e rolagem, mantendo ajustes individuais.
2. Menu completo em 1366×768, scrollbar de 4 px no hover/foco, logos centralizadas sem nome duplicado, ações de 40 px e produtos do painel em linhas empilhadas com barras proporcionais.
3. Superfícies, filtros, tabelas, cabeçalhos, estados vazios e modais alinhados nas páginas internas.

## Mapeamento antes da migração

- Cabeçalhos: todas as páginas solicitadas já usavam PageHeader; preservados títulos, ícones, botões e handlers.
- Pedidos, Orçamentos, Clientes, Produtos, Usuários, Entregas e relatórios financeiros: predominavam objetos locais de estilos. Agora reaproveitam pageVisuals para superfícies, campos, ações e tabelas.
- Criação e Produção: tokens neutros nas configurações visuais e cards operacionais; fluxos, arraste, datas e status preservados.
- Corte PCP: classes responsivas e tokens existentes preservados; personalização de marca aplicada no shell e CSS compartilhado.
- Fiscal: já usa Card, FormField, Button, Tabs e DataTable; recebe os ajustes compartilhados, sem alterar formulários fiscais.
- Modais: Modal e estilos compartilhados; contratos e comportamento de foco preservados.

## Evidências

- Build de produção sem erros; 135 testes frontend aprovados.
- 119 verificações de layout: 17 rotas em 360, 390, 430, 768, 1000, 1366 e 1920 px; sem estouro horizontal ou erro de JavaScript.
- Conferência do menu completo em 1366×768, controles de 40 px, barras empilhadas, recolhimento, logo e paleta automática com ajuste manual.
- Comparação de AST confirmou os mesmos handlers e chamadas de API nas 14 páginas JSX modificadas. Lint comparado à base: nenhuma nova ocorrência.
- Valores, datas, cálculo das barras, permissões, rotas, contratos e cores semânticas de negócio preservados. Nenhum dado operacional criado ou alterado.

## Arquivos atualizados

- `client/src/assets/provider-logo.svg`
- `client/src/components/Layout.jsx`
- `client/src/components/Modal.jsx`
- `client/src/components/PlatformCompanyDrawer.jsx`
- `client/src/components/Sidebar.jsx`
- `client/src/components/oryon/pageVisuals.js`
- `client/src/components/oryon/ui.css`
- `client/src/components/oryon/ui.jsx`
- `client/src/pages/Clients.jsx`
- `client/src/pages/Dashboard.css`
- `client/src/pages/Dashboard.jsx`
- `client/src/pages/DesignDashboard.jsx`
- `client/src/pages/FinanceDashboard.jsx`
- `client/src/pages/FinanceExpenseReport.jsx`
- `client/src/pages/FinanceMarketing.jsx`
- `client/src/pages/FinanceSettings.jsx`
- `client/src/pages/FinanceTransactions.css`
- `client/src/pages/FinanceTransactions.jsx`
- `client/src/pages/Goals.jsx`
- `client/src/pages/Orders.jsx`
- `client/src/pages/ProductionDashboard.jsx`
- `client/src/pages/Products.jsx`
- `client/src/pages/Quotes.jsx`
- `client/src/pages/Users.jsx`
- `client/src/pages/WeeklyDeliveries.jsx`
- `client/src/styles/CutterPreview.css`
- `client/src/styles/OrdersPreview.css`
- `client/src/styles/app-shell.css`
- `client/src/styles/internal-pages.css`
- `client/src/utils/themeColors.js`
- `client/src/utils/themeColors.test.js`
- `docs/design-system.md`
- `docs/ui-unification-2026-12-03.md`
