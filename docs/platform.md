# Painel do desenvolvedor

A rota `/platform` tem autenticação própria e controla empresas assinantes. O ERP atual da Atos continua com seu banco e suas integrações. A configuração da plataforma é optativa: sem as variáveis, a API do painel responde 503 e as rotas existentes continuam funcionando.

## Ativação

No servidor central, configurar as variáveis de `deploy/platform.env.example`. Gerar um segredo exclusivo de pelo menos 32 caracteres e um hash bcrypt de uma senha forte para o proprietário. Não reutilizar JWT_SECRET do ERP. A senha em texto puro não fica no cadastro; o painel recebe somente o hash no ambiente do servidor. Reiniciar o processo central com as variáveis atualizadas.

Alternativamente, na primeira ativação, executar `node scripts/configure-platform.cjs EMAIL atosfardamentos.com.br /var/lib/oryon/platform-data`. O comando gera a senha temporária, exige a troca no primeiro acesso e grava somente hash/segredo em `server/.env.platform` com permissão 600. A senha temporária é exibida uma vez no terminal de administração. Esse arquivo é ignorado pelo Git e carregado pelo servidor depois dos arquivos `.env` habituais; variáveis já definidas prevalecem. O comando se recusa a substituir configuração ou banco existentes. Incluir `server/.env.platform` nos backups protegidos da instalação.

O login é independente dos administradores de cada empresa. O token do painel dura duas horas, fica apenas na memória da página e é descartado ao fechar ou atualizar. Administradores do ERP não ganham acesso ao painel por seu cargo.

`PLATFORM_REQUIRE_PASSWORD_CHANGE=1` exige trocar a senha temporária antes de administrar empresas. O proprietário também pode usar `Alterar senha` a qualquer momento, informando a senha atual. A nova senha é persistida como bcrypt em `owner_credentials` no banco da plataforma e invalida os tokens anteriores. O hash do ambiente é usado apenas no primeiro acesso; reiniciar o servidor não restaura a senha temporária.

## Cadastro e provisionamento

Informar identificador, domínio, razão social, nome fantasia, CNPJ, endereço, contato, cor, mensalidade, vencimento e administrador inicial. A criação prepara banco SQLite, pasta de uploads, perfil e chave JWT exclusivos e inicia um processo de ERP em loopback. As senhas iniciais são armazenadas como bcrypt; não são retornadas nem registradas na auditoria. O proprietário entrega o acesso inicial ao responsável por canal apropriado. Convites por e-mail e recuperação de senha não fazem parte desta versão.

Os processos reutilizam o mesmo código do servidor. Não herdam `.env`, contas financeiras de exemplo, integrações da Atos nem credenciais da plataforma. O central encaminha as requisições pelo Host exato cadastrado, inclusive uploads e portais. Domínios desconhecidos são rejeitados quando a plataforma está ativa. O Nginx precisa preservar `proxy_set_header Host $host`; não servir `/api/uploads` diretamente de uma pasta compartilhada.

WhatsApp/Evolution permanece desativado nos workers gerenciados nesta versão, até haver configuração individual das integrações. Não conectar empresas novas à instância Evolution da Atos por padrão.

Domínio/DNS, certificado HTTPS e virtual host precisam apontar para o servidor central; não são criados pela aplicação. Os domínios de clientes devem servir o mesmo `client/dist` da central e encaminhar `/api/` à porta da central. Para vários subdomínios, DNS e certificado wildcard podem ser preparados uma vez pelo operador. `PLATFORM_HOST_ALIASES` reserva aliases adicionais da Atos para evitar conflitos. Não cadastrar instalações existentes da PD ou da Atos como novas empresas: este fluxo cria ambientes vazios e não migra seus dados.

Atos e PD aparecem no cadastro central por vínculo com as instalações existentes. O deploy executa `scripts/register-existing-installations.cjs` após atualizar ambas: lê apenas configurações públicas de cada instalação e confere seu banco em modo somente leitura. A importação é idempotente, preserva mensalidades já configuradas, verifica conflitos e faz uma cópia consistente do banco do painel antes de registrar. Não cria usuários, bancos ou uploads novos para elas. Cada uma continua com seu domínio, PM2, banco, marca e integrações atuais.

Atos e PD continuam identificadas como instalações existentes, com seus bancos e usuários originais. O registro grava somente seu perfil público em `PLATFORM_DATA_DIR/companies/<slug>/profile.json` e o vínculo `server/.env.branding` com `APP_PROFILE_PATH`. Depois do primeiro restart, alterações de marca e acesso passam a valer dinamicamente. Reimportações preservam um perfil já personalizado (`brandingManaged`). O provisionamento de outro worker continua bloqueado para essas instalações.

