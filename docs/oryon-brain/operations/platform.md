# Plataforma SaaS

- O painel `/platform` usa autenticação própria por variáveis `PLATFORM_*`, independente dos cargos do ERP. Não conceder acesso global por ser admin de uma empresa.
- A plataforma é optativa e fica na instalação central da Atos. Novas empresas usam banco, uploads, chave JWT e processo separados, com roteamento pelo Host exato. Instalações existentes não são migradas pelo cadastro.
- Workers gerenciados não leem `.env` da central nem herdam suas integrações. Não servir uploads de todas as empresas por uma pasta pública compartilhada.
- Perfil empresarial é carregado em `/api/public-config`, incluindo dados para pedidos/orçamentos. Mensalidades da plataforma ficam separadas do financeiro operacional do ERP.
- Ativação, limites atuais, DNS/HTTPS e operação: `docs/platform.md`. Código em `server/platform/`; teste de isolamento em `server/test/platform.test.js`.
- Atos e PD são vinculadas ao cadastro como `installation_mode=external`, lendo as configurações existentes no deploy. Não provisionar workers, mover bancos ou suspender essas instalações pelo fluxo de novas empresas. A mensalidade fica não configurada até o proprietário informar valor e vencimento; reimportar preserva a configuração de cobrança.
