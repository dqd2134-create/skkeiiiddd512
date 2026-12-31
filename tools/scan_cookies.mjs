// Chrome 쿠키 DB(sqlite, 잠금 대비 사본)에서 호스트별 쿠키 수/이름 확인.
// 사용: node tools/scan_cookies.mjs <Cookies파일경로> [필터]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const [src, filter = "naver"] = process.argv.slice(2);
const tmp = path.join(os.tmpdir(), `rc-cookies-scan-${Date.now()}.sqlite`);
try { fs.copyFileSync(src, tmp); } catch { fs.writeFileSync(tmp, fs.readFileSync(src)); }
const db = new DatabaseSync(tmp, { readOnly: true });
const st = db.prepare("SELECT host_key, name, length(value) AS lv, length(encrypted_value) AS le, CAST(expires_utc AS TEXT) AS exp, has_expires FROM cookies WHERE host_key LIKE ? ORDER BY host_key");
st.setReadBigInts(true);
const rows = st.all(`%${filter}%`);
const hosts = {};
for (const r of rows) hosts[r.host_key] = (hosts[r.host_key] || 0) + 1;
console.log("hosts:", hosts);
for (const r of rows) {
  const ms = (Number(r.exp) / 1000 - 11644473600) * 1000;
  const dt = r.has_expires && Number.isFinite(ms) && ms > 0 && ms < 8.64e15 ? new Date(ms) : null;
  const exp = dt ? dt.toISOString().slice(0, 16) : "session";
  console.log(`${r.host_key} | ${r.name} | val=${r.lv} enc=${r.le} | ${exp}`);
}
db.close();
try { fs.unlinkSync(tmp); } catch {}
