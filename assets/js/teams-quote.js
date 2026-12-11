/* Team checkout links (teams.html, How to buy). Shows the volume price from this page's table as the visitor picks a
   plan and a number of licences, then asks our checkout service for a checkout link at that price and opens it.
   Sends only the plan, the number of licences and, if typed, the organisation name (privacy.html#team-checkout).
   The service checks everything again and refuses 1-2 and 25 or more licences, as this page does. */
(function () {
  "use strict";
  const form = document.getElementById("quote-form");
  if (!form) return;
  const API = "https://api.clavisenc.com/quote";
  const LIST = { pro: 2400, premium: 3400 };      // cents: the 1-2 row of the Volume prices table
  const MIN = 3, MAX = 24, MAX_ORG = 100;
  const $ = id => document.getElementById(id);
  const qty = $("quote-licences"), org = $("quote-org"), price = $("quote-price"), msg = $("quote-msg");
  const button = form.querySelector("button[type=submit]");
  const label = button.textContent;

  const planName = p => (p === "premium" ? "Premium" : "Pro");
  const money = cents => "$" + (cents / 100).toFixed(2);
  const chosen = () => (form.querySelector("input[name=plan]:checked") || {}).value;
  /** The typed number of licences, or null when it isn't a whole number. */
  const typed = () => { const s = qty.value.trim(); return /^\d{1,6}$/.test(s) ? Number(s) : null; };
  /** The published volume price: 15% off from 3, 25% off from 10, in whole cents. */
  const priceFor = (plan, n) => {
    const percent = n >= 10 ? 25 : 15, each = Math.round(LIST[plan] * (100 - percent) / 100);
    return { percent, each, total: each * n };
  };
  const isCheckout = u => {
    try {
      const x = new URL(u);
      return x.protocol === "https:" && (x.hostname === "dodopayments.com" || x.hostname.endsWith(".dodopayments.com"));
    } catch (e) { return false; }
  };
  const link = (text, href) => { const a = document.createElement("a"); a.href = href; a.textContent = text; return a; };
  /** Why there's no price for `n`, in plain words (with a link where there is somewhere to go). */
  const why = n => {
    if (n !== null && n >= 1 && n < MIN) return ["Volume prices start at 3 licences. For 1 or 2, buy on the ", link("pricing page", "pricing.html?ref=teams-quote"), "."];
    if (n !== null && n > MAX) return ["For 25 or more licences, email ", link("hello@clavisenc.com", "mailto:hello@clavisenc.com?subject=Clavis%20for%20our%20team"), " for a quote."];
    return ["Enter the number of licences: a whole number from 3 to 24."];
  };
  const say = (...parts) => { msg.replaceChildren(...parts); msg.hidden = !parts.length || (parts.length === 1 && !parts[0]); };
  const count = (path, title) => {
    const gc = window.goatcounter;
    if (gc && typeof gc.count === "function") gc.count({ path, title, event: true });
  };

  /** The price line under the fields; true when the plan and number give a price. */
  function show() {
    const plan = chosen(), n = typed();
    price.hidden = false;
    if (plan && n !== null && n >= MIN && n <= MAX) {
      const p = priceFor(plan, n), total = document.createElement("b");
      total.textContent = money(p.total);
      price.replaceChildren(`${n} ${planName(plan)} licences at ${money(p.each)} each (${p.percent}% off): `, total, " in total");
      price.classList.remove("is-note");
      return true;
    }
    price.replaceChildren(...why(n));
    price.classList.add("is-note");
    return false;
  }
  form.addEventListener("input", () => { say(); show(); });
  form.addEventListener("change", show);
  show();

  form.addEventListener("submit", async ev => {
    ev.preventDefault();
    say();
    const plan = chosen(), n = typed();
    if (plan !== "pro" && plan !== "premium") { say("Choose Pro or Premium."); return; }
    if (!show()) { price.hidden = true; say(...why(n)); qty.focus(); return; }   // said once, as the alert
    const name = org.value.replace(/[\u0000-\u001F\u007F-\u009F]+/g, " ").replace(/\s+/g, " ").trim();
    if (name.length > MAX_ORG) { say("Please keep the organisation name to 100 characters or fewer."); org.focus(); return; }
    button.disabled = true;
    button.textContent = "Making your checkout link…";
    let leaving = false;
    try {
      const body = name ? { plan, licences: n, org: name } : { plan, licences: n };
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok && isCheckout(d.url)) {
        leaving = true;
        button.textContent = "Opening checkout…";
        count("teams-checkout-link", "Teams: checkout link made");
        if (window.clavisTrack) window.clavisTrack("checkout_start", { source: "teams", plan, licences: n });   // never the organisation name
        location.href = d.url;
        return;
      }
      say(typeof d.error === "string" && d.error ? d.error : "Something went wrong. Please try again, or email hello@clavisenc.com.");
    } catch (e) {
      say("We couldn't reach our checkout service. Check your connection and try again, or email hello@clavisenc.com.");
    } finally {
      if (!leaving) { button.disabled = false; button.textContent = label; }
    }
  });

  // Back from the checkout: the browser may show this page as it was left, with the button still waiting.
  addEventListener("pageshow", e => { if (e.persisted) { button.disabled = false; button.textContent = label; } });
})();
