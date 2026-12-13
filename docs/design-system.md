# Design System do Oryon

A biblioteca é compartilhada pelas instalações Atos e PD. A identidade muda pelos tokens de marca. Contraste, estados semânticos, anatomia e comportamento dos controles seguem as mesmas regras.

- A fonte central é `client/src/styles/oryon-tokens.css`. `main.jsx` usa `appConfig.theme` para definir `data-oryon-theme` antes da montagem. `VITE_APP_THEME=monochrome` seleciona PD.
- A aparência clara ou escura é independente da identidade da empresa. O script de `index.html` e `useTheme` usam `localStorage.theme` e iniciam no modo claro quando não há escolha válida. Use os tokens de superfície, texto, borda e estado em ambos os modos.
- Nas empresas gerenciadas, `/public-config` fornece a cor principal após cada recarga. Use `--oryon-primary` junto de `--oryon-primary-text` para botões e `--oryon-accent` para links, ícones e progresso. O painel mostra a prévia do contraste sem modificar a cor salva.
- Os componentes e estilos ficam em `client/src/components/oryon/ui.jsx` e `ui.css`. A rota autenticada `/design-system` mostra as variantes em ambos os temas. Os números desse catálogo são exemplos visuais.
- O financeiro usa a biblioteca como referência. Caixa e Marketing compartilham ainda cabeçalho e filtros de período em `FinanceOverviewHeader.jsx`. A personalização já existente de cores aparece como amostra no cabeçalho e segue salva no navegador.
- Consulte o [inventário e registro de progresso](design-system-audit.md) antes de migrar uma área legada.
- A segunda rodada financeira fica em `/finance/preview`. É uma prévia autenticada e somente leitura, com os mesmos seis módulos e fontes de dados. Veja o [comparativo e a auditoria dos indicadores](financeiro-preview.md) antes de incorporar as mudanças.
- O painel de caixa revisado é compartilhado por `/finance/dashboard` e sua prévia, via `FinanceDashboardPreview.jsx`. Ele usa os indicadores existentes, filtros compactos, movimentos em tabela e análise anual recolhível. O nome do componente mantém a origem da revisão; somente a rota de prévia bloqueia gravações.

## Tokens e padrões

| Grupo | Regra |
| --- | --- |
| Marca | Atos usa azul `#1d4ed8`; PD usa preto `#171717`. Use `--oryon-primary`, `--oryon-accent` e suas variantes. |
| Semântica | Sucesso, atenção, erro e informação têm pares de texto e superfície próprios. Inclua um rótulo de situação. |
| Tipografia | Inter com substitutos do sistema. H1 de 24 px/700; subtítulo de 14 px/400; seção de 16 px/600; título de cartão de 14 px/600; rótulo de KPI, coluna Kanban e cabeçalho de tabela de 11 px/600 em maiúsculas; valor de KPI de 24 px/700; metadados de 12 px. Use dígitos tabulares para números. |
| Espaçamento | Escala de 4, 8, 12, 16, 20, 24 e 32 px. |
| Controles | Altura mínima de 44 px nos fluxos móveis; ações do PageHeader de 40 px. SVGs centralizados em `Icons.jsx`, viewBox 24 × 24. Navegação e seus cabeçalhos usam Flaticon Uicons Regular Rounded; ações legadas mantêm contorno de 1,75. Cabeçalho, sidebar e KPI em 20 px; ações e campos em 16 px. Botões só de ícone exigem rótulo acessível. |
| Superfícies | Borda de 1 px; raios de 8, 12 e 16 px. Sombra discreta em superfícies e sombra dedicada para sobreposições. |
| Responsividade | Até 767 px, reduza densidade e deixe os controles quebrarem linha. Em 768–1199 px, expanda conforme a largura do conteúdo. A partir de 1200 px, priorize composição ampla. O menu legado muda em 1000 px, e a tabela financeira vira cartões até 860 px. |
| Movimento | 140 ms em feedback delicado e 200 ms em sobreposições. Aplique hover apenas com ponteiro fino e respeite `prefers-reduced-motion`. |

## Escolha dos componentes

Nos módulos internos, abaixo de 768 px, `PageHeader` envia SVG e título ao slot da barra mobile do Layout (56 px, branco e safe area). Envolva a ação principal existente em `MobileHeaderAction` para reaproveitar o próprio handler e estado na barra, com rótulo curto e nome acessível completo. Ações secundárias ficam no conteúdo. Sem o slot, os componentes preservam a apresentação original; a partir de 768 px, o cabeçalho desktop permanece intacto.

