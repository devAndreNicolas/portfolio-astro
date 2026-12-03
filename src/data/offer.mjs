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
    ? `Oi, André! Vi a oferta de R$ ${price} para o site com painel de orçamentos. Ainda tem vaga? Quero entender como posso divulgar meu trabalho e receber pedidos pelo site.`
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
    alt: "André Nicolas. Seu próximo cliente precisa conhecer seu trabalho. Site profissional com painel de orçamentos.",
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
    headline: "Seu próximo cliente precisa conhecer seu trabalho.",
    support: "Site profissional para mostrar seus serviços e receber pedidos de orçamento.",
    caption: `Quando alguém encontra sua empresa, consegue ver o que você oferece e pedir um orçamento? Eu monto um site com seus serviços, fotos e um painel para você acompanhar os pedidos. Você pode usar o link nas redes sociais, nas indicações e nos anúncios.\n\n${terms}\n\nToque em Saiba mais e experimente como um pedido aparece no painel.`,
    alt: `Seu próximo cliente precisa conhecer seu trabalho. Site profissional para receber pedidos de orçamento. ${terms}`,
  },
  {
    id: "feed-indicacao",
    name: "Feed · Indicação de clientes",
    theme: "paper",
    width: 1080,
    height: 1350,
    headline: "Quando alguém indica sua empresa, que link você manda?",
    support: "Mostre seus serviços em um link que já recebe pedidos de orçamento.",
    caption: `Quando alguém indica sua empresa, que link você manda?\n\nCom um site próprio, a pessoa pode ver o que você faz, conhecer exemplos do seu trabalho e pedir orçamento. O pedido fica no painel, com o contato e o que ela precisa, para você dar retorno pelo WhatsApp.\n\n${terms}\n\nToque em Saiba mais e veja o caminho de um pedido.`,
    alt: `Quando alguém indica sua empresa, que link você manda? Site com painel de orçamentos. ${terms}`,
  },
  {
    id: "story-oferta",
    name: "Stories · Oferta vertical",
    theme: "ink",
    width: 1080,
    height: 1920,
    headline: "Dê a quem viu seu trabalho um jeito de pedir orçamento.",
    support: "Site para divulgar seus serviços. Painel para acompanhar pedidos.",
    caption: `Divulgue seus serviços e dê a quem se interessar um jeito de pedir orçamento. ${terms} Veja o que está incluído.`,
    alt: `Dê a quem viu seu trabalho um jeito de pedir orçamento. Site e painel. ${terms}`,
  },
].map((creative) => ({ ...creative, image: `/assets/oferta/${creative.id}.png` }));
