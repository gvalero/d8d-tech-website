// Issues confirmation links for manual-mode signups and prints ready-to-send emails.
// Usage: node worker/issue-confirmations.mjs [--config worker/wrangler.jsonc] [--database d8d-trade-updates]
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const API_ORIGIN = "https://api.d8dtech.com";
const sqlString = value => `'${String(value).replaceAll("'", "''")}'`;
const sha256 = value => createHash("sha256").update(value).digest("hex");

export function issueLinks(emails, now = Math.floor(Date.now() / 1000)) {
  return emails.map(email => {
    const confirm = randomBytes(32).toString("hex");
    const unsubscribe = randomBytes(32).toString("hex");
    return {
      email,
      sql: `UPDATE trade_subscribers SET confirmation_hash=${sqlString(sha256(confirm))}, unsubscribe_hash=${sqlString(sha256(unsubscribe))}, link_issued_at=${now} WHERE email=${sqlString(email)} AND state='pending' AND confirmation_hash IS NULL;`,
      confirmUrl: `${API_ORIGIN}/confirm?code=${confirm}`,
      unsubscribeUrl: `${API_ORIGIN}/unsubscribe?code=${unsubscribe}`,
    };
  });
}

export function emailBody({ confirmUrl, unsubscribeUrl }) {
  return `Hello,

Thanks for asking to receive D8D Tech trade updates. Please confirm your subscription here:
${confirmUrl}

This link expires in 7 days. If you didn't ask for updates, ignore this email or opt out here:
${unsubscribeUrl}

D8D Tech
D8D TECH LIMITED, registered in Ireland, company no. 830283`;
}

function d1(args, command) {
  // Run the pinned wrangler with node directly: a shell would interpret characters in subscriber emails.
  const wrangler = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
  const output = execFileSync(
    process.execPath,
    [wrangler, "d1", "execute", ...args, "--remote", "--json", "--command", command],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 16 * 1024 * 1024 }
  );
  return JSON.parse(output);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  const option = (name, fallback) => {
    const index = argv.indexOf(name);
    return index === -1 ? fallback : argv[index + 1];
  };
  const args = [option("--database", "d8d-trade-updates"), "--config", option("--config", "worker/wrangler.jsonc")];
  const [{ results }] = d1(
    args,
    "SELECT email FROM trade_subscribers WHERE state='pending' AND confirmation_hash IS NULL ORDER BY requested_at"
  );
  if (!results.length) {
    console.log("No new signups waiting for a confirmation link.");
  } else {
    const issued = issueLinks(results.map(row => row.email));
    d1(args, issued.map(item => item.sql).join("\n"));
    for (const item of issued) {
      console.log(`\n=== To: ${item.email}\nSubject: Confirm D8D Tech trade updates\n\n${emailBody(item)}\n`);
    }
    console.log(`Issued ${issued.length} link(s). Send each email from info@d8dtech.com within 7 days.`);
  }
}
