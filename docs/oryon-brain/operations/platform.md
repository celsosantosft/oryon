# Plataforma SaaS

- Notas fiscais são opcionais. O proprietário define `fiscalMode` por perfil gerenciado. Novas empresas começam desativadas. Acesso administrativo e produção são controles independentes. Modos e instalações externas em `docs/fiscal.md`.

- O painel `/platform` usa autenticação própria por variáveis `PLATFORM_*`, independente dos cargos do ERP. Não conceder acesso global por ser admin de uma empresa.
- O acesso a `/platform` é exclusivo do proprietário pelo endereço direto e nunca deve aparecer na navegação do ERP dos clientes, inclusive para administradores das empresas.
- A plataforma é optativa e fica na instalação central da Atos. Novas empresas usam banco, uploads, chave JWT e processo separados, com roteamento pelo Host exato. Instalações existentes não são migradas pelo cadastro.
- Workers gerenciados não leem `.env` da central nem herdam suas integrações. Não servir uploads de todas as empresas por uma pasta pública compartilhada.
- Perfil empresarial é carregado em `/api/public-config`, incluindo dados para pedidos/orçamentos. Mensalidades da plataforma ficam separadas do financeiro operacional do ERP.
- Ativação, limites atuais, DNS/HTTPS e operação: `docs/platform.md`. Código em `server/platform/`; teste de isolamento em `server/test/platform.test.js`.
- O painel foi ativado em produção em `https://atosfardamentos.com.br/platform`. O proprietário troca a senha no próprio painel; o hash atualizado fica no banco da plataforma e invalida sessões anteriores.
- Publicação usa `.github/workflows/deploy-production.yml` na branch `main` e a chave SSH guardada no Actions (`DEPLOY_SSH_KEY`); o caminho do runner não indica chave disponível no Windows. Manter credenciais fora do Git e das notas.
- A versão publicada na `main` usa a skill `oryon-platform-admin` e o painel em quatro seções, com editor em drawer e preview. Conferir essa versão antes de alterar o painel em branches antigos do financeiro.
- Atos e PD mantêm `installation_mode=external`, sem mover bancos ou recriar usuários. Branding e acesso usam o perfil ligado por `server/.env.branding`; a reimportação preserva personalização e cobrança. Suspensão é manual, e `/platform` permanece acessível para o proprietário reativar o ERP central.
- Geração mensal é idempotente; recebimentos usam data de pagamento em Fortaleza. WhatsApp somente abre/copia mensagens por ação do proprietário. Backups do deploy incluem bancos consistentes, perfis, chaves e arquivos da plataforma.
