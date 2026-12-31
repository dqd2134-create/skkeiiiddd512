// Chrome Login Data(sqlite)에서 저장된 로그인(사이트·아이디)만 확인.
// 사용: node tools/scan_logins.mjs <Login Data 경로> [필터]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const [src, filter = "naver"] = process.argv.slice(2);
const tmp = path.join(os.tmpdir(), `rc-logins-scan-${Date.now()}.sqlite`);
fs.copyFileSync(src, tmp);
const db = new DatabaseSync(tmp, { readOnly: true });
const rows = db.prepare("SELECT origin_url, username_value, length(password_value) AS pl FROM logins WHERE origin_url LIKE ? ORDER BY origin_url").all(`%${filter}%`);
for (const r of rows) console.log(`${r.origin_url} | id=${r.username_value} | pw_len=${r.pl}`);
if (!rows.length) console.log("(no rows)");
db.close();
try { fs.unlinkSync(tmp); } catch {}
