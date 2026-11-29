/**
 * Read the story frames, feed slides and captions from the editorial source.
 * @param {string} markdown
 */
export function readInstagramEditorial(markdown) {
  const sections = new Map(markdown.replace(/\r\n/g, "\n").split(/^## /m).slice(1).map((section) => {
    const lineEnd = section.indexOf("\n");
    return [section.slice(0, lineEnd), section.slice(lineEnd + 1)];
  }));

  /** @param {string} heading */
  function entries(heading) {
    const section = sections.get(heading);
    if (!section) throw new Error(`Seção do Instagram ausente: ${heading}`);
    return section.split(/^### /m).slice(1).map((entry) => {
      const lineEnd = entry.indexOf("\n");
      return { heading: entry.slice(0, lineEnd), content: entry.slice(lineEnd + 1) };
    });
  }

  /** @param {string} content */
  function frames(content) {
    return [...content.matchAll(/^\d+\. \*\*(.+?)\*\* ?(.*)$/gm)].map(([, title, text]) => {
      const [body, destination] = text.split(" Destino ");
      const route = destination?.match(/`(\/[^\s`]+)`/)?.[1];
      return { title, body, route };
    });
  }

  const highlights = entries("Destaques").map(({ heading: title, content }) => {
    const id = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, "-");
    const slides = frames(content);
    if (!slides.length) throw new Error(`Destaque sem telas: ${title}`);
    return { id: `destaque-${id}`, title, slides };
  });

  const posts = entries("Publicações do primeiro mês").map(({ heading, content }, index) => {
    const number = String(index + 1).padStart(2, "0");
    if (!heading.startsWith(`${number} `)) throw new Error(`Ordem inválida no editorial: ${heading}`);
    const title = heading.slice(3);
    const [slidesText, captionText] = (content.split("**Telas**")[1] ?? "").split("**Legenda**");
    const slides = frames(slidesText);
    const caption = (captionText?.split("**Produção**")[0] ?? "").split("\n")
      .filter((line) => line.startsWith(">")).map((line) => line.replace(/^> ?/, "")).join("\n").trim();
    if (!slides.length || !caption) throw new Error(`Telas ou legenda ausentes: ${title}`);
    return { id: `post-${number}`, title, week: Math.floor(index / 3) + 1, pinned: index < 3, slides, caption };
  });

  return { highlights, posts };
}

/** @param {string} id @param {number | "capa"} frame */
export function instagramAsset(id, frame) {
  return `/assets/instagram/${id}/${String(frame).padStart(2, "0")}.png`;
}
