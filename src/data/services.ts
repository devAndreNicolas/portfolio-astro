export const serviceArea = "Maceió, AL e atendimento remoto";

export const categories = {
  digital: "Soluções digitais",
  repair: "Assistência técnica",
  commerce: "Equipamentos",
} as const;

export type FAQ = { question: string; answer: string };
type ServiceIdentity = {
  id: string;
  slug: string;
  name: string;
  category: keyof typeof categories;
  serviceArea: string;
};

export type AvailableService = ServiceIdentity & {
  status: "available";
  featured: boolean;
  shortDescription: string;
  headline: string;
  description: string;
  benefits: string[];
  useCases: string[];
  audience: string;
  process: string[];
  faq: FAQ[];
  seoTitle: string;
  seoDescription: string;
  contactMessage: string;
};

type Service = AvailableService | (ServiceIdentity & { status: "coming-soon" | "hidden" });
type DigitalDetails = Omit<AvailableService, "id" | "category" | "status" | "seoTitle" | "serviceArea">;

function digital(details: DigitalDetails): AvailableService {
  return {
    ...details,
    id: details.slug,
    category: "digital",
    status: "available",
    serviceArea,
    seoTitle: `${details.name} em Maceió | André Nicolas`,
  };
}

const plannedServices = [
  ["manutencao-de-computadores", "Manutenção de computadores", "repair", "coming-soon"],
  ["manutencao-de-notebooks", "Manutenção de notebooks", "repair", "coming-soon"],
  ["conserto-de-celulares", "Reparo de smartphones", "repair", "coming-soon"],
  ["montagem-de-computadores", "Montagem de computadores", "repair", "hidden"],
  ["suporte-tecnico", "Suporte técnico", "repair", "hidden"],
  ["recondicionamento-de-notebooks", "Recondicionamento de notebooks", "repair", "hidden"],
  ["notebooks-recondicionados", "Notebooks recondicionados", "commerce", "hidden"],
  ["computadores-sob-encomenda", "Computadores sob encomenda", "commerce", "hidden"],
  ["equipamentos-de-informatica", "Equipamentos de informática", "commerce", "hidden"],
  ["suporte-por-assinatura", "Suporte empresarial por assinatura", "repair", "hidden"],
] as const;

