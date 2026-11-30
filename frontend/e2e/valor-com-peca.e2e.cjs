const { chromium } = require("playwright");
/**
 * E2E: the value of a resistor or capacitor stays editable after a real part is chosen; the
 * datasheet values (tolerance, rating) appear read-only. Run with BASE=<server> after building
 * the front end (see scripts/e2e.sh). SHOTS=<dir> saves the screenshots.
 */
const assert = require("node:assert/strict");
const BASE = process.env.BASE || "http://127.0.0.1:8790";
const OUT = process.env.SHOTS || "";
(async () => {
  const b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
    const errs = [];
    p.on("pageerror", (e) => errs.push(String(e)));
    await p.goto(BASE + "/#simulator");
    await p.evaluate(() => localStorage.clear());
    await p.reload();
    await p.waitForSelector(".schematic-canvas", { timeout: 20000 });
    const picker = p.getByRole("combobox", { name: "Selecionar componente", exact: true });
    const cap = await picker
      .locator("option")
      .filter({ hasText: /^C\d+ ·/ })
      .first();
    await picker.selectOption(await cap.getAttribute("value"));
    const partSel = p.locator("label", { hasText: /^Peça/ }).locator("select");
    const uvr = await partSel.locator("option").filter({ hasText: /^UVR 100uF 50V/ });
    await partSel.selectOption(await uvr.getAttribute("value"));
    const field = (re) => p.locator("label", { hasText: re }).locator("input");
    const value = field(/^Capacitância/);
    assert.equal(await value.inputValue(), "100u", "nominal value from the datasheet");
    assert.equal(await value.isEditable(), true);
    await value.fill("47u");
    assert.equal(await value.inputValue(), "47u");
    const tol = field(/^Tolerância/);
    assert.equal(await tol.inputValue(), "20");
    assert.equal(await tol.isEditable(), false);
    assert.equal(await field(/^Tensão nominal/).inputValue(), "50");
    if (OUT) {
      const panel = p.locator("label", { hasText: /^Capacitância/ }).locator("xpath=..");
      await panel.screenshot({ path: `${OUT}/1-capacitor-com-peca.png` });
    }
    assert.deepEqual(errs, []);
    console.log("ok");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
