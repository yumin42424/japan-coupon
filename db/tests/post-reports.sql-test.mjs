// SQL tests for db/migrations/20261207_post_reports.sql via db/apply/apply-post-reports.sql —
// runs against a throw-away local PostgreSQL (never touches Supabase).
//   npm i --no-save embedded-postgres pg
//   node db/tests/post-reports.sql-test.mjs
// (On Windows, run from a folder whose path has no non-ASCII characters: PostgreSQL fails to start under such paths.)
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { readFileSync, rmSync, existsSync } from "fs";
import { fileURLToPath } from "url";

const APPLY = fileURLToPath(new URL("../apply/apply-post-reports.sql", import.meta.url));
const BUILDER = fileURLToPath(new URL("../../scripts/build-apply-post-reports.mjs", import.meta.url));
const PORT = 54333;
const DATA_DIR = "./pgdata-reports-" + Date.now();
let passed = 0, failed = 0;
const results = [];
const check = (name, cond, detail = "") => { if (cond) { passed++; results.push(`  PASS  ${name}`); } else { failed++; results.push(`  FAIL  ${name}  ${detail}`); } };
const rejects = async (client, sql, params = []) => { try { await client.query(sql, params); return false; } catch { return true; } };

const server = new EmbeddedPostgres({ databaseDir: DATA_DIR, user: "postgres", password: "pw", port: PORT, persistent: false, initdbFlags: ["--locale=C", "--encoding=UTF8"] });
await server.initialise(); await server.start(); await server.createDatabase("reports");
const db = new pg.Client({ host: "localhost", port: PORT, user: "postgres", password: "pw", database: "reports" });
await db.connect();
const applySql = readFileSync(APPLY, "utf-8");
try {
  const { buildPostReportsApply } = await import(new URL(`file:///${BUILDER.replace(/\\/g, "/")}`));
  check("0. db/apply/apply-post-reports.sql is up to date with the migration", applySql.replace(/\r\n/g, "\n") === buildPostReportsApply());

  await db.query(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create table public.users (id uuid primary key default gen_random_uuid(), email text not null, nickname text not null);
    grant usage on schema public to anon, authenticated, service_role;
  `);
  const res = await db.query(applySql);
  check("1. result table: every row ok = true", [].concat(res).at(-1).rows.every((r) => r.ok === true));
  check("1b. running it twice is safe", [].concat(await db.query(applySql)).at(-1).rows.every((r) => r.ok === true));

  const u1 = (await db.query(`insert into public.users(email,nickname) values('a@x','a') returning id`)).rows[0].id;
  const u2 = (await db.query(`insert into public.users(email,nickname) values('b@x','b') returning id`)).rows[0].id;
  const target = "11111111-2222-4333-8444-555555555555";
  const ins = (who, type = "post", reason = "spam", detail = null) =>
    db.query(`insert into public.post_reports(target_type,target_id,reporter_id,reason,detail) values($1,$2,$3,$4,$5)`, [type, target, who, reason, detail]);

  check("2. a report is accepted", await ins(u1).then(() => true, () => false));
  check("2b. the same member reporting the same post again is rejected", await ins(u1).then(() => false, () => true));
  check("2c. another member can report the same post", await ins(u2).then(() => true, () => false));
  check("2d. the same member can report a comment with the same id separately", await ins(u1, "comment").then(() => true, () => false));
  check("3. unknown target type rejected", await ins(u2, "user").then(() => false, () => true));
  check("3b. unknown reason rejected", await ins(u2, "comment", "boring").then(() => false, () => true));
  check("3c. detail over 500 chars rejected", await ins(u2, "comment", "other", "x".repeat(501)).then(() => false, () => true));

  await db.query(`delete from public.users where id=$1`, [u1]);
  check("4. deleting a member removes their reports", Number((await db.query(`select count(*) c from public.post_reports where reporter_id=$1`, [u1])).rows[0].c) === 0);

  for (const role of ["anon", "authenticated"]) {
    await db.query(`set role ${role}`);
    const blocked = (await rejects(db, `select * from public.post_reports`)) && (await rejects(db, `insert into public.post_reports(target_type,target_id,reporter_id,reason) values('post',gen_random_uuid(),gen_random_uuid(),'spam')`));
    await db.query(`reset role`);
    check(`5. ${role} cannot read or write reports`, blocked);
  }
} finally {
  await db.end().catch(() => {}); await server.stop().catch(() => {}); rmSync(DATA_DIR, { recursive: true, force: true });
}
check("6. throw-away database directory was removed", !existsSync(DATA_DIR));
console.log(results.join("\n")); console.log(`\n${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
