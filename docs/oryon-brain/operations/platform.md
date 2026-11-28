# Plataforma SaaS

- O painel `/platform` usa autenticação própria por variáveis `PLATFORM_*`, independente dos cargos do ERP. Não conceder acesso global por ser admin de uma empresa.
- A plataforma é optativa e fica na instalação central da Atos. Novas empresas usam banco, uploads, chave JWT e processo separados, com roteamento pelo Host exato. Instalações existentes não são migradas pelo cadastro.
- Workers gerenciados não leem `.env` da central nem herdam suas integrações. Não servir uploads de todas as empresas por uma pasta pública compartilhada.
- Perfil empresarial é carregado em `/api/public-config`, incluindo dados para pedidos/orçamentos. Mensalidades da plataforma ficam separadas do financeiro operacional do ERP.
- Ativação, limites atuais, DNS/HTTPS e operação: `docs/platform.md`. Código em `server/platform/`; teste de isolamento em `server/test/platform.test.js`.
