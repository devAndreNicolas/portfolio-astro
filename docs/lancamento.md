# Lançamento do site de serviços

## Antes de publicar

- [ ] Confirmar o domínio na Vercel e definir `SITE_URL` em Production. Se o domínio mudar, configurar um redirecionamento permanente no domínio anterior.
- [ ] Definir o número comercial em `PUBLIC_WHATSAPP_NUMBER` e testar o link em um celular com WhatsApp. O e-mail profissional já está configurado.
- [ ] Definir `PUBLIC_INSTAGRAM_URL` depois de confirmar o perfil que receberá contatos.
- [ ] Para publicar um relato do Matheus ou de outra pessoa, registrar a autorização fora do repositório público e adicionar a versão aprovada em `src/data/testimonials.ts`.
- [ ] Conferir títulos, descrições e a imagem de compartilhamento no endereço real. Verificar se o redirecionamento de `/about/` devolve 308 na Vercel.
- [ ] Abrir o site numa janela privada e verificar o contato para cada serviço. Confirmar também o cenário sem WhatsApp.
- [ ] Se ativar GA4, definir `PUBLIC_GA4_ID`, revisar privacidade e desabilitar a medição otimizada, Google Signals e integrações publicitárias na propriedade. Testar aceitar, recusar e retirar a permissão. O site usa eventos explícitos de intenção e cliques.
- [ ] Rever na operação os canais usados, a conservação de mensagens, a política de privacidade e o responsável pelo atendimento de solicitações sobre dados.
- [ ] Conferir o resultado no preview da Vercel e rodar a auditoria no domínio de produção após a publicação.

## Busca local

Verifique o domínio no Search Console com DNS ou configure `PUBLIC_GOOGLE_SITE_VERIFICATION` se usar a metatag. Envie `/sitemap-index.xml`, inspecione a home e as páginas de serviço, em especial Sistemas, Sites e Automação. Acompanhe as consultas que trazem contatos de Maceió e ajuste as páginas conforme as dúvidas reais. Preserve os endereços publicados e redirecione URLs que mudarem.

## Campanhas iniciais

Use uma oferta, público e página de entrada por campanha. Envie parâmetros como `utm_source=google&utm_medium=cpc&utm_campaign=sistemas_maceio`. Use identificadores curtos com letras, números, hífens ou sublinhados. Use `utm_content` para distinguir criativos.

| Oferta | Página de entrada | Ideia para o anúncio |
| --- | --- | --- |
| Sistema sob medida | `/servicos/desenvolvimento-de-sistemas/` | Organizar solicitações, cadastros ou aprovações |
| Landing page | `/servicos/landing-pages/` | Página para uma oferta com contato fácil no celular |
| Site institucional | `/servicos/desenvolvimento-de-sites/` | Apresentação dos serviços com páginas próprias |
| Automação | `/servicos/automacao-de-processos/` | Reduzir a cópia manual e automatizar avisos |
| Bot de WhatsApp | `/servicos/bots-whatsapp/` | Triagem com encaminhamento para uma pessoa |
| Integração | `/servicos/integracoes-de-sistemas/` | Sincronizar ferramentas já em uso |
| Manutenção de software | `/servicos/manutencao-de-sistemas/` | Corrigir ou evoluir um sistema existente |

Comece com um pequeno conjunto de grupos de anúncios e compare conversas qualificadas por serviço e por página. Na Meta, teste materiais com a demonstração de uma tarefa antes e depois ou com uma explicação do processo de contratação. Conte conversas recebidas manualmente enquanto não houver uma integração autorizada com o canal de atendimento. Cliques em WhatsApp e e-mail sinalizam intenção, e a confirmação da conversa acontece no canal.

## Instagram

### Bio sugerida

> André Nicolas · Desenvolvimento de software  
> Sistemas, sites e automações  
> Maceió, AL · Remoto  
> ↓ Serviços e orçamentos

### Três publicações para fixar

1. Apresentação da nova fase, com um exemplo de problema que o serviço resolve.
2. Oferta inicial, com o que pode entrar numa proposta de sistemas, sites ou automação.
3. Como contratar, com escopo, prazos e o que a pessoa precisa contar no primeiro contato.

Para as primeiras semanas, publique um exemplo ilustrativo de automação, uma comparação entre uma oferta dispersa e uma landing page clara, bastidores de um teste e um relato autorizado. Ao apresentar estudos em hardware, descreva a capacitação em andamento. Ative a divulgação comercial conforme a oferta estiver disponível.

Nas redes, use papel `#F5F4EF`, grafite `#171717` e azul `#244BE8`. Prefira uma ideia por imagem, títulos em Space Grotesk e diagramas quando ajudarem a explicar um fluxo. Use fotos do próprio trabalho quando houver autorização para mostrar o material.

## Referências

- [WCAG 2.2 e técnicas de acessibilidade](https://www.w3.org/WAI/WCAG22/quickref/)
- [Redirecionamentos na Vercel](https://vercel.com/docs/project-configuration#redirects)
- [Guia de cookies da ANPD](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-cookies-e-protecao-de-dados-pessoais.pdf)
- [Parâmetros de campanha do Google Analytics](https://developers.google.com/analytics/devguides/collection/ga4/reference/config#campaign_source)
