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
    headline: "Sua operação merece um sistema feito para ela.",
    shortDescription: "Reúna cadastros, tarefas e informações num sistema que acompanha a rotina do seu negócio.",
    description: "Se planilhas e conversas viraram o único jeito de descobrir o que está pendente, posso reunir essas etapas em um sistema web com regras claras e acesso por perfil.",
    audience: "Equipes que lidam com solicitações, cadastros ou aprovações e precisam acompanhar o trabalho em um só lugar.",
    useCases: ["Painel de solicitações com responsáveis e etapas", "Área restrita para clientes ou colaboradores", "Cadastro com busca e histórico de alterações"],
    benefits: ["Menos informação espalhada", "Responsabilidades visíveis por etapa", "Acesso de acordo com o papel de cada pessoa"],
    process: ["Mapeio o fluxo e quem participa dele.", "Definimos quais telas, regras e dados entram na primeira versão.", "Você valida o fluxo antes da entrega e combinamos os próximos passos."],
    faq: [
      { question: "Posso começar com uma versão menor?", answer: "Sim. Definimos primeiro o fluxo mais importante e levantamos as possibilidades de evolução na proposta." },
      { question: "Posso aproveitar minhas planilhas?", answer: "Posso avaliar a qualidade e o formato dos dados e incluir a importação no escopo." },
    ],
    seoDescription: "Desenvolvimento de sistemas personalizados em Maceió e remoto. Organize cadastros, aprovações e fluxos internos em um sistema web com atendimento direto.",
    contactMessage: "Olá! Encontrei seu site e gostaria de conversar sobre um sistema para meu negócio.",
  }),
  digital({
    slug: "landing-pages", name: "Landing pages", featured: true,
    headline: "Da campanha ao próximo passo.",
    shortDescription: "Uma página focada em uma oferta, com um caminho claro para a pessoa pedir orçamento ou se cadastrar.",
    description: "Quem chega de um anúncio precisa reconhecer a oferta e saber o que fazer em seguida. Eu crio a página em torno dessa decisão e preparo a medição da ação combinada.",
    audience: "Profissionais autônomos, pequenos negócios e empresas com uma oferta específica ou campanha segmentada.",
    useCases: ["Página para um serviço anunciado no Google", "Captação de inscrições para um evento", "Campanha de lançamento com contato direto"],
    benefits: ["Mensagem alinhada ao anúncio", "Chamada para ação fácil de localizar no celular", "Identificação da origem da campanha"],
    process: ["Definimos público, oferta e ação principal.", "Organizo conteúdo, prova e chamada para ação.", "Testamos a página, os links e os eventos definidos no escopo."],
    faq: [
      { question: "Você gerencia os anúncios?", answer: "O serviço cobre a página. Posso alinhar a implementação à sua campanha ou trabalhar com quem cuida do tráfego." },
      { question: "Posso medir cliques no WhatsApp?", answer: "Sim. A proposta pode incluir eventos de clique, UTMs e configuração da ferramenta de medição escolhida." },
    ],
    seoDescription: "Criação de landing pages em Maceió e atendimento remoto. Páginas para anúncios, lançamentos e captação de contatos, com foco na ação da campanha.",
    contactMessage: "Olá! Quero conversar sobre uma landing page para divulgar minha oferta.",
  }),
  digital({
    slug: "desenvolvimento-de-sites", name: "Criação de sites", featured: false,
    headline: "Um site que explica seu trabalho e facilita o contato.",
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
    contactMessage: "Olá! Gostaria de conversar sobre um site para apresentar meu negócio.",
  }),
  digital({
    slug: "automacao-de-processos", name: "Automação de processos", featured: true,
    headline: "Tire o trabalho repetitivo da sua rotina.",
    shortDescription: "Transforme cópias manuais, avisos e tarefas repetidas em fluxos com regras e responsáveis claros.",
    description: "Mapeio as etapas que se repetem e identifico onde vale automatizar. O fluxo pode registrar dados, enviar avisos ou encaminhar exceções para revisão.",
    audience: "Empresas e equipes pequenas que repetem tarefas em planilhas, e-mails, formulários ou ferramentas internas.",
    useCases: ["Organizar solicitações recebidas em formulários", "Enviar lembretes a partir de prazos", "Encaminhar pedidos conforme a categoria"],
    benefits: ["Menos cópia e conferência manual", "Critérios consistentes de encaminhamento", "Exceções visíveis para quem pode resolvê-las"],
    process: ["Acompanho como a tarefa é feita hoje.", "Definimos regras, gatilhos e quem resolve exceções.", "Testamos o fluxo com situações normais e falhas previstas."],
    faq: [
      { question: "Preciso trocar minhas ferramentas?", answer: "Avalio primeiro o que já está em uso e quais ferramentas permitem integração." },
      { question: "O que acontece se uma etapa falhar?", answer: "Combinamos como registrar a falha, avisar o responsável e retomar o fluxo, de acordo com o escopo." },
    ],
    seoDescription: "Automação de processos para empresas de Maceió e atendimento remoto. Automatize registros, avisos e tarefas recorrentes com regras claras.",
    contactMessage: "Olá! Tenho um processo manual que gostaria de automatizar.",
  }),
  digital({
    slug: "bots-whatsapp", name: "Bots de WhatsApp", featured: false,
    headline: "Organize as primeiras mensagens do atendimento.",
    shortDescription: "Automatize perguntas frequentes, coleta de informações iniciais e encaminhamento para atendimento humano.",
    description: "Um bot pode receber a primeira mensagem, orientar o cliente e encaminhar a conversa com o contexto necessário. Defino com você em que ponto uma pessoa precisa assumir.",
    audience: "Negócios que recebem dúvidas recorrentes e solicitações comerciais pelo WhatsApp.",
    useCases: ["Triagem por assunto", "Respostas sobre serviços e horários", "Coleta de informações antes do atendimento"],
    benefits: ["Solicitações chegam com contexto", "Respostas consistentes para dúvidas recorrentes", "Encaminhamento para atendimento humano"],
    process: ["Reunimos as dúvidas recorrentes e desenhamos o fluxo de mensagens.", "Verifico conta, plataforma, permissões e custos envolvidos.", "Testamos respostas, exceções e transferência para uma pessoa."],
    faq: [
      { question: "Posso usar o número atual?", answer: "Depende da conta e da configuração disponível. Verifico a compatibilidade e os requisitos antes de incluir isso na proposta." },
      { question: "A plataforma tem custos próprios?", answer: "Podem existir cobranças da plataforma e de provedores. Esses custos são apresentados conforme o desenho do projeto." },
    ],
    seoDescription: "Desenvolvimento de bots de WhatsApp em Maceió e atendimento remoto. Organize triagem, dúvidas frequentes e encaminhamento ao atendimento humano.",
    contactMessage: "Olá! Gostaria de conversar sobre um bot para organizar meu atendimento pelo WhatsApp.",
  }),
  digital({
    slug: "integracoes-de-sistemas", name: "Integrações de sistemas", featured: false,
    headline: "Faça suas ferramentas trabalharem juntas.",
    shortDescription: "Conecte aplicações e APIs para registrar, consultar ou sincronizar informações entre sistemas.",
    description: "Quando cada ferramenta guarda uma parte do processo, alguém acaba fazendo a ponte à mão. Posso conectar os sistemas e definir como tratar permissões, duplicidades e falhas.",
    audience: "Negócios que precisam trocar informações entre ferramentas internas e serviços externos.",
    useCases: ["Levar um contato do site ao CRM", "Atualizar pedidos em uma ferramenta interna", "Consumir dados de uma API num painel"],
    benefits: ["Menos retrabalho ao recadastrar informações", "Responsabilidade clara sobre cada dado", "Falhas rastreáveis para investigação"],
    process: ["Verifico documentação, permissões e limites das ferramentas.", "Definimos que dados circulam e qual sistema é a referência.", "Testamos a troca de dados e o tratamento de falhas antes de ativar."],
    faq: [
      { question: "Qualquer sistema pode ser integrado?", answer: "Depende dos meios de acesso, permissões e limites do fornecedor. A avaliação inicial confirma o caminho disponível." },
      { question: "A integração funciona em tempo real?", answer: "Isso depende das APIs e do intervalo que sua operação precisa. Avalio atualização por evento, agendamento ou consulta sob demanda." },
    ],
    seoDescription: "Integração de sistemas e APIs em Maceió e atendimento remoto. Conecte ferramentas e sincronize dados com tratamento de falhas.",
    contactMessage: "Olá! Preciso integrar duas ferramentas e gostaria de conversar sobre as opções.",
  }),
  digital({
    slug: "manutencao-de-sistemas", name: "Manutenção de sistemas", featured: false,
    headline: "Melhore o software que seu negócio já usa.",
    shortDescription: "Investigue falhas, atualize dependências e evolua fluxos de um site ou sistema existente.",
    description: "Começo pelo problema que limita o uso hoje. Avalio o código, os acessos e como reproduzir a situação para propor uma correção ou melhoria com escopo definido.",
    audience: "Empresas e profissionais que já possuem software e precisam corrigir falhas ou adicionar funcionalidades.",
    useCases: ["Investigar erros em um fluxo de cadastro", "Atualizar dependências de uma aplicação web", "Melhorar telas lentas ou difíceis de usar"],
    benefits: ["Prioridade para o que afeta a operação", "Mudanças verificadas antes da publicação", "Planejamento das melhorias seguintes"],
    process: ["Analiso os sintomas e a disponibilidade de acessos.", "Proponho a intervenção a partir do diagnóstico.", "Valido a mudança com você e combinamos a estratégia de publicação."],
    faq: [
      { question: "Você trabalha com sistemas feitos por outra pessoa?", answer: "Posso avaliar. A proposta depende da tecnologia, do acesso autorizado ao código e das condições de publicação." },
      { question: "Posso combinar suporte contínuo?", answer: "Podemos definir frequência, escopo e responsabilidades conforme a necessidade do sistema." },
    ],
    seoDescription: "Manutenção e evolução de sistemas web em Maceió e atendimento remoto. Diagnóstico de falhas, correções e melhorias em software existente.",
    contactMessage: "Olá! Tenho um sistema existente que precisa de manutenção ou melhorias.",
  }),
  ...plannedServices.map(([slug, name, category, status]) => ({
    id: slug, slug, name, category, status, serviceArea: "Maceió, AL",
  })),
];

