# Site comercial — Tudo no Verde

Site estático independente do ERP, focado em confecções e empresas de uniformes. Sem dependências de execução, sem acesso ao banco da empresa e sem dados reais de clientes.

## Executar

```powershell
cd D:/tudonoverde-panel/site
node build.mjs
node --test site.test.mjs
node serve.mjs
```

Prévia: http://127.0.0.1:4173. `PORT` permite outra porta. Para hospedagem estática, publicar o conteúdo de `dist/`. `.openai/hosting.json` identifica a publicação no Sites.

## Conteúdo comercial

- `config.js`: totais dos planos por período e número de WhatsApp, no formato `55DDDNUMERO`.
- `index.html`: conteúdo, planos e dúvidas.
- `styles.css`: identidade visual e responsividade.
- `app.js`: navegação, abas, comparação de períodos e preparação da mensagem de interesse.

Preços confirmados pelas três capturas fornecidas pelo proprietário. Não há informação de parcelamento: o equivalente mensal é apenas comparativo. Basic contém 17 recursos e Smart 19; não atribuir módulos exclusivos sem a lista confirmada.

O WhatsApp permanece vazio até confirmação do número comercial. Nesse estado, o formulário permite copiar a mensagem, informa a pendência e não simula envio. Depois de configurar o número, ele exibe um link para o visitante revisar e enviar pelo WhatsApp. Não há cadastro automático, cobrança ou promessa de teste gratuito.

As prévias do produto são conceituais, identificadas como ilustrativas. Não são capturas das telas do ERP. Fonte Manrope hospedada localmente sob licença SIL OFL, incluída em `assets/OFL.txt`. A marca gráfica é uma proposta criada para o site.

## Acessos e domínio

O menu `Entrar` aponta à seção de acessos. O proprietário usa `https://tudonoverde.com.br/platform`; clientes acessam pelos domínios exclusivos das empresas. O site comercial não coleta senhas nem altera permissões do ERP.

O domínio `tudonoverde.com.br` permanece na VPS atual (`201.76.56.99`), com DNS na Locaweb. Não apontar o domínio ao Sites: o painel e a API precisam continuar na VPS. A prévia do Sites é independente.

A publicação é feita por `.github/workflows/deploy-tudonoverde-site.yml` a partir desta branch. O workflow compila e testa somente o site e executa `scripts/deploy-tudonoverde-site.sh`. Os arquivos são publicados em `/var/www/tudonoverde-site/releases/<commit>` com link `current`. Apenas o virtual host de Tudo no Verde é ajustado: a raiz exibe a página institucional; `/platform`, `/assets` do ERP e a API administrativa conservam as regras existentes. Os assets comerciais usam `/site-assets` para evitar conflito com o painel.

Antes de recarregar o Nginx, o script guarda sua configuração em `/var/backups/tudonoverde-site/`. Falhas restauram a configuração anterior. A verificação compara a página `/platform` e os logins da Atos e PD antes e depois, sem modificar instalações, bancos ou processos do ERP.

## Verificação

Testes automatizados cobrem valores dos seis preços, equivalentes mensais, composição da mensagem, âncoras e assets. Revisão no navegador realizada a 1440px e 390px: navegação móvel, abas e teclado, planos e seleção no formulário, dúvidas e estado sem contato. A página não exige instalação ou API do ERP.
