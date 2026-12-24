const DAY = 86400;
const COOLDOWN = 900;
// In manual mode an operator issues links with issue-confirmations.mjs and emails them by hand.
const manual = env => env.CONFIRMATION_MODE === "manual";
const linkTtl = env => (manual(env) ? 7 * DAY : DAY);
const UNISSUED_TTL = 14 * DAY;
const encoder = new TextEncoder();

const token = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), byte =>
    byte.toString(16).padStart(2, "0")
  ).join("");
const hash = async value =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", encoder.encode(value))
    ),
    byte => byte.toString(16).padStart(2, "0")
  ).join("");

const pageHeaders = {
  "content-type": "text/html; charset=UTF-8",
  "cache-control": "no-store",
  // no-referrer would make browsers send `Origin: null` on the confirm/unsubscribe POST.
  "referrer-policy": "same-origin",
  "x-robots-tag": "noindex, nofollow",
  "x-content-type-options": "nosniff",
  "content-security-policy":
    "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};

function page(text, action = "", code = "", status = 200) {
  const form = action
    ? `<form method="post" action="/${action}"><input type="hidden" name="code" value="${code}"><button type="submit">${action === "confirm" ? "Confirm subscription" : "Unsubscribe"}</button></form>`
    : "";
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Trade updates | D8D Tech</title><main><h1>Trade updates</h1><p>${text}</p>${form}<p><a href="https://d8dtech.com/">Back to D8D Tech</a></p></main></html>`,
    { status, headers: pageHeaders }
  );
}

async function readSmall(request) {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const buffer = new Uint8Array(2048);
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new TextDecoder().decode(buffer.subarray(0, length));
    if (length + value.byteLength > buffer.byteLength) {
      await reader.cancel();
      return null;
    }
    buffer.set(value, length);
    length += value.byteLength;
  }
}

async function manage(request, url, env, now) {
  const action = url.pathname.slice(1);
  const confirming = action === "confirm";
  if (request.method === "GET") {
    const code = url.searchParams.get("code") || "";
    if (!/^[a-f0-9]{64}$/.test(code))
      return page("This link is not valid.", "", "", 400);
    return page(
      confirming
        ? "Confirm to receive trade emails from D8D Tech."
        : "Stop receiving trade emails from D8D Tech.",
      action,
      code
    );
  }
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (
    request.headers.get("origin") !== url.origin &&
    request.headers.get("sec-fetch-site") !== "same-origin"
  )
    return new Response(null, { status: 403 });
  const body = await readSmall(request);
  const code = new URLSearchParams(body ?? "").get("code") || "";
  if (!/^[a-f0-9]{64}$/.test(code))
    return page("This link is not valid.", "", "", 400);
  const digest = await hash(code);
  if (confirming) {
    const result = await env.DB.prepare(
      `UPDATE trade_subscribers SET state='confirmed', consented_at=?, confirmation_hash=NULL
       WHERE confirmation_hash=? AND state='pending' AND link_issued_at>?`
    )
      .bind(now, digest, now - linkTtl(env))
      .run();
    return result.meta.changes
      ? page(
          "Your email is confirmed. You’re subscribed to D8D Tech trade updates."
        )
      : page(
          "This confirmation link has expired or already been used. Return to the site if you need to sign up again.",
          "",
          "",
          400
        );
  }
  await env.DB.prepare(
    `UPDATE trade_subscribers SET state='unsubscribed', confirmation_hash=NULL, unsubscribe_hash=NULL
     WHERE unsubscribe_hash=?`
  )
    .bind(digest)
    .run();
  return page(
    "If this link was active, your address has been removed from trade updates."
  );
}

async function subscribe(request, url, env, now) {
  if (request.headers.get("origin") !== env.SITE_ORIGIN)
    return new Response(null, { status: 403 });
  const headers = {
    "access-control-allow-origin": env.SITE_ORIGIN,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "Content-Type",
    "cache-control": "no-store",
    vary: "Origin",
  };
  const respond = status => new Response(null, { status, headers });
  if (request.method === "OPTIONS") return respond(204);
  if (request.method !== "POST") return respond(405);
  if (
    !request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  )
    return respond(415);
  try {
    const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
    if (!(await env.SIGNUP_LIMIT.limit({ key: ip })).success)
      return respond(429);
    const body = await readSmall(request);
    if (body === null) return respond(413);
    let payload;
    try {
      payload = JSON.parse(body);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      return respond(400);
    }
    const email =
      typeof payload?.email === "string"
        ? payload.email.trim().toLowerCase()
        : "";
    if (payload?.website) return respond(202);
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return respond(400);

    const isManual = manual(env);
    const confirmation = token();
    const unsubscribe = token();
    const confirmationHash = isManual ? null : await hash(confirmation);
    const reservation = await env.DB.prepare(
      `INSERT INTO trade_subscribers (email, state, requested_at, notice_version, confirmation_hash, unsubscribe_hash, link_issued_at)
       VALUES (?, 'pending', ?, ?, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET state='pending', consented_at=NULL,
         requested_at=excluded.requested_at,
         notice_version=excluded.notice_version, confirmation_hash=excluded.confirmation_hash,
         unsubscribe_hash=excluded.unsubscribe_hash, link_issued_at=excluded.link_issued_at
       WHERE trade_subscribers.state IN ('pending', 'unsubscribed')
         AND trade_subscribers.requested_at<=?`
    )
      .bind(
        email,
        now,
        env.NOTICE_VERSION,
        confirmationHash,
        isManual ? null : await hash(unsubscribe),
        isManual ? null : now,
        now - COOLDOWN
      )
      .run();
    if (reservation.meta.changes === 0 || isManual) return respond(202);
    try {
      const confirmUrl = new URL(`/confirm?code=${confirmation}`, url.origin)
        .href;
      const unsubUrl = new URL(`/unsubscribe?code=${unsubscribe}`, url.origin)
        .href;
      await env.EMAIL.send({
        to: email,
        from: env.EMAIL_FROM,
        subject: "Confirm D8D Tech trade updates",
        text: `Confirm your subscription to D8D Tech trade updates:\n${confirmUrl}\n\nThis link expires in 24 hours. If you didn't ask for updates, ignore this email or opt out:\n${unsubUrl}`,
        html: `<p>Confirm to receive D8D Tech trade updates.</p><p><a href="${confirmUrl}">Confirm subscription</a></p><p>Expires in 24 hours. If you didn’t ask for updates, ignore this email or <a href="${unsubUrl}">opt out</a>.</p>`,
      });
    } catch {
      await env.DB.prepare(
        "DELETE FROM trade_subscribers WHERE state='pending' AND confirmation_hash=?"
      )
        .bind(confirmationHash)
        .run();
      return respond(503);
    }
    return respond(202);
  } catch {
    return respond(503);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const now = Math.floor(Date.now() / 1000);
    if (url.pathname === "/subscribe") {
      if (
        env.SIGNUP_ENABLED !== "true" ||
        !env.SITE_ORIGIN ||
        !env.NOTICE_VERSION ||
        !env.DB ||
        !env.SIGNUP_LIMIT ||
        (!manual(env) && (!env.EMAIL_FROM || !env.EMAIL))
      ) {
        return new Response(null, {
          status: 503,
          headers: { "cache-control": "no-store" },
        });
      }
      return subscribe(request, url, env, now);
    }
    if (url.pathname === "/confirm" || url.pathname === "/unsubscribe") {
      try {
        return await manage(request, url, env, now);
      } catch {
        return page(
          "We couldn’t process this request. Try again in a moment.",
          "",
          "",
          503
        );
      }
    }
    return new Response(null, { status: 404 });
  },
  async scheduled(_event, env) {
    const now = Math.floor(Date.now() / 1000);
    await env.DB.prepare(
      `DELETE FROM trade_subscribers WHERE state='pending' AND (
         (link_issued_at IS NOT NULL AND link_issued_at<=?) OR
         (link_issued_at IS NULL AND requested_at<=?))`
    )
      .bind(now - linkTtl(env), now - UNISSUED_TTL)
      .run();
  },
};
