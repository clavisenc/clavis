/* Free 7-day trial keys (trial.html). Sends the visitor's PC code and the plan to our trial service, which
   answers with a key for that PC, or says the PC has already had its trial. After the key is shown the visitor can
   ask for it by email (one email, with only the key); if they also tick the tips box, that address is signed up for
   the 3 trial emails (privacy.html#trial-emails). Phones get a box that emails them the download link instead. */
(function () {
  "use strict";
  const form = document.getElementById("trial-form");
  if (!form) return;
  const API = "https://api.clavisenc.com/trial";
  const $ = id => document.getElementById(id);
  const code = $("trial-code"), msg = $("trial-msg"), codeMsg = $("trial-code-msg"), done = $("trial-done"), used = $("trial-used");
  const button = form.querySelector("button[type=submit]");
  const label = button.textContent;

  // ── What people type into the PC-code box ────────────────────────────────────────────────────────────────
  // "This PC's code" is 8 characters of the Crockford alphabet (0-9 and A-Z without I, L, O, U), shown as K7Q2-M9XD.
  // Lower case, spaces, a missing or extra dash and the look-alikes O (0), I and L (1) are accepted. Anything else gets
  // a message that says what is wrong. The trial service applies the same rules (api.clavisenc.com/trial, relay.js).
  const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const SEPARATORS = /[\s\-_‐-―− ]/g;
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const MESSAGES = {
    empty: "Paste your PC's code first: in Clavis, go to Settings → License and press Copy next to This PC's code.",
    licence: "That looks like a licence key, not This PC's code. This PC's code is 8 characters, like K7Q2-M9XD: in Clavis, go to Settings → License and press Copy next to This PC's code.",
    example: "K7Q2-M9XD is only an example. Your own code is in Clavis, under Settings → License. If it really is your PC's code, email hello@clavisenc.com and we'll send you a key.",
    short: n => "That's " + n + " character" + (n === 1 ? "" : "s") + ", and a PC code has 8. Copy it from Clavis → Settings → License, for example K7Q2-M9XD.",
    long: n => "That's " + n + " characters, and a PC code has 8. Copy it from Clavis → Settings → License, for example K7Q2-M9XD.",
    badchar: c => "“" + c + "” can't be in a PC code. Codes use the digits 0 to 9 and the letters A to Z, except I, L, O and U. Copy it from Clavis → Settings → License.",
    network: "We couldn't reach the trial service. Check your connection and try again, or email hello@clavisenc.com.",
    server: "Something went wrong. Please try again, or email hello@clavisenc.com.",
  };
  /** -> {code: "K7Q2-M9XD"} or {kind, message}; kind: empty | licence | badchar | short | long | example */
  const checkCode = raw => {
    const typed = String(raw == null ? "" : raw).trim();
    if (!typed) return { kind: "empty", message: MESSAGES.empty };
    const bare = typed.replace(SEPARATORS, "");
    if (typed.includes(".") || UUID.test(typed) || bare.length >= 16) return { kind: "licence", message: MESSAGES.licence };
    let s = "";
    for (const ch of bare.toUpperCase()) {
      let c = ch;
      if (c === "O") c = "0";
      else if (c === "I" || c === "L") c = "1";
      if (!ALPHABET.includes(c)) return { kind: "badchar", message: MESSAGES.badchar(ch) };
      s += c;
    }
    if (s.length < 8) return { kind: "short", message: MESSAGES.short(s.length) };
    if (s.length > 8) return { kind: "long", message: MESSAGES.long(s.length) };
    const canonical = s.slice(0, 4) + "-" + s.slice(4);
    // the example on this page isn't anyone's PC: a key made for it would never activate
    return canonical === "K7Q2-M9XD" ? { kind: "example", message: MESSAGES.example, code: canonical, example: true } : { code: canonical };
  };

  // The app can open this page with the code filled in: trial.html?code=K7Q2-M9XD, or (3.18.2+) #code=K7Q2-M9XD,
  // which no server ever sees. site.js takes it off the address bar before analytics loads and hands it over here;
  // the address is read only if site.js didn't run.
  const params = new URLSearchParams(location.search);
  const hashCode = /^#code=([0-9A-Za-z-]{8,12})$/.exec(location.hash);
  const given = typeof window.clavisTrialCode === "string" ? window.clavisTrialCode : params.get("code") || (hashCode ? hashCode[1] : null);
  if (given && /^[0-9A-Za-z-]{8,12}$/.test(given)) code.value = (checkCode(given).code || given).toUpperCase();

  // The pricing cards say which plan: trial.html?plan=pro or ?plan=premium (Premium stays the default)
  const wanted = (params.get("plan") || "").toLowerCase();
  if (wanted === "pro" || wanted === "premium") {
    const radio = form.querySelector('input[name=plan][value="' + wanted + '"]');
    if (radio) radio.checked = true;
  }

  const planName = p => (p === "premium" ? "Premium" : "Pro");
  const day = iso => new Date(iso + "T12:00:00").toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  const say = text => { msg.textContent = text; msg.hidden = !text; };
  const sayCode = text => { codeMsg.textContent = text; codeMsg.hidden = !text; };
  const count = (path, title) => {
    const gc = window.goatcounter;
    if (gc && typeof gc.count === "function") gc.count({ path, title, event: true });
  };
  /** A problem with the code or the service, shown next to the box and counted by kind (never the code itself). */
  const codeError = (kind, text) => {
    sayCode(text);
    count("trial-error-" + kind, "Trial error: " + kind);
    code.setAttribute("aria-invalid", "true");
    code.focus({ preventScroll: true });
    codeMsg.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  const fill = (box, plan, expires, again) => {
    box.querySelectorAll("[data-again]").forEach(el => (el.hidden = !again));
    box.querySelectorAll("[data-plan]").forEach(el => (el.textContent = planName(plan)));
    box.querySelectorAll("[data-expires]").forEach(el => (el.textContent = day(expires)));
    box.hidden = false;
    box.focus({ preventScroll: true });
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  // Typing: the message goes away, and a complete code (any spelling) turns into K7Q2-M9XD in the box.
  const tidy = () => { const c = checkCode(code.value); if (c.code && code.value !== c.code) code.value = c.code; };
  code.addEventListener("input", () => { sayCode(""); say(""); code.removeAttribute("aria-invalid"); tidy(); });
  code.addEventListener("blur", tidy);

  // ── Paste: reads the code the visitor copied in Clavis (Settings → License → Copy). Shown only where the browser can
  // read the clipboard; the browser may ask once. Taken: a code with its dash anywhere in the text (Clavis copies it
  // that way), or the text is exactly 8 characters of the code alphabet (no I, L, O, U) with a digit among them, so a
  // word like "Password" is never taken for a code. Nothing is sent until the button below.
  const paste = $("trial-paste"), paste2 = $("trial-paste-2");
  const doPaste = async () => {
    sayCode("");
    let text;
    try { text = String(await navigator.clipboard.readText()).trim(); }
    catch (e) {
      sayCode("Your browser didn't allow pasting. Click in the box and press Ctrl+V (on a Mac, Cmd+V).");
      code.focus();
      return;
    }
    const bare = /^(?=[^0-9]*[0-9])([0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{4})([0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{4})$/;
    const m = bare.exec(text) || /(?:^|[^0-9A-Za-z])([0-9A-Za-z]{4})-([0-9A-Za-z]{4})(?![0-9A-Za-z])/.exec(text);
    if (!m) {
      sayCode("There's no PC code on your clipboard. In Clavis, go to Settings → License and press Copy next to This PC's code, then press Paste again.");
      return;
    }
    code.value = (m[1] + "-" + m[2]).toUpperCase();
    tidy();
    code.focus();
  };
  if ((paste || paste2) && navigator.clipboard && typeof navigator.clipboard.readText === "function") {
    if (paste) { paste.hidden = false; paste.addEventListener("click", doPaste); }
    if (paste2) { paste2.hidden = false; paste2.addEventListener("click", doPaste); }
  }

  // ── Fill in from Clavis. The page makes a random id r and opens clavis://trial?plan=<plan>&r=<r>. Clavis 3.18.5 and
  // later posts This PC's code to our trial service under r and opens no browser; this page asks for it every 1.5 s
  // (for up to 90 s) and fills the box, in this same tab. Older Clavis (3.18.4 and before) ignores a link with r, so after
  // about 12 s the page offers the older way: clavis://trial?plan=<plan>, which opens a new tab with the code filled in.
  // Shown only on Windows and Linux computers, where Clavis runs; never on phones, tablets or Macs. Whether Clavis
  // answered can't be known (a browser without the handler says nothing), so the notes say what to expect.
  const fromApp = $("trial-from-app"), appNote = $("trial-app-note"), hint = $("trial-app-hint"), oldWay = $("trial-old-way");
  const WAITING = appNote ? appNote.textContent : "";
  const OLD_NOTE = "Clavis will open this page again in a new tab with your PC's code filled in. It needs Clavis 3.18.3 or later: update Clavis, or copy the code from Settings → License.";
  const RELAY = API + "/relay/", POLL_MS = 1500, POLL_FOR_MS = 90000, HINT_AFTER_MS = 12000;
  const onClavisComputer = () => {
    const uad = navigator.userAgentData, ua = navigator.userAgent || "";
    if (/Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle|CrOS|Macintosh|Mac OS X|Windows Phone/i.test(ua)) return false;
    if (uad && uad.platform) return !uad.mobile && (uad.platform === "Windows" || uad.platform === "Linux");
    return /Windows NT|X11|Linux/.test(ua);
  };
  // Same-tab navigation to clavis:// leaves the page as it is in Chromium browsers, with or without Clavis. Firefox
  // shows an error page instead when nothing handles the link, so there it goes through a hidden frame.
  const openClavis = link => {
    if (/\bFirefox\//.test(navigator.userAgent || "")) {
      const frame = document.createElement("iframe");
      frame.hidden = true;
      frame.setAttribute("aria-hidden", "true");
      frame.src = link;
      document.body.appendChild(frame);
      setTimeout(() => frame.remove(), 5000);
      return;
    }
    const a = document.createElement("a");
    a.href = link;
    a.hidden = true;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };
  const newRelayId = () => {                      // 16 random bytes as 22 base64url characters
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return btoa(String.fromCharCode.apply(null, bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const chosenPlan = () => (form.querySelector("input[name=plan]:checked") || {}).value;
  let relay = null;                               // the wait in progress: {poll, hint, ctl}
  const stopRelay = () => {
    if (!relay) return;
    clearTimeout(relay.poll);
    clearTimeout(relay.hint);
    if (relay.ctl) relay.ctl.abort();
    relay = null;
  };
  addEventListener("pagehide", stopRelay);
  const gotFromClavis = value => {
    stopRelay();
    code.value = value;
    code.removeAttribute("aria-invalid");
    sayCode("");
    if (hint) hint.hidden = true;
    appNote.textContent = "Got it: your PC's code is in the box. Choose a plan and press the button.";
    appNote.hidden = false;
    count("trial-fill-relay-ok", "Trial: filled in from Clavis");
    const radio = form.querySelector("input[name=plan]:checked") || form.querySelector("input[name=plan]");
    if (radio) { radio.focus({ preventScroll: true }); radio.scrollIntoView({ behavior: "smooth", block: "nearest" }); }
  };
  const startRelay = r => {
    stopRelay();
    const mine = { poll: null, hint: null, ctl: null };
    relay = mine;
    const until = Date.now() + POLL_FOR_MS;
    const tick = async () => {
      if (relay !== mine) return;
      if (Date.now() >= until) { stopRelay(); return; }       // the older-way note stays
      const ctl = typeof AbortController === "function" ? new AbortController() : null;
      mine.ctl = ctl;
      const giveUp = setTimeout(() => ctl && ctl.abort(), 5000);
      try {
        const res = await fetch(RELAY + r, { cache: "no-store", credentials: "omit", signal: ctl ? ctl.signal : undefined });
        if (relay !== mine) return;
        if (res.ok) {
          const d = await res.json().catch(() => ({}));
          const c = checkCode(d && d.code);
          if (c.code) { gotFromClavis(c.code); return; }
        }
      } catch (e) { /* not there yet, or no connection for a moment: ask again */ }
      finally { clearTimeout(giveUp); }
      if (relay === mine) mine.poll = setTimeout(tick, POLL_MS);
    };
    mine.poll = setTimeout(tick, POLL_MS);
    mine.hint = setTimeout(() => { if (relay === mine && hint) hint.hidden = false; }, HINT_AFTER_MS);
  };
  if (fromApp && appNote && onClavisComputer()) {
    fromApp.hidden = false;
    fromApp.addEventListener("click", () => {
      sayCode("");
      const plan = chosenPlan();
      const withPlan = plan === "pro" || plan === "premium" ? "plan=" + plan : "";
      count("trial-fill-from-app", "Trial: fill in from Clavis");
      if (hint) hint.hidden = true;
      appNote.hidden = false;
      if (window.crypto && typeof crypto.getRandomValues === "function") {
        const r = newRelayId();
        appNote.textContent = WAITING;
        startRelay(r);
        openClavis("clavis://trial?" + (withPlan ? withPlan + "&" : "") + "r=" + r);
      } else {                                    // no random numbers (a very old browser): the older way only
        appNote.textContent = OLD_NOTE;
        openClavis("clavis://trial" + (withPlan ? "?" + withPlan : ""));
      }
    });
    if (oldWay) oldWay.addEventListener("click", () => {
      const plan = chosenPlan();
      stopRelay();
      count("trial-fill-older-way", "Trial: fill in the older way");
      appNote.textContent = OLD_NOTE;
      appNote.hidden = false;
      if (hint) hint.hidden = true;
      openClavis("clavis://trial" + (plan === "pro" || plan === "premium" ? "?plan=" + plan : ""));
    });
  }

  // ── Phones: Clavis runs on Windows and Linux PCs, so a phone visitor can leave an email and get the download link
  // for their PC. The same Brevo form as the download page's phone offer (#signup, double opt-in, then the download link): same fields,
  // same consent wording, events named trial-phone-email-*. Shown only for a coarse pointer on a narrow screen.
  const phone = $("trial-phone-form");
  const isPhone = () => {
    try { return matchMedia("(pointer: coarse)").matches && matchMedia("(max-width: 700px)").matches; } catch (e) { return false; }
  };
  if (phone && phone.dataset.action && isPhone()) {
    phone.hidden = false;
    const pmsg = $("trial-phone-msg"), pbtn = phone.querySelector("button[type=submit]"), pemail = phone.querySelector("input[name=EMAIL]");
    const sayPhone = (text, kind) => { pmsg.textContent = text; pmsg.dataset.kind = kind || ""; pmsg.hidden = !text; };
    pemail.addEventListener("input", () => { if (pmsg.dataset.kind === "error") sayPhone(""); });
    phone.addEventListener("submit", async ev => {
      ev.preventDefault();
      if (!pemail.value.trim() || !pemail.checkValidity()) { sayPhone("Please enter a valid email address.", "error"); pemail.focus(); return; }
      pbtn.disabled = true;
      sayPhone("Sending…");
      let ok = false;
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
        const res = await fetch(phone.dataset.action + (phone.dataset.action.includes("?") ? "&" : "?") + "isAjax=1",
                                { method: "POST", body: new FormData(phone), signal: ctl.signal });
        clearTimeout(t);
        const data = await res.json().catch(() => ({}));
        ok = res.ok && !!data.success;
      } catch (e) { ok = false; }
      count(ok ? "trial-phone-email-given" : "trial-phone-email-failed", ok ? "Trial (phone): email given" : "Trial (phone): email failed");
      if (ok && phone.querySelector("input[name=OPT_IN]").checked) count("trial-phone-email-updates-yes", "Trial (phone): updates yes");
      if (ok) {
        sayPhone("Almost done: check your inbox and click the link to confirm. Not there in a minute? Look in Junk or Spam (Outlook and Hotmail often put new senders there) and mark it Not junk.");
        pemail.disabled = true;
      } else {
        sayPhone("That didn't go through. Please try again, or email hello@clavisenc.com.", "error");
        pbtn.disabled = false;
      }
    });
  }

  // ── "Email me this key", under the key: one email with only the key. The same address field serves the optional tips
  // box under it (same wording as before, unticked; the sign-up is the usual double opt-in). The answer to the key
  // request holds a one-time token; without it (an older service) the box stays hidden.
  const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;            // the trial service checks the same
  const TIPS = {
    confirm: "Almost done: if this address isn't signed up yet, we've emailed it a link to confirm the tips. Nothing there in a few minutes? Check Junk.",
    failed: "We couldn't sign you up for the tips just now. Your key is fine.",
    off: "The tips emails aren't available right now. Your key is fine.",
  };
  const mailForm = $("trial-mail-form"), mailEmail = $("trial-mail-email"), mailSend = $("trial-mail-send"), mailMsg = $("trial-mail-msg");
  const tick = $("trial-tips"), tipsNote = done.querySelector("[data-tips-note]");
  let token = null;
  const sayMail = (text, kind) => { mailMsg.textContent = text; mailMsg.dataset.kind = kind || ""; mailMsg.hidden = !text; };
  if (mailForm) {
    mailEmail.addEventListener("input", () => { if (mailMsg.dataset.kind === "error") sayMail(""); });
    mailForm.addEventListener("submit", async ev => {
      ev.preventDefault();
      const address = mailEmail.value.trim();
      if (!address || address.length > 254 || !EMAIL.test(address)) { sayMail("Enter your email address.", "error"); mailEmail.focus(); return; }
      const tips = !!(tick && tick.checked);
      mailSend.disabled = true;
      sayMail("Sending…");
      try {
        if (tips) count("trial-tips-asked", "Trial tips asked");   // a count only, never the address
        const r = await fetch(API + "/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, email: address, tips }) });
        const d = await r.json().catch(() => ({}));
        if (r.ok && d.sent) {
          count("trial-key-emailed", "Trial key emailed");
          sayMail("Sent. Check your inbox for an email with your key (Outlook or Hotmail: Junk).", "ok");
          token = null;
          mailEmail.disabled = true;
          if (tick) tick.disabled = true;
          if (tipsNote && tips) {                 // the service only ever answers confirm, failed or off
            tipsNote.textContent = ["confirm", "failed", "off"].includes(d.tips) ? TIPS[d.tips] : TIPS.off;
            tipsNote.hidden = false;
          }
          return;
        }
        count("trial-key-email-failed", "Trial key email failed");
        sayMail(d.error || "We couldn't send the email just now. Please try again. Your key is above: copy it.", "error");
        if (r.status === 410) { token = null; mailEmail.disabled = true; return; }
      } catch (e) {
        count("trial-key-email-failed", "Trial key email failed");
        sayMail("We couldn't reach the service. Check your connection and try again. Your key is above: copy it.", "error");
      }
      mailSend.disabled = false;
    });
  }
  const showMail = t => {
    token = typeof t === "string" && /^[A-Za-z0-9_-]{32}$/.test(t) ? t : null;
    if (!mailForm) return;
    mailForm.hidden = !token;
    mailEmail.disabled = false; mailEmail.value = ""; mailSend.disabled = false;
    if (tick) { tick.disabled = false; tick.checked = false; }
    sayMail("");
  };

  // Brevo sends people back here after they click the confirm link
  const confirmed = $("trial-confirmed");
  if (confirmed && location.hash === "#tips-confirmed") {
    confirmed.hidden = false;
    confirmed.scrollIntoView({ block: "center" });
  }

  // The Buy button for the plan they tried (the same Dodo links as the pricing page)
  const showBuy = plan => {
    const pro = $("trial-buy-pro"), premium = $("trial-buy-premium");
    if (pro) pro.hidden = plan === "premium";
    if (premium) premium.hidden = plan === "pro";
  };

  form.addEventListener("submit", async ev => {
    ev.preventDefault();
    say("");
    sayCode("");
    code.removeAttribute("aria-invalid");
    const plan = chosenPlan();
    const checked = checkCode(code.value);
    if (!checked.code || checked.example) {
      codeError(checked.kind, checked.message);
      return;
    }
    code.value = checked.code;
    if (!plan) { say("Choose Pro or Premium."); return; }
    stopRelay();
    button.disabled = true;
    button.textContent = "Making your key…";
    try {
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: checked.code, plan }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.key) {
        $("trial-key").value = d.key;
        form.hidden = true;
        if (phone) phone.hidden = true;
        if (appNote) appNote.hidden = true;
        if (tipsNote) tipsNote.hidden = true;
        showMail(d.token);
        showBuy(d.plan);
        fill(done, d.plan, d.expires, !!d.again);
        count(d.again ? "trial-shown-again" : "trial-started", d.again ? "Trial key shown again" : "Trial started");
        if (!d.again && window.clavisFirmEvent) window.clavisFirmEvent("trial", d.plan);   // email-link visits only (site.js)
        if (!d.again && window.clavisTrack) window.clavisTrack("trial_start", { plan: d.plan });   // Google Analytics, Clarity (site.js)
      } else if (r.status === 409 && d.used) {
        form.hidden = true;
        if (phone) phone.hidden = true;
        fill(used, d.used.plan, d.used.expires);
        count("trial-already-used", "Trial already used");
      } else if (typeof d.kind === "string" && /^[a-z]{3,12}$/.test(d.kind)) {
        codeError(d.kind, d.error || MESSAGES.server);          // the service says what's wrong with the code
      } else {
        codeError(r.status === 429 ? "busy" : "server", d.error || MESSAGES.server);
      }
    } catch (e) {
      codeError("network", MESSAGES.network);
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  });

  $("trial-copy").addEventListener("click", () => {
    const area = $("trial-key"), btn = $("trial-copy");
    const ok = () => { btn.textContent = "Copied"; setTimeout(() => (btn.textContent = "Copy key"), 2000); };
    const pick = () => { area.focus(); area.select(); };
    if (navigator.clipboard) navigator.clipboard.writeText(area.value).then(ok, () => { pick(); });
    else pick();
  });
})();