export const availableServices = services.filter((service): service is AvailableService => service.status === "available");

export const generalFAQ: FAQ[] = [
  { question: "Como solicito um orçamento?", answer: "Abra a página de contato e conte o que você precisa resolver. Se já usa alguma ferramenta ou tem um prazo em mente, pode incluir essa informação." },
  { question: "Você atende empresas e pessoas físicas?", answer: "Sim. Atendo empresas, profissionais autônomos e pessoas físicas que precisam de um serviço digital do catálogo." },
  { question: "Você atende em Maceió e remotamente?", answer: "Sim. Trabalho a partir de Maceió, Alagoas, e também atendo remotamente para serviços digitais." },
  { question: "Quanto custa e como o prazo é definido?", answer: "O valor e o prazo são definidos na proposta, considerando o escopo, as integrações, os materiais disponíveis e as etapas de validação." },
  { question: "Posso contratar suporte depois da entrega?", answer: "Sim. Podemos combinar manutenção e suporte conforme o projeto e a disponibilidade." },
  { question: "Quais serviços estão disponíveis hoje?", answer: "Desenvolvimento de sistemas, landing pages, sites, automação, bots de WhatsApp, integrações e manutenção de software." },
];

export const hiringSteps = [
  ["Conversa inicial", "Você conta o que precisa resolver e como lida com isso hoje."],
  ["Análise", "Avalio o cenário e proponho um caminho de trabalho."],
  ["Proposta", "Definimos o que será entregue, o investimento e o prazo."],
  ["Implementação", "Desenvolvo a solução e apresento as etapas combinadas."],
  ["Entrega", "Você valida o trabalho e alinhamos o suporte previsto."],
] as const;