export const services: Service[] = [
  digital({
    slug: "desenvolvimento-de-sistemas", name: "Desenvolvimento de sistemas", featured: true,
    headline: "Um sistema que acompanha a forma como sua empresa trabalha.",
    shortDescription: "Crie um produto digital ou um sistema interno que acompanhe as regras, os dados e os fluxos do seu negócio.",
    description: "Desenvolvo ferramentas internas, CRMs e produtos digitais para os fluxos da sua empresa. Um pedido pode passar por responsáveis diferentes, com acessos e histórico definidos. Começamos pelo que precisa funcionar primeiro e planejamos a evolução.",
    audience: "Empresas com fluxos próprios e profissionais que precisam lançar ou evoluir um produto digital.",
    useCases: ["Portal para clientes e equipes com acessos distintos", "Fluxo de aprovação entre áreas, com regras e histórico", "Produto digital que integra serviços externos e processa tarefas em segundo plano"],
    benefits: ["Regras do negócio refletidas no software", "Acesso e responsabilidades definidos por função", "Histórico de decisões e falhas que a equipe pode consultar"],
    process: ["Mapeio os fluxos, as regras, os acessos e as exceções.", "Definimos o escopo, as integrações e as etapas de entrega.", "Validamos com situações reais de uso e alinhamos a publicação."],
    faq: [
      { question: "Posso começar com uma versão menor?", answer: "Sim. Definimos primeiro o fluxo mais importante e levantamos as possibilidades de evolução na proposta." },
      { question: "Posso aproveitar minhas planilhas?", answer: "Posso avaliar a qualidade e o formato dos dados e incluir a importação no escopo." },
    ],
    seoDescription: "Desenvolvimento de sistemas e produtos digitais sob medida em Maceió e remoto, com regras de negócio, permissões e integrações.",
    contactMessage: "Oi, André! Preciso de um sistema sob medida e queria conversar sobre o que ele precisa fazer.",
  }),
  digital({
    slug: "landing-pages", name: "Landing pages", featured: true,
    headline: "Uma página que ajuda quem conhece sua oferta a dar o próximo passo.",
    shortDescription: "Uma página focada em uma oferta, com um caminho claro para a pessoa pedir orçamento ou se cadastrar.",
    description: "Crio páginas para campanhas, lançamentos e eventos, com uma mensagem clara e um caminho para pedir orçamento ou se inscrever. A medição da ação pode fazer parte do escopo combinado.",
    audience: "Profissionais autônomos, pequenos negócios e empresas com uma oferta específica ou campanha segmentada.",
    useCases: ["Página para um serviço anunciado no Google", "Captação de inscrições para um evento", "Campanha de lançamento com contato direto"],
    benefits: ["Mensagem alinhada ao anúncio", "Chamada para ação fácil de localizar no celular", "Identificação da origem da campanha"],
    process: ["Definimos público, oferta e ação principal.", "Organizo conteúdo, prova e chamada para ação.", "Testamos a página, os links e os eventos definidos no escopo."],
    faq: [
      { question: "Você gerencia os anúncios?", answer: "O serviço cobre a página. Posso alinhar a implementação à sua campanha ou trabalhar com quem cuida do tráfego." },
      { question: "Posso medir cliques no WhatsApp?", answer: "Sim. A proposta pode incluir eventos de clique, UTMs e configuração da ferramenta de medição escolhida." },
    ],
    seoDescription: "Criação de landing pages em Maceió e atendimento remoto. Páginas para anúncios, lançamentos e captação de contatos, com foco na ação da campanha.",
    contactMessage: "Oi, André! Tenho uma oferta que quero divulgar com uma landing page. Podemos conversar sobre a página?",
  }),
  digital({
    slug: "desenvolvimento-de-sites", name: "Criação de sites", featured: false,
    headline: "Um site onde seus clientes encontram seus serviços e sabem como entrar em contato.",
    shortDescription: "Apresente sua empresa, organize seus serviços e dê aos clientes um caminho direto para falar com você.",
    description: "Organizo as páginas em torno das perguntas que um cliente faz antes de contratar. O escopo pode incluir conteúdo institucional, catálogo de serviços, projetos e contato.",
    audience: "Empresas locais e profissionais autônomos que precisam de um endereço próprio para apresentar o trabalho.",
    useCases: ["Site para um negócio de serviços", "Apresentação institucional com projetos", "Catálogo de serviços com páginas próprias"],
    benefits: ["Informações comerciais fáceis de encontrar", "Base técnica para aparecer em buscas", "Estrutura que permite adicionar páginas"],
    process: ["Levantamos os serviços, o público e os canais de contato.", "Definimos as páginas e os materiais necessários.", "Revisamos a experiência no celular e alinhamos a publicação."],
    faq: [
      { question: "Preciso ter domínio e hospedagem?", answer: "Podemos usar o que você já tem ou definir o que será necessário na proposta." },
      { question: "Posso aproveitar um site antigo?", answer: "Sim. Posso avaliar o conteúdo, as URLs e o que vale reaproveitar ou redirecionar." },
    ],
    seoDescription: "Criação de sites institucionais em Maceió e atendimento remoto. Apresente sua empresa e seus serviços com uma estrutura clara e contato direto.",
    contactMessage: "Oi, André! Quero criar ou atualizar meu site e conversar sobre o que ele precisa apresentar.",
  }),
  digital({
    slug: "automacao-de-processos", name: "Automação de processos", featured: true,
    headline: "Menos tarefas repetitivas para sua equipe acompanhar.",
    shortDescription: "Transforme cópias manuais, avisos e tarefas repetidas em fluxos com regras e responsáveis claros.",
    description: "Se sua equipe copia pedidos de um formulário para uma planilha, por exemplo, um fluxo pode registrar os dados, avisar o responsável e encaminhar exceções para revisão. Avalio as ferramentas e regras antes de definir a automação.",
    audience: "Empresas e equipes pequenas que repetem tarefas em planilhas, e-mails, formulários ou ferramentas internas.",
    useCases: ["Organizar solicitações recebidas em formulários", "Enviar lembretes a partir de prazos", "Encaminhar pedidos conforme a categoria"],
    benefits: ["Menos cópia e conferência manual", "Critérios consistentes de encaminhamento", "Exceções visíveis para quem pode resolvê-las"],
    process: ["Acompanho como a tarefa é feita hoje.", "Definimos regras, gatilhos e quem resolve exceções.", "Testamos o fluxo com situações normais e falhas previstas."],
    faq: [
      { question: "Preciso trocar minhas ferramentas?", answer: "Avalio primeiro o que já está em uso e quais ferramentas permitem integração." },
      { question: "O que acontece se uma etapa falhar?", answer: "Combinamos como registrar a falha, avisar o responsável e retomar o fluxo, de acordo com o escopo." },
    ],
    seoDescription: "Automação de processos para empresas de Maceió e atendimento remoto. Automatize registros, avisos e tarefas recorrentes com regras claras.",
    contactMessage: "Oi, André! Tenho uma tarefa que se repete e queria avaliar se dá para automatizar.",
  }),
  digital({
    slug: "bots-whatsapp", name: "Bots de WhatsApp", featured: false,
    headline: "Um bot para orientar clientes e encaminhar o atendimento.",
    shortDescription: "Automatize perguntas frequentes, coleta de informações iniciais e encaminhamento para atendimento humano.",
    description: "Um bot pode responder dúvidas frequentes, coletar informações e passar a conversa para sua equipe com o contexto necessário. Definimos juntos quando uma pessoa precisa assumir.",
    audience: "Negócios que recebem dúvidas recorrentes e solicitações comerciais pelo WhatsApp.",
    useCases: ["Triagem por assunto", "Respostas sobre serviços e horários", "Coleta de informações antes do atendimento"],
    benefits: ["Solicitações chegam com contexto", "Respostas consistentes para dúvidas recorrentes", "Encaminhamento para atendimento humano"],
    process: ["Reunimos as dúvidas recorrentes e desenhamos o fluxo de mensagens.", "Verifico conta, plataforma, permissões e custos envolvidos.", "Testamos respostas, exceções e transferência para uma pessoa."],
    faq: [
      { question: "Posso usar o número atual?", answer: "Depende da conta e da configuração disponível. Verifico a compatibilidade e os requisitos antes de incluir isso na proposta." },
      { question: "A plataforma tem custos próprios?", answer: "Podem existir cobranças da plataforma e de provedores. Esses custos são apresentados conforme o desenho do projeto." },
    ],
    seoDescription: "Desenvolvimento de bots de WhatsApp em Maceió e atendimento remoto. Organize triagem, dúvidas frequentes e encaminhamento ao atendimento humano.",
    contactMessage: "Oi, André! Quero melhorar meu atendimento no WhatsApp e avaliar se um bot pode ajudar.",
  }),
  digital({
    slug: "integracoes-de-sistemas", name: "Integrações de sistemas", featured: false,
    headline: "Leve as informações de uma ferramenta para outra.",
    shortDescription: "Conecte aplicações e APIs para registrar, consultar ou sincronizar informações entre sistemas.",
    description: "Um contato recebido no site pode seguir para o CRM, por exemplo. Avalio como conectar suas ferramentas e como tratar permissões, duplicidades e falhas na troca de dados.",
    audience: "Negócios que precisam trocar informações entre ferramentas internas e serviços externos.",
    useCases: ["Levar um contato do site ao CRM", "Atualizar pedidos em uma ferramenta interna", "Consumir dados de uma API num painel"],
    benefits: ["Menos retrabalho ao recadastrar informações", "Responsabilidade clara sobre cada dado", "Falhas rastreáveis para investigação"],
    process: ["Verifico documentação, permissões e limites das ferramentas.", "Definimos que dados circulam e qual sistema é a referência.", "Testamos a troca de dados e o tratamento de falhas antes de ativar."],
    faq: [
      { question: "Qualquer sistema pode ser integrado?", answer: "Depende dos meios de acesso, permissões e limites do fornecedor. A avaliação inicial confirma o caminho disponível." },
      { question: "A integração funciona em tempo real?", answer: "Isso depende das APIs e do intervalo que sua operação precisa. Avalio atualização por evento, agendamento ou consulta sob demanda." },
    ],
    seoDescription: "Integração de sistemas e APIs em Maceió e atendimento remoto. Conecte ferramentas e sincronize dados com tratamento de falhas.",
    contactMessage: "Oi, André! Uso ferramentas que precisam trocar informações. Quero avaliar como integrá-las.",
  }),
  digital({
    slug: "manutencao-de-sistemas", name: "Diagnóstico e manutenção de software", featured: false,
    headline: "Descubra o que está falhando no seu software.",
    shortDescription: "Investigo falhas, lentidão e dados inconsistentes para explicar o que encontrei e o que vale corrigir primeiro.",
    description: "Investigo os sintomas, os registros, o código ou as integrações disponíveis. Apresento os achados, o que foi possível confirmar e as correções ou melhorias que fazem sentido priorizar. A investigação pode ser contratada separadamente.",
    audience: "Empresas e profissionais que já possuem software e precisam corrigir falhas ou adicionar funcionalidades.",
    useCases: ["Investigar por que um erro aparece em alguns cadastros", "Descobrir por que uma página ou consulta ficou lenta", "Entender por que dois sistemas mostram dados diferentes"],
    benefits: ["Prioridade para o que afeta a operação", "Mudanças verificadas antes da publicação", "Planejamento das melhorias seguintes"],
    process: ["Levanto os sintomas, os acessos e o impacto na operação.", "Investigo a causa e apresento os achados e as correções prioritárias.", "Quando a correção entra no escopo, valido a mudança com você e combinamos a publicação."],
    faq: [
      { question: "Posso pedir só um diagnóstico?", answer: "O escopo pode começar pela investigação. Na proposta, fica claro se ela inclui alguma correção ou se os ajustes serão definidos depois." },
      { question: "Você trabalha com sistemas feitos por outra pessoa?", answer: "Posso avaliar. A proposta depende da tecnologia, do acesso autorizado ao código e das condições de publicação." },
      { question: "Posso combinar suporte contínuo?", answer: "Podemos definir frequência, escopo e responsabilidades conforme a necessidade do sistema." },
    ],
    seoDescription: "Diagnóstico e manutenção de software em Maceió e remoto. Investigo falhas, lentidão e integrações instáveis e proponho correções e melhorias.",
    contactMessage: "Oi, André! Estou com um problema num software que já uso. Quero ajuda para descobrir a causa e entender os próximos passos.",
  }),
  ...plannedServices.map(([slug, name, category, status]) => ({
    id: slug, slug, name, category, status, serviceArea: "Maceió, AL",
  })),
];

