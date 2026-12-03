// Usage: node shots.mjs <base> <outdir> <state> [axe.min.js]
// state: empty | populated | loading | error | interact
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_CORE);
const [base, out, state, axePath] = process.argv.slice(2);
const browser = await chromium.launch();
const sizes = { desktop: { width: 1280, height: 900 }, phone: { width: 390, height: 844 } };
const log = [];
for (const [name, viewport] of Object.entries(sizes)) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: name === "phone" ? 2 : 1 });
  await context.addCookies([{ name: "csa_session", value: "tok-admin", url: base }]);
  const page = await context.newPage();
  const url = `${base}/admin/kit-drafts`;
  if (state === "loading") {
    await page.goto(url, { waitUntil: "commit" });
    await page.getByText("Loading Kit Drafts…").waitFor();
    await page.screenshot({ path: `${out}/loading-${name}.png`, fullPage: true });
  } else {
    await page.goto(url);
    await page.getByText("Loading Kit Drafts…").waitFor({ state: "detached" });
    await page.waitForLoadState("networkidle"); // hydrated, so forms run their handlers
    await page.screenshot({ path: `${out}/${state}-${name}.png`, fullPage: true });
  }
  if (axePath && name === "desktop") {
    await page.addScriptTag({ content: readFileSync(axePath, "utf8") });
    const result = await page.evaluate(async () => {
      const r = await window.axe.run(document.querySelector("main") ?? document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] });
      return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, targets: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) }));
    });
    writeFileSync(`${out}/axe-${state}.json`, JSON.stringify(result, null, 2));
    log.push(`axe ${state}: ${result.length} violations ${result.map((v) => `${v.id}(${v.impact},${v.nodes})`).join(" ")}`);
  }
  if (state === "interact" && name === "desktop") {
    // Keyboard pass: Tab from the top, record the focus order until the first Reject button.
    const order = [];
    await page.keyboard.press("Tab");
    for (let i = 0; i < 60; i++) {
      const f = await page.evaluate(() => { const e = document.activeElement; return `${e.tagName.toLowerCase()} "${(e.getAttribute("aria-label") || e.textContent || e.getAttribute("name") || "").trim().slice(0, 50)}"`; });
      order.push(f);
      if (f.startsWith('button "Reject"')) break;
      await page.keyboard.press("Tab");
    }
    writeFileSync(`${out}/keyboard-order.txt`, order.join("\n") + "\n");
    // Reject with no note, by keyboard (Enter on the focused Reject button).
    await page.keyboard.press("Enter");
    await page.getByText("Write a note for the author before rejecting.").waitFor();
    await page.screenshot({ path: `${out}/reject-no-note-${name}.png`, fullPage: true });
    // Type a note in the first card and reject it by keyboard.
    await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Shift+Tab");
    const focused = await page.evaluate(() => document.activeElement.tagName);
    log.push(`after Shift+Tab x2 focus is on ${focused}`);
    await page.keyboard.type("Please add the answer key for the Week 2 drills.");
    await page.keyboard.press("Tab"); await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await page.getByText(/Rejected “/).waitFor();
    await page.waitForTimeout(500);
    const afterReject = await page.evaluate(() => ({ focusHasStatus: !!document.activeElement.querySelector?.('[role="status"]'), cards: document.querySelectorAll("form").length }));
    log.push(`after reject: focus on result=${afterReject.focusHasStatus} cards left=${afterReject.cards}`);
    await page.screenshot({ path: `${out}/rejected-${name}.png`, fullPage: true });
    // Approve the remaining (out-of-date) Kit Draft by keyboard: focus moves to the result.
    await page.keyboard.press("Tab");
    for (let i = 0; i < 20; i++) {
      const label = await page.evaluate(() => document.activeElement.textContent.trim());
      if (label === "Approve") break;
      await page.keyboard.press("Tab");
    }
    await page.keyboard.press("Enter");
    await page.getByText(/Approved “/).waitFor();
    await page.getByText("No Kit Drafts are waiting for review.").waitFor();
    log.push(`after approve: focus on result=${await page.evaluate(() => !!document.activeElement.querySelector?.('[role="status"]'))}`);
    await page.screenshot({ path: `${out}/approved-empty-${name}.png`, fullPage: true });
  }
  await context.close();
}
await browser.close();
console.log(log.join("\n"));
