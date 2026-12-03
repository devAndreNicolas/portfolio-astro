# André Nicolas — site de serviços e career kit

Este repositório mantém duas áreas separadas de propósito:

- `src/`: site comercial Astro, com catálogo, páginas de serviços e contato direto.
- `career/`: evidências profissionais, vagas, fontes LaTeX e análise de CV.

A rota `/cv/` distribui os currículos canônicos e `/career/` mostra o painel operacional. Os endereços legados em `/work/` continuam acessíveis pelo link direto. Essas rotas ficam fora da navegação comercial e do sitemap.

## Site comercial

Use Node.js 22.12 ou superior e pnpm 11. Para desenvolvimento local, copie `.env.example` para `.env` se o arquivo ainda não existir, rode `pnpm install` e inicie `pnpm dev`.

| Configuração | Finalidade |
| --- | --- |
| `SITE_URL` | Domínio das canônicas, Open Graph, sitemap e links da campanha. O padrão é `https://andrenicolas.vercel.app`. |
| `PUBLIC_WHATSAPP_NUMBER` | Substituição opcional do WhatsApp comercial definido em `src/data/business.ts`. Use DDI e DDD, só dígitos. |
| `PUBLIC_INSTAGRAM_URL` | URL HTTPS do perfil profissional público. |
| `PUBLIC_GA4_ID` | ID do fluxo GA4. Sem valor, a medição fica desativada. |
| `PUBLIC_GOOGLE_SITE_VERIFICATION` | Token opcional da metatag de verificação no Search Console. |

### Catálogo e conteúdo

O site gera HTML estático em Astro e usa o deploy Vercel existente. `src/layouts/StudioLayout.astro` reúne a estrutura e os metadados comerciais. Componentes e estilos ficam em `src/components/studio/` e `src/styles/studio.css`. O JavaScript atende navegação móvel, seleção de assunto no contato e medição consentida. As fontes são hospedadas no próprio site.

- **Serviços e expansão.** Adicione a descrição, escopo, exemplos, benefícios, perguntas, mensagem e metadados em `src/data/services.ts`. Para ativar uma entrada futura, complete os campos de `AvailableService`, confirme a região e use o estado `available`. `coming-soon` e `hidden` ficam fora do catálogo, das rotas, dos contatos contextuais e do sitemap. Use `featured` para destacar uma oferta na home.
- **Investimento.** O site explica como o valor é definido na proposta. Para uma oferta com preço público, atualize os textos da página e documente o que o valor inclui.
- **Canais e relatos.** O e-mail e as redes verificadas ficam em `src/data/business.ts`. Adicione relatos autorizados em `src/data/testimonials.ts`. O bloco aparece quando há conteúdo.
- **Projetos.** Arquivos Markdown em `src/content/work/` preservam registros históricos. Novos registros seguem o schema de `src/content.config.ts`. A navegação comercial se concentra na contratação.

### Medição e validação

O script em `src/components/studio/Measurement.astro` preserva UTMs em links internos. Após a permissão, envia `page_view`, `service_viewed`, `quote_requested` (abertura do fluxo), `whatsapp_clicked` e `email_clicked`. Os eventos carregam a página, o serviço quando aplicável e a campanha. A pessoa envia a mensagem no canal escolhido. A inferência de conversas recebidas exige confirmação no próprio canal.

Com `pnpm validate` e `pnpm typecheck`, verifique build, CVs e tipos. Para testar a versão estática, rode `pnpm exec playwright install chromium` uma vez, execute `pnpm preview --host 127.0.0.1 --port 4321` e, em outro terminal, `pnpm site:test`. O teste verifica navegação, contato, sitemap, acessibilidade automatizada e seis larguras. Os screenshots ficam em `node_modules/.cache/studio-review`.

### Publicação

Mantenha o projeto Vercel atual com preset Astro, comando `pnpm build` e saída `dist`. Configure o domínio e as variáveis na Vercel, valide um preview da branch e só então promova o deploy de produção. Confira o [guia de lançamento](docs/lancamento.md) para checklist, SEO, campanhas e Instagram.

