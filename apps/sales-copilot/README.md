# AI Sales Copilot

CRM de uso individual com terminal, Telegram ou Discord, worker local e Postgres no Neon. Veja o [plano de implementação](../../docs/automated-client-prospect/IMPLEMENTATION_PLAN.md).

## Guia de uso no Discord

Rode `pnpm.cmd --filter @portfolio/sales-copilot crm run` na raiz do projeto. No canal privado, abra `/menu` para prospectar, avaliar um negócio, ver a fila, consultar as tarefas de hoje e abrir o resumo. O `/guia` traz o passo a passo e um botão para o menu.

1. **Buscar.** Use `/prospectar` para ver os resultados da rodada ou `/leads` para abrir a fila. Use **Anterior** e **Próxima** para navegar.
2. **Revisar.** Leia a evidência no card. Use **Fonte** para abrir a página original e **Dossiê** para ver o contexto. Clique em **Aprovar** se o fato sustentar a abordagem ou em **Rejeitar** para tirar a oportunidade da fila.
3. **Abordar.** Clique em **Mensagem** no card aprovado. O agente usa a evidência aprovada para escrever o primeiro contato. Revise, copie e envie pelo WhatsApp Business.
4. **Acompanhar.** Depois de enviar, clique em **Registrar contato** no card ou abaixo da mensagem gerada e escreva um resumo breve, como *Perguntei como organizam os pedidos de orçamento*. O Copilot agenda um lembrete em 3 dias úteis às 9h. Se você combinou outro horário, preencha a data de retorno no horário de Maceió. Use `/hoje` para ver o que está vencido ou próximo.

O botão **Ações** mostra o que está disponível em cada etapa. Você pode analisar uma resposta com IA, registrar uma resposta ou proposta, remarcar retorno, marcar como ganho ou perdido, descartar com motivo e confirmar um pedido de não contato. Ao salvar, o bot volta à lista e mostra o resultado no próprio Discord. **Tarefas de hoje** abre os cards das próximas ações, e os lembretes do bot têm botões para abrir o dossiê ou as tarefas.

Para avaliar um negócio que você encontrou por conta própria em Maceió, use `/avaliar`. Preencha `negocio` com o nome e, se tiver, `link` com o site ou perfil público. O agente pesquisa somente esse negócio. Quando encontra evidências suficientes, grava um dossiê em revisão, mostra o card no Discord e inclui a oportunidade em `/leads`. Se o negócio já tem uma oportunidade ativa, o bot oferece um botão para abrir o dossiê existente.

**Corrigir diagnóstico** fica no card de toda oportunidade ativa, inclusive após aprovação e contato. O formulário abre com os dados atuais e permite trocar a oferta, reescrever o diagnóstico e atualizar ou limpar o link da fonte. O Copilot mantém a etapa, registra uma nova versão no dossiê e usa o diagnóstico corrigido nas próximas mensagens. Se você já tinha gerado um rascunho, clique em **Mensagem** de novo para atualizá-lo.

Os novos dossiês podem trazer **Estratégia comercial**, com o modelo do negócio, o público, o posicionamento, o benefício principal, os serviços complementares e a hipótese a validar. **Mensagem** dá prioridade ao diagnóstico que você corrigiu. O primeiro contato por WhatsApp usa fatos públicos para iniciar a conversa. Quando a oferta envolve um processo interno, o agente pergunta como ele funciona hoje. Propostas de automação, bots e sistemas entram depois de confirmar uma necessidade. O [playbook de venda consultiva](skills/consultative-sales/SKILL.md) orienta a escrita e a revisão.

### O que fazer depois do primeiro contato

Clique em **Mensagem** no card de uma oportunidade já contatada, selecione a situação e acrescente o contexto da conversa. O agente usa o histórico do lead e esse contexto para criar a mensagem. O sistema confere o formato e bloqueia links, preços, campos em aberto e promessas explícitas detectadas. Revise a precisão e o tom antes do envio. O comando `/mensagem` também está disponível.

