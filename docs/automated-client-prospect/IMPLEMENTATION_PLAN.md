# Implementação do AI Sales Copilot

## Topologia

O portfólio Astro continua na raiz. O workspace pnpm inclui o pacote privado `apps/sales-copilot`, executado em Windows com Node e Postgres no Neon. O projeto dedicado está em São Paulo e usa as branches `main` para operação e `dev` para testes fictícios. A Vercel exclui a aplicação e a documentação comercial. A primeira interface é o terminal e, com credenciais, o Telegram. Uma futura interface web pode consumir o mesmo serviço local.

O CRM é dono do estado comercial. O OpenClaw recebe os parâmetros de uma campanha e devolve JSON de pesquisa para validação. O agente trabalha com páginas públicas e recebe apenas o catálogo de ofertas e os parâmetros aprovados. O processo do CRM controla execução, persistência, agenda e entrega ao operador. A pesquisa e as notificações podem ser ligadas separadamente.

## Etapas e critérios de aceite

1. **Ambiente.** Workspace, variáveis locais, migração Postgres, exemplo fictício e procedimento de operação. Aceite quando o CRM conectar ao Neon e operar sem chaves de IA nem de Telegram.
2. **Funil e acompanhamento.** Identidade por domínio ou fonte estável, evidências com URL e data, revisão humana, registro atômico de interação e próxima ação, opt-out por empresa e lembretes com outbox persistente. Aceite inicial com reconexão e deduplicação. Para operação contínua, testar restauração de dados em uma branch separada.
3. **Canal privado.** Bot dedicado em polling, apenas DM do ID configurado. Comandos explícitos para consultar dossiê e registrar ações. Aceite com autorização, replay e indisponibilidade simulados e, depois, uma conversa real com a conta do operador.
4. **Pesquisa e estratégia.** Campanha piloto com fontes e ofertas aprovadas. Agente dedicado, sessão por execução, coleta passiva e importação validada. Dossiê segue para revisão; afirmações geradas ainda exigem inspeção humana das fontes. Aceite com duas fichas verificadas pelo operador, bloqueio de navegação interna e checagem de permissões no gateway real.
5. **Rotina e métricas.** Agenda no worker local com fuso de Maceió, reconciliação de tarefas e relatórios com denominadores explícitos. Aceite com duplicatas, falha de integração e recuperação simuladas. Validar o volume inicial antes de aumentar a coleta.
6. **Linguagem natural e operação assistida.** Interpretar um resumo vinculado pelo operador à oportunidade e devolver sugestão ao Telegram. A inclusão no CRM ocorre por comando explícito. Testar nomes ambíguos, datas relativas, ausência de modelo e opt-out com dados fictícios antes de usar a conta real.

## Decisões que fecham lacunas do desenho

- Identidades sem domínio dependem de URL estável e localidade. Revisão manual trata fusões entre fontes diferentes.
- A evidência passa por validação estrutural e pode continuar como hipótese. Aprovar abordagem exige evidência verificada pelo operador.
- Interações aceitam resumo textual com ID explícito e data absoluta com fuso. Uma data incompleta não gera registro parcial.
- Deduplicação local da outbox e entrega pelo Telegram têm garantias diferentes. Se o Telegram confirmar um envio e o processo cair antes de registrar o sucesso, o retry pode repetir o aviso.
- O runner possui limite de candidatos e timeout. O gateway limita ferramentas e rede. O limite de URLs no JSON controla a gravação. A quantidade de navegações exige verificação no OpenClaw.
- OAuth, modelo, Telegram e fontes de uma campanha real precisam de aceite na instalação do operador. A base fica no Neon. Credenciais locais e eventuais arquivos operacionais ficam fora do Git.

## Referências de implementação

- [OpenClaw no Windows](https://docs.openclaw.ai/platforms/windows)
- [Autenticação OpenAI no OpenClaw](https://docs.openclaw.ai/providers/openai/authentication)
- [CLI de agentes](https://docs.openclaw.ai/cli/agent)
- [Segurança do navegador](https://docs.openclaw.ai/tools/browser/security)
- [Telegram Bot API](https://core.telegram.org/bots/api)
- [Conexão Postgres no Neon](https://neon.com/docs/connect/connect-from-any-app)
