---
name: oryon-design-system
description: Aplicar e revisar o Design System do Oryon em telas, formulários, tabelas, modais e navegação. Usar para manter as identidades Atos e PD, o padrão mobile e a apresentação do financeiro.
---

# Design System do Oryon

1. Leia `AGENTS.md`, `docs/oryon-brain/INDEX.md` e `docs/design-system.md`. Abra o registro mais recente apenas para a área em trabalho.
2. Procure primeiro o componente em `client/src/components/oryon/ui.jsx`, os ícones em `client/src/components/Icons.jsx` e os tokens em `client/src/styles/oryon-tokens.css`. Reutilize a estrutura, os estados e os controles existentes antes de adicionar uma variante.
3. A Atos usa o tema azul e a PD, o tema preto. As duas compartilham componentes, espaçamentos e cores semânticas. Use nomes de status, valores em pt-BR e foco visível. Preserve regras financeiras e a origem de cada indicador ao mudar rótulos.
4. Na revisão do financeiro, use a rota autenticada `/finance/preview` para avaliar mudanças de apresentação antes de substituir as rotas oficiais. A prévia consulta os mesmos dados e deve permanecer somente leitura, inclusive para importações automáticas de cache. Valide ao menos foco, teclado, estados vazios e reflow em ambos os temas.
5. Atualize o registro de progresso com arquivos, evidências e lacunas relevantes. Siga a autorização da tarefa para commit, push e deploy.