## Operação diária

Você não preenche formulários, JSONs, comandos ou uma fila por vaga. O harness do agente trata `career/applications/` como a entrada única e executa, em ordem, coleta, deduplicação, análise, priorização, atualização da memória profissional, otimização dos CVs e atualização do dashboard. O agente decide o CV-base e cria um derivado somente quando a vaga justifica; melhorias factuais e reutilizáveis entram nos CVs canônicos.

GitHub não participa dessa inteligência. Ele só compila fontes LaTeX já aprovadas em PDFs e os disponibiliza na rota `/cv/`.

Para disparar uma rodada completa, marque apenas `- [x] EXECUTAR ROTINA COMPLETA DE CARREIRA` em [`career/agent-control.md`](career/agent-control.md). Na próxima mensagem que eu receber, eu sigo todo o contrato do arquivo: inventário, coleta, memória, mercado/personas, revisão e otimização individual de cada CV, novas variantes, structured outputs, QA e histórico. O gatilho só é desmarcado quando `pnpm career:verify` comprovar que nenhum CV do manifesto foi omitido e todos os não bloqueados chegaram a readiness 100/100.

O único ato externo que permanece seu é enviar a candidatura. Se houver informação que não possa ser inferida com segurança — disponibilidade, pretensão, autorização de trabalho ou uma experiência nova — eu agrupo as perguntas necessárias em vez de interromper o processo a cada vaga.

O score exibido é cobertura de requisitos que possuem evidência documentada. Ele ajuda a priorizar e melhorar o texto, mas não é uma garantia de aprovação por ATS ou recrutador.

## Publicar PDFs sem instalar LaTeX

Ao alterar `career/cvs/` e fazer push para `main`, o workflow **Publish public CV PDFs** compila todas as fontes canônicas com XeLaTeX e atualiza `public/cv/`. Também pode ser disparado por **Actions → Publish public CV PDFs → Run workflow**.

Configuração única no GitHub:

1. Em **Settings → Actions → General**, habilite *Read and write permissions* para workflows.
2. Em **Settings → Secrets and variables → Actions → Variables**, defina `SITE_URL` com o domínio de produção (também mantenha-o no `.env` local).

Se `main` tiver proteção, autorize o bot do GitHub Actions a enviar o commit de PDFs ou adapte o processo para abrir PR.

O workflow atual publica as entradas canônicas presentes em `career/cvs/manifest.json`. Quando fizermos o primeiro CV específico de vaga que você queira disponibilizar na web, eu adiciono uma entrada explícita no manifesto e a publicação correspondente; CVs específicos não devem ser expostos por acidente.

## Comandos úteis (opcionais)

```bash
pnpm install
pnpm dev
pnpm validate
pnpm cv:list
pnpm cv:check
pnpm applications:report -- <parte-do-nome-da-vaga>
pnpm career:report
pnpm career:verify
```

`pnpm validate` verifica CVs e constrói o site. A instalação local de `latexmk`/XeLaTeX ou Tectonic só é necessária se você quiser gerar e inspecionar um PDF antes do push; o CI não depende dela na sua máquina. Veja [docs/cv-toolchain.md](docs/cv-toolchain.md) para detalhes do compilador.

## Regras de integridade

- `career/cvs/manifest.json` é a fonte única dos IDs, fontes e local público dos CVs canônicos.
- O Master Career Document é privado do deploy Vercel e nunca deve conter segredos nem detalhes sensíveis de repositórios privados.
- Um CV ATS é de uma coluna, texto selecionável, seções convencionais e sem tabelas, gráficos, ícones sem texto ou keyword stuffing.
- Mudanças materiais em fluxo, dados ou interface pública ganham especificação em `specs/`.

## Desenvolvimento

```bash
pnpm install
pnpm dev
pnpm validate
```

As skills portáteis do projeto vivem em `.agents/skills/`: memória profissional, tailoring, QA de CV e SEO do portfolio. `AGENTS.md` contém as regras operacionais que agentes devem cumprir.
