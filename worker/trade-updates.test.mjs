import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import worker from "./trade-updates.mjs";
import { issueLinks } from "./issue-confirmations.mjs";

const site = "https://d8dtech.com";
const api = "https://api.d8dtech.com";
const email = "trade@example.com";

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const migration of ["0001_trade_updates.sql", "0002_manual_confirmation.sql"])
    db.exec(readFileSync(new URL(`./migrations/${migration}`, import.meta.url), "utf8"));
  const messages = [];
  const env = {
    SIGNUP_ENABLED: "true",
    SITE_ORIGIN: site,
    EMAIL_FROM: "updates@example.com",
    NOTICE_VERSION: "test-v1",
    SIGNUP_LIMIT: { limit: async () => ({ success: true }) },
    EMAIL: { send: async message => messages.push(message) },
    DB: {
      prepare: sql => ({
        bind: (...args) => ({
          run: async () => ({ meta: db.prepare(sql).run(...args) }),
        }),
      }),
    },
  };
  const get = name =>
    db
      .prepare("SELECT * FROM trade_subscribers WHERE email=?")
      .get(name ?? email);
  const signup = (value = email, origin = site) =>
    worker.fetch(
      new Request(`${api}/subscribe`, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ email: value }),
      }),
      env
    );
  const action = (url, method = "POST") =>
    worker.fetch(
      new Request(
        url,
        method === "GET"
          ? {}
          : {
              method,
              headers: { origin: api },
              body: new URL(url).searchParams,
            }
      ),
      env
    );
  return { env, messages, signup, action, get, db };
}

test("normalizes duplicates and confirms and unsubscribes only on intentional POSTs", async t => {
  const f = fixture(t);
  const responses = await Promise.all([
    f.signup(email.toUpperCase()),
    f.signup(),
  ]);
  assert.deepEqual(
    responses.map(r => r.status),
    [202, 202]
  );
  assert.equal(f.messages.length, 1);
  const [confirm, unsubscribe] = f.messages[0].text.match(/https:\/\/\S+/g);
  assert.equal((await f.action(confirm, "GET")).status, 200);
  assert.equal(f.get().state, "pending");
  assert.notEqual(
    f.get().confirmation_hash,
    new URL(confirm).searchParams.get("code")
  );
  assert.equal((await f.action(confirm)).status, 200);
  assert.equal(f.get().state, "confirmed");
  assert.equal(f.get().notice_version, "test-v1");
  assert.ok(f.get().consented_at);
  assert.equal((await f.action(confirm)).status, 400);
  f.env.SIGNUP_ENABLED = "false";
  await f.action(unsubscribe, "GET");
  assert.equal(f.get().state, "confirmed");
  assert.equal((await f.action(unsubscribe)).status, 200);
  assert.equal(f.get().state, "unsubscribed");
  f.env.SIGNUP_ENABLED = "true";
  assert.equal((await f.signup()).status, 202);
  assert.equal(f.messages.length, 1);
  f.db
    .prepare("UPDATE trade_subscribers SET requested_at=requested_at-901")
    .run();
  assert.equal((await f.signup()).status, 202);
  assert.equal(f.messages.length, 2);
  assert.equal(f.get().state, "pending");
  assert.equal(f.get().consented_at, null);
});

test("accepts same-origin form POSTs whose Origin is serialized as null", async t => {
  const f = fixture(t);
  await f.signup();
  const [confirm] = f.messages[0].text.match(/https:\/\/\S+/g);
  const post = headers =>
    worker.fetch(
      new Request(confirm, {
        method: "POST",
        headers,
        body: new URL(confirm).searchParams,
      }),
      f.env
    );
  assert.equal((await post({ origin: "null" })).status, 403);
  assert.equal(
    (await post({ origin: "null", "sec-fetch-site": "same-origin" })).status,
    200
  );
  assert.equal(f.get().state, "confirmed");
});

test("rejects invalid, foreign, limited and disabled requests without retaining addresses", async t => {
  const f = fixture(t);
  assert.equal((await f.signup("bad")).status, 400);
  assert.equal((await f.signup(email, "https://other.example")).status, 403);
  f.env.SIGNUP_LIMIT.limit = async () => ({ success: false });
  assert.equal((await f.signup()).status, 429);
  f.env.SIGNUP_ENABLED = "false";
  assert.equal((await f.signup()).status, 503);
  assert.equal(f.get(), undefined);
  assert.equal(f.messages.length, 0);
});

test("recovers after sending fails and purges expired unconfirmed addresses", async t => {
  const f = fixture(t);
  const send = f.env.EMAIL.send;
  f.env.EMAIL.send = async () => {
    throw new Error("sender unavailable");
  };
  assert.equal((await f.signup()).status, 503);
  assert.equal(f.get(), undefined);
  f.env.EMAIL.send = send;
  assert.equal((await f.signup()).status, 202);
  const [confirm] = f.messages[0].text.match(/https:\/\/\S+/g);
  f.db
    .prepare("UPDATE trade_subscribers SET requested_at=?, link_issued_at=?")
    .run(Math.floor(Date.now() / 1000) - 86401, Math.floor(Date.now() / 1000) - 86401);
  assert.equal((await f.action(confirm)).status, 400);
  await worker.scheduled({}, f.env);
  assert.equal(f.get(), undefined);
});

test("manual mode stores requests without email until an operator issues links", async t => {
  const f = fixture(t);
  f.env.CONFIRMATION_MODE = "manual";
  delete f.env.EMAIL;
  assert.equal((await f.signup()).status, 202);
  assert.equal(f.messages.length, 0);
  assert.equal(f.get().state, "pending");
  assert.equal(f.get().confirmation_hash, null);

  const [issued] = issueLinks([email]);
  f.db.exec(issued.sql);
  const local = url => url.replace("https://api.d8dtech.com", api);
  assert.equal((await f.action(local(issued.confirmUrl))).status, 200);
  assert.equal(f.get().state, "confirmed");
  assert.equal((await f.action(local(issued.unsubscribeUrl))).status, 200);
  assert.equal(f.get().state, "unsubscribed");

  f.db.prepare("UPDATE trade_subscribers SET requested_at=requested_at-901").run();
  assert.equal((await f.signup()).status, 202);
  f.db.prepare("UPDATE trade_subscribers SET requested_at=requested_at-14*86400").run();
  await worker.scheduled({}, f.env);
  assert.equal(f.get(), undefined);
});
