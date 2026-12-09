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

## Refinamento de espaçamento e movimento — 03/12/2026

- Consolidados estilos de sidebar para eliminar regras sobrepostas. Sidebar flex de 268/80 px, animação de largura sincronizada ao conteúdo; rótulos montados, sem quebra de linha, com fade e recorte. Ícone do botão gira sem trocar o SVG no desktop.
- Mais padding e separação de links/grupos; rolagem somente na navegação, com thumb de 4 px no hover/foco. Logos sem nome duplicado, avatar e plano recolhem junto com o menu.
- Backdrop mobile permanece montado para concluir o fade de saída, mantendo Escape, retorno de foco e bloqueio da navegação fechada.
- Validação: build limpo, 135 testes aprovados; nove ciclos em 1920×1080, 1366×768 e 1000×768, medidos quadro a quadro. Deslocamento horizontal dos ícones: 0 px; rótulos preservados no DOM, sem quebra e sem overflow horizontal. Drawer em 390 px: slide/fade, Escape, foco e movimento reduzido conferidos em navegador.
- Arquivos: `client/src/styles/app-shell.css`, `client/src/components/Sidebar.jsx`, `client/src/components/Layout.jsx`, `docs/design-system.md`, `docs/dashboard-shell-refresh.md`.

## Densidade e filtros de Pedidos — 03/12/2026

- Menu desktop compacto para caber completo em 1366×768; logos do cliente ampliadas para 44/32 px, mantendo as transições existentes.
- Toolbar de Pedidos com padding, abas separadas dos filtros e campos de data sem caixa duplicada; título sem descrição. Ação principal e aba ativa seguem a cor primária configurada.
- Build limpo, 135 testes aprovados, seis larguras verificadas sem overflow; handlers e chamadas de API de Pedidos permanecem iguais.

## Remoção do crédito visível — 08/12/2026

- Removido o footer de crédito do Layout compartilhado e seus estilos sem uso, por solicitação do proprietário. Origem e licença preservadas nos arquivos técnicos.
- Verificação: ESLint de Layout aprovado, build de produção limpo e busca sem ocorrências do crédito nos componentes executáveis.