| Necessidade | Componente e regra |
| --- | --- |
| Ações | `Button` e `IconButton`. Use um `primary` por área de decisão. `secondary` complementa, `outline` oferece ação auxiliar, `ghost` tem menor ênfase e `destructive` sinaliza risco. Durante o envio, passe `busy` e `busyLabel="Salvando…"`: o botão fica indisponível, com indicador de progresso que respeita movimento reduzido. Preserve a trava síncrona no handler de gravação. |
| Estrutura | `PageContainer` no shell: largura máxima de 1600 px e padding de 24 px (16 px lateral até 767 px). As páginas internas não repetem padding nem limites de largura. `PageHeader` com ícone igual ao da sidebar, container de 40 px, H1, descrição e ações; separação de 24 px do conteúdo. `SectionHeader` organiza regiões e `Card` delimita superfícies. |
| Indicadores | `KpiCard` (`MetricCard` é um alias compatível) com rótulo, valor, ícone e contexto opcional. Fundo branco, borda sutil, raio de 12 px e padding de 20 px. Indicadores acionáveis usam botão nativo. Preserve o cálculo do módulo e apresente valores indisponíveis como tal. |
| Listas | `DataTable` recebe a tabela semântica existente. `Pagination` recebe a página selecionada e o total do fluxo atual. No celular, adapte as colunas e deixe ações acessíveis. Avalie cartões para registros operacionais e rolagem localizada para matrizes. |
| Campos | `FilterBar`, `FormField`, `SearchInput`, `Input`, `Select` e `DatePicker`. Campo com rótulo, instruções junto à entrada e `aria-invalid` quando aplicável. Data usa controle nativo. |
| Alternância | `Tabs` serve para filtros segmentados de uma mesma região com `aria-pressed`. Um componente que alterna entre painéis distintos deve implementar navegação própria de abas. |
| Sobreposições | Use o `Modal` existente com `manageFocus` em novos fluxos. `Drawer` usa o mesmo modal com apresentação lateral. `Dropdown` é uma divulgação nativa com conteúdo interativo. `ConfirmDialog` pede confirmação explícita e recebe o rótulo da ação; com `busy`, mostra “Processando…” e bloqueia fechar/cancelar até a resposta. Use `closeDisabled` em formulários apenas durante o envio. |
| Feedback | `StatusBadge`, `ProgressBar`, `EmptyState`, `Skeleton` e `Toast`. Diferencie lista vazia, carregamento, erro de busca e sucesso. A barra é limitada visualmente a 100%; o texto pode exibir o atingimento real. Para erros, dê uma ação de recuperação quando existir. |

## Escrita e entrega

- Use português brasileiro, capitalização de frase e verbos específicos. Exemplos: “Novo pedido”, “Novo orçamento”, “Nova transação”, “Salvar alterações”, “Confirmar pagamento”, “Exportar CSV”, “Aplicar filtros” e “Limpar filtros”.
- Preserve a permissão, a validação e o fluxo de dados ao trocar a apresentação. Nunca insira dados demonstrativos em telas operacionais.
- Use `utils/format.js` para moeda BRL e contagens. Preserve os parsers de entrada de cada fluxo; a padronização é da exibição. Alertas usam `utils/swal.jsx`, que aplica os mesmos SVGs nos slots do SweetAlert.
- Confira estados de foco, envio, erro e sucesso, além do reflow nos dois temas. Para alterações com foco mobile, use 360, 390, 430, 768, 1280 e 1920 px. Use aparelho físico para avaliar teclado, gestos e safe areas.
- Em uma migração, substitua os estilos e controles locais da superfície que estiver editando. Evite criar outra variante de componente antes de avaliar o padrão existente.

## Shell e painel — 03/12/2026

- O shell principal usa sidebar branca flutuante, grupos Operação/Comercial/Gestão, estado recolhido persistido e drawer abaixo de 1000 px. Usuário, assinatura real e saída ficam no rodapé. A marca usa o logo regular e a cor primária configurada, com fundos suaves derivados dela.
- O painel preserva a tipografia aprovada. A privacidade monetária persiste no navegador; atalhos abrem os formulários existentes após os dados carregarem e respeitam módulos e perfis permitidos. “Todo o período” identifica o resumo consolidado atual da API.
- Barras de produtos usam proporção ao maior valor, com mínimo visual de 4% para valores positivos. Etapas de produção mantêm suas cores e cliques; a rolagem horizontal fica restrita ao fluxo no celular.
- Implementação e arquivos: [Layout principal e painel](dashboard-shell-refresh.md).

- A tipografia foi aprovada. Ajustes tipográficos devem preservar as cores semânticas já existentes nos indicadores e a geometria das formas; não substituir todos os ícones de KPI pela cor de marca.

## Paleta por empresa — 03/12/2026

- `/platform` → Empresas → Personalizar → Identidade visual oferece cores de superfícies, textos, bordas, cabeçalho, sidebar, situações e sete etapas de produção, além das cores de marca existentes. A prévia é local; salvar persiste `profile.themeColors`, aplicado por `/api/public-config` ao recarregar. Restaurar remove os overrides sem alterar as cores de marca.
- O contrato de campos fica em `shared/theme-colors.json`; somente HEX de seis dígitos e chaves conhecidas são aceitos. O shell, componentes compartilhados, painel e produção consomem os tokens. Estilos legados com cores literais precisam usar esses mesmos tokens quando migrados.

- Correção de 03/12: sidebar resolve `themeMode` (escuro/colorido/claro) antes de aplicar `themeColors`. Editor e runtime usam a mesma resolução; a ausência de cores individuais não pode desativar o estilo escolhido.

