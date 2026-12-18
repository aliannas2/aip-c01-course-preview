(() => {
  "use strict";

  const settings = window.AIP_TUTOR_SETTINGS;
  if (!settings) return;

  const scope = "aip-c01-tutor/read";
  const studyScope = "aip-c01-tutor/progress";
  const sessionKey = "aip-c01-tutor-session";
  const oauthKey = "aip-c01-tutor-oauth";
  const messageKey = "aip-c01-tutor-message";
  const logoutKey = "aip-c01-tutor-logout";
  const byId = id => document.getElementById(id);
  const cache = new Map();
  let activeQuestion;
  let pending;

  function stored(key) {
    try { return JSON.parse(sessionStorage.getItem(key)); }
    catch { return null; }
  }

  function save(key, value) {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  }

  function token() {
    const session = stored(sessionKey);
    return session?.expires > Date.now() ? session.token : null;
  }

  function studyIdentity() {
    const access = token();
    if (!access) return null;
    try {
      const payload = access.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const claims = JSON.parse(atob(payload));
      if (!claims.scope?.split(" ").includes(studyScope)) return null;
      return {subject: claims.sub, access};
    } catch {
      return null;
    }
  }

  async function tutorFetch(url, options) {
    for (let retry = 0; ; retry++) {
      const response = await fetch(url, options);
      if (retry === 2 || ![429, 502, 503, 504].includes(response.status)) return response;
      await new Promise(resolve => setTimeout(resolve, 350 * (2 ** retry) + Math.random() * 200));
    }
  }

  function studyRequest(identity, method = "GET", body, cursor) {
    const url = new URL("/study", settings.api);
    if (cursor) url.searchParams.set("before", cursor);
    const headers = {Authorization: `Bearer ${identity.access}`};
    if (body) headers["Content-Type"] = "application/json";
    return tutorFetch(url, {method, headers, body, signal: AbortSignal.timeout(7000)});
  }

  function base64url(bytes) {
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function randomToken() {
    return base64url(crypto.getRandomValues(new Uint8Array(32)));
  }

  function safeReturn(target) {
    const url = new URL(target, settings.callback);
    const callback = new URL(settings.callback);
    return url.origin === callback.origin && url.pathname === callback.pathname ? url.href : callback.href;
  }

  async function signIn() {
    const verifier = randomToken();
    const state = randomToken();
    const challenge = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    save(oauthKey, {verifier, state, returnTo: safeReturn(location.href), expires: Date.now() + 10 * 60_000});
    const url = new URL("/oauth2/authorize", settings.login);
    url.search = new URLSearchParams({client_id: settings.clientId, redirect_uri: settings.callback, scope: `${scope} ${studyScope}`,
      response_type: "code", code_challenge_method: "S256", code_challenge: base64url(new Uint8Array(challenge)), state});
    location.assign(url);
  }

  function signOut() {
    save(sessionKey, null);
    save(oauthKey, null);
    save(logoutKey, {returnTo: safeReturn(location.href), expires: Date.now() + 60_000});
    const url = new URL("/logout", settings.login);
    url.search = new URLSearchParams({client_id: settings.clientId, logout_uri: settings.callback});
    location.assign(url);
  }

  async function finalizeSignIn(params) {
    const exchange = stored(oauthKey);
    save(oauthKey, null);
    const returnTo = exchange?.returnTo ? safeReturn(exchange.returnTo) : settings.callback;
    try {
      if (!exchange || exchange.expires < Date.now() || exchange.state !== params.get("state") || !params.has("code")) {
        throw new Error("Invalid or expired sign-in request");
      }
      const response = await fetch(new URL("/oauth2/token", settings.login), {
        method: "POST",
        body: new URLSearchParams({client_id: settings.clientId, grant_type: "authorization_code",
          code: params.get("code"), redirect_uri: settings.callback, code_verifier: exchange.verifier}),
        signal: AbortSignal.timeout(10_000)
      });
      if (!response.ok) throw new Error("Cognito could not finish signing in");
      const data = await response.json();
      if (typeof data.access_token !== "string" || !Number.isFinite(data.expires_in)) throw new Error("Missing token");
      save(sessionKey, {token: data.access_token, expires: Date.now() + data.expires_in * 1000 - 15_000});
    } catch {
      save(messageKey, "Tutor sign-in could not finish. Try again from the course page.");
    }
    location.replace(returnTo);
  }

  function enabled(module) {
    return module ? settings.modules.includes(module) : settings.modules.length > 0;
  }

  function showAccount(module) {
    const container = byId("tutor-account");
    const button = byId("tutor-sign-in");
    const status = byId("tutor-auth-status");
    const signedIn = Boolean(token());
    container.hidden = !enabled(module);
    button.textContent = signedIn ? "Sign out of AI tutor" : "Sign in to AI tutor";
    status.textContent = stored(messageKey) ?? (signedIn ? "AI feedback is ready for your module quiz." : "Sign in before your quiz to get AI feedback.");
    try { save(messageKey, null); } catch { /* The quiz still works without browser storage. */ }
    button.onclick = async () => {
      button.disabled = true;
      try { await (signedIn ? signOut() : signIn()); }
      catch {
        status.textContent = "Tutor sign-in is unavailable. You can still use the module quiz.";
        button.disabled = false;
      }
    };
  }

  function addText(parent, tag, value) {
    const node = document.createElement(tag);
    node.textContent = value;
    parent.append(node);
    return node;
  }

  function label(parent, title, text) {
    const line = addText(parent, "p", "");
    addText(line, "strong", title);
    line.append(` ${text}`);
    return line;
  }

  function officialLink(parent, source) {
    const url = new URL(source.url);
    if (url.origin !== "https://docs.aws.amazon.com" &&
        !(url.origin === "https://aws.amazon.com" && url.pathname.startsWith("/blogs/database/"))) return;
    const link = addText(parent, "a", source.title || url.pathname.split("/").filter(Boolean).at(-1).replaceAll("-", " "));
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }

  async function loadReviews(questions) {
    const access = token();
    if (!access || stored(oauthKey) && new URLSearchParams(location.search).has("code")) return;
    try {
      const res = await tutorFetch(settings.api + "/reviews", {
        headers: {Authorization: "Bearer " + access}, signal: AbortSignal.timeout(4500)
      });
      if (!res.ok) throw new Error("Reviews unavailable");
      const reviews = await res.json();
      for (const question of questions) {
        const review = reviews[question.id];
        if (question.preferred || !review || review.version !== question.tutorVersion) continue;
        question.review = review;
        if (review.status === "alternative") question.preferred = review.recommended;
      }
    } catch {
      const notice = byId("study-start-note") || byId("module-status");
      if (notice) {
        notice.hidden = false;
        notice.textContent = "Live reviews unavailable. Local results use the saved course key. Reload to retry.";
      }
    }
  }

  function renderExplanation(panel, data, question, selection) {
    const review = data.review;
    const preferred = data.preferred || (review?.status === "alternative" ? review.recommended : "");
    const competing = review?.competing.filter(set => set.length === question.answer.length).join("") || "";
    const letters = [...new Set([...selection, ...preferred, ...question.answer, ...competing])];
    const body = document.createDocumentFragment();
    const provisional = review?.status === "uncertain";
    let analysis = body;
    const references = new Set(letters.flatMap(letter => data.options[letter].sources));
    for (const id of data.summarySources ?? []) references.add(id);
    const matchingSources = data.sources.filter(source => review || references.has(source.id));
    const referenceNumbers = new Map(matchingSources.map((source, index) => [source.id, review ? source.id : index + 1]));
    addText(body, "h2", review ? "AI study feedback · Automatic review"
      : preferred ? "AI study feedback · Reviewed answer" : "AI study feedback");
    if (review) {
      const sourceKey = question.answer.join("");
      const scoring = preferred ? `The course also accepts ${preferred}.`
        : review.status === "uncertain" ? "The course keeps the supplied key for scoring." : "Both checks support this set.";
      addText(body, "p", `ExamTopics key · ${sourceKey}. ${scoring}`).className = "study-meta";
      const status = review.status === "uncertain" ? "Evidence is inconclusive"
        : preferred ? "Alternative supported" : "Evidence supports the supplied key";
      const splitDecision = data.checks[0].best !== data.checks[1].best;
      const reason = splitDecision ? "The two assessments disagreed on which answer best meets the requirements."
        : "The AWS sources did not establish a complete answer.";
      const summary = provisional && !review.counterchecked ? reason : data.summary;
      const line = label(body, status, summary);
      const split = data.checks.map(check => check.best === "?" ? "undecided" : check.best).join(" / ");
      addText(body, "p", `Two assessments · ${split} · Checked ${data.referenceDate}`).className = "study-meta";
      let comparison = line;
      if (provisional) {
        analysis = addText(body, "details", "");
        addText(analysis, "summary", "Compare provisional interpretations");
        addText(analysis, "p", "These interpretations may contain errors. Check the linked AWS sources before relying on them.");
        if (!review.counterchecked) comparison = label(analysis, "Evidence check", data.summary);
      }
      if (data.summarySources.length) comparison.append(" [" + data.summarySources.map(id => referenceNumbers.get(id)).join(", ") + "]");
    }
    for (const letter of letters) {
      const option = data.options[letter];
      const correct = question.answer.includes(letter);
      let title;
      if (review) title = `Option ${letter}`;
      else if (letter === preferred) title = `Why ${letter} is recommended`;
      else if (preferred && correct) title = `Why ${letter} also gets credit`;
      else if (correct) title = selection.includes(letter) ? `Why ${letter} fits` : `Why you needed ${letter}`;
      else title = `Why ${letter} falls short`;
      const line = label(analysis, title, option.text);
      if (option.sources.length) {
        line.append(` [${option.sources.map(id => referenceNumbers.get(id)).join(", ")}]`);
      }
    }
    if (data.caveat) label(body, "Check the evidence", data.caveat);
    if (data.discussion) label(analysis, "Community discussion", data.discussion.replace(/^claimsToCheck(?: opinions)?\s*:\s*/i, ""));
    if (matchingSources.length) {
      label(body, "Official AWS references", "");
      const list = document.createElement("ol");
      for (const source of matchingSources) {
        const item = addText(list, "li", "");
        item.value = referenceNumbers.get(source.id);
        officialLink(item, source);
      }
      body.append(list);
    }
    panel.replaceChildren(body);
  }

  async function explanation(questionId, version, access, signal) {
    const key = `${questionId}/${version}`;
    const stored = cache.get(key);
    if (stored) return stored;
    const response = await tutorFetch(`${settings.api}/explanations/${key}`, {
      headers: {Authorization: `Bearer ${access}`}, signal
    });
    if (response.status === 401 || response.status === 403) {
      save(sessionKey, null);
      throw new Error("Sign in again from the course page to see AI feedback.");
    }
    if (!response.ok) throw new Error("AI feedback is unavailable.");
    const data = await response.json();
    cache.set(key, data);
    return data;
  }

  function addReview(thread, question) {
    const review = question.review;
    if (!token() || (!review && !question.preferred)) return;
    const status = question.preferred ? "Alternative accepted" :
      review.status === "uncertain" ? "Inconclusive" : "Key supported";
    const badge = addText(thread.querySelector("summary"), "span", status);
    badge.className = "review-status " + (review?.status ?? "alternative");
    const target = document.createElement("div");
    target.className = "tutor-feedback";
    let loading = false;
    thread.addEventListener("toggle", async () => {
      if (!thread.open || loading) return;
      loading = true;
      thread.querySelector(".discussion-prompt").after(target);
      target.textContent = "Checking the saved tutor review…";
      try {
        await explainAttempt(target, {question: question.id, answer: question.answer,
          version: question.tutorVersion, selected: []});
      } catch {
        target.textContent = "Review unavailable. Reopen this discussion to retry.";
        loading = false;
      }
    });
  }

  async function explainAttempt(panel, attempt) {
    const access = token();
    if (!access) throw new Error("Sign in again to review this answer.");
    const data = await explanation(attempt.question, attempt.version, access, AbortSignal.timeout(5000));
    renderExplanation(panel, data, {answer: attempt.answer}, attempt.selected);
  }

  async function showFeedback(question, selection) {
    const panel = byId("tutor-feedback");
    if (!panel) return;
    const version = question.tutorVersion;
    const requestKey = selection && version ? `${question.id}/${version}/${selection.join("")}` : null;
    if (activeQuestion === requestKey) return;
    activeQuestion = requestKey;
    pending?.abort();
    panel.hidden = !requestKey;
    panel.replaceChildren();
    if (!requestKey) return;

    const access = token();
    addText(panel, "h2", "AI study feedback");
    if (!access) {
      addText(panel, "p", "Sign in to the AI tutor from the course page to see this explanation.");
      return;
    }
    const status = addText(panel, "p", "Loading the explanation…");
    const controller = new AbortController();
    pending = controller;
    try {
      const data = await explanation(question.id, version, access, AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]));
      if (controller.signal.aborted) return;
      renderExplanation(panel, data, question, selection);
    } catch (error) {
      if (!controller.signal.aborted) {
        status.textContent = error.message.startsWith("Sign in again") ? error.message
          : "AI feedback is unavailable for this question. Your regular feedback is above.";
      }
    }
  }

  const params = new URLSearchParams(location.search);
  if ((params.has("code") || params.has("error")) && stored(oauthKey)) {
    finalizeSignIn(params).catch(() => location.replace(settings.callback));
  } else if (location.href === settings.callback) {
    const logout = stored(logoutKey);
    if (logout?.expires > Date.now()) {
      save(logoutKey, null);
      location.replace(safeReturn(logout.returnTo));
    }
  }
  window.AIP_TUTOR = {addReview, loadReviews, enabled, showAccount, showFeedback, studyIdentity, studyRequest, explainAttempt, signIn};
})();
