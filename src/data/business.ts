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

const whatsappOverride = import.meta.env.PUBLIC_WHATSAPP_NUMBER?.trim();
const whatsapp = whatsappOverride && /^[1-9][0-9]{7,14}$/.test(whatsappOverride)
  ? whatsappOverride
  : "5582920014210";

export const business = {
  name: "André Nicolas",
  email: "devandrenicolas@gmail.com",
  city: "Maceió",
  region: "Alagoas",
  whatsapp,
  whatsappLabel: `+${whatsapp}`.replace(/^\+55(\d{2})(\d{5})(\d{4})$/, "+55 $1 $2-$3"),
  instagram: instagramProfile(import.meta.env.PUBLIC_INSTAGRAM_URL),
  linkedin: "https://www.linkedin.com/in/devandrenicolas",
  github: "https://github.com/devAndreNicolas",
  analyticsId: /^G-[A-Z0-9]+$/.test(import.meta.env.PUBLIC_GA4_ID ?? "") ? import.meta.env.PUBLIC_GA4_ID : undefined,
  searchConsole: import.meta.env.PUBLIC_GOOGLE_SITE_VERIFICATION,
};

export function contactLinks(service?: AvailableService) {
  const message = service?.contactMessage ?? "Oi, André! Encontrei seu site e queria conversar sobre algo que preciso resolver.";
  const subject = service ? `Contato — ${service.name}` : "Contato pelo site";
  return {
    whatsapp: `https://wa.me/${business.whatsapp}?text=${encodeURIComponent(message)}`,
    email: `mailto:${business.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`,
  };
}

export function quotePath(service?: string) {
  return service ? `/contato/?servico=${encodeURIComponent(service)}` : "/contato/";
}

export const socialProfiles = [business.instagram, business.linkedin, business.github].filter(Boolean);
