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

O menu `Entrar` aponta à seção de acessos com links para a autenticação existente: sistema em `https://atosfardamentos.com.br/login` e proprietário em `https://atosfardamentos.com.br/platform`. O site comercial não coleta senhas nem altera permissões do ERP.

O domínio confirmado pelo proprietário é `tudonoverde.com.br`. Em 04/12/2026, o cadastro do domínio no Sites está pendente de validação DNS na Locaweb. O domínio ainda redireciona à rota `/platform` da configuração anterior. A ativação requer substituir o A da raiz por `162.159.143.30` e `172.66.3.26` e cadastrar os TXT retornados pela ferramenta de domínios. Preservar MX e demais registros de e-mail. As instruções exatas de validação podem ser recuperadas por `list_custom_domains` para o projeto de `.openai/hosting.json`.

## Verificação

Testes automatizados cobrem valores dos seis preços, equivalentes mensais, composição da mensagem, âncoras e assets. Revisão no navegador realizada a 1440px e 390px: navegação móvel, abas e teclado, planos e seleção no formulário, dúvidas e estado sem contato. A página não exige instalação ou API do ERP.
