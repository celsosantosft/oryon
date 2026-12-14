# Plataforma SaaS

- O Checkout Pro via Orders paga uma cobrança já gerada em Meu plano. A baixa exige webhook assinado, consulta da order vinculada à cobrança e crédito integral em BRL. O ambiente de teste não dá baixa. O gateway é habilitado por instalação.
- Notas fiscais são opcionais. O proprietário define `fiscalMode` diretamente em Empresas → Notas fiscais, inclusive nas instalações externas vinculadas. A escolha explícita (`fiscalControl=owner`) prevalece sobre o modo automático e independe do recurso de contas financeiras. Nenhuma ativação em lote. Novas empresas começam desativadas. Acesso administrativo e produção são controles independentes. Modos e instalações externas em `docs/fiscal.md`.

- O painel `/platform` usa autenticação própria por variáveis `PLATFORM_*`, independente dos cargos do ERP. Não conceder acesso global por ser admin de uma empresa.
- O acesso a `/platform` é exclusivo do proprietário pelo endereço direto e nunca deve aparecer na navegação do ERP dos clientes, inclusive para administradores das empresas.
- A plataforma é optativa e fica na instalação central da Atos. Novas empresas usam banco, uploads, chave JWT e processo separados, com roteamento pelo Host exato. Instalações existentes não são migradas pelo cadastro.
- Workers gerenciados não leem `.env` da central nem herdam suas integrações. Não servir uploads de todas as empresas por uma pasta pública compartilhada.
- Perfil empresarial é carregado em `/api/public-config`, incluindo dados para pedidos/orçamentos. Mensalidades da plataforma ficam separadas do financeiro operacional do ERP.
- Ativação, limites atuais, DNS/HTTPS e operação: `docs/platform.md`. Código em `server/platform/`; teste de isolamento em `server/test/platform.test.js`.
- Atos e PD mantêm `installation_mode=external`: seus bancos e usuários não são movidos nem recriados. Branding e acesso usam o perfil público ligado por `server/.env.branding`; reimportar preserva personalização e cobrança. O painel do proprietário permanece acessível mesmo se o ERP central for suspenso.
- Mensalidade indefinida, isenção, teste e suspensão são estados distintos. A geração mensal é idempotente; recebimentos usam a data de pagamento em Fortaleza, separada da confirmação administrativa. WhatsApp só abre/copia cobrança por ação do proprietário.
- Logos e favicons ficam em arquivos públicos versionados, separados dos bancos. SVG é rasterizado com validação; backups do deploy incluem toda a plataforma, com snapshots consistentes de cada SQLite.
- Meu plano é exclusivo do administrador da empresa. A consulta usa a instalação vinculada ao perfil para exibir a mensalidade e a cobrança em aberto mais antiga. O Pix vem das configurações da plataforma e a baixa continua no painel do proprietário.
- Planos definem módulos; exceções por empresa prevalecem sobre o plano e independem dos cargos da equipe. Empresas sem plano conservam o acesso completo até configuração explícita. Alterar um plano propaga recursos sem mudar mensalidades. Menu e páginas usam as mesmas regras, e a API verifica o perfil do servidor a cada requisição; leituras compartilhadas necessárias a módulos habilitados continuam disponíveis.
- Periodicidade da assinatura é independente dos módulos: mensal, trimestral ou anual. O valor é o total do período, com mês inicial obrigatório nos ciclos de 3/12 meses. Cobranças preservam seu ciclo original e não podem sobrepor períodos já cobrados. MRR usa o equivalente mensal; instalações anteriores continuam mensais.
- Cada plano pode ter preços de catálogo por ciclo, opcionais e distintos de valores negociados por empresa. Selecionar plano/ciclo no editor preenche o preço; editar o catálogo preserva contratos e cobranças emitidas. Recursos completos aparecem apenas no editor do plano; os cartões mostram preço da categoria e contagens.

- A personalização por empresa inclui `profile.themeColors`: contrato validado em `shared/theme-colors.json`, salvo pela rota de branding e aplicado em runtime pelo public-config. `{}` restaura tokens padrão; omitir o campo preserva a paleta existente.

- A sessão do proprietário persiste separada da sessão ERP no navegador e encerra após 4h sem interação; refresh da página restaura a sessão válida. Tokens da plataforma duram 4h e renovam durante uso ativo, preservando invalidação por troca de senha.
- O seletor `themeMode` define o preset real da sidebar, inclusive perfis antigos sem `themeColors`; cores individuais prevalecem sobre o preset.
