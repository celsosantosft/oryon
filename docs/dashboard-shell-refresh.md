# Layout principal e painel — 03/12/2026

Referência fornecida: sidebar clara flutuante, superfícies leves e hierarquia visual do Organizze. A implementação mantém a marca de cada empresa e a tipografia aprovada do Oryon.

## Mudanças

- Sidebar branca, grupos de navegação, recolhimento persistido no desktop e drawer acessível no celular. Links, permissões por perfil/módulo, portal e consultas de assinatura foram preservados.
- Nome e perfil do usuário, plano e indicador real de situação no rodapé. Botão de sair mantém o fluxo anterior.
- Cabeçalho sem faixa branca vazia; privacidade monetária persistida e atalhos para criar pedido/orçamento nos formulários existentes. “Todo o período” corresponde ao resumo consolidado recebido da API.
- KPIs com badges suaves e cores semânticas, etapas circulares conectadas dentro de um card, listas de alerta vermelhas/âmbar e estados vazios com SVGs.
- Barras de produção proporcionais ao maior valor. A lista com 347 e 22 itens produz 100% e aproximadamente 6,34%; valores positivos pequenos recebem mínimo visual de 4%.
- Nenhum endpoint, payload, regra de acesso ou cálculo financeiro foi alterado.

## Validação

- Build do frontend e 131 testes aprovados. Nenhuma nova falha de lint nos arquivos modificados; detector de layout sem achados.
- 56 verificações em oito rotas e larguras de 360, 390, 430, 768, 1000, 1366 e 1920 px, com cópia isolada do banco local: sem erros de renderização ou transbordamento da página.
- Conferidos: persistência de privacidade/recolhimento, abertura dos formulários de pedido e orçamento pelos atalhos, Escape/retorno de foco no drawer e cor primária personalizada. Requisições de gravação e serviços externos ficaram bloqueados na validação em navegador.
- Validação móvel em navegador; aparelho físico não foi utilizado.

## Arquivos modificados

- `client/src/components/Layout.jsx`
- `client/src/components/Sidebar.jsx`
- `client/src/components/Icons.jsx`
- `client/src/pages/Dashboard.jsx`
- `client/src/pages/Orders.jsx`
- `client/src/pages/Quotes.jsx`
- `docs/design-system.md`

## Arquivos criados

- `client/src/styles/app-shell.css`
- `client/src/pages/Dashboard.css`
- `client/src/utils/dashboard.js`
- `client/src/utils/dashboard.test.js`
- `docs/dashboard-shell-refresh.md`
