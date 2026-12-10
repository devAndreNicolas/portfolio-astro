const promotionPrice = 197;
const regularPrice = 397;
const totalSlots = 3;
// Atualize somente após a confirmação da entrada e reconstrua o site.
const confirmedSlots = 0;

export function offerAvailability(confirmed = confirmedSlots) {
  if (!Number.isInteger(confirmed) || confirmed < 0 || confirmed > totalSlots) {
    throw new RangeError("O número de vagas confirmadas está fora da campanha.");
  }
  const remaining = totalSlots - confirmed;
  const active = remaining > 0;
  const price = active ? promotionPrice : regularPrice;
  const availability = remaining === totalSlots
    ? `Só ${totalSlots} vagas nesse valor`
    : remaining > 1 ? `Restam ${remaining} vagas nesse valor`
      : active ? "Última vaga nesse valor" : `Vagas de R$ ${promotionPrice} preenchidas`;
  const whatsappMessage = active
    ? `Oi, André! Quero o site de R$ ${price}, com área para editar conteúdos e painel de pedidos. Ainda tem vaga? Podemos combinar os detalhes para minha empresa?`
    : `Oi, André! Quero o site de R$ ${price}, com área para editar conteúdos e painel de pedidos. Podemos combinar os detalhes para minha empresa?`;

  return { active, remaining, price, availability, whatsappMessage };
}

export const offer = {
  path: "/oferta/",
  title: "Site profissional com gestão de conteúdo e pedidos",
  promotionPrice,
  regularPrice,
  renewalPrice: 99,
  deposit: "98,50",
  totalSlots,
  ...offerAvailability(),
  socialImage: {
    path: "/assets/oferta/compartilhamento.png",
    alt: "André Nicolas. Seu site, nas suas mãos. Site profissional com gestão de conteúdo e painel de pedidos.",
  },
};

const terms = `R$ ${promotionPrice} com 12 meses no ar. Só ${totalSlots} vagas nesse valor. Domínio à parte. Após as vagas, R$ ${regularPrice}.`;

export const offerCreatives = [
  {
    id: "feed-oferta",
    name: "Feed · Oferta direta",
    theme: "blue",
    width: 1080,
    height: 1350,
    headline: "Seu site, nas suas mãos.",
    support: "Edite seus conteúdos. Acompanhe os pedidos do site.",
    caption: `Eu crio seu site e você atualiza textos, produtos e serviços pela área do dono. Seu cliente preenche um formulário curto, o pedido fica no painel e ele pode abrir o WhatsApp com uma mensagem pronta para conferir e enviar.\n\n${terms}\n\nToque em Saiba mais para ver o pacote e falar comigo.`,
    alt: `Seu site, nas suas mãos. Edite conteúdos e acompanhe pedidos. ${terms}`,
  },
  {
    id: "feed-indicacao",
    name: "Feed · Indicação de clientes",
    theme: "paper",
    width: 1080,
    height: 1350,
    headline: "Quando alguém indica sua empresa, que link você manda?",
    support: "Um site para apresentar seu trabalho, editar conteúdos e receber pedidos.",
    caption: `Quando alguém indica sua empresa, que link você manda?\n\nTenha um site com seus produtos e serviços e uma área para atualizar os conteúdos. Quem se interessa preenche um formulário curto. Você vê o pedido no painel, e o cliente pode continuar no WhatsApp com a mensagem pronta. As conversas ficam no WhatsApp.\n\n${terms}\n\nToque em Saiba mais e veja o que está incluído.`,
    alt: `Quando alguém indica sua empresa, que link você manda? Site com gestão de conteúdo e pedidos. ${terms}`,
  },
  {
    id: "story-oferta",
    name: "Stories · Oferta vertical",
    theme: "ink",
    width: 1080,
    height: 1920,
    headline: "Mostre seu trabalho. Receba pedidos.",
    support: "Site com área para editar conteúdos e painel de pedidos.",
    caption: `Seu site para apresentar produtos e serviços, com área para atualizar conteúdos e painel dos pedidos recebidos pelo formulário. Seu cliente pode abrir o WhatsApp com uma mensagem pronta para enviar. ${terms} Veja o pacote completo.`,
    alt: `Mostre seu trabalho. Receba pedidos. Site com gestão de conteúdo e painel de pedidos. ${terms}`,
  },
].map((creative) => ({ ...creative, image: `/assets/oferta/${creative.id}.png` }));