| O que aconteceu | O que usar no Discord |
| --- | --- |
| A pessoa demonstrou interesse, fez uma pergunta, trouxe uma objeção ou perguntou o preço | `/mensagem` com a situação e o contexto da conversa. Use `/resposta` para registrar o retorno quando a próxima data estiver confirmada. |
| A pessoa ainda não respondeu ou pediu para falar depois | `/mensagem` com **Ainda sem resposta** ou **Retomar na data combinada**. Use `/followup` para ajustar a próxima ação. |
| A conversa avançou para uma reunião | `/mensagem` com **Combinar uma conversa**. Informe horários disponíveis se quiser sugeri-los. |
| Você enviou uma proposta | Registre com `/proposta`. Na próxima ação, use `/mensagem` com **Acompanhar proposta enviada**. |
| A pessoa recusou | `/mensagem` com **Recusou a oferta** para agradecer e encerrar. Use `/perdido` para fechar a oportunidade. |
| A pessoa pediu para parar o contato | Use `/parar` para bloquear novas abordagens. |
| O próximo passo ficou ambíguo | Use `/interpretar` com o ID e um resumo. O bot sugere como responder e indica o que confirmar antes de registrar. |

Um primeiro contato pode sair assim quando a página confirma que a organização recebe inscrições manualmente.

> Oi! Trabalho com soluções digitais aqui em Maceió. Vi que vocês recebem pedidos de inscrição por mensagem. Como a equipe organiza esses pedidos hoje?

O rascunho fica no Discord. O envio ao cliente e o registro do que aconteceu são feitos por você.

## Rodar no Windows

Use Node 24.16+ e pnpm. Os comandos abaixo partem da raiz do workspace.

```powershell
pnpm install
pnpm --filter @portfolio/sales-copilot crm doctor
pnpm --filter @portfolio/sales-copilot crm cmd "/ajuda"
pnpm --filter @portfolio/sales-copilot test
```

O pacote lê `.env` localmente. Configure `DATABASE_URL` para o banco `sales_copilot` na branch de operação. `doctor` mostra o banco, o usuário e a presença da migração sem imprimir credenciais. Para uma nova branch vazia, execute `crm migrate` com uma conexão de administração. Os testes externos usam `SALES_TEST_DATABASE_URL` em `.env.test`, em uma branch reservada para testes. Eles criam e removem registros fictícios e simulam chamadas ao Telegram e ao modelo.

## Campanha e dossiês

Crie um JSON local com `name`, `segment`, `city`, `region`, `offers` (lista de serviços confirmados), `sources` (URLs HTTPS permitidas) e `limit` (1 a 5). Cadastre os hosts exatos, inclusive variantes com `www` quando forem utilizadas.

```powershell
pnpm --filter @portfolio/sales-copilot crm campaign .local/campaign.json
pnpm --filter @portfolio/sales-copilot crm campaigns
pnpm --filter @portfolio/sales-copilot crm import ID .local/research.json
pnpm --filter @portfolio/sales-copilot crm cmd "/leads"
```

O JSON de pesquisa usa o formato descrito no prompt de `src/research.mjs`. `import` permite exercitar o fluxo com dados revisados ou fictícios. A partir de `/lead ID`, abra as fontes antes de aprovar um dossiê. Registre interações com resumo mínimo. Use data e hora explícitas com fuso, como `2026-12-05T09:00-03:00`.

## Telegram

Crie um bot dedicado e inicie uma conversa com ele. Configure `SALES_TELEGRAM_TOKEN` e `SALES_TELEGRAM_OWNER_ID` seguindo o `.env.example`. O bot é consumido pelo worker local, portanto o token deve estar livre de webhook e de outro processo de polling. Rode um worker por bot.

```powershell
pnpm --filter @portfolio/sales-copilot crm run
```

