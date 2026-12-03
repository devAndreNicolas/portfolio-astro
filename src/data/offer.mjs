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
    ? `Oi, André! Vi a oferta de R$ ${price} para o site com painel de orçamentos. Ainda tem vaga? Quero entender como funcionaria para minha empresa.`
    : `Oi, André! Vi o pacote de R$ ${price} para o site com painel de orçamentos. Quero entender como funcionaria para minha empresa.`;

  return { active, remaining, price, availability, whatsappMessage };
}

export const offer = {
  path: "/oferta/",
  title: "Site profissional com painel de orçamentos",
  promotionPrice,
  regularPrice,
  renewalPrice: 99,
  deposit: "98,50",
  totalSlots,
  ...offerAvailability(),
  socialImage: {
    path: "/assets/oferta/compartilhamento.png",
    alt: "André Nicolas. Site profissional com painel de orçamentos.",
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
    headline: "Site profissional com painel de orçamentos.",
    support: "Mostre seus serviços, receba pedidos e veja quais ainda estão sem resposta.",
    caption: `Coloque os serviços da sua empresa em um site e receba pedidos de orçamento organizados em um painel. Você vê quem entrou em contato e quais pedidos ainda precisam de resposta.\n\n${terms}\n\nToque em Saiba mais para entender como funciona.`,
    alt: `Oferta direta de site com painel de orçamentos. ${terms}`,
  },
  {
    id: "feed-indicacao",
    name: "Feed · Indicação de clientes",
    theme: "paper",
    width: 1080,
    height: 1350,
    headline: "Quando alguém indica sua empresa, que link você manda?",
    support: "Mostre seu trabalho em um site e acompanhe os pedidos de orçamento no painel.",
    caption: `Quando alguém indica sua empresa, que link você manda?\n\nEu monto um site com seus serviços e fotos. A pessoa pode pedir orçamento, e você acompanha no painel o que ela precisa e se o pedido já foi respondido.\n\n${terms}\n\nToque em Saiba mais para ver o caminho de um pedido.`,
    alt: `Quando alguém indica sua empresa, que link você manda? Site com painel de orçamentos. ${terms}`,
  },
  {
    id: "story-oferta",
    name: "Stories · Oferta vertical",
    theme: "ink",
    width: 1080,
    height: 1920,
    headline: "Seu site com painel de orçamentos.",
    support: "Da primeira visita ao pedido de orçamento registrado.",
    caption: `Seu site com painel de orçamentos. ${terms} Veja o que está incluído.`,
    alt: `Anúncio vertical de site com painel de orçamentos. ${terms}`,
  },
].map((creative) => ({ ...creative, image: `/assets/oferta/${creative.id}.png` }));
