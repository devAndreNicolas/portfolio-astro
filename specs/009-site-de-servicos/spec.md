# Site de serviços independentes

## Posicionamento e copy comercial

A comunicação atende empresas de diferentes portes e apresenta André como desenvolvedor que investiga problemas, entende a operação e cria oportunidades com tecnologias atuais. O atendimento direto inclui avaliar prioridades e acompanhar a evolução conforme o combinado, considerando os objetivos e recursos do negócio. Sistemas, sites, landing pages, bots, automações, integrações e CRM são exemplos de soluções. O investimento busca bom custo-benefício e é definido conforme o escopo. Manutenção e melhorias podem ser combinadas na proposta. A home, o catálogo, as páginas de serviço, sobre e contato devem explicar situações, entregas e próximos passos em linguagem acessível. Projetos citados devem identificar a contribuição de André e usar evidências documentadas. Manter metadados e dados estruturados coerentes com o conteúdo.

A página inicial apresenta a contratação direta de André Nicolas para resolver problemas de negócio com software em Maceió e remotamente. O diagnóstico aparece na abertura, no catálogo e no processo de contratação, junto à evolução de software existente, à integração de ferramentas e ao desenvolvimento sob medida. Relatos reais podem entrar com texto, atribuição e autorização de publicação.

## Implementação

- Astro estático e Vercel existentes. O catálogo tipado publica somente serviços disponíveis. Assistência técnica e comércio têm categorias preparadas para expansão.
- Sete páginas de serviço, contato, privacidade e navegação comercial. `/about/` redireciona para `/sobre/`. As páginas legadas em `/work/` continuam acessíveis pelos links históricos, com exclusão do sitemap e da indexação.
- Títulos, descrições, canônicas com barra final, imagem social e dados estruturados sem inventar estabelecimento. O sitemap inclui início, serviços disponíveis, sobre e contato. Privacidade, marca, editorial do Instagram e páginas históricas ficam acessíveis por URL e fora do índice. A Vercel envia `X-Robots-Tag: noindex` para os arquivos do Instagram, os downloads da marca e a biblioteca de CVs.
- WhatsApp comercial confirmado pelo titular e e-mail público verificado. O número pode ser substituído pela configuração de ambiente. Campanhas preservam UTMs na navegação comercial. Medição opcional e condicionada à escolha do visitante.
- O contato aceita uma demanda sem serviço definido. Cada serviço preenche uma mensagem editável e o e-mail recebe um assunto correspondente. Os links de WhatsApp abrem em outra aba para preservar a página de orçamento. A proposta esclarece o escopo da investigação, da implementação ou de ambas.
- A página pública `/marca/` oferece o ícone oficial em PNG quadrado, PNG com transparência e SVG. Os PNGs são exportados do vetor do favicon e ficam em `/assets/marca/`.
- A rota `/instagram/` reúne os Destaques e as quatro semanas editoriais com prévias, PNGs para baixar e legendas copiáveis. A Apresentação é um carrossel fixado de quatro telas. Nas sequências, a barra tem um segmento por tela e destaca o avanço e a posição atual. O editorial em Markdown é a fonte dos textos. A rota fica fora da navegação comercial e do sitemap e usa `noindex`.
- O editorial registra as legendas revisadas pelo André como referência de voz. A demonstração de automação da segunda semana apresenta um cenário fictício de encaminhamento de pedidos de orçamento.
- Carrosséis de serviço, demonstração ou caso incluem uma tela “Indo além com IA” que mostra uma aplicação adicional e o que cabe à equipe conferir.
- As demonstrações de orçamento e página comercial mostram os exemplos nas próprias artes. São uma mensagem fictícia com resumo sugerido por IA e dois esboços da mesma oferta no celular.

## Oferta de site com painel