export const availableServices = services.filter((service): service is AvailableService => service.status === "available");

export const generalFAQ: FAQ[] = [
  { question: "Como solicito um orçamento?", answer: "Fale comigo pelo WhatsApp ou e-mail e conte o que precisa resolver. Se já usa alguma ferramenta ou tem um prazo em mente, inclua essa informação." },
  { question: "Preciso saber qual serviço contratar?", answer: "Pode começar me contando o que está acontecendo. Eu avalio com você se o melhor caminho é aproveitar uma ferramenta existente, integrar sistemas ou desenvolver algo novo." },
  { question: "Você atende empresas e pessoas físicas?", answer: "Sim. Atendo empresas, profissionais autônomos e pessoas físicas com demandas que podem ser resolvidas com software." },
  { question: "Você atende em Maceió e remotamente?", answer: "Sim. Trabalho a partir de Maceió, Alagoas, e também atendo remotamente para serviços digitais." },
  { question: "Quanto custa e como o prazo é definido?", answer: "Busco uma solução com bom custo-benefício para sua necessidade. O valor e o prazo são definidos na proposta, considerando escopo, integrações, materiais e validações." },
  { question: "Posso contratar suporte depois da entrega?", answer: "Sim. Podemos combinar manutenção e suporte conforme o projeto e a disponibilidade." },
  { question: "Quais serviços estão disponíveis hoje?", answer: "Diagnóstico e manutenção de software, desenvolvimento de sistemas, landing pages, sites, automação, bots de WhatsApp e integrações." },
];

export const hiringSteps = [
  ["Conversa inicial", "Você conta o que precisa resolver e como lida com isso hoje."],
  ["Avaliação inicial", "Entendo o cenário e avalio o que precisa ser investigado ou feito."],
  ["Proposta", "Combinamos prazo, investimento e o que entra no escopo."],
  ["Execução", "Faço o diagnóstico, a implementação ou ambos, conforme a proposta."],
  ["Entrega e acompanhamento", "Você valida o trabalho. Manutenção e melhorias podem ser combinadas conforme a proposta."],
] as const;
