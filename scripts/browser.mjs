// 실제 Chrome(창 숨김 headful)을 CDP로 한 세션 띄워 페이지를 읽음.
// headless 모드는 Oliveyoung(Cloudflare)/Yeogi 봇 차단에 걸려서 창만 화면 밖으로 띄운 headful 사용.
// Chrome을 못 찾으면 null (호출 쪽에서 해당 소스는 건너뜀).
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function findChrome() {
  const env = process.env.CHROME_PATH;
  const cands = [
    env,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter(Boolean);
  for (const c of cands) if (fs.existsSync(c)) return c;
  return null;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => { const p = srv.address().port; srv.close(() => resolve(p)); });
  });
}

// fn(page) 실행 후 정리. page: { goto(url, check, ms), eval(expr), html(), url() }
export async function withChrome(fn, opts = {}) {
  const chrome = findChrome();
  if (!chrome) return null;
  const port = await freePort();
  const profile = opts.profile || process.env.RC_CHROME_PROFILE || path.join(os.tmpdir(), "reviewcut-chrome-profile");
  const args = [
    "--no-first-run", "--no-default-browser-check", `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`, "--window-size=480,900", "--window-position=-32000,-32000",
    "--lang=ko-KR", "--disable-blink-features=AutomationControlled", "about:blank",
  ];
  if (process.platform === "linux" && !process.env.DISPLAY) args.unshift("--headless=new");
  const child = spawn(chrome, args, { stdio: "ignore" });
  let ws;
  try {
    let target;
    for (let i = 0; i < 80; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
        target = list.find((t) => t.type === "page");
        if (target) break;
      } catch {}
      await sleep(250);
    }
    if (!target) throw new Error("Chrome 페이지를 열지 못했어요");
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0; const pending = new Map();
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
    const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
    await send("Page.enable");
    const page = {
      send,
      async focus() { await send("Page.bringToFront"); await send("Emulation.setFocusEmulationEnabled", { enabled: true }).catch(() => {}); },
      async grantClipboard(origin) { await send("Browser.grantPermissions", { origin, permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] }).catch(() => {}); },
      async readClipboard() {
        for (let i = 0; i < 8; i++) {
          const v = await page.eval("navigator.clipboard.readText().then(t => t).catch(e => 'ERR:' + e.message)");
          if (v && !String(v).startsWith("ERR:")) return String(v);
          await sleep(250);
        }
        return "";
      },
      async eval(expression) {
        const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
        return r.result?.result?.value;
      },
      async html() { return (await page.eval("document.documentElement.outerHTML")) || ""; },
      async goto(url, check, maxMs = 20000, settleMs = 800) {
        await send("Page.navigate", { url });
        const t0 = Date.now();
        while (Date.now() - t0 < maxMs) {
          await sleep(500);
          const ok = check ? await page.eval(check).catch(() => false) : (await page.eval("document.readyState")) === "complete";
          if (ok) { await sleep(settleMs); return true; }
        }
        return false;
      },
      // 지정 크기 뷰포트로 캡처해 PNG로 저장 (스레드 카드 이미지용)
      async screenshot(file, { width = 1080, height = 1350 } = {}) {
        await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
        await sleep(350);
        const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
        const b64 = r.result?.data;
        if (!b64) throw new Error("스크린샷 캡처 실패 (Chrome 응답 없음)");
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, Buffer.from(b64, "base64"));
        return file;
      },
    };
    return await fn(page);
  } finally {
    try { ws?.close(); } catch {}
    try { child.kill(); } catch {}
  }
}