O proprietário usa as seções Visão geral, Empresas, Planos e recursos, Mensalidades e Configurações. Empresas têm tabela com filtros e ações; cadastro e edição usam um drawer com abas de dados, identidade, plano e administrador. A identidade inclui logo principal, variante para fundo escuro, favicon, nome do sistema, duas cores e estilo da sidebar. O preview é apenas uma representação visual dos controles, sem registros operacionais demonstrativos.

Uploads ficam em `PLATFORM_DATA_DIR/assets/<slug>/`, com nomes versionados e limite de 2 MB. PNG, JPEG, WebP e SVG são decodificados e gravados como PNG; SVG com conteúdo ativo ou referências externas é rejeitado. Favicons PNG usam canvas 32 × 32; ICO é validado por estrutura. `/api/platform-assets` serve somente imagens públicas, com CORS/CORP para uso entre os domínios das empresas. O navegador carrega branding em `/api/public-config` (alias `/api/public/branding`) e aplica CSS variables, título e favicon. As rotas administrativas mantêm `/api/platform` para compatibilidade com o Nginx existente.

As empresas iniciam sob demanda após reinício da central. Cada empresa ativa ocupa um processo Node e memória própria; dimensionar o servidor conforme a quantidade. O ciclo de vida é gerenciado pela central, sem criar PM2 por cliente. Ao encerrar a central, os filhos são encerrados. A aplicação precisa de permissão para gravar PLATFORM_DATA_DIR e executar seu próprio Node.

Alterações de dados e logo passam a valer ao recarregar o sistema do cliente; pedidos/orçamentos impressos e imagens compartilhadas usam o perfil carregado. Sem logo, usar o nome da empresa, sem herdar a marca da Atos. Cor personalizada afeta tokens compartilhados e documentos; telas legadas com cores fixas ainda exigem migração para os tokens.

Uma falha na inicialização deixa o cadastro como pendente. O menu de ações abre a aba Administrador para retomar a criação. Informar os mesmos dados iniciais: a retomada preserva os dados existentes e não redefine uma senha já criada. Falha de upload depois da criação permite corrigir a imagem e salvar sem duplicar a empresa.

## Mensalidades

### Periodicidade da assinatura

Na aba **Plano e cobrança** da empresa, escolha **Mensal**, **Trimestral** ou **Anual** e informe o **valor total do período**. Para trimestral/anual, defina também o mês da primeira cobrança; o dia de vencimento continua entre 1 e 28. Não há desconto automático: o proprietário informa o preço contratado.

**Gerar cobranças do mês** considera somente os ciclos que começam na competência escolhida. Exemplo: um trimestral iniciado em novembro gera em novembro, fevereiro, maio e agosto. Não são enviados pagamentos ou mensagens automaticamente. A geração é idempotente e impede sobreposição com cobranças anteriores, inclusive após uma troca de periodicidade. Cobranças já emitidas preservam valor, vencimento e ciclo.

O banco conserva `monthly_cents` por compatibilidade; ele representa o total do ciclo. `billing_cycle` e `billing_start_period` ficam na empresa, e cada cobrança guarda seu próprio `billing_cycle`. Dados anteriores recebem ciclo mensal. MRR divide o valor contratado por 1, 3 ou 12; recebimentos e inadimplência continuam usando os valores integrais reais. **Meu plano**, a tabela e as mensagens exibem o ciclo e a cobertura correta.

Validação: `server/test/platform-billing.test.js` verifica calendário, virada do ano, geração, troca de ciclo, preservação do histórico e concorrência. `client/src/utils/platformDomain.test.js` confere MRR, valor integral e textos de período. A interface reutiliza os controles compartilhados do design system.

### Recursos incluídos

A página **Planos e recursos** apresenta cartões compactos com as categorias **Mensal**, **Trimestral** e **Anual**. O cartão mostra o preço da categoria selecionada, quantidade de recursos e empresas vinculadas. A lista completa de recursos fica somente em **Editar**.

No editor, defina o valor total de cada ciclo. Um campo vazio é **não definido**; zero é um valor definido. Os preços ficam em `plans.prices` (JSON em centavos). Ao escolher plano ou periodicidade no editor da empresa, o preço do catálogo preenche o valor, que pode ser ajustado por negociação. Editar preços do plano não reajusta empresas já vinculadas nem cobranças existentes. Clientes não recebem a tabela interna de preços no perfil público.

