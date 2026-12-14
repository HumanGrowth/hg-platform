// Capturas del bloque AJ-A (antes/después) contra el stack local.
//
// Uso:
//   HG_BASE_URL=http://localhost:3100 \
//   HG_COLLAB_EMAIL=… HG_MANAGER_EMAIL=… HG_DEMO_PASSWORD=… \
//   PLAYWRIGHT_CORE=/ruta/a/node_modules/playwright-core/index.mjs \
//   node docs/screenshots/AJ-A/_capture.mjs antes|despues
//
// Las credenciales se leen del entorno (nunca se escriben acá). Usa
// playwright-core con el Google Chrome instalado (`channel: "chrome"`), sin
// agregar Playwright al package.json ni descargar navegadores.
import path from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? "playwright-core");

const OUT = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.HG_BASE_URL ?? "http://localhost:3100";
const STAGE = process.argv[2] ?? "despues";
const PASSWORD = process.env.HG_DEMO_PASSWORD;
const USERS = { collab: process.env.HG_COLLAB_EMAIL, manager: process.env.HG_MANAGER_EMAIL };
if (!PASSWORD || !USERS.collab || !USERS.manager) {
  throw new Error("Faltan HG_DEMO_PASSWORD / HG_COLLAB_EMAIL / HG_MANAGER_EMAIL en el entorno");
}

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};

async function login(page, email) {
  await page.goto(`${BASE}/login`);
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20_000 });
}

async function settle(page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(800);
  // Tour de bienvenida (primer login): se saltea, como haría la persona.
  const skip = page.getByRole("button", { name: "Saltar", exact: true });
  if (await skip.isVisible().catch(() => false)) {
    await skip.click();
    await page.waitForTimeout(400);
  }
}

async function shot(page, name, vp) {
  const file = path.join(OUT, `${name}-${STAGE}-${vp}.png`);
  await page.screenshot({ path: file });
  console.log("✓", path.basename(file));
}

/** Lleva el elemento al tope del área visible (deja aire para la barra flotante). */
async function scrollTo(page, locator) {
  await locator.first().waitFor({ timeout: 15_000 });
  await locator.first().evaluate((el) => {
    const main = el.closest("main") ?? document.scrollingElement;
    const top = el.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop - 90;
    main.scrollTo({ top, behavior: "instant" });
  });
  await page.waitForTimeout(400);
}

const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const [vp, viewport] of Object.entries(VIEWPORTS)) {
    // ── Colaborador: Inicio (fact del día + dock), menú de perfil, Mi Ruta ──
    const ctx = await browser.newContext({ viewport, reducedMotion: "reduce", deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await login(page, USERS.collab);

    await page.goto(`${BASE}/home`);
    await settle(page);
    await shot(page, "01-inicio-nav", vp);
    await scrollTo(page, page.locator('section[aria-label="Fact del día"]'));
    await shot(page, "02-inicio-fact", vp);

    await page.goto(`${BASE}/home`);
    await settle(page);
    await page.locator('button[aria-haspopup="menu"]').first().click();
    await page.waitForTimeout(300);
    await shot(page, "03-menu-perfil", vp);

    await page.goto(`${BASE}/path`);
    await settle(page);
    await scrollTo(page, page.locator("#path-route-title"));
    await shot(page, "04-mi-ruta", vp);
    await ctx.close();

    // ── Manager: detalle de un reporte (matriz + tips) ──
    const mctx = await browser.newContext({ viewport, reducedMotion: "reduce", deviceScaleFactor: 1 });
    const mpage = await mctx.newPage();
    await login(mpage, USERS.manager);
    await mpage.goto(`${BASE}/team`);
    await settle(mpage);
    const href = await mpage.locator('a[href^="/team/"]').first().getAttribute("href");
    await mpage.goto(`${BASE}${href}`);
    await settle(mpage);
    await scrollTo(mpage, mpage.getByText("Comportamientos del pilar en curso"));
    await shot(mpage, "05-team-tips", vp);
    // Bloque de tips (después de AJ-A02 es «Para apoyar a …»; antes, el <details> cerrado).
    const tips = mpage.getByText(/^(Para apoyar a|Tips para acompañar este pilar)/);
    if (await tips.count()) {
      await scrollTo(mpage, tips);
      await shot(mpage, "06-team-tips-bloque", vp);
    }
    await mctx.close();
  }
} finally {
  await browser.close();
}