- `/oferta/` é o destino dos anúncios. Mostra a condição de R$ 197 para três vagas, 12 meses de site e painel, domínio à parte, renovação opcional de R$ 99 e preço de R$ 397 após a promoção. Uma vaga é contabilizada após confirmação da entrada. A configuração de vagas controla preço, texto e mensagem do WhatsApp. A demonstração é ilustrativa.
- `/criativos/` reúne dois anúncios de feed e um vertical, com PNGs, textos e links com UTMs próprios. As imagens registram a condição da campanha e a página sinaliza quando retirá-las de circulação. Executar `pnpm oferta:render` após mudar preço, limite ou texto impresso nas artes.
- `/ofertas/` reúne os links das ofertas vigentes e o acesso aos materiais de campanha. A listagem usa a mesma configuração de preço e vagas da oferta anunciada.
- O domínio padrão de produção é `https://andrenicolas.vercel.app`. As URLs dos anúncios, canônicas e sitemap usam o mesmo `SITE_URL`.
- As rotas da campanha ficam fora da navegação comercial e do sitemap e usam `noindex`. A Vercel aplica `X-Robots-Tag: noindex` aos arquivos da campanha. A oferta usa canônica e imagem de compartilhamento próprias. O CTA reutiliza o WhatsApp comercial e a medição existente.
- Esta implementação entrega a página anunciada e o material de campanha. Site e painel de cada cliente são entregas do serviço contratado.
- A oferta usa o cabeçalho e o rodapé comerciais. A página explica produto, preço, entregas, caminho do pedido, contratação e dúvidas, com uma única ação comercial repetida: falar com André no WhatsApp. Site, gestão de conteúdo e painel são entregas do serviço contratado.
- O teste A/B compara apenas a manchete. `?variacao=a` apresenta o site e a autonomia do dono, `?variacao=b` destaca a apresentação do negócio e o acompanhamento dos pedidos e `?variacao=teste` distribui cada entrada aleatoriamente e fixa a versão na URL, preservando UTMs. A URL sem parâmetro mostra A sem incluir tráfego orgânico no teste. Com consentimento, `page_view` e `whatsapp_clicked` na oferta incluem `offer_variant` quando a visita integra o teste. No GA4, registrar esse parâmetro como dimensão de evento. Comparar visitantes que clicaram com visitantes expostos por variante e acompanhar contatos reais separadamente.
- Na abertura, apresentar a criação do site como parte da oferta. Mostrar como o visitante pode pedir orçamento pelo site e como a empresa acompanha os pedidos no painel e continua o atendimento pelo WhatsApp. A condição de R$ 397 começa quando as três vagas forem preenchidas.

## Revisão da oferta — 2026-12-10

- Briefing do titular: site profissional com área do dono para editar textos, produtos, serviços e demais conteúdos combinados; painel simples dos pedidos enviados pelos formulários do site.
- Nos CTAs do site entregue, formulário curto coleta informações relevantes ao pedido. O pedido fica no painel e o visitante pode abrir o WhatsApp com mensagem preenchida para conferir e enviar. Não há API do WhatsApp, sincronização de conversas nem confirmação de envio da mensagem pelo painel.
- `/oferta/` deve seguir uma leitura linear: produto e preço, entregas, caminho do pedido, contratação e dúvidas. Remover calculadora e links de exploração intermediários. Preservar preço, vagas, prazo, pagamento e renovação já aprovados. Não apresentar o preço anual como mensalidade.
- Mostrar um exemplo explicitamente ilustrativo da área do dono e do pedido, sem simular um produto funcionando ou um backend real nesta campanha. A implementação dos sites dos clientes continua fora do escopo desta página.
- Atualizar manchetes A/B mantendo os parâmetros e a medição existentes, metadados, texto de WhatsApp comercial, listagem e materiais da campanha. Manter canônica, noindex e imagem social próprios. O teste anterior de manchetes não é comparável com esta revisão integral da oferta.
- Verificação: `pnpm validate`, checagem Astro, geração das artes e QA responsivo/acessibilidade e links da oferta. Confirmar que a copy diferencia pedido registrado de mensagem enviada no WhatsApp.

## Direção visual

Papel #F5F4EF, grafite #171717, azul #244BE8 e cinza mineral #DADAD3. Space Grotesk para títulos, Inter para leitura e IBM Plex Mono para legendas. A abertura cruza uma manchete assimétrica com um diagrama de automação, que mostra como solicitação, registro e acompanhamento se relacionam. O catálogo usa linhas editoriais, e a contratação usa uma sequência visível.

A variante verde do botão identifica o WhatsApp na página de contato.

## Evidências públicas

- Identidade e localização: `identity-001`, `identity-002`, `identity-003`.
- Formação: `edu-001`. Experiência em desenvolvimento: `exp-mspa-001`, `exp-mspa-003`, `exp-mspa-005`.
- Disponibilidade dos serviços digitais e operação independente: briefing comercial do titular.
