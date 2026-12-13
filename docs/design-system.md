# Design System do Oryon

A biblioteca é compartilhada pelas instalações Atos e PD. A identidade muda pelos tokens de marca. Contraste, estados semânticos, anatomia e comportamento dos controles seguem as mesmas regras.

- A fonte central é `client/src/styles/oryon-tokens.css`. `main.jsx` usa `appConfig.theme` para definir `data-oryon-theme` antes da montagem. `VITE_APP_THEME=monochrome` seleciona PD.
- A aparência clara ou escura é independente da identidade da empresa. O script de `index.html` e `useTheme` usam `localStorage.theme` e seguem o sistema quando não há escolha. Use os tokens de superfície, texto, borda e estado em ambos os modos.
- Nas empresas gerenciadas, `/public-config` fornece a cor principal após cada recarga. Use `--oryon-primary` junto de `--oryon-primary-text` para botões e `--oryon-accent` para links, ícones e progresso. O painel mostra a prévia do contraste sem modificar a cor salva.
- Os componentes e estilos ficam em `client/src/components/oryon/ui.jsx` e `ui.css`. A rota autenticada `/design-system` mostra as variantes em ambos os temas. Os números desse catálogo são exemplos visuais.
- O financeiro usa a biblioteca como referência. Caixa e Marketing compartilham ainda cabeçalho e filtros de período em `FinanceOverviewHeader.jsx`. A personalização já existente de cores aparece como amostra no cabeçalho e segue salva no navegador.
- Consulte o [inventário e registro de progresso](design-system-audit.md) antes de migrar uma área legada.
- A segunda rodada financeira fica em `/finance/preview`. É uma prévia autenticada e somente leitura, com os mesmos seis módulos e fontes de dados. Veja o [comparativo e a auditoria dos indicadores](financeiro-preview.md) antes de incorporar as mudanças.

## Tokens e padrões

| Grupo | Regra |
| --- | --- |
| Marca | Atos usa azul `#1d4ed8`; PD usa preto `#171717`. Use `--oryon-primary`, `--oryon-accent` e suas variantes. |
| Semântica | Sucesso, atenção, erro e informação têm pares de texto e superfície próprios. Inclua um rótulo de situação. |
| Tipografia | Inter com substitutos do sistema. H1 de 24 px/700; subtítulo de 14 px/400; seção de 16 px/600; título de cartão de 14 px/600; rótulo de KPI, coluna Kanban e cabeçalho de tabela de 11 px/600 em maiúsculas; valor de KPI de 24 px/700; metadados de 12 px. Use dígitos tabulares para números. |
| Espaçamento | Escala de 4, 8, 12, 16, 20, 24 e 32 px. |
| Controles | Altura mínima de 44 px nos fluxos móveis; ações do PageHeader de 40 px. SVGs de contorno centralizados em `Icons.jsx`, viewBox 24 × 24 e traço 1,75: cabeçalho, sidebar e KPI em 20 px; ações e campos em 16 px. Botões só de ícone exigem rótulo acessível. |
| Superfícies | Borda de 1 px; raios de 8, 12 e 16 px. Sombra discreta em superfícies e sombra dedicada para sobreposições. |
| Responsividade | Até 767 px, reduza densidade e deixe os controles quebrarem linha. Em 768–1199 px, expanda conforme a largura do conteúdo. A partir de 1200 px, priorize composição ampla. O menu legado muda em 1000 px, e a tabela financeira vira cartões até 860 px. |
| Movimento | 140 ms em feedback delicado e 200 ms em sobreposições. Aplique hover apenas com ponteiro fino e respeite `prefers-reduced-motion`. |

## Escolha dos componentes

| Necessidade | Componente e regra |
| --- | --- |
| Ações | `Button` e `IconButton`. Use um `primary` por área de decisão. `secondary` complementa, `outline` oferece ação auxiliar, `ghost` tem menor ênfase e `destructive` sinaliza risco. Passe `busy` e texto como “Salvando…” durante o envio. |
| Estrutura | `PageContainer` no shell: largura máxima de 1600 px e padding de 24 px (16 px lateral até 767 px). As páginas internas não repetem padding nem limites de largura. `PageHeader` com ícone igual ao da sidebar, container de 40 px, H1, descrição e ações; separação de 24 px do conteúdo. `SectionHeader` organiza regiões e `Card` delimita superfícies. |
| Indicadores | `KpiCard` (`MetricCard` é um alias compatível) com rótulo, valor, ícone e contexto opcional. Fundo branco, borda sutil, raio de 12 px e padding de 20 px. Indicadores acionáveis usam botão nativo. Preserve o cálculo do módulo e apresente valores indisponíveis como tal. |
| Listas | `DataTable` recebe a tabela semântica existente. `Pagination` recebe a página selecionada e o total do fluxo atual. No celular, adapte as colunas e deixe ações acessíveis. Avalie cartões para registros operacionais e rolagem localizada para matrizes. |
| Campos | `FilterBar`, `FormField`, `SearchInput`, `Input`, `Select` e `DatePicker`. Campo com rótulo, instruções junto à entrada e `aria-invalid` quando aplicável. Data usa controle nativo. |
| Alternância | `Tabs` serve para filtros segmentados de uma mesma região com `aria-pressed`. Um componente que alterna entre painéis distintos deve implementar navegação própria de abas. |
| Sobreposições | Use o `Modal` existente com `manageFocus` em novos fluxos. `Drawer` usa o mesmo modal com apresentação lateral. `Dropdown` é uma divulgação nativa com conteúdo interativo. `ConfirmDialog` pede confirmação explícita e recebe o rótulo da ação. |
| Feedback | `StatusBadge`, `ProgressBar`, `EmptyState`, `Skeleton` e `Toast`. Diferencie lista vazia, carregamento, erro de busca e sucesso. A barra é limitada visualmente a 100%; o texto pode exibir o atingimento real. Para erros, dê uma ação de recuperação quando existir. |

## Escrita e entrega

- Use português brasileiro, capitalização de frase e verbos específicos. Exemplos: “Novo pedido”, “Novo orçamento”, “Nova transação”, “Salvar alterações”, “Confirmar pagamento”, “Exportar CSV”, “Aplicar filtros” e “Limpar filtros”.
- Preserve a permissão, a validação e o fluxo de dados ao trocar a apresentação. Nunca insira dados demonstrativos em telas operacionais.
- Use `utils/format.js` para moeda BRL e contagens. Preserve os parsers de entrada de cada fluxo; a padronização é da exibição. Alertas usam `utils/swal.jsx`, que aplica os mesmos SVGs nos slots do SweetAlert.
- Confira estados de foco, envio, erro e sucesso, além do reflow nos dois temas. Para alterações com foco mobile, use 360, 390, 430, 768, 1280 e 1920 px. Use aparelho físico para avaliar teclado, gestos e safe areas.
- Em uma migração, substitua os estilos e controles locais da superfície que estiver editando. Evite criar outra variante de componente antes de avaliar o padrão existente.
