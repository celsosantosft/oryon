# Auditoria e progresso do Design System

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

## Frontend fiscal — 02/12/2026

- `client/src/pages/Fiscal.jsx` e `Fiscal.css`: espaçamento do cabeçalho alinhado ao shell, aviso de ambiente organizado, histórico com título/atualização/tipo de nota na mesma superfície, configurações agrupadas por fieldsets e rodapés de formulário alinhados. A tabela ganha leitura em cartões até 860 px, com rótulos e ações visíveis. Componentes, ícones e tokens compartilhados preservam Atos/PD.
- A skill existente `.agents/skills/oryon-design-system/SKILL.md` foi incorporada ao versionamento do projeto. Backend, permissões, cálculos, endpoints e payloads fiscais não foram alterados.
- Verificação: 126 testes de frontend, lint de `Fiscal.jsx`, build e detector visual aprovados. Browser com cópia isolada do banco local, gravações e requisições externas bloqueadas: 24 verificações de histórico vazio/configuração em Atos/PD a 360, 390, 430, 768, 1280 e 1920 px; sem transbordamento ou erros de renderização. Conferidos seleção NF-e/NFS-e, foco por teclado e recuperação de falha de consulta.
- Lacunas: a base consultada não tinha notas nem configuração fiscal; lista preenchida e formulário de rascunho não foram exercitados nesta rodada. Validação em aparelho físico permanece pendente.

### Adaptação da referência de configuração fiscal

- A referência HTML fornecida pelo usuário orientou a distribuição do formulário: empresa/endereço e ambiente/numeração na coluna principal; certificado A1 lateral e sticky a partir de 1200 px. Campos têm proporções adequadas ao conteúdo; NF-e e DPS possuem grupos próprios. Navegação de seções com links nativos e foco explícito usa apenas a situação persistida. Cabeçalho, ícones, controles e cores continuam no design system compartilhado.
- Seleção de arquivo com nome visível, limite de 48 KB informado e foco no controle nativo; opção de mostrar/ocultar senha. Estados de instalação e validade usam a resposta da API. Backend, payloads, validações e permissões preservados; ações e dados simulados da referência não foram incorporados.
- Verificados 126 testes, lint da página, build e detector sem ocorrências. Repetidas as 24 verificações de layout; conferidos também os campos móveis em largura completa, grupos de numeração e certificado em ambos os temas, foco dos atalhos, formulário obrigatório, produção indisponível quando bloqueada pela API, seletor de arquivo por teclado, nome longo, alternância de senha, status pendente durante edição e certificado lateral durante rolagem.
- Os testes de navegador bloquearam gravações e tráfego externo. Instalação real de certificado e estados fiscais persistidos continuam fora desta validação visual.

## 13/12/2026 — Aparência clara e escura

- Alternância compartilhada na navegação do ERP, WhatsApp e painel da plataforma. Preferência no navegador, com aplicação antes da montagem. Tokens em `oryon-tokens.css`, regras de navegação e sobreposições em `theme.css`, contraste em `brandColors.js`.
- Build e 128 testes passaram. ESLint dos arquivos alterados manteve os mesmos 110 diagnósticos anteriores. Chrome local com respostas isoladas e estados vazios, sem gravações externas. Verificados menu e alternância em 360, 390, 430, 768, 1280 e 1920 px, persistência, mudança do sistema, modal, prévia do painel e cores claras e escuras.
- Sem conferência em aparelho físico, com dados de produção ou comparação visual exaustiva de todos os estados.
