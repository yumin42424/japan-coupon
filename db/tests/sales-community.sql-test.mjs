// SQL tests for db/migrations/20261206_sales_and_community.sql via db/apply/apply-sales-community.sql —
// runs against a throw-away local PostgreSQL (never touches Supabase).
// Run (needs temporary packages, nothing is added to package.json):
//   npm i --no-save embedded-postgres pg
//   node db/tests/sales-community.sql-test.mjs
// (On Windows, run from a folder whose path has no non-ASCII characters: PostgreSQL fails to start under such paths.)
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { readFileSync, rmSync, existsSync } from "fs";
import { fileURLToPath } from "url";

const APPLY = fileURLToPath(new URL("../apply/apply-sales-community.sql", import.meta.url));
const BUILDER = fileURLToPath(new URL("../../scripts/build-apply-sales-community.mjs", import.meta.url));
const PORT = 54332;
const DATA_DIR = "./pgdata-sales-" + Date.now();
let passed = 0, failed = 0;
const results = [];
const check = (name, cond, detail = "") => { if (cond) { passed++; results.push(`  PASS  ${name}`); } else { failed++; results.push(`  FAIL  ${name}  ${detail}`); } };
const rejects = async (client, sql, params = []) => { try { await client.query(sql, params); return false; } catch { return true; } };

const baseSchema = (categoryColumn) => `
  do $r$ begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
  end $r$;
  create table public.users (id uuid primary key default gen_random_uuid(), email text not null, nickname text not null);
  create table public.stores (id uuid primary key default gen_random_uuid(), name text not null);
  create table public.coupons (id uuid primary key default gen_random_uuid(), store_id uuid references public.stores(id), title text);
  create table public.coupon_events (
    id uuid primary key default gen_random_uuid(), coupon_id uuid references public.coupons(id), user_id uuid references public.users(id),
    event_type text not null, created_at timestamptz default now(), reissue_key text not null default '0'
  );
  create table public.posts (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references public.users(id) on delete cascade,
    title text not null, body text not null, ${categoryColumn}, created_at timestamptz default now()
  );
  grant usage on schema public to anon, authenticated, service_role;
  grant all on all tables in schema public to service_role;
`;

const server = new EmbeddedPostgres({ databaseDir: DATA_DIR, user: "postgres", password: "pw", port: PORT, persistent: false, initdbFlags: ["--locale=C", "--encoding=UTF8"] });
await server.initialise(); await server.start();
await server.createDatabase("salescheck"); await server.createDatabase("salesenum");
const conn = (database) => new pg.Client({ host: "localhost", port: PORT, user: "postgres", password: "pw", database });
const db = conn("salescheck"); await db.connect();
const dbEnum = conn("salesenum"); await dbEnum.connect();
const applySql = readFileSync(APPLY, "utf-8");