- O grupo Menu lateral fica aberto no editor e aceita cores livres (seletor nativo ou HEX) para fundo, textos, item ativo, linhas/bordas, barra de rolagem e trilho. A prévia e a sidebar real usam os mesmos campos.

## Padronização das páginas internas — 03/12/2026

- Os estilos inline legados reutilizam `components/oryon/pageVisuals.js`, enquanto `styles/internal-pages.css` complementa os componentes compartilhados sem mudar estrutura ou handlers. Novas telas devem usar os componentes de `oryon/ui` diretamente.
- A cor de fundo da sidebar gera uma paleta harmônica; edições individuais prevalecem até uma nova escolha de fundo. As logos do cliente e Tudo no Verde compartilham o cabeçalho expandido, sem repetir o nome da empresa.
- Mapeamento, validação e lista completa de arquivos: [Padronização visual](ui-unification-2026-12-03.md).

- Ajuste de branding: por solicitação do proprietário, o topo expandido mostra somente a logo do cliente e a logo Tudo no Verde, centralizadas verticalmente; não repetir o nome da empresa acima da marca.

## Movimento e espaçamento da sidebar — 03/12/2026

- Links desktop com padding 8 × 14 px, altura de 36 px e separação de 2 px. Grupos separados por 8 px, sem títulos e com divisórias finas. Em telas móveis, alvos mínimos de 44 px. A barra fica oculta, preservando roda/gesto para alturas menores.
- Shell flex com sidebar de 268/80 px; largura em 300 ms com curva cubic-bezier(.22,1,.36,1). Rótulos, marcas e textos do rodapé permanecem montados com fade/recorte em 200 ms; ícones dos links mantêm a posição horizontal.
- Drawer e backdrop permanecem montados para animar entrada/saída. Estado, foco, inert, Escape, permissões, rotas e configuração white-label são preservados; prefers-reduced-motion desliga as transições.

- Densidade de desktop validada com todos os módulos do administrador em 1366×768, sem rolagem na navegação. Logo do cliente com 44 px no menu aberto e 32 px no recolhido.
- Pedidos exibe apenas o título, sem subtítulo. Seu toolbar usa abas na primeira linha e filtros alinhados na segunda, com padding de 16 × 20 px e campos de 40 px; datas sem caixa externa duplicada.


- Navegação atual: itens desktop de 36 px, sem títulos e com divisórias finas entre os grupos, mantendo 8 px de separação. Scrollbar fica oculta inclusive no hover, preservando roda/gesto em telas menores.

- Topo recolhido: logo centralizada na largura da sidebar e botão de expandir fora da borda direita (`right: -24px`), sem recorte. Posicionamento recuperado da versão anterior, sem alterar o menu aberto.

- Topo aberto: logo do cliente, marca Tudo no Verde e botão de recolher têm o mesmo centro vertical, formando uma única linha horizontal em desktop e mobile.

- Itens da sidebar com texto de 15 px; em desktops com pelo menos 820 px de altura, linhas de 40 px. Alturas menores mantêm 36 px para caber o menu completo, sempre sem scrollbar visível.

- Divisórias finas entre grupos restauradas, sem títulos; margem 4 px + borda 1 px + padding 3 px preservam os 8 px totais de separação. Peso e família da fonte não foram alterados.

- Respiro do topo: 25 px entre a base da logo e o primeiro item, aberto ou recolhido (padding inferior de 12 px, borda de 1 px e padding superior do nav de 12 px). Header e imagem animam a altura juntos; botões acompanham o mesmo centro. Logo do cliente tem recorte com raio de 8 px. O rodapé fica ligeiramente mais compacto em desktops abaixo de 820 px para preservar o menu completo em 1366×768.

## Ícones de navegação — 08/12/2026

- Flaticon Uicons Regular Rounded 3.3.1 em SVGs locais normalizados para 24 × 24; marca WhatsApp da família Uicons Brands. Os nomes e aliases de `Icons.jsx` permanecem iguais, incluindo os cabeçalhos que os reutilizam. Cor via `currentColor`, sem fonte de ícones nem chamadas externas em runtime.
- Somente os 25 desenhos necessários estão em `assets/uicons-rounded.json`, renderizados por `components/oryon/RoundedIcons.jsx`. Origem e mapeamento em `assets/uicons-rounded.SOURCE.md`; licença distribuída em `public/licenses/flaticon-uicons.txt`.
- Build limpo, 135 testes aprovados; navegação normal/financeira em seis larguras (12 verificações), recolhimento, drawer/Escape/foco, cor personalizada e rodapé conferidos. Nenhuma rota, permissão, consulta ou estado de negócio foi alterado.

- Botão desktop de recolher/expandir usa duas setas (Uicons Regular Rounded angle-double-left/right), mantendo rotação suave e posicionamento externo quando recolhido.

- Setas duplas do recolhimento limitadas a 14 × 14 px, preservando a área de clique e o posicionamento do botão.

- Por solicitação do proprietário, o link visível “Uicons por Flaticon” foi removido do shell compartilhado em 08/12/2026. Origem e licença dos SVGs permanecem nos arquivos técnicos.
