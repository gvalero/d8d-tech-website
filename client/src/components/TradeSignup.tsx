import { useEffect, useRef, useState, type FormEvent } from "react";
import { trackEvent } from "@/lib/measurement";

export const signupEndpoint = import.meta.env.VITE_TRADE_SIGNUP_URL as
  | string
  | undefined;

export default function TradeSignup() {
  const [state, setState] = useState<"idle" | "pending" | "sent">("idle");
  const [error, setError] = useState("");
  const [invalidEmail, setInvalidEmail] = useState(false);
  const [ready, setReady] = useState(false);
  const started = useRef(false);
  useEffect(() => setReady(true), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!signupEndpoint || state !== "idle") return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      setInvalidEmail(true);
      trackEvent("trade_signup_error", { reason: "invalid_email" });
      setError("Enter a valid email address, for example name@business.ie.");
      return;
    }
    setInvalidEmail(false);
    setError("");
    setState("pending");
    try {
      const result = await fetch(`${signupEndpoint}/subscribe`, {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, website: form.get("website") }),
      });
      if (!result.ok) throw new Error("Signup unavailable");
      setState("sent");
      trackEvent("trade_signup_request");
    } catch {
      trackEvent("trade_signup_error", { reason: "request_failed" });
      setError(
        "We couldn’t process your signup. Try again in a moment or contact us by email."
      );
      setState("idle");
    }
  }

  return (
    <div className="trade-signup">
      <h3>Trade updates</h3>
      {!signupEndpoint ? (
        <p>
          Online signup is not open yet. Contact us to discuss your
          requirements.
        </p>
      ) : (
        <>
          <form
            aria-label="Trade updates"
            method="post"
            onSubmit={submit}
            noValidate
            hidden={!ready || state === "sent"}
          >
            <label htmlFor="trade-email">Business email address</label>
            <input
              id="trade-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              aria-invalid={invalidEmail}
              onFocus={() => { if (!started.current) { started.current = true; trackEvent("trade_signup_start"); } }}
              aria-describedby={`trade-email-hint${error ? " trade-signup-error" : ""}`}
            />
            <div hidden>
              <label htmlFor="trade-website">Leave this empty</label>
              <input
                id="trade-website"
                name="website"
                tabIndex={-1}
                autoComplete="off"
              />
            </div>
            <p id="trade-email-hint">
              By signing up, you’re asking for D8D Tech trade emails. Confirm by
              email and unsubscribe anytime.{" "}
              <a href="/privacy.html">Privacy notice</a>.
            </p>
            {error && (
              <p id="trade-signup-error" role="alert">
                {error}
              </p>
            )}
            <button
              className="button button--primary"
              type="submit"
              disabled={state === "pending"}
            >
              {state === "pending"
                ? "Sending…"
                : "Join trade updates"}
            </button>
          </form>
          <p role="status">
            {state === "sent" &&
              "Thanks. We’ll email you a link to confirm, usually within two working days. If you already joined, there’s nothing else to do."}
            {state === "pending" && "Sending your request."}
          </p>
          <noscript>
            <p>
              Online signup needs JavaScript. You can still contact us by email
              or WhatsApp.
            </p>
          </noscript>
        </>
      )}
    </div>
  );
}