Em **Planos e recursos → Novo plano**, informe o nome (por exemplo, Básico) e marque os módulos incluídos. Em **Empresas → Mais ações → Plano e recursos**, escolha o plano da empresa. Cada recurso pode **Herdar**, **Liberar para esta empresa** ou **Bloquear para esta empresa**. As exceções prevalecem sobre o plano, inclusive quando ele é editado. A seleção pode ser feita já no cadastro de uma nova empresa. Mensalidades e vencimentos continuam configurados individualmente; mudar o plano não altera cobranças.

Sem plano, a empresa mantém todos os módulos atuais, com possibilidade de exceções individuais. O catálogo em `shared/modules.json` reúne 19 seções reais, incluindo as seis seções financeiras. O nome do plano aparece no menu do ERP do cliente. O painel do proprietário continua fora dessa navegação.

O menu oculta os recursos bloqueados e `ModuleGate` impede abrir suas páginas e prévias diretamente. A API verifica `subscription.modules` no perfil do servidor a cada requisição, sem depender do token ou de valores enviados pelo cliente. Alterações valem imediatamente para novas requisições; a navegação é atualizada ao recarregar a página. Os cargos existentes continuam sendo verificados. Se o painel inicial estiver bloqueado, a entrada leva ao primeiro módulo permitido para o cargo.

Módulos compartilham registros: pedidos precisam consultar clientes/produtos/malhas, produção precisa consultar pedidos, e as telas financeiras compartilham transações e contas. Essas leituras e o cadastro rápido de cliente no pedido/orçamento/criação acompanham a tela habilitada, mesmo quando a seção de cadastro está oculta. Editar/excluir cadastros e as demais ações continuam exigindo seus módulos. As regras ficam em `server/platform/moduleAccess.js`; conversões entre pedido e orçamento exigem os dois módulos. Integrações que já precisavam de configuração por empresa continuam dependendo dela.

Validação desta entrega (02/12/2026): testes de propagação, exceções, reimportação Atos/PD, isolamento e bloqueio com workers reais em `server/test/platform-plans.test.js`, `platform-existing.test.js` e `platform.test.js`. A interface usa os controles compartilhados do design system e os tokens existentes.

`Gerar cobranças do mês` cria a competência para empresas ativas, provisionadas, com mensalidade configurada e cobrança ativa. Empresas isentas, em teste, suspensas ou sem valor definido são excluídas. Repetir não duplica a cobrança. Valores são persistidos em centavos, com vencimento entre 1 e 28. Cada cobrança conserva seu valor mesmo se o contrato mudar depois.

A baixa registra data de pagamento, método, observação, data de confirmação e responsável. O KPI Recebido no mês usa a data de pagamento em Fortaleza; MRR representa somente contratos ativos configurados, e adimplência usa as cobranças da competência atual. Os alertas incluem valores vencidos e vencimentos em até cinco dias. A tolerância ajuda a priorizar alertas; não causa bloqueio automático.

A chave Pix e o template ficam em Configurações, junto dos padrões de novo cadastro e da troca de senha. Cobrar no WhatsApp apenas abre `wa.me` com a mensagem, ou copia o texto, por ação explícita do proprietário; não dispara notificações em segundo plano nem movimenta dinheiro. A suspensão manual preserva dados e mostra uma tela de regularização no cliente. Na instalação central, `/platform`, branding e seus endpoints administrativos continuam disponíveis para reativação, evitando bloquear o proprietário fora do painel.

## Operação e verificação

Fazer backup da instalação Atos e de todo PLATFORM_DATA_DIR, incluindo platform.sqlite, bancos das empresas, perfis, uploads e chaves, com acesso restrito e cópia consistente de SQLite. Não versionar esse diretório. Para atualizações, encerrar a central antes de trocar o código; os workers voltam sob demanda. Validar restauração em ambiente isolado antes de migrações de produção.

O workflow cria backups de Atos, PD e de toda a plataforma antes da atualização. Os bancos da plataforma usam snapshots SQLite consistentes via `VACUUM INTO`; perfis, chaves e arquivos também são preservados, excluindo snapshots antigos. O SQLite das instalações é restaurado e verificado, e as cópias são criptografadas como artefato por sete dias. `PRODUCTION_BACKUP_ENCRYPTION_KEY` fica nos segredos do Actions. A ativação inicial pode receber `PLATFORM_OWNER_EMAIL` e `PLATFORM_BOOTSTRAP_PASSWORD`; o runner transfere somente a configuração com hash para a instalação Atos, preservando configuração existente. Remover o segredo de senha temporária após confirmar a ativação. Não exportar a chave SSH do Actions.

