import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import { offer, offerAvailability, offerCreatives } from "../src/data/offer.mjs";

const base = new URL(process.env.STUDIO_TEST_URL ?? "http://127.0.0.1:4321");
const screenshots = process.env.STUDIO_SCREENSHOTS_DIR ?? "node_modules/.cache/studio-review";
const configured = process.env.STUDIO_TEST_CONFIGURED === "1";
await mkdir(screenshots, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
const context = await browser.newContext();
const page = await context.newPage();
const failures = [];
const googleRequests = [];

await context.route("https://www.googletagmanager.com/**", (route) => {
  googleRequests.push(route.request().url());
  return route.fulfill({ contentType: "application/javascript", body: "" });
});
page.on("pageerror", (error) => failures.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") failures.push(message.text());
});

function navigate(path) {
  return page.goto(new URL(path, base).href);
}

async function expectNoOverflow(width, path) {
  const actual = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(actual <= width, `Overflow em ${path} a ${width}px: ${actual}px`);
}

async function checkAccessibility(path) {
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  assert.deepEqual(result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })), [], path);
}

try {
  assert.equal((await navigate("/servicos/"))?.status(), 200);
  const servicePaths = await page.locator("a.service-entry").evaluateAll((links) => links.map((link) => new URL(link.getAttribute("href"), location.href).pathname));
  assert.equal(servicePaths.length, 7, "O lançamento tem sete serviços disponíveis");
  const paths = ["/", "/servicos/", "/sobre/", "/contato/", "/privacidade/", "/marca/", "/ofertas/", "/oferta/", "/criativos/", ...servicePaths];
  const indexablePaths = ["/", "/servicos/", "/sobre/", "/contato/", ...servicePaths];
  const links = new Set();
  const titles = new Set();

  if (!configured) {
    for (const width of [360, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: width < 700 ? 900 : 1050 });
      for (const path of paths) {
        assert.equal((await navigate(path))?.status(), 200);
        await expectNoOverflow(width, path);
        if (path === "/") {
          await page.locator(".about-grid img").evaluate((image) => { image.loading = "eager"; });
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({ path: join(screenshots, `home-${width}.png`), fullPage: true });
        }
        if ([390, 1440].includes(width) && ["/servicos/", "/servicos/landing-pages/", "/contato/", "/marca/", "/oferta/", "/criativos/"].includes(path)) {
          const name = path.split("/").filter(Boolean).at(-1);
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({ path: join(screenshots, `${name}-${width}.png`), fullPage: true });
        }
      }
    }

    await page.setViewportSize({ width: 390, height: 900 });
    await navigate("/");
    const menu = page.locator(".mobile-nav summary");
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), "Ir para o conteúdo");
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "conteudo");
    await menu.focus();
    await page.keyboard.press("Enter");
    assert.ok(await page.locator(".mobile-nav nav").isVisible());
    await checkAccessibility("Menu aberto");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".mobile-nav nav").isVisible(), false);
    assert.equal(await menu.evaluate((summary) => summary === document.activeElement), true);

    const faq = page.locator(".faq-list details").first();
    await faq.locator("summary").focus();
    await page.keyboard.press("Enter");
    assert.ok(await faq.locator("p").isVisible());

    for (const path of paths) {
      await navigate(path);
      assert.equal(await page.locator("h1").count(), 1, path);
      const title = await page.title();
      assert.ok(title && !titles.has(title), `Título repetido em ${path}`);
      titles.add(title);
      assert.ok(await page.locator('meta[name="description"]').getAttribute("content"));
      const canonical = new URL(await page.locator('link[rel="canonical"]').getAttribute("href"));
      assert.equal(canonical.pathname, path);
      assert.equal(await page.locator('meta[property="og:url"]').getAttribute("content"), canonical.href);
      const socialImage = path === offer.path ? offer.socialImage.path : "/assets/servicos-social.png";
      assert.equal(new URL(await page.locator('meta[property="og:image"]').getAttribute("content")).pathname, socialImage);
      const indexing = page.locator('meta[name="robots"]');
      if (indexablePaths.includes(path)) assert.equal(await indexing.count(), 0, path);
      else assert.match(await indexing.getAttribute("content"), /noindex/, path);
      JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
      await checkAccessibility(path);
      const addressLinks = await page.locator("a[href]").evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("href")));
      for (const href of addressLinks) {
        const url = new URL(href, new URL(path, base));
        if (url.origin === base.origin) links.add(url.href);
      }
    }
    for (const href of links) {
      const url = new URL(href);
      assert.ok((await context.request.get(url.href)).ok(), href);
      if (url.hash && url.hash !== "#conteudo") {
        await page.goto(url.href);
        assert.ok(await page.locator(url.hash).count(), href);
      }
    }

    for (const asset of ["/favicon.svg", "/assets/servicos-social.png", "/assets/andre-nicolas.webp"]) {
      assert.ok((await context.request.get(new URL(asset, base).href)).ok(), asset);
    }
    await navigate("/marca/");
    const downloadLinks = page.locator("main a[download]");
    assert.equal(await downloadLinks.count(), 4);
    for (const link of await downloadLinks.all()) {
      const downloading = page.waitForEvent("download");
      await link.click();
      const download = await downloading;
      assert.equal(download.suggestedFilename(), await link.getAttribute("download"));
      assert.equal(await download.failure(), null);
    }
    const robots = await (await context.request.get(new URL("/robots.txt", base).href)).text();
    assert.match(robots, /Sitemap: https?:\/\/\S+\/sitemap-index.xml/);
    const sitemap = await (await context.request.get(new URL("/sitemap-0.xml", base).href)).text();
    const sitemapPaths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => new URL(loc).pathname);
    assert.deepEqual(sitemapPaths.sort(), indexablePaths.sort());

    await navigate("/about/");
    await page.waitForURL("**/sobre/");
    const legacy = await context.request.get(new URL("/work/fecharacha/", base).href);
    assert.equal(legacy.status(), 200);
    assert.match(await legacy.text(), /name="robots" content="noindex/);
    assert.equal((await context.request.get(new URL("/servicos/manutencao-de-computadores/", base).href)).status(), 404);
    assert.equal((await navigate("/pagina-que-nao-existe/"))?.status(), 404);
    assert.equal(await page.locator("h1").textContent(), "Página não encontrada.");

    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal((await navigate("/instagram/"))?.status(), 200);
      await expectNoOverflow(width, "/instagram/");
      await page.screenshot({ path: join(screenshots, `instagram-${width}.png`) });
    }
    assert.match(await page.locator('meta[name="robots"]').getAttribute("content"), /noindex/);
    assert.equal(await page.locator(".highlight-grid article").count(), 5);
    assert.equal(await page.locator(".instagram-week").count(), 4);
    assert.equal(await page.locator(".post-grid article").count(), 12);
    await checkAccessibility("/instagram/");
    const instagramAssets = await page.locator("main a[download]").evaluateAll((anchors) =>
      [...new Set(anchors.map((anchor) => anchor.getAttribute("href")))]
    );
    assert.equal(instagramAssets.length, 87);
    for (const asset of instagramAssets) {
      const response = await context.request.get(new URL(asset, base).href);
      assert.ok(response.ok() && response.headers()["content-type"]?.includes("image/png"), asset);
    }
    const firstPost = page.locator(".post-grid article").first();
    await firstPost.locator("summary").click();
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await firstPost.getByRole("button", { name: "Copiar legenda" }).click();
    await firstPost.getByText("Legenda copiada.").waitFor();
    const clipboardCaption = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(clipboardCaption.replace(/\r\n/g, "\n"), await firstPost.locator("[data-caption]").textContent());
    const presentationFrames = await firstPost.locator(".frame-grid a[download]").all();
    assert.equal(presentationFrames.length, 4);
    for (const [index, link] of presentationFrames.entries()) {
      const downloading = page.waitForEvent("download");
      await link.click();
      const download = await downloading;
      assert.equal(download.suggestedFilename(), `post-01-${index + 1}.png`);
      assert.equal(await download.failure(), null);
    }

    for (const [confirmed, remaining, price] of [[0, 3, 197], [2, 1, 197], [3, 0, 397]]) {
      const state = offerAvailability(confirmed);
      assert.equal(state.remaining, remaining);
      assert.equal(state.price, price);
      assert.equal(state.active, remaining > 0);
      assert.ok(state.whatsappMessage.includes(`R$ ${price}`));
      assert.equal(state.whatsappMessage.includes("Ainda tem vaga?"), remaining > 0);
    }
    await navigate(offer.path);
    assert.equal(await page.locator(".offer-price .label").textContent(), offer.availability);
    const offerContact = page.locator("main a[data-track='whatsapp_clicked']").first();
    assert.equal(await offerContact.getAttribute("target"), "_blank");
    assert.equal(new URL(await offerContact.getAttribute("href")).searchParams.get("text"), offer.whatsappMessage);
    assert.ok((await context.request.get(new URL(offer.socialImage.path, base).href)).ok());
    assert.ok(await page.locator("header nav").count(), "Oferta com navegação comercial");
    assert.match(await page.locator("h1").innerText(), /Conquiste mais clientes/);
    await page.getByLabel("Valor médio de uma venda (R$)").fill("100");
    await page.getByLabel("Margem estimada depois dos custos (%)").fill("20");
    await page.getByRole("button", { name: "Calcular" }).click();
    assert.equal(await page.locator("[data-sales-needed]").textContent(), `${Math.ceil(offer.price / 20)} vendas`);
    await navigate("/oferta/?variacao=b");
    assert.match(await page.locator("h1").innerText(), /Seu próprio site para divulgar serviços/);
    await navigate("/oferta/?variacao=teste&utm_content=feed-oferta");
    const split = new URL(page.url());
    assert.match(split.searchParams.get("variacao"), /^[ab]$/);
    assert.equal(split.searchParams.get("utm_content"), "feed-oferta");
    await page.reload();
    assert.equal(new URL(page.url()).searchParams.get("variacao"), split.searchParams.get("variacao"));

    await navigate("/criativos/");
    assert.equal(new URL(await page.getByLabel("Link com divisão A/B").inputValue()).searchParams.get("variacao"), "teste");
    for (const creative of offerCreatives) {
      const article = page.locator("article").filter({ has: page.getByRole("heading", { name: creative.name }) });
      const image = article.locator("img");
      await image.evaluate((element) => element.decode());
      assert.deepEqual(await image.evaluate(({ naturalWidth, naturalHeight }) => [naturalWidth, naturalHeight]), [creative.width, creative.height]);
      const link = new URL(await article.getByLabel("Link do anúncio").inputValue());
      assert.equal(link.pathname, offer.path);
      assert.equal(link.searchParams.get("utm_content"), creative.id);
      const downloading = page.waitForEvent("download");
      await article.getByRole("link", { name: /Baixar PNG/ }).click();
      assert.equal((await downloading).suggestedFilename(), `${creative.id}.png`);
    }
    const firstCreative = page.locator("article").first();
    for (const [name, label] of [["Copiar texto", "Texto do anúncio"], ["Copiar link", "Link do anúncio"]]) {
      await firstCreative.getByRole("button", { name }).click();
      await firstCreative.getByRole("status").filter({ hasText: /copiad/ }).waitFor();
      const clipboard = await page.evaluate(() => navigator.clipboard.readText());
      assert.equal(clipboard.replace(/\r\n/g, "\n"), await firstCreative.getByLabel(label).inputValue());
    }
  }

  await navigate("/servicos/landing-pages/?utm_source=google&utm_medium=cpc&utm_campaign=landing_maceio");
  assert.equal(googleRequests.length, 0, "Nenhum rastreador antes da permissão");
  await page.locator("main a[data-track='quote_requested']").first().click();
  const contactUrl = new URL(page.url());
  assert.equal(contactUrl.pathname, "/contato/");
  assert.equal(contactUrl.searchParams.get("utm_campaign"), "landing_maceio");
  await page.locator("select").waitFor({ state: "visible" });
  assert.equal(await page.locator("select").inputValue(), "landing-pages");
  const email = page.locator("main a[data-track='email_clicked']");
  assert.match(decodeURIComponent(await email.getAttribute("href")), /landing page/);
  await page.locator("select").selectOption("bots-whatsapp");
  assert.match(decodeURIComponent(await email.getAttribute("href")), /bot pode ajudar/);
  const whatsapp = page.locator("main a[data-track='whatsapp_clicked']");
  assert.match(decodeURIComponent(await whatsapp.getAttribute("href")), /^https:\/\/wa.me\/\d+\?text=.*bot pode ajudar/);
  assert.equal(await whatsapp.getAttribute("data-service"), "bots-whatsapp");

  if (configured) {
    assert.ok(await page.getByText("Instagram de André Nicolas").isVisible());
    await page.getByRole("button", { name: "Recusar", exact: true }).click();
    assert.equal(googleRequests.length, 0);
    await navigate("/servicos/landing-pages/?utm_source=google");
    assert.equal(await page.locator("[data-measurement]").isVisible(), false);
    await page.getByRole("button", { name: "Preferências de medição" }).click();
    await Promise.all([
      page.waitForResponse("https://www.googletagmanager.com/**"),
      page.getByRole("button", { name: "Permitir medição" }).click(),
    ]);
    await page.waitForFunction(() => window.dataLayer?.some((entry) => entry[1] === "service_viewed"));
    const view = await page.evaluate(() => Array.from(window.dataLayer.find((entry) => entry[1] === "service_viewed")));
    assert.equal(view[2].service, "landing-pages");
    assert.equal(view[2].utm_source, "google");
    assert.equal(await page.evaluate(() => window.dataLayer.find((entry) => entry[0] === "config")[2].campaign_source), "google");
    assert.ok(googleRequests.length > 0);

    await page.locator("main a[data-track='quote_requested']").first().click();
    await whatsapp.evaluate((link) => {
      if (!(link instanceof HTMLAnchorElement)) throw new Error("Canal de WhatsApp inválido");
      link.addEventListener("click", (event) => event.preventDefault(), { once: true });
      link.click();
    });
    const click = await page.evaluate(() => Array.from(window.dataLayer.find((entry) => entry[1] === "whatsapp_clicked")));
    assert.equal(click[2].service, "landing-pages");
    assert.equal(click[2].source_page, "/contato/");
    assert.equal(click[2].origin_page, "/servicos/landing-pages/");
    await page.getByRole("button", { name: "Preferências de medição" }).click();
    await page.getByRole("button", { name: "Recusar", exact: true }).click();
    const requestsBefore = googleRequests.length;
    await navigate("/servicos/");
    assert.equal(googleRequests.length, requestsBefore, "Consentimento retirado");
  } else {
    const commercialNumber = process.env.STUDIO_TEST_WHATSAPP_NUMBER ?? "5582920014210";
    assert.equal(new URL(await whatsapp.getAttribute("href")).pathname, `/${commercialNumber}`);
    const footerWhatsApp = page.locator("footer a[data-track='whatsapp_clicked']");
    assert.equal(new URL(await footerWhatsApp.getAttribute("href")).pathname, `/${commercialNumber}`);
    const messages = new Set();
    for (const slug of await page.locator("select option[value]:not([value=''])").evaluateAll((options) => options.map((option) => option.getAttribute("value")))) {
      await page.locator("select").selectOption(slug);
      const url = new URL(await whatsapp.getAttribute("href"));
      assert.equal(url.pathname, `/${commercialNumber}`);
      assert.equal(await whatsapp.getAttribute("data-service"), slug);
      const message = url.searchParams.get("text");
      assert.ok(message && !messages.has(message), `Mensagem de WhatsApp em ${slug}`);
      const emailUrl = new URL(await email.getAttribute("href"));
      assert.equal(emailUrl.searchParams.get("body"), message);
      assert.equal(emailUrl.searchParams.get("subject"), `Contato — ${await page.locator("select option:checked").textContent()}`);
      messages.add(message);
    }
    assert.equal(messages.size, servicePaths.length);
    await page.locator("select").selectOption("");
    assert.equal(await whatsapp.getAttribute("data-service"), null);
    assert.match(new URL(await whatsapp.getAttribute("href")).searchParams.get("text"), /algo que preciso resolver/);
    assert.equal(await page.locator("[data-measurement]").count(), 0);
    const withoutScript = await browser.newContext({ javaScriptEnabled: false });
    const response = await withoutScript.newPage();
    await response.goto(new URL("/contato/", base).href);
    assert.match(await response.getByRole("link", { name: "Escrever um e-mail" }).getAttribute("href"), /^mailto:/);
    assert.equal(new URL(await response.getByRole("link", { name: "Conversar no WhatsApp" }).getAttribute("href")).pathname, `/${commercialNumber}`);
    await withoutScript.close();
  }

  // Missing routes intentionally log 404 in Chromium.
  assert.deepEqual(failures.filter((message) => !/status of 404/.test(message)), []);
  console.log(configured ? "WhatsApp, consentimento e eventos passaram com configuração de teste." : `${paths.length} páginas comerciais, seis larguras, acessibilidade automatizada, links, contato e sitemap verificados.`);
} finally {
  await browser.close();
}
