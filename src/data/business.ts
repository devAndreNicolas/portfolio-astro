import type { AvailableService } from "./services";

function instagramProfile(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (["instagram.com", "www.instagram.com"].includes(url.hostname) && url.protocol === "https:" &&
      !url.port && !url.username && !url.password && /^\/[a-z0-9._]+\/?$/i.test(url.pathname)) {
      return `https://www.instagram.com${url.pathname}`;
    }
  } catch {
    return undefined;
  }
}

const whatsapp = import.meta.env.PUBLIC_WHATSAPP_NUMBER?.trim();

export const business = {
  name: "André Nicolas",
  email: "devandrenicolas@gmail.com",
  city: "Maceió",
  region: "Alagoas",
  whatsapp: whatsapp && /^[1-9][0-9]{7,14}$/.test(whatsapp) ? whatsapp : undefined,
  instagram: instagramProfile(import.meta.env.PUBLIC_INSTAGRAM_URL),
  linkedin: "https://www.linkedin.com/in/devandrenicolas",
  github: "https://github.com/devAndreNicolas",
  analyticsId: /^G-[A-Z0-9]+$/.test(import.meta.env.PUBLIC_GA4_ID ?? "") ? import.meta.env.PUBLIC_GA4_ID : undefined,
  searchConsole: import.meta.env.PUBLIC_GOOGLE_SITE_VERIFICATION,
};

export function contactLinks(service?: AvailableService) {
  const message = service?.contactMessage ?? "Olá, André! Encontrei seu site e gostaria de conversar sobre um projeto.";
  return {
    message,
    whatsapp: business.whatsapp ? `https://wa.me/${business.whatsapp}?text=${encodeURIComponent(message)}` : undefined,
    email: `mailto:${business.email}?subject=${encodeURIComponent(service ? `Orçamento — ${service.name}` : "Orçamento — serviços digitais")}&body=${encodeURIComponent(message)}`,
  };
}

export function quotePath(service?: string) {
  return service ? `/contato/?servico=${encodeURIComponent(service)}` : "/contato/";
}

export const socialProfiles = [business.instagram, business.linkedin, business.github].filter(Boolean);
