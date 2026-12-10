import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { offer, offerCreatives } from "../src/data/offer.mjs";

const output = new URL("../public/assets/oferta/", import.meta.url);
const [font, mark] = await Promise.all([
  readFile(new URL(import.meta.resolve("@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2")), "base64"),
  readFile(new URL("../public/assets/marca/icone-andre-nicolas-512.png", import.meta.url), "base64"),
]);

function escape(text) {
  return text.replace(/[&<>]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[character]);
}

function artwork({ headline, support, theme, width, height, social }) {
  const className = `${theme} ${social ? "social" : height === 1920 ? "story" : "feed"}`;
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><style>
    @font-face { font-family: Display; src: url(data:font/woff2;base64,${font}); font-weight: 300 700; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Display, sans-serif; }
    main {
      --blue: #244be8; --paper: #f5f4ef; --ink: #171717;
      --ground: var(--paper); --text: var(--ink); --accent: var(--blue); --rule: #17171745;
      --price-ground: var(--blue); --price-text: #fff;
      width: ${width}px; height: ${height}px; padding: 72px 80px; background: var(--ground); color: var(--text);
      display: flex; flex-direction: column; justify-content: space-between; gap: 35px;
    }
    .blue { --ground: var(--blue); --text: #fff; --accent: #fff; --rule: #ffffff85; --price-ground: var(--paper); --price-text: var(--blue); }
    .ink { --ground: var(--ink); --text: var(--paper); --accent: #bbc7ff; --rule: #ffffff80; --price-ground: #bbc7ff; --price-text: var(--ink); }
    .story { padding: 230px 80px 315px; }
    .social { padding: 58px 70px; }
    header, footer { display: flex; justify-content: space-between; align-items: center; gap: 20px; }
    header { padding-bottom: 25px; border-bottom: 2px solid var(--rule); }
    footer { padding-top: 25px; border-top: 2px solid var(--rule); font-size: 29px; font-weight: 550; }
    .brand { display: flex; align-items: center; gap: 18px; font-size: 36px; font-weight: 650; }
    .brand img { width: 60px; height: 60px; }
    .slots { color: var(--accent); font-size: 26px; font-weight: 650; text-transform: uppercase; letter-spacing: .045em; }
    h1 { max-width: 950px; margin: 0; font-size: 106px; font-weight: 680; line-height: .98; letter-spacing: -.07em; }
    .paper h1 { font-size: 104px; }
    .social h1 { font-size: 93px; }
    .support { max-width: 780px; margin: 30px 0 0; font-size: 42px; line-height: 1.22; letter-spacing: -.025em; }
    .social .support { font-size: 32px; }
    .price-block { align-self: end; min-width: 420px; padding: 25px 34px 27px; background: var(--price-ground); color: var(--price-text); }
    .price { margin: 0; font-size: 142px; line-height: .92; font-weight: 680; letter-spacing: -.08em; }
    .price span { font-size: .44em; letter-spacing: -.05em; }
    .after { margin: 15px 0 0; font-size: 30px; }
  </style><main class="${className}">
  <header>
    <div class="brand"><img src="data:image/png;base64,${mark}" alt="">André Nicolas</div>
    ${social ? "" : `<span class="slots">Só ${offer.totalSlots} vagas</span>`}
  </header>
  <div><h1>${escape(headline)}</h1><p class="support">${escape(support)}</p></div>
  ${social ? "" : `<div class="price-block"><p class="price"><span>R$</span> ${offer.promotionPrice}</p>
    <p class="after">Após as ${offer.totalSlots} vagas, R$ ${offer.regularPrice}.</p></div>
    <footer><span>12 meses no ar incluídos</span><span>Domínio à parte</span></footer>`}
  </main></html>`;
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
try {
  const page = await browser.newPage();
  const assets = [
    ...offerCreatives,
    {
      id: "compartilhamento",
      social: true,
      theme: "blue",
      width: 1200,
      height: 630,
      headline: offerCreatives[0].headline,
      support: "Site com gestão de conteúdo e painel de pedidos.",
    },
  ];
  for (const asset of assets) {
    await page.setViewportSize({ width: asset.width, height: asset.height });
    await page.setContent(artwork(asset));
    await page.evaluate(() => document.fonts.ready);
    const fits = await page.evaluate(() => {
      const frame = document.querySelector("main");
      const bounds = frame.getBoundingClientRect();
      const style = getComputedStyle(frame);
      const bottom = bounds.bottom - Number.parseFloat(style.paddingBottom);
      return [...frame.children].every((child) => child.getBoundingClientRect().bottom <= bottom + 1) &&
        document.documentElement.scrollWidth === innerWidth && document.documentElement.scrollHeight === innerHeight;
    });
    if (!fits) throw new Error(`O conteúdo excede a arte ${asset.id}.`);
    await page.screenshot({ path: fileURLToPath(new URL(`${asset.id}.png`, output)) });
  }
} finally {
  await browser.close();
}
console.log("Quatro imagens da oferta geradas.");
