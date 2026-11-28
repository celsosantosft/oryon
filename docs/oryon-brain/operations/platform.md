# Plataforma SaaS

- O painel `/platform` usa autenticação própria por variáveis `PLATFORM_*`, independente dos cargos do ERP. Não conceder acesso global por ser admin de uma empresa.
- A plataforma é optativa e fica na instalação central da Atos. Novas empresas usam banco, uploads, chave JWT e processo separados, com roteamento pelo Host exato. Instalações existentes não são migradas pelo cadastro.
- Workers gerenciados não leem `.env` da central nem herdam suas integrações. Não servir uploads de todas as empresas por uma pasta pública compartilhada.
- Perfil empresarial é carregado em `/api/public-config`, incluindo dados para pedidos/orçamentos. Mensalidades da plataforma ficam separadas do financeiro operacional do ERP.
- Ativação, limites atuais, DNS/HTTPS e operação: `docs/platform.md`. Código em `server/platform/`; teste de isolamento em `server/test/platform.test.js`.
- O painel foi ativado em produção em `https://atosfardamentos.com.br/platform`. O proprietário troca a senha no próprio painel; o hash atualizado fica no banco da plataforma e invalida sessões anteriores.
- Publicação usa `.github/workflows/deploy-production.yml` na branch `main` e a chave SSH guardada no Actions (`DEPLOY_SSH_KEY`); o caminho do runner não indica chave disponível no Windows. Manter credenciais fora do Git e das notas.
- Atos e PD são vinculadas ao cadastro como `installation_mode=external`, lendo as configurações existentes no deploy. Não provisionar workers, mover bancos ou suspender essas instalações pelo fluxo de novas empresas. A mensalidade fica não configurada até o proprietário informar valor e vencimento; reimportar preserva a configuração de cobrança.
