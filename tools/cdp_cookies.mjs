// 떠 있는 Chrome(CDP)의 쿠키 목록을 도메인 필터로 확인.
// 사용: node tools/cdp_cookies.mjs [--port=9444] [--host=naver]
const args = process.argv.slice(2);
const flag = (k, d) => { const f = args.find((a) => a.startsWith(`--${k}=`)); return f ? f.slice(k.length + 3) : d; };
const PORT = Number(flag("port", process.env.CDP_PORT || 9444));
const HOST = flag("host", "naver");
const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const target = list.find((t) => t.type === "page");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const r = await send("Network.getAllCookies");
const cookies = r.result.cookies.filter((c) => c.domain.includes(HOST));
const byDomain = {};
for (const c of cookies) byDomain[c.domain] = (byDomain[c.domain] || 0) + 1;
console.log("total naver cookies:", cookies.length, byDomain);
console.log("key names:", cookies.filter((c) => /NID_AUT|NID_SES|NID_JST|NID_SID|NID_CID|NAVER|nid/i.test(c.name)).map((c) => `${c.domain}|${c.name}|len=${String(c.value).length}|exp=${c.expires > 0 ? new Date(c.expires * 1000).toISOString().slice(0, 10) : "session"}`));
ws.close();
