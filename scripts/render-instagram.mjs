import { mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { chromium } from "playwright";
import { instagramAsset, readInstagramEditorial } from "../src/data/instagram.mjs";

const source = await readFile(new URL("../docs/instagram/editorial.md", import.meta.url), "utf8");
const { highlights, posts } = readInstagramEditorial(source);

async function embeddedFont(specifier) {
  const bytes = await readFile(new URL(import.meta.resolve(specifier)));
  return `data:font/woff2;base64,${bytes.toString("base64")}`;
}

const [displayFont, bodyFont, monoFont, mark] = await Promise.all([
  embeddedFont("@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2"),
  embeddedFont("@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"),
  embeddedFont("@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2"),
  readFile(new URL("../public/assets/marca/icone-andre-nicolas-512.png", import.meta.url), "base64"),
]);

function safe(text) {
  return text.replace(/[&<>"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character]);
}

const illustratedFrames = {
  "destaque-na-pratica-3": ["Contato no rodapé", "Contato na abertura"],
  "post-05-1": ["Pedido enviado", "Aguardando resposta"],
  "post-05-2": ["E-mail", "Cópia manual", "Aviso manual"],
  "post-05-3": ["Formulário", "Lista de atendimento", "Aviso automático"],
  "post-05-4": ["Contato ausente", "Revisão pela equipe"],
  "post-08-4": ["Envio pendente", "Retomada", "Registro entregue"],
  "post-09-4": ["Primeiras informações", "Atendimento humano"],
  "post-10-3": ["Pedido", "Aprovação", "Aviso"],
  "post-11-4": ["Recebido", "Em análise", "Aprovado"],
};

const visualExamples = {
  "post-05-5": `<div class="sample-grid">
    <div><strong>Mensagem fictícia</strong><p>“Preciso de um site para minha clínica, com os serviços e um jeito de pedir agendamento.”</p></div>
    <div><strong>Resumo sugerido pela IA</strong><p><b>Assunto:</b> site para clínica.<br><b>Pedido:</b> apresentar serviços e receber solicitações de agendamento.</p></div>
  </div>`,
  "post-07-3": `<div class="phone-grid">
    <figure><figcaption>Antes</figcaption><div class="phone"><div class="phone-bar">Clima Local</div>
      <strong>Bem-vindo!</strong><p>Somos uma empresa que atende residências e comércios. Conheça nossa história e veja como trabalhamos.</p>
      <div class="phone-footer">Sobre · Serviços · Contato</div>
    </div></figure>
    <figure><figcaption>Depois</figcaption><div class="phone"><div class="phone-bar">Clima Local</div>
      <strong>Manutenção de ar-condicionado em Maceió</strong><p>Para casas, apartamentos e comércios.</p>
      <span class="phone-button">Pedir orçamento</span>
    </div></figure>
  </div>`,
};

const highlightSymbols = {
  "destaque-servicos": "+",
  "destaque-na-pratica": "↗",
  "destaque-sobre-mim": "AN",
  "destaque-duvidas": "?",
  "destaque-contato": "@",
};

function artwork({ title, body, topic, number, total, height, theme, coverSymbol, diagram, example }) {
  const progress = total > 1
    ? `<div class="rail" aria-hidden="true">${Array.from({ length: total }, (_, index) => {
      const step = index + 1;
      if (step === number) return '<span class="current"></span>';
      if (step < number) return '<span class="completed"></span>';
      return "<span></span>";
    }).join("")}</div>`
    : "";
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><style>
@font-face { font-family: Display; src: url(${displayFont}); font-weight: 300 700; }
@font-face { font-family: Body; src: url(${bodyFont}); font-weight: 100 900; }
@font-face { font-family: Mono; src: url(${monoFont}); }
* { box-sizing: border-box; }
body { margin: 0; }
main {
  --ink: #171717; --paper: #f5f4ef; --blue: #244be8;
  --foreground: var(--ink); --background: var(--paper); --accent: var(--blue); --rule: #17171739;
  width: 1080px; height: ${height}px; padding: 80px 84px 72px;
  color: var(--foreground); background: var(--background); position: relative;
  display: flex; flex-direction: column; justify-content: space-between;
}
main.blue { --foreground: #fff; --background: var(--blue); --accent: #fff; --rule: #ffffff70; }
main.ink { --foreground: var(--paper); --background: var(--ink); --accent: #b6c2ff; --rule: #ffffff60; }
main.story { padding-block: 225px 220px; }
header, footer { min-height: 58px; display: flex; align-items: center; justify-content: space-between; gap: 25px; }
header { border-bottom: 2px solid var(--rule); padding-bottom: 28px; }
footer { border-top: 2px solid var(--rule); padding-top: 22px; }
header img { width: 62px; height: 62px; display: block; }
.brand { display: flex; align-items: center; gap: 20px; font: 600 32px/1 Display, sans-serif; }
.topic, footer { font: 400 24px/1.3 Mono, monospace; }
.topic { color: var(--accent); }
.art { margin-block: 32px; }
h1 { margin: 44px 0 0; max-width: 910px; font: 650 ${title.length > 50 ? 86 : title.length > 33 ? 99 : 116}px/.99 Display, sans-serif; letter-spacing: -.069em; overflow-wrap: break-word; }
p { max-width: 780px; margin: 34px 0 0; font: 440 43px/1.26 Body, sans-serif; letter-spacing: -.025em; }
.rail { display: flex; align-items: start; height: 25px; width: 100%; gap: 12px; }
.rail span { flex: 1; height: 8px; background: var(--foreground); opacity: .22; }
.rail .completed { background: var(--accent); opacity: .52; }
.rail .current { background: var(--accent); opacity: 1; }
main.cover { text-align: center; }
main.cover .art { width: 100%; display: grid; justify-items: center; }
main.cover .stamp { width: 290px; height: 290px; display: grid; place-items: center; border: 4px solid var(--accent); color: var(--accent); font: 600 126px/1 Display, sans-serif; }
main.cover h1 { margin-top: 38px; font-size: 78px; }
.diagram { display: flex; align-items: stretch; gap: 14px; margin-top: 45px; }
.diagram span { display: grid; place-items: center; flex: 1; text-align: center; min-height: 104px; padding: 18px; border: 2px solid var(--rule); font: 400 24px/1.25 Mono, monospace; }
.diagram span:last-child { color: var(--accent); border-color: var(--accent); }
.diagram b { align-self: center; color: var(--accent); font: 600 33px/1 Display, sans-serif; }
.art.example h1 { font-size: 86px; }
.art.example > p { font-size: 36px; margin-top: 24px; }
.sample-grid, .phone-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; margin-top: 34px; }
.sample-grid > div { border: 2px solid var(--rule); padding: 26px; }
.sample-grid > div:last-child { border-color: var(--accent); }
.sample-grid strong, .phone-grid figcaption { color: var(--accent); font: 400 23px/1.25 Mono, monospace; }
.sample-grid p { margin-top: 16px; font-size: 28px; }
.phone-grid { max-width: 840px; }
.phone-grid figure { margin: 0; }
.phone-grid figcaption { margin-bottom: 10px; }
.phone { min-height: 385px; height: calc(100% - 39px); display: flex; flex-direction: column; padding: 17px 22px; border: 6px solid var(--ink); border-radius: 26px; background: #fff; color: var(--ink); }
.phone-bar { border-bottom: 1px solid #d3d3d3; padding-bottom: 11px; margin-bottom: 27px; font: 600 22px/1.2 Display, sans-serif; }
.phone strong { font: 650 31px/1.08 Display, sans-serif; }
.phone p { margin: 14px 0 24px; font-size: 21px; }
.phone-footer { margin-top: auto; padding-top: 12px; border-top: 1px solid #d3d3d3; font: 400 16px/1.2 Mono, monospace; }
.phone-button { align-self: start; padding: 10px 14px; background: var(--blue); color: #fff; font: 550 20px/1.2 Body, sans-serif; }
</style><main class="${theme}${height === 1920 ? " story" : ""}${coverSymbol ? " cover" : ""}">
<header><div class="brand"><img src="data:image/png;base64,${mark}" alt=""><span>André Nicolas</span></div><div class="topic">${height === 1920 ? "Destaques" : "Software e negócios"}</div></header>
<div class="art${example ? " example" : ""}">${coverSymbol
  ? `<div class="stamp">${safe(coverSymbol)}</div>`
  : progress}
<h1>${safe(title)}</h1>${body ? `<p>${safe(body)}</p>` : ""}
${diagram ? `<div class="diagram">${diagram.map((step) => `<span>${safe(step)}</span>`).join("<b>→</b>")}</div>` : ""}
${example ?? ""}</div>
<footer><span>${safe(topic)}</span><span>${total > 1 ? `${number} / ${total}` : "Maceió, AL"}</span></footer>
</main></html>`;
}

const browser = await chromium.launch();
let count = 0;
try {
  const page = await browser.newPage();
  async function render(entry, height, theme, cover = false) {
    const slides = cover ? [{ title: entry.title, body: "" }] : entry.slides;
    for (const [index, slide] of slides.entries()) {
      const number = index + 1;
      const frameKey = cover ? undefined : `${entry.id}-${number}`;
      const filename = `public${instagramAsset(entry.id, cover ? "capa" : number)}`;
      await mkdir(dirname(filename), { recursive: true });
      await page.setViewportSize({ width: 1080, height });
      await page.setContent(artwork({
        ...slide, topic: height === 1920 ? entry.title : "Serviços de tecnologia",
        number, total: slides.length, height, theme: index === 0 || number === slides.length ? theme : "paper",
        coverSymbol: cover ? highlightSymbols[entry.id] ?? "+" : undefined,
        diagram: frameKey && illustratedFrames[frameKey],
        example: frameKey && visualExamples[frameKey],
      }));
      await page.evaluate(() => document.fonts.ready);
      const fits = await page.evaluate(() => {
        const art = document.querySelector(".art").getBoundingClientRect();
        return art.top >= document.querySelector("header").getBoundingClientRect().bottom &&
          art.bottom <= document.querySelector("footer").getBoundingClientRect().top &&
          document.documentElement.scrollWidth === 1080 && document.documentElement.scrollHeight === innerHeight;
      });
      if (!fits) throw new Error(`O conteúdo excede a imagem: ${filename}`);
      await page.screenshot({ path: filename });
      count += 1;
    }
  }
  for (const [index, entry] of highlights.entries()) {
    const theme = index % 2 ? "ink" : "paper";
    await render(entry, 1920, theme, true);
    await render(entry, 1920, index % 2 ? "ink" : "blue");
  }
  for (const [index, entry] of posts.entries()) {
    await render(entry, 1350, ["blue", "paper", "ink"][index % 3]);
  }
} finally {
  await browser.close();
}
console.log(`${count} imagens do Instagram geradas.`);
