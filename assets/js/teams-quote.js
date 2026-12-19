/* Checkout links for several licences, at the volume prices of the teams page's table (15% off from 3, 25% off from 10).
   - teams.html, How to buy: a plan and a number of licences (3-24), and an optional organisation name.
   - for-tax-firms.html, Price: the number of people for Premium. 1-2 go straight to the Premium checkout that the pricing
     page uses; 3-24 get a link from the checkout service below, as on the teams page; 25 or more email us.
   Both ask our checkout service for a checkout link at the volume price and open it. They send only the plan, the
   number of licences and, if typed, the organisation name (privacy.html#team-checkout). The service checks everything
   again and refuses 1-2 and 25 or more licences, as these pages do. */
(function () {
  "use strict";
  const API = "https://api.clavisenc.com/quote";
  const LIST = { pro: 2400, premium: 3400 };      // cents: the 1-2 row of the Volume prices table
  const MIN = 3, MAX = 24, MAX_ORG = 100;
  const $ = id => document.getElementById(id);

  const planName = p => (p === "premium" ? "Premium" : "Pro");
  const money = cents => "$" + (cents / 100).toFixed(2);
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
  const count = (path, title) => {
    const gc = window.goatcounter;
    if (gc && typeof gc.count === "function") gc.count({ path, title, event: true });
  };
  /** Asks the checkout service for a link: { url } for a Dodo checkout, or { error } in plain words. */
  async function checkoutLink(body) {
    try {
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok && isCheckout(d.url)) return { url: d.url };
      return { error: typeof d.error === "string" && d.error ? d.error : "Something went wrong. Please try again, or email hello@clavisenc.com." };
    } catch (e) {
      return { error: "We couldn't reach our checkout service. Check your connection and try again, or email hello@clavisenc.com." };
    }
  }

  teamsForm();
  officeBuy();

  /* ── teams.html: the checkout-link form ─────────────────────────────── */
  function teamsForm() {
    const form = $("quote-form");
    if (!form) return;
    const qty = $("quote-licences"), org = $("quote-org"), price = $("quote-price"), msg = $("quote-msg");
    const button = form.querySelector("button[type=submit]");
    const label = button.textContent;

    const chosen = () => (form.querySelector("input[name=plan]:checked") || {}).value;
    /** The typed number of licences, or null when it isn't a whole number. */
    const typed = () => { const s = qty.value.trim(); return /^\d{1,6}$/.test(s) ? Number(s) : null; };
    /** Why there's no price for `n`, in plain words (with a link where there is somewhere to go). */
    const why = n => {
      if (n !== null && n >= 1 && n < MIN) return ["Volume prices start at 3 licences. For 1 or 2, buy on the ", link("pricing page", "pricing.html?ref=teams-quote"), "."];
      if (n !== null && n > MAX) return ["For 25 or more licences, email ", link("hello@clavisenc.com", "mailto:hello@clavisenc.com?subject=Clavis%20for%20our%20team"), " for a quote."];
      return ["Enter the number of licences: a whole number from 3 to 24."];
    };
    const say = (...parts) => { msg.replaceChildren(...parts); msg.hidden = !parts.length || (parts.length === 1 && !parts[0]); };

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
      const got = await checkoutLink(name ? { plan, licences: n, org: name } : { plan, licences: n });
      if (got.url) {
        button.textContent = "Opening checkout…";
        count("teams-checkout-link", "Teams: checkout link made");
        if (window.clavisTrack) window.clavisTrack("checkout_start", { source: "teams", plan, licences: n });   // never the organisation name
        location.href = got.url;
        return;
      }
      say(got.error);
      button.disabled = false;
      button.textContent = label;
    });

    // Back from the checkout: the browser may show this page as it was left, with the button still waiting.
    addEventListener("pageshow", e => { if (e.persisted) { button.disabled = false; button.textContent = label; } });
  }

  /* ── for-tax-firms.html: Premium for a number of people ─────────────── */
  function officeBuy() {
    const box = $("office-buy");
    if (!box) return;
    const n = $("ob-n"), amount = $("ob-amount"), each = $("ob-each"), buy = $("ob-buy"), msg = $("ob-msg");
    const rows = ["ob-r1", "ob-r3", "ob-r10", "ob-r25"].map($);
    const CHECKOUT = "https://checkout.dodopayments.com/buy/pdt_0NqfThLllRtq1wiHbBWZt";   // Premium, as on pricing.html
    const TOP = 99;
    // whole dollars without cents ($34, $255), otherwise two decimals ($28.90), with thousands commas
    const short = c => "$" + (c % 100 ? (c / 100).toFixed(2) : String(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    /** The number of people asked for: a whole number from 1 to 99 (anything else counts as 1). */
    const people = () => { const s = n.value.trim(); const q = /^\d{1,4}$/.test(s) ? Number(s) : 1; return Math.min(TOP, Math.max(1, q)); };
    const say = text => { msg.textContent = text || ""; msg.hidden = !text; };
    const small = text => { const s = document.createElement("small"); s.textContent = text; return s; };
    let busy = false;

    function show() {
      if (busy) return;
      const q = people();
      rows.forEach(r => r && r.classList.remove("on"));
      const row = rows[q >= 25 ? 3 : q >= 10 ? 2 : q >= MIN ? 1 : 0];
      if (row) row.classList.add("on");
      if (q > MAX) {
        amount.replaceChildren("Quote");
        each.textContent = `${q} people: write to us and we'll reply with a checkout link at a volume price.`;
        buy.textContent = "Email us for a quote";
        buy.dataset.goatcounterClick = "taxfirms-quote";
        buy.dataset.goatcounterTitle = "Tax firms: ask for a quote";
        buy.href = "mailto:hello@clavisenc.com?subject=Clavis%20for%20our%20firm&body=Number%20of%20people%3A%20" + q;
        return;
      }
      const p = q >= MIN ? priceFor("premium", q) : { percent: 0, each: LIST.premium, total: LIST.premium * q };
      amount.replaceChildren(short(p.total), small("once"));
      if (q === 1) each.textContent = "1 licence, for one person on up to two PCs.";
      else {
        each.replaceChildren(`${q} licences at ${short(p.each)} each`);
        if (p.percent) { const b = document.createElement("b"); b.textContent = `${p.percent}% off`; each.append(" (", b, ")"); }
        each.append(", each for one person on up to two PCs.");
      }
      buy.textContent = "Buy Premium · " + short(p.total);
      buy.dataset.goatcounterClick = "buy-premium-taxfirms";
      buy.dataset.goatcounterTitle = "Tax firms: Buy Premium";
      // 3-24: the checkout service makes the link on click (below); the teams page's form is the way without that
      buy.href = q < MIN ? `${CHECKOUT}?quantity=${q}&redirect_url=https://clavisenc.com/thanks.html` : "teams.html?ref=for-tax-firms#buy";
    }

    const step = d => { if (busy) return; n.value = String(Math.min(TOP, Math.max(1, people() + d))); say(); show(); };
    $("ob-minus").addEventListener("click", () => step(-1));
    $("ob-plus").addEventListener("click", () => step(1));
    n.addEventListener("input", () => { say(); show(); });
    n.addEventListener("change", () => { n.value = String(people()); show(); });
    show();

    buy.addEventListener("click", async e => {
      if (busy) { e.preventDefault(); return; }
      const q = people();
      if (q > MAX) return;                                   // the email link
      if (q < MIN) {                                         // the ordinary Premium checkout, for 1 or 2
        if (window.clavisTrack) window.clavisTrack("checkout_start", { source: "for-tax-firms", plan: "premium", licences: q });
        return;
      }
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;   // a new tab: the teams page's form
      e.preventDefault();
      say();
      busy = true;
      const label = buy.textContent;
      buy.setAttribute("aria-disabled", "true");
      buy.textContent = "Making your checkout link…";
      const got = await checkoutLink({ plan: "premium", licences: q });
      if (got.url) {
        buy.textContent = "Opening checkout…";
        count("taxfirms-checkout-link", "Tax firms: checkout link made");
        if (window.clavisTrack) window.clavisTrack("checkout_start", { source: "for-tax-firms", plan: "premium", licences: q });
        location.href = got.url;
        return;
      }
      busy = false;
      buy.textContent = label;
      buy.removeAttribute("aria-disabled");
      say(got.error);
    });

    // Back from the checkout: the browser may show this page as it was left, with the button still waiting.
    addEventListener("pageshow", e => { if (e.persisted) { busy = false; buy.removeAttribute("aria-disabled"); say(); show(); } });
  }
})();
