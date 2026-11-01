// Screenshot site pages from the local dev server, with PostHog blocked.
// node marketing/src/shoot.mjs /guides/remove-anydesk 375 [outfile]
import { writeFileSync } from "node:fs";
import { launch } from "./render.mjs";

const [path = "/", width = "1280", out = "shot.png"] = process.argv.slice(2);
const W = Number(width);
const b = await launch();
try {
  await b.page("Network.enable");
  await b.page("Network.setBlockedURLs", { urls: ["*posthog*", "*/ingest/*"] });
  await b.page("Emulation.setDeviceMetricsOverride", { width: W, height: 900, deviceScaleFactor: 1, mobile: W < 600 });
  const loaded = b.waitFor("Page.loadEventFired");
  await b.page("Page.navigate", { url: `http://localhost:3000${path}` });
  await loaded;
  await new Promise((r) => setTimeout(r, 1200));
  const { result } = await b.page("Runtime.evaluate", {
    expression: "JSON.stringify({sw: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight})",
  });
  const { sw, h } = JSON.parse(result.value);
  console.log(`${path} @${W}: scrollWidth=${sw}${sw > W ? " OVERFLOW" : ""} height=${h}`);
  await b.page("Emulation.setDeviceMetricsOverride", { width: W, height: Math.min(h, 12000), deviceScaleFactor: 1, mobile: W < 600 });
  const { data } = await b.page("Page.captureScreenshot", { format: "png" });
  writeFileSync(out, Buffer.from(data, "base64"));
} finally {
  await b.close();
}
