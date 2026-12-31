// 이미 떠 있는 Chrome(CDP)에 붙어 페이지 하나를 열고 상태를 읽는 탐색용 도구.
// 사용: node tools/cdp_probe.mjs <url> [--port=9444] [--wait=ms] [--check=js식] [--eval=js식] [--text=N] [--shot=파일]
const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith("--"));
const flag = (k, d) => { const f = args.find((a) => a.startsWith(`--${k}=`)); return f ? f.slice(k.length + 3) : d; };
const PORT = Number(flag("port", process.env.CDP_PORT || 9444));
const WAIT = Number(flag("wait", 8000));
const CHECK = flag("check", "document.readyState==='complete'");
const EVAL = flag("eval", "");
const TEXT = Number(flag("text", 3000));
const SHOT = flag("shot", "");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const target = list.find((t) => t.type === "page");
if (!target) throw new Error("CDP page 타깃 없음");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
await send("Page.enable");
const ev = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;

if (url) {
  await send("Page.navigate", { url });
  const t0 = Date.now();
  while (Date.now() - t0 < WAIT) {
    await sleep(400);
    if (await ev(CHECK).catch(() => false)) break;
  }
}
await sleep(600);
console.log("URL:", await ev("location.href"));
console.log("TITLE:", await ev("document.title"));
if (EVAL) console.log("EVAL:", JSON.stringify(await ev(EVAL), null, 1));
if (TEXT > 0) console.log("TEXT:", String(await ev("document.body ? document.body.innerText : ''")).slice(0, TEXT));
if (SHOT) {
  const r = await send("Page.captureScreenshot", { format: "png" });
  const fs = await import("node:fs");
  fs.writeFileSync(SHOT, Buffer.from(r.result.data, "base64"));
  console.log("SHOT:", SHOT);
}
ws.close();
