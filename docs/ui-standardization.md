# Padronização visual global — 02/12/2026

## Auditoria e aplicação

A auditoria inicial encontrou catálogos de SVG repetidos, cabeçalhos em H1/H2 com ícones e recuos próprios, limites de página de 1400–1600 px e variantes de KPI no Painel, Produção, Corte, Relatórios e Financeiro. A página de Produção definiu a proporção de referência.

| Área | Rotas conferidas | Ícone compartilhado do cabeçalho e da navegação |
| --- | --- | --- |
| Painel | /, /visao | Dashboard |
| Criação | /design | Design |
| Produção | /production | Kanban |
| Corte | /corte, /corte-preview | Cutter |
| Comercial | /clients, /products, /orders, /orders-preview, /quotes, /quotes-preview | Client, Box, Orders, Quote |
| Entregas e equipe | /deliveries, /users | Truck, Users |
| WhatsApp | /whatsapp | Whatsapp |
| Financeiro | /finance/dashboard, /finance/transactions, /finance/expenses, /finance/settings, /finance/marketing, /finance/goals e as seis equivalentes /finance/preview/* | Chart, Finance, Statement, Settings, Marketing, Target |
| Relatórios | /reports | Statement |
| Portal e plataforma | /portal, /portal-preview, /portal/:code, /platform | ExternalLink, Orders, Settings |

- PageContainer centraliza largura e padding. A sidebar permanece visível no desktop de Produção e Corte, eliminando o deslocamento entre módulos. Gestão de Usuários perdeu o padding duplicado; WhatsApp tem largura de sidebar e barra de usuário alinhadas ao shell.
- PageHeader reúne ícone de 20 px em superfície de 40 px, título de 24 px, subtítulo de 14 px e ações de 40 px. Os shells públicos preservam sua composição e marca.
- KpiCard substitui as variantes de Painel, Produção, Corte, Relatórios e métricas financeiras. MetricCard permanece como alias para compatibilidade. Ações em KPI usam botão nativo.
- Todos os SVGs de interface são desenhados em Icons.jsx com viewBox 24, fill none, currentColor e stroke 1,75. Alertas e botões HTML de confirmação usam os mesmos componentes, renderizados nos slots do SweetAlert. O SVG do plano de corte impresso é um desenho técnico com coordenadas próprias e continua independente do catálogo de ícones.
- Moeda usa Intl.NumberFormat pt-BR/BRL compartilhado. Parsers de entrada e unidades em centavos foram preservados. Contagens de peças, pedidos, lançamentos e cobranças receberam singular/plural dinâmico.
- Cálculos, permissões, endpoints e payloads operacionais foram preservados. O bloqueio de gravações das prévias financeiras já existente na base local foi mantido.

## Verificação

- 126 testes de frontend aprovados, incluindo renderização do catálogo completo de ícones, PageHeader, KPI acionável e formatação monetária/contagens.
- Compilações Atos e monochrome aprovadas.
- 372 verificações de layout: 31 rotas, tokens Atos/PD e larguras de 360, 390, 430, 768, 1280 e 1920 px. Sem erros de renderização, títulos fora da escala ou transbordamento de página. Mais seis verificações no portal de um pedido real da cópia local.
- Testados: abertura/fechamento do formulário de pedido, retorno de foco no drawer móvel, fechamento por Escape, SVG de alerta e botão de fechar.
- Ambiente visual: cópia isolada do banco local; requisições externas e gravações bloqueadas pelo navegador de teste. Nenhum dado demonstrativo foi adicionado ao sistema.
- Lint comparado com o estado inicial: nenhuma nova falha nos arquivos desta rodada. O detector visual apontou apenas a fonte Inter, mantida conforme o design system existente e a referência pedida.
- A validação móvel ocorreu em navegador; não foi usado aparelho físico.

## Arquivos criados nesta rodada

- `client/src/components/oryon/ui.test.js`
- `client/src/utils/format.js`
- `client/src/utils/format.test.js`
- `client/src/utils/swal.jsx`
- `docs/ui-standardization.md`

## Arquivos alterados nesta rodada

- `client/src/components/finance-overview.css`
- `client/src/components/finance-preview.css`
- `client/src/components/FinanceOverviewHeader.jsx`
- `client/src/components/GoogleCalendarIntegrationPanel.jsx`
- `client/src/components/Icons.jsx`
- `client/src/components/Layout.jsx`
- `client/src/components/MetaPurchasesPanel.jsx`
- `client/src/components/Modal.jsx`
- `client/src/components/oryon/ui.css`
- `client/src/components/oryon/ui.jsx`
- `client/src/components/Sidebar.jsx`
- `client/src/components/tabs/HomeTab.jsx`
- `client/src/hooks/usePortalOrder.js`
- `client/src/pages/ClientPortal.jsx`
- `client/src/pages/Clients.jsx`
- `client/src/pages/CutterDashboard.jsx`
- `client/src/pages/CutterDashboard.preview.test.js`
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
- `client/src/pages/Orders.preview.test.js`
- `client/src/pages/Platform.css`
- `client/src/pages/Platform.jsx`
- `client/src/pages/PortalHome.jsx`
- `client/src/pages/ProductionDashboard.jsx`
- `client/src/pages/Products.jsx`
- `client/src/pages/Quotes.jsx`
- `client/src/pages/Quotes.preview.test.js`
- `client/src/pages/Reports.jsx`
- `client/src/pages/Users.jsx`
- `client/src/pages/WeeklyDeliveries.jsx`
- `client/src/pages/WhatsappDashboard.jsx`
- `client/src/styles/CutterPreview.css`
- `client/src/styles/dashboard-preview.css`
- `client/src/styles/oryon-tokens.css`
- `client/src/utils/alerts.js`
- `client/src/utils/financeIntelligence.js`
- `client/src/utils/helpers.js`
- `client/src/utils/printUtils.js`
- `docs/design-system.md`
- `docs/design-system-audit.md`

## Base visual local incorporada por dependência

Estes arquivos já existiam no diretório no início do trabalho. Foram integrados para manter catálogo, temas e prévia financeira disponíveis. As versões de App.jsx e Sidebar.jsx registradas neste trabalho contêm somente essa base visual; a rota e o item fiscal em desenvolvimento foram preservados fora do commit.

- `client/src/App.jsx`
- `client/src/main.jsx`
- `client/src/components/FinanceOverlay.jsx`
- `client/src/components/FinancePageLayout.jsx`
- `client/src/pages/DesignSystem.jsx`
- `client/src/pages/DesignSystem.css`
- `client/src/utils/financePreview.js`
- `client/src/utils/financePreview.test.js`
- `docs/financeiro-preview.md`

## Integração para publicação

A publicação foi conciliada com a main atual, preservando o financeiro, o painel da plataforma, assinaturas e o módulo fiscal já publicados. Os componentes de apresentação foram reaplicados sobre essas versões. A compilação integrada e os 130 testes de frontend passaram.

