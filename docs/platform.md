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

O painel identifica esses vínculos como `Instalação existente`, oferece acesso ao sistema e configuração de mensalidade. Sem valor/vencimento informados, mostra `Mensalidade não configurada` e não permite gerar cobranças. Alteração de marca e suspensão continuam sob administração da instalação existente; a API impede executar nelas o provisionamento e as ações exclusivas dos workers gerenciados.

As empresas iniciam sob demanda após reinício da central. Cada empresa ativa ocupa um processo Node e memória própria; dimensionar o servidor conforme a quantidade. O ciclo de vida é gerenciado pela central, sem criar PM2 por cliente. Ao encerrar a central, os filhos são encerrados. A aplicação precisa de permissão para gravar PLATFORM_DATA_DIR e executar seu próprio Node.

Alterações de dados e logo passam a valer ao recarregar o sistema do cliente; pedidos/orçamentos impressos e imagens compartilhadas usam o perfil carregado. Sem logo, usar o nome da empresa, sem herdar a marca da Atos. Cor personalizada afeta tokens compartilhados e documentos; telas legadas com cores fixas ainda exigem migração para os tokens.

Uma falha na inicialização deixa o cadastro como pendente. `Retomar criação` preserva os dados existentes e não redefine a senha de um administrador já criado. Não excluir pastas para tentar novamente.

## Mensalidades

O proprietário registra uma competência por empresa; repetir a ação não duplica a cobrança. Valores são persistidos em centavos, com vencimento entre 1 e 28 para existir em todos os meses. Cada cobrança conserva seu valor mesmo se o contrato mudar depois. A confirmação registra data e responsável pelo recebimento integral. O painel diferencia receita mensal contratada e cobranças vencidas. A data de vencimento é comparada no fuso de Fortaleza.

Não há débito, Pix, boleto, notificações nem emissão automática recorrente nesta versão. Suspensão é uma ação explícita e não é disparada por atraso. O financeiro da assinatura está em banco separado do financeiro operacional das empresas. Cobranças permanecem no histórico após suspensão.

## Operação e verificação

Fazer backup da instalação Atos e de todo PLATFORM_DATA_DIR, incluindo platform.sqlite, bancos das empresas, perfis, uploads e chaves, com acesso restrito e cópia consistente de SQLite. Não versionar esse diretório. Para atualizações, encerrar a central antes de trocar o código; os workers voltam sob demanda. Validar restauração em ambiente isolado antes de migrações de produção.

O workflow de produção cria backups de Atos e PD antes da atualização, verifica o SQLite restaurado e guarda cópias criptografadas como artefato por sete dias. `PRODUCTION_BACKUP_ENCRYPTION_KEY` fica nos segredos do Actions. A ativação inicial pode receber `PLATFORM_OWNER_EMAIL` e `PLATFORM_BOOTSTRAP_PASSWORD` dos segredos do Actions; o runner transfere somente a configuração com hash para a instalação Atos, preservando qualquer configuração existente. Remover o segredo de senha temporária após confirmar a ativação. Não exportar a chave SSH de publicação do Actions.

`node --test server/test/platform.test.js` verifica provisionamento real de duas empresas, acesso, tokens e arquivos isolados, atualização de identidade, competência idempotente, pagamento e suspensão. Os testes usam pastas temporárias e encerram os processos ao terminar.

Verificação em 28/11/2026: 97 testes de servidor e 123 de frontend passaram no workspace; compilação e testes de servidor também passaram na cópia isolada do conteúdo selecionado para commit. O navegador confirmou cadastro real, persistência do valor de R$ 149,90, registro e pagamento de mensalidade. O painel foi conferido sem overflow em 360, 390, 430, 768, 1280 e 1920 px, nos temas Atos e PD. Lint dos arquivos novos da página e configuração passou. Essa verificação não constitui ativação em produção nem teste em aparelho físico.