A interface usa `lucide-react` e os componentes compartilhados do Oryon. O azul `#0056B3` é local ao painel administrativo; não altera os tokens globais de Atos/PD. A skill pessoal `oryon-platform-admin` reúne o briefing e as regras de integração. Na revisão visual, verificar desktop 1440 px, celular 390 px, drawer, foco, navegação por teclado, upload persistente e aplicação de branding em um cliente isolado.

`node --test server/test/platform.test.js` verifica provisionamento real de duas empresas, acesso, tokens e arquivos isolados, atualização de identidade, competência idempotente, pagamento e suspensão. Os testes usam pastas temporárias e encerram os processos ao terminar.

Verificação da reformulação em 28/11/2026: compilação, testes de servidor/frontend e lint dos novos componentes passaram. O navegador conferiu baixa com data/método, geração idempotente de competência, configurações, preview de cor, upload de logo com persistência após recarregar e criação real de um cliente isolado, incluindo logo, título, CSS variables e favicon aplicados no login. Foram conferidos 360, 390, 430, 768, 1280, 1440 e 1920 px, além de Ctrl+K, menu de ações, Escape e drawer mobile. Os registros usados nessa verificação são isolados e não são inseridos na produção. A validação não substitui teste em aparelho físico.

## Mercado Pago em Meu plano

Para oferecer Pix com QR Code na tela, use uma aplicação Checkout Transparente via Orders com Pix disponível. Configure `MERCADO_PAGO_PIX_ACCESS_TOKEN` e `MERCADO_PAGO_PIX_WEBHOOK_SECRET` como Secrets do deploy e selecione `orders_v2` para `https://<domínio-da-instalação>/api/my-plan/mercado-pago/pix/webhook`. O Pix permanece em teste até o deploy receber os dois secrets de produção. Uma cobrança reutiliza o pagamento vigente por ambiente. Ao trocar o método, o sistema cancela a ordem pendente no provedor antes de gerar outra. Ordens expiradas, canceladas ou com falha são substituídas no mesmo clique.

Configure `MERCADO_PAGO_ACCESS_TOKEN` e `MERCADO_PAGO_WEBHOOK_SECRET` no ambiente privado do servidor da instalação. Use uma aplicação Checkout Pro via Orders e configure o evento `orders_v2` para `https://<domínio-da-instalação>/api/my-plan/mercado-pago/webhook`. Use uma aplicação ou configuração de notificações que entregue o evento no domínio da instalação que criou a order.

Comece com as credenciais de teste. O modo de teste permite abrir o checkout, sem baixar cobranças operacionais. Após validar o webhook de teste, configure o webhook no ambiente de produção da aplicação e salve os secrets `MERCADO_PAGO_PIX_PRODUCTION_ACCESS_TOKEN` e `MERCADO_PAGO_PIX_PRODUCTION_WEBHOOK_SECRET`. Com ambos presentes, o deploy ativa `MERCADO_PAGO_PIX_LIVE=1`; Checkout Pro de teste fica oculto enquanto o Pix real estiver habilitado. Mantenha os segredos fora do Git. Reembolsos e contestações devem ser conciliados pelo responsável financeiro.

O cartão recorrente usa uma aplicação de Assinaturas e um checkout hospedado pelo Mercado Pago. Para validar em uma instalação isolada, configure `MERCADO_PAGO_SUBSCRIPTIONS_ACCESS_TOKEN` e `MERCADO_PAGO_SUBSCRIPTIONS_WEBHOOK_SECRET` no ambiente privado. Use `/api/my-plan/mercado-pago/subscriptions/webhook` no domínio da instalação que abriu a autorização e habilite os eventos de assinatura e pagamento recorrente. O modo de teste registra a autorização de teste, sem baixar faturas operacionais. O modo real exige `MERCADO_PAGO_SUBSCRIPTIONS_LIVE=1` e a configuração do webhook de produção. O deploy padrão ainda não provisiona essas credenciais.

O cartão começa na primeira fatura pendente com vencimento a partir de hoje, valor e ciclo iguais aos configurados. Um Pix real já iniciado para a fatura impede adesão pelo cartão. Ao iniciar a autorização real, o sistema reserva as cobranças para o cartão até que o Mercado Pago confirme o cancelamento. O ERP só baixa a competência correspondente após confirmar o pagamento integral no provedor.
