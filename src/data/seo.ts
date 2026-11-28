import { business, socialProfiles } from "./business";

export function identity(origin: URL) {
  return {
    "@type": "Person",
    "@id": new URL("/#andre-nicolas", origin).href,
    name: business.name,
    url: new URL("/sobre/", origin).href,
    jobTitle: "Desenvolvedor de software independente",
    email: business.email,
    sameAs: socialProfiles,
  };
}

export function areas() {
  return [
    { "@type": "City", name: business.city, containedInPlace: { "@type": "State", name: business.region } },
    { "@type": "Country", name: "Brasil" },
  ];
}
