import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import os from "node:os";

const baseURL = process.env.BENCH_URL ?? "http://127.0.0.1:4187";
const counts = (process.env.BENCH_COUNTS ?? "1000,5000,10000")
  .split(",")
  .map(Number);
const links = Math.max(1, Math.min(3, Number(process.env.BENCH_LINKS) || 1));
const cpuRate = Math.max(1, Number(process.env.BENCH_CPU_RATE) || 1);
const browser = await chromium.launch({ headless: true });
const results = [];
const percentile = (values, p) =>
  [...values].sort((a, b) => a - b)[
    Math.min(values.length - 1, Math.floor(values.length * p))
  ] ?? 0;
try {
  for (const count of counts) {
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Performance.enable");
    if (cpuRate > 1)
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpuRate });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      window.benchFrames = [];
      window.benchLongTasks = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries())
          window.benchLongTasks.push(entry.duration);
      }).observe({ type: "longtask", buffered: true });
      let previous;
      const frame = (now) => {
        if (previous !== undefined) window.benchFrames.push(now - previous);
        previous = now;
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    const start = Date.now();
    const row = { nodes: count, edges: (count - 1) * links };
    try {
      await page.goto(
        `${baseURL}/?scenario=performance&nodes=${count}&links=${links}&minimap=${process.env.BENCH_MINIMAP ?? "on"}&presence=${process.env.BENCH_PRESENCE ?? "off"}&routes=${process.env.BENCH_ROUTES ?? "auto"}`,
        {
          timeout: 120_000,
        },
      );
      await page
        .locator(".react-flow__node")
        .first()
        .waitFor({ timeout: 120_000 });
      await page.waitForTimeout(500);
      row.openMs = Date.now() - start;
      row.overviewNodes = await page.locator(".react-flow__node").count();
      await page
        .getByRole("button", { name: "Zone de travail", exact: true })
        .click();
      await page.waitForTimeout(500);
      row.mountedNodes = await page.locator(".react-flow__node").count();
      row.mountedEdges = await page.locator(".react-flow__edge").count();
      row.domElements = await page.locator("*").count();
      row.markers = await page.locator("marker").count();
      await cdp.send("HeapProfiler.collectGarbage");
      row.heapMiB =
        (await cdp.send("Runtime.getHeapUsage")).usedSize / 1024 / 1024;
      const metrics = async () =>
        Object.fromEntries(
          (await cdp.send("Performance.getMetrics")).metrics.map((m) => [
            m.name,
            m.value,
          ]),
        );
      const idleStart = await metrics();
      await page.waitForTimeout(1000);
      row.idleTaskMs =
        ((await metrics()).TaskDuration - idleStart.TaskDuration) * 1000;
      await page.evaluate(() => {
        window.benchFrames = [];
        window.benchLongTasks = [];
      });
      const node = page.locator('.react-flow__node[data-id="n0"]');
      const before = await node.boundingBox();
      await page.mouse.move(
        before.x + before.width / 2,
        before.y + before.height / 2,
      );
      const dragStart = Date.now();
      const dragMetrics = await metrics();
      if (process.env.BENCH_PROFILE) {
        await cdp.send("Profiler.enable");
        await cdp.send("Profiler.start");
      }
      await page.mouse.down();
      for (let step = 1; step <= 40; step++) {
        await page.mouse.move(
          before.x + before.width / 2 + step * 3,
          before.y + before.height / 2 + step * 1.5,
        );
        await page.waitForTimeout(16);
      }
      await page.mouse.up();
      await page
        .getByLabel("Révision", { exact: true })
        .filter({ hasText: "1" })
        .waitFor();
      row.dragWallMs = Date.now() - dragStart;
      const dragEndMetrics = await metrics();
      for (const name of [
        "ScriptDuration",
        "LayoutDuration",
        "RecalcStyleDuration",
        "TaskDuration",
      ])
        row[`drag${name}Ms`] =
          (dragEndMetrics[name] - dragMetrics[name]) * 1000;
      if (process.env.BENCH_PROFILE) {
        const { profile } = await cdp.send("Profiler.stop");
        await writeFile(
          `${process.env.BENCH_PROFILE}-${count}.cpuprofile`,
          JSON.stringify(profile),
        );
      }
      const drag = await page.evaluate(() => ({
        frames: window.benchFrames,
        longTasks: window.benchLongTasks,
      }));
      row.dragFrameP95Ms = percentile(drag.frames, 0.95);
      row.dragLongTasks = drag.longTasks.length;
      row.dragMaxTaskMs = Math.max(0, ...drag.longTasks);
      const after = await node.boundingBox();
      row.dragMoved = Math.hypot(after.x - before.x, after.y - before.y) > 20;
      await page.getByRole("button", { name: "Main / sélection" }).click();
      await page.evaluate(() => {
        window.benchFrames = [];
      });
      await page.mouse.move(900, 800);
      await page.mouse.down();
      for (let step = 1; step <= 40; step++) {
        await page.mouse.move(900 + step * 5, 800 + step * 2);
        await page.waitForTimeout(16);
      }
      await page.mouse.up();
      row.panFrameP95Ms = percentile(
        await page.evaluate(() => window.benchFrames),
        0.95,
      );
      const jumpStart = Date.now();
      await page
        .getByRole("button", { name: "Dernier élément", exact: true })
        .click();
      await page
        .locator(`.react-flow__node[data-id="n${count - 1}"]`)
        .waitFor();
      row.jumpMs = Date.now() - jumpStart;
      await page.mouse.move(960, 540);
      await page.evaluate(() => {
        window.benchFrames = [];
      });
      for (let step = 0; step < 12; step++) {
        await page.mouse.wheel(0, step < 6 ? 70 : -70);
        await page.waitForTimeout(40);
      }
      await page.waitForTimeout(300);
      row.zoomFrameP95Ms = percentile(
        await page.evaluate(() => window.benchFrames),
        0.95,
      );
      if (process.env.BENCH_SCREENSHOT && count === counts.at(-1))
        await page.screenshot({ path: process.env.BENCH_SCREENSHOT });
      row.errors = errors;
    } catch (error) {
      row.failure = error.message;
    }
    results.push(row);
    console.log(JSON.stringify(row));
    await page.close();
  }
} finally {
  await browser.close();
}
const report = {
  date: new Date().toISOString(),
  environment: {
    platform: os.platform(),
    arch: os.arch(),
    cpu: os.cpus()[0]?.model,
    memoryGiB: os.totalmem() / 1024 ** 3,
    node: process.version,
    viewport: "1920x1080",
    browser: browser.version(),
    cpuRate,
    links,
    presence: process.env.BENCH_PRESENCE ?? "off",
    routes: process.env.BENCH_ROUTES ?? "auto",
    baseURL,
  },
  results,
};
await writeFile(
  process.env.BENCH_OUTPUT ?? "/private/tmp/canvas-benchmark.json",
  JSON.stringify(report, null, 2) + "\n",
);
if (
  results.some(
    (row) => row.failure || row.errors?.length || row.dragMoved === false,
  )
)
  process.exitCode = 1;