try {
  // 0. saved apply file = freshly built from the migration
  const { buildSalesCommunityApply } = await import(new URL(`file:///${BUILDER.replace(/\\/g, "/")}`));
  check("0. db/apply/apply-sales-community.sql is up to date with the migration", applySql.replace(/\r\n/g, "\n") === buildSalesCommunityApply());

  // A. production-like posts table: category text with an old CHECK list (no 'boast')
  await db.query(baseSchema(`category text not null default 'other' check (category in ('first_time','gourmet','beauty','shopping','cafe','hotel','transit','other'))`));
  const user = (await db.query(`insert into public.users(email,nickname) values('a@x','a') returning id`)).rows[0].id;
  const user2 = (await db.query(`insert into public.users(email,nickname) values('b@x','b') returning id`)).rows[0].id;
  const store = (await db.query(`insert into public.stores(name) values('s') returning id`)).rows[0].id;
  const coupon = (await db.query(`insert into public.coupons(store_id,title) values($1,'c') returning id`, [store])).rows[0].id;
  const oldPost = (await db.query(`insert into public.posts(user_id,title,body,category) values($1,'t','b','gourmet') returning id`, [user])).rows[0].id;
  await db.query(`insert into public.coupon_events(coupon_id,user_id,event_type) values($1,$2,'use')`, [coupon, user]);

  // 1. guard stops when a prerequisite is missing (and changes nothing)
  {
    const tmp = conn("salescheck"); await tmp.connect();
    await tmp.query("begin");
    await tmp.query("alter table public.posts rename column category to cat");
    const stopped = await tmp.query(applySql).then(() => false, (e) => String(e.message).includes("STOP - prerequisites missing"));
    await tmp.query("rollback"); await tmp.end();
    check("1. apply file stops with STOP message when posts.category is missing", stopped);
  }

  // 2. apply, result table all ok, and run twice (idempotent)
  const res1 = await db.query(applySql);
  const table1 = [].concat(res1).at(-1).rows;
  check("2. result table: every row ok = true", table1.length === 7 && table1.every((r) => r.ok === true), JSON.stringify(table1.filter((r) => !r.ok)));
  const res2 = await db.query(applySql);
  check("2b. running it a second time is safe and still all ok", [].concat(res2).at(-1).rows.every((r) => r.ok === true));

  // 3. existing data untouched
  const kept = (await db.query(`select count(*)::int c from public.coupon_events where bill_amount is null`)).rows[0].c;
  check("3. existing coupon_events rows kept, amounts empty", kept === 1);
  const oldPhotos = (await db.query(`select photo_urls from public.posts where id=$1`, [oldPost])).rows[0].photo_urls;
  check("3b. existing posts get an empty photo list", Array.isArray(oldPhotos) && oldPhotos.length === 0);

  // 4. discount_percent range
  check("4. discount_percent 10 accepted", !(await rejects(db, `update public.coupons set discount_percent=10 where id=$1`, [coupon])));
  check("4b. discount_percent 0 rejected", await rejects(db, `update public.coupons set discount_percent=0 where id=$1`, [coupon]));
  check("4c. discount_percent 101 rejected", await rejects(db, `update public.coupons set discount_percent=101 where id=$1`, [coupon]));
  check("4d. discount_percent null accepted", !(await rejects(db, `update public.coupons set discount_percent=null where id=$1`, [coupon])));

  // 5. amounts consistency
  const ins = (type, b, d, p) => db.query(`insert into public.coupon_events(coupon_id,user_id,event_type,reissue_key,bill_amount,discount_amount,paid_amount) values($1,$2,$3,$4,$5,$6,$7)`, [coupon, user2, type, String(Math.random()), b, d, p]);
  check("5. use with 50000 / 5000 / 45000 accepted", await ins("use", 50000, 5000, 45000).then(() => true, () => false));
  check("5b. paid != bill - discount rejected", await ins("use", 50000, 5000, 44000).then(() => false, () => true));
  check("5c. discount larger than bill rejected", await ins("use", 1000, 2000, -1000).then(() => false, () => true));
  check("5d. amounts on a view event rejected", await ins("view", 1000, 0, 1000).then(() => false, () => true));
  check("5e. partial amounts (bill only) rejected", await ins("use", 1000, null, null).then(() => false, () => true));
  check("5f. zero bill rejected", await ins("use", 0, 0, 0).then(() => false, () => true));
  check("5g. use without amounts still accepted", await ins("use", null, null, null).then(() => true, () => false));

  // 6. photos max 4
  check("6. 4 photos accepted", !(await rejects(db, `update public.posts set photo_urls=array['a','b','c','d'] where id=$1`, [oldPost])));
  check("6b. 5 photos rejected", await rejects(db, `update public.posts set photo_urls=array['a','b','c','d','e'] where id=$1`, [oldPost]));

  // 7. category: 'boast' now allowed, unknown values still rejected, old rows kept
  check("7. category 'boast' accepted", !(await rejects(db, `insert into public.posts(user_id,title,body,category) values($1,'t','b','boast')`, [user])));
  check("7b. unknown category still rejected", await rejects(db, `insert into public.posts(user_id,title,body,category) values($1,'t','b','spam')`, [user]));

  // 8. votes: one per member per post, value 1/-1 only, upsert switches
  await db.query(`insert into public.post_votes(post_id,user_id,value) values($1,$2,1)`, [oldPost, user]);
  check("8. second vote by the same member on the same post rejected", await rejects(db, `insert into public.post_votes(post_id,user_id,value) values($1,$2,1)`, [oldPost, user]));
  check("8b. vote value 2 rejected", await rejects(db, `insert into public.post_votes(post_id,user_id,value) values($1,$2,2)`, [oldPost, user2]));
  await db.query(`insert into public.post_votes(post_id,user_id,value) values($1,$2,1) on conflict (post_id,user_id) do update set value=excluded.value`, [oldPost, user]);
  await db.query(`insert into public.post_votes(post_id,user_id,value) values($1,$2,-1) on conflict (post_id,user_id) do update set value=excluded.value`, [oldPost, user]);
  check("8c. upsert switches the member's vote", (await db.query(`select value from public.post_votes where post_id=$1 and user_id=$2`, [oldPost, user])).rows[0].value === -1);

  // 9. comments: empty / too long rejected
  check("9. blank comment rejected", await rejects(db, `insert into public.post_comments(post_id,user_id,body) values($1,$2,'   ')`, [oldPost, user]));
  check("9b. 1001-char comment rejected", await rejects(db, `insert into public.post_comments(post_id,user_id,body) values($1,$2,$3)`, [oldPost, user, "x".repeat(1001)]));
  await db.query(`insert into public.post_comments(post_id,user_id,body) values($1,$2,'nice')`, [oldPost, user2]);

  // 10. cascades: deleting a member removes their votes/comments; deleting a post removes its votes/comments
  await db.query(`insert into public.post_votes(post_id,user_id,value) values($1,$2,1)`, [oldPost, user2]);
  // (앱의 탈퇴 처리처럼 쿠폰 기록을 먼저 지운 뒤 회원을 지운다 — coupon_events 는 회원 삭제를 막는 FK)
  await db.query(`delete from public.coupon_events where user_id=$1`, [user2]);
  await db.query(`delete from public.users where id=$1`, [user2]);
  check("10. deleting a member removes their votes and comments",
    Number((await db.query(`select (select count(*) from public.post_votes where user_id=$1) + (select count(*) from public.post_comments where user_id=$1) c`, [user2])).rows[0].c) === 0);
  await db.query(`insert into public.post_comments(post_id,user_id,body) values($1,$2,'x')`, [oldPost, user]);
  await db.query(`delete from public.posts where id=$1`, [oldPost]);
  check("10b. deleting a post removes its votes and comments",
    Number((await db.query(`select (select count(*) from public.post_votes where post_id=$1) + (select count(*) from public.post_comments where post_id=$1) c`, [oldPost])).rows[0].c) === 0);

  // 11. browser roles cannot touch the new tables
  for (const role of ["anon", "authenticated"]) {
    await db.query(`set role ${role}`);
    const blockedRead = await rejects(db, `select * from public.post_votes`);
    const blockedWrite = await rejects(db, `insert into public.post_comments(post_id,user_id,body) values(gen_random_uuid(), gen_random_uuid(), 'x')`);
    await db.query(`reset role`);
    check(`11. ${role} cannot read votes or write comments`, blockedRead && blockedWrite);
  }

  // 12. enum variant: posts.category is an enum type without 'boast'
  await dbEnum.query(`create type public.post_category as enum ('first_time','gourmet','beauty','shopping','cafe','hotel','transit','other');`);
  await dbEnum.query(baseSchema(`category public.post_category not null default 'other'`));
  const resEnum = await dbEnum.query(applySql);
  check("12. enum category: result table all ok", [].concat(resEnum).at(-1).rows.every((r) => r.ok === true));
  const eu = (await dbEnum.query(`insert into public.users(email,nickname) values('e@x','e') returning id`)).rows[0].id;
  check("12b. enum category: 'boast' accepted after apply", !(await rejects(dbEnum, `insert into public.posts(user_id,title,body,category) values($1,'t','b','boast')`, [eu])));

  // 13. no value limit at all (plain text): apply does not invent a new limit
  {
    await server.createDatabase("salesfree");
    const dbFree = conn("salesfree"); await dbFree.connect();
    try {
      await dbFree.query(baseSchema(`category text not null default 'other'`));
      const resFree = await dbFree.query(applySql);
      const added = Number((await dbFree.query(`select count(*) c from pg_constraint where conrelid='public.posts'::regclass and conname='posts_category_allowed'`)).rows[0].c);
      check("13. plain-text category: result all ok and no new category limit added", [].concat(resFree).at(-1).rows.every((r) => r.ok === true) && added === 0);
    } finally { await dbFree.end().catch(() => {}); }
  }
} finally {
  await db.end().catch(() => {}); await dbEnum.end().catch(() => {}); await server.stop().catch(() => {}); rmSync(DATA_DIR, { recursive: true, force: true });
}
check("14. throw-away database directory was removed (no test data left behind)", !existsSync(DATA_DIR));
console.log(results.join("\n")); console.log(`\n${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
