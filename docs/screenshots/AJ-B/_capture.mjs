// Capturas del bloque AJ-B (tarjeta «Seguimiento de managers», antes/después).
//
// Uso:
//   HG_BASE_URL=http://localhost:3100 HG_ADMIN_EMAIL=… HG_DEMO_PASSWORD=… \
//   PLAYWRIGHT_CORE=/ruta/a/node_modules/playwright-core/index.mjs \
//   node docs/screenshots/AJ-B/_capture.mjs antes|despues
//
// Credenciales solo por entorno. playwright-core + Google Chrome instalado.
import path from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? "playwright-core");

const OUT = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.HG_BASE_URL ?? "http://localhost:3100";
const STAGE = process.argv[2] ?? "despues";
const { HG_ADMIN_EMAIL: EMAIL, HG_DEMO_PASSWORD: PASSWORD } = process.env;
if (!EMAIL || !PASSWORD) throw new Error("Faltan HG_ADMIN_EMAIL / HG_DEMO_PASSWORD en el entorno");

const VIEWPORTS = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };

const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const [vp, viewport] of Object.entries(VIEWPORTS)) {
    const ctx = await browser.newContext({ viewport, reducedMotion: "reduce", deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/login`);
    await page.fill("#email", EMAIL);
    await page.fill("#password", PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20_000 });
    await page.goto(`${BASE}/admin/org`);
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(800);
    const skip = page.getByRole("button", { name: "Saltar", exact: true });
    if (await skip.isVisible().catch(() => false)) await skip.click();

    const title = page.getByText("Seguimiento de managers", { exact: true }).first();
    await title.waitFor({ timeout: 15_000 });
    const scroll = () =>
      title.evaluate((el) => {
        el.scrollIntoView({ block: "start", behavior: "instant" });
        // Aire para la barra superior: el que scrollea es el primer ancestro con overflow.
        let box = el.parentElement;
        while (box && !(box.scrollTop > 0)) box = box.parentElement;
        (box ?? document.scrollingElement).scrollBy({ top: -130, behavior: "instant" });
      });
    // Dos veces: las tarjetas de arriba cargan al acercarse y mueven el layout.
    await scroll();
    await page.waitForTimeout(1500);
    await scroll();
    await page.waitForTimeout(500);
    // En mobile la tabla scrollea en horizontal: se corre hasta «Equipo activo» y «Revisó».
    await page.getByRole("columnheader", { name: "Equipo activo" }).evaluate((el) => {
      const wrap = el.closest("div");
      if (wrap.scrollWidth > wrap.clientWidth) wrap.scrollLeft = el.offsetLeft - 130;
    });
    await page.waitForTimeout(300);
    const file = path.join(OUT, `01-seguimiento-managers-${STAGE}-${vp}.png`);
    await page.screenshot({ path: file });
    console.log("✓", path.basename(file));
    await ctx.close();
  }
} finally {
  await browser.close();
}