Valide com `/ajuda` em mensagem privada e um lead de teste. O cliente comercial continua sendo atendido manualmente. As tarefas ficam no banco mesmo com o PC desligado. Ao voltar, o worker enfileira as vencidas. O envio pode repetir em uma queda entre a aceitação pelo Telegram e o registro local do sucesso. [Telegram Bot API](https://core.telegram.org/bots/api)

Sem atividade, o worker consulta o Neon a cada 20 minutos. Ele antecipa a próxima consulta para vencimentos já conhecidos e reage a comandos do Telegram assim que chegam. Uma tarefa criada pelo terminal ou por outro processo durante o intervalo pode ser descoberta na próxima consulta. Esse intervalo permite que o compute suspenda entre consultas. [Limites do plano Free](https://neon.com/blog/neon-free-plan-1-gb-per-project)

## Discord

### Developer Portal

Abra **New Application** no Developer Portal e crie **Sales Copilot** como app da sua conta. Se já criou o app, selecione-o na lista. [Discord Developer Portal](https://discord.com/developers/applications)

| Aba e campo | Configuração para o Copilot |
| --- | --- |
| **General Information → Application ID** | Copie para usar no link de instalação abaixo. |
| **General Information → Interactions Endpoint URL** | Vazio. O Copilot recebe comandos pelo Gateway. |
| **General Information → Linked Roles Verification URL, Terms of Service URL e Privacy Policy URL** | Deixe vazios nesta instalação privada. Nome, ícone e descrição são opcionais depois de criar o app. |
| **Installation → Installation Contexts** | Marque **Guild Install** e desmarque **User Install**. |
| **Installation → Install Link** | Selecione **None** e salve **antes** de desabilitar **Public Bot**. As opções de **Default Install Settings** podem sumir ao selecionar **None**. |
| **Bot → Token** | Clique em **Reset Token** se ainda precisa gerar ou recuperar acesso ao token. Cole o valor em `SALES_DISCORD_TOKEN`. Se já salvou um token válido, pode reutilizá-lo. Redefinir invalida o anterior. |
| **Bot → Public Bot** | Desligado. A instalação fica restrita ao proprietário do app. |
| **Bot → Requires OAuth2 Code Grant** | Desligado. |
| **Bot → Privileged Gateway Intents** | **Presence Intent**, **Server Members Intent** e **Message Content Intent** desligados. |
| **OAuth2 → Redirects e Client Secret** | Deixe a lista de redirecionamentos vazia e mantenha o Client Secret no portal. O Copilot usa o token da aba **Bot**. A **Public Key** permanece como veio. |
| **Webhooks / Event Webhooks** | Desativados, com URL vazia e sem eventos inscritos. |
| **App Directory, Discovery, Activities, Rich Presence, Monetization e Verification** | Mantenha os padrões. Este app é para um servidor privado e não requer publicação ou monetização. |

Salve as alterações de cada aba. Se o portal mostrar **Private application cannot have a default authorization link**, confira se salvou **Install Link → None** antes de desligar **Public Bot**. [Links de instalação](https://docs.discord.com/developers/resources/application#install-links) · [Autorização de bots](https://docs.discord.com/developers/topics/oauth2#bot-authorization-flow) · [Recebimento de comandos](https://docs.discord.com/developers/interactions/receiving-and-responding#receiving-an-interaction) · [Intents do Gateway](https://docs.discord.com/developers/events/gateway#privileged-intents)

### Instalar no seu servidor

No Discord, crie um servidor para seu uso e um canal de texto privado `#copilot`. Substitua `SEU_APPLICATION_ID` pelo **Application ID** da aba **General Information** e abra o link no navegador com a conta proprietária do app.

```text
https://discord.com/oauth2/authorize?client_id=SEU_APPLICATION_ID&integration_type=0&scope=bot%20applications.commands&permissions=0
```

Escolha **Adicionar ao servidor** e selecione seu servidor. O link instala o app e habilita comandos. Depois, em **Editar canal → Permissões**, confirme **Ver canal** negado para `@everyone`. Adicione o bot à lista de permissões do canal e permita **Ver canal** e **Enviar mensagens**. Essas permissões ficam no canal. [Instalação de aplicativos em servidores](https://docs.discord.com/developers/quick-start/getting-started#installing-your-app)

### Conectar ao Copilot

Ative **Configurações de usuário → Avançado → Modo desenvolvedor**. Clique com o botão direito no ícone do servidor, no canal e no seu usuário na lista de membros para copiar cada ID. O **ID do seu usuário** autoriza seus comandos. O **Application ID** foi usado apenas no link de instalação. [Como copiar os IDs](https://support.discord.com/hc/en-us/articles/206346498-Where-can-I-find-my-User-Server-Message-ID)

Preencha no `.env` do pacote, preservando a `DATABASE_URL`. Guarde o token apenas no arquivo local.

```dotenv
SALES_CHANNEL=discord
SALES_DISCORD_TOKEN=
SALES_DISCORD_GUILD_ID=
SALES_DISCORD_CHANNEL_ID=
SALES_DISCORD_OWNER_ID=
```

```powershell
pnpm.cmd --filter @portfolio/sales-copilot crm run
```

Quando o terminal mostrar **Discord conectado**, use `/ajuda` e `/leads` no canal privado. O worker registra os comandos automaticamente no servidor selecionado. As respostas a comandos são visíveis só para quem os executou. Lembretes, rascunhos de IA e resumos agendados aparecem no próprio canal privado. O worker valida seu ID, o servidor e o canal. Para trocar de canal de atendimento do Copilot, ajuste `SALES_CHANNEL` e reinicie o worker. A fila identifica o destino de cada mensagem.

| Se acontecer | Confira |
| --- | --- |
| O servidor não aparece no link de autorização | Abra o link com a conta proprietária do app e verifique que ela administra o servidor escolhido. |
| O worker recusa o canal | Use um canal de texto comum. Confira os IDs, a negação de **Ver canal** para `@everyone` e a permissão de ver e enviar para o bot. |
| Os comandos não aparecem | Aguarde **Discord conectado** no terminal e confira a instalação com o escopo `applications.commands`. No canal, selecione o comando sugerido pelo Discord ao digitar `/`. |
| O comando aparece, mas o Discord diz que o app não respondeu | Confirme que o worker está rodando, **Interactions Endpoint URL** está vazio e o ID do operador é o seu. |
| `/leads` retorna **Nenhuma oportunidade ativa** | O comando funcionou. O funil está vazio. |

## OpenClaw e automações

### Prospecção em um comando

Para atualizar um perfil local que ainda usa a busca pelo plugin Codex ou foi criado antes da integração com o Gateway HTTP, aplique a configuração uma vez, na raiz do workspace. O patch preserva o login OAuth, o token do Gateway e o modelo selecionado.

```powershell
$patch = (Resolve-Path 'apps/sales-copilot/openclaw-gateway.patch.json').Path
pnpm.cmd --filter @portfolio/sales-copilot crm claw config patch --file $patch
```

Após autorizar a conta do OpenClaw, inicie `crm run`. O worker deixa o Discord disponível e prepara o Gateway em segundo plano. Quando o terminal mostrar **Gateway OpenClaw pronto**, use `/prospectar` no Discord. A campanha padrão de Maceió busca até 48 negócios e organizações em quatro recortes e pode gerar até 24 novos dossiês por rodada. Ela inclui empresas, MEIs, autônomos, associações, institutos, cooperativas e projetos locais. Os resultados ficam em cards paginados no Discord, com a fila completa em `/leads`.

```powershell
pnpm.cmd --filter @portfolio/sales-copilot crm prospect
```

O terminal também roda a mesma busca. O agente registra as fontes da descoberta e qualifica os fatos em lotes. O CRM cruza domínio, nome normalizado e identificadores de perfis ou registros com o histórico. O Discord mostra novas organizações, repetidos, propostas válidas e lotes que falharam. Com `SALES_AUTOMATIONS=1` e sem campanha personalizada selecionada, o worker executa a campanha padrão nos dias úteis. O comando manual pode iniciar outra rodada assim que a anterior terminar. Abra as fontes do dossiê e confirme a evidência antes de aprovar. [Busca nativa do OpenClaw](https://docs.openclaw.ai/tools/web#native-codex-web-search)

A checagem de prontidão tem prazo de quatro minutos e usa apenas `/readyz` e `/v1/models`. O perfil habilita os plugins de navegador e OpenAI. A chamada de pesquisa começa depois da checagem e tem prazo de 90 segundos no Gateway, com limite de 105 segundos no cliente. O Gateway responde em loopback e exige o token do perfil. Para medir só a inicialização, use `pnpm.cmd --filter @portfolio/sales-copilot crm gateway-check`. O log fica em `copilot-gateway.log` no diretório local do OpenClaw. [API local do Gateway](https://docs.openclaw.ai/gateway/openai-http-api)

### Configuração e campanhas personalizadas

Use o perfil dedicado `sales`, com gateway loopback sem canais e agentes separados para pesquisa e relacionamento. O [modelo de configuração](openclaw.example.json) habilita busca web e navegador no pesquisador, desabilita JavaScript arbitrário e aplica a política estrita de rede privada. O host inicial `example.com` serve para teste do navegador dedicado. Campanhas personalizadas podem usar outros hosts autorizados. A campanha padrão valida as URLs retornadas antes de gravar. [Configuração de ferramentas](https://docs.openclaw.ai/gateway/config-tools/tool-policy) · [Segurança do navegador](https://docs.openclaw.ai/tools/browser/security)

Defina `SALES_OPENCLAW_ENTRY` como caminho absoluto para o executável ou entrypoint JavaScript local. O comando `crm claw` usa o perfil local do CRM. Autorize o login pelo navegador e selecione um modelo da assinatura compatível com `openai-chatgpt-responses` e busca hospedada. O agente de relacionamento precisa ter seu próprio login ou acesso a um login no armazenamento compartilhado do OpenClaw. [OpenAI no OpenClaw](https://docs.openclaw.ai/providers/openai/setup) · [CLI de agentes](https://docs.openclaw.ai/cli/agent)

```powershell
pnpm --filter @portfolio/sales-copilot crm claw config validate
pnpm --filter @portfolio/sales-copilot crm claw models auth login --provider openai --method oauth --agent sales-research --set-default
pnpm --filter @portfolio/sales-copilot crm research ID
```

Após validar a campanha piloto, configure `SALES_CAMPAIGN_ID` e `SALES_AUTOMATIONS=1`. O worker roda pesquisa às 08h em dias úteis, dossiês às 12h30, revisão às 17h30 e resumo aos sábados às 10h (Maceió). Atrasos só são recuperados no próprio dia para esses horários. Os lembretes persistidos recuperam vencimentos anteriores. Há uma tentativa de pesquisa por campanha e dia, inclusive quando há falha de quota ou interrupção.

Para habilitar análise de resumos em linguagem natural pelo Telegram ou Discord, configure um agente separado, sem acesso a ferramentas, em `SALES_RELATIONSHIP_AGENT`. Use `/interpretar` com o ID e um resumo sem dados pessoais, pois ele será encaminhado ao modelo. O bot devolve um rascunho e solicita confirmação da data ou do pedido de não contato. O operador confirma com `/resposta` ou `/parar`.

Se o Discord informar que o agente de relacionamento está sem login, encerre o worker, entre na sua conta pelo navegador com o comando abaixo e inicie `crm run` novamente. Use o ID configurado em `SALES_RELATIONSHIP_AGENT` se ele for diferente de `sales-relationship`. [Autenticação por agente](https://docs.openclaw.ai/cli/models#auth-profiles)

```powershell
pnpm.cmd --filter @portfolio/sales-copilot crm claw models auth login --provider openai --method oauth --agent sales-relationship
```
