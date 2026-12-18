(() => {
  "use strict";

  const tutor = window.AIP_TUTOR;
  if (!tutor) return;

  const byId = id => document.getElementById(id);
  const prefix = "aip-c01-study-pending:";
  const pending = new Map();
  let syncing;
  let retryTimer;
  let displayedVideo;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function setSyncStatus(text) {
    const status = byId("study-sync-status");
    if (status) status.textContent = text;
  }

  function queued(subject) {
    const start = `${prefix}${subject}:`;
    try {
      for (const key of Object.keys(localStorage).filter(key => key.startsWith(start))) {
        pending.set(key, localStorage.getItem(key));
      }
    } catch { /* An unavailable browser store still allows a live save. */ }
    return [...pending].filter(([key]) => key.startsWith(start));
  }

  function flush() {
    const identity = tutor.studyIdentity();
    if (!identity) return Promise.resolve();
    if (syncing) return syncing;
    clearTimeout(retryTimer);
    syncing = (async () => {
      while (tutor.studyIdentity()?.subject === identity.subject) {
        const items = queued(identity.subject);
        if (!items.length) return;
        const [key, body] = items[0];
        try {
          const response = await tutor.studyRequest(identity, "POST", body);
          if (response.status === 401 || response.status === 403) {
            setSyncStatus("Sign in again from the course page to sync your answer history.");
            return;
          }
          if (!response.ok && response.status !== 400 && response.status !== 409) throw new Error("Could not save answer");
          pending.delete(key);
          try { localStorage.removeItem(key); } catch { /* In-memory queue already cleared. */ }
          setSyncStatus(response.ok ? "" : "This answer could not sync to study progress. Your quiz feedback is still available.");
        } catch {
          setSyncStatus("Your answer is queued and will sync when the connection returns.");
          retryTimer = setTimeout(flush, 12_000);
          return;
        }
      }
    })().finally(() => { syncing = null; });
    return syncing;
  }

  function record(question, selected) {
    const identity = tutor.studyIdentity();
    if (!identity) {
      setSyncStatus("Sign in from the course page to save future answers to your study history.");
      return;
    }
    if (!question.tutorVersion) return;
    const eventId = crypto.randomUUID();
    const key = `${prefix}${identity.subject}:${eventId}`;
    const body = JSON.stringify({question: question.id, version: question.tutorVersion, selected,
      submittedAt: Date.now(), eventId});
    pending.set(key, body);
    try { localStorage.setItem(key, body); } catch { /* Send the queued answer immediately when possible. */ }
    flush();
  }

  function videoLink(video) {
    const minutes = Math.floor(video.seconds / 60);
    const duration = `${minutes}:${String(video.seconds % 60).padStart(2, "0")}`;
    const link = element("a", `${video.title} · ${duration}`);
    link.href = `https://www.youtube.com/watch?v=${video.id}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  function showReviewVideo(question, selection, correct) {
    const panel = byId("study-video");
    if (!panel) return;
    const topic = selection && !correct ? question.studyTopic : null;
    const key = topic ? question.id : null;
    if (displayedVideo === key) return;
    displayedVideo = key;
    panel.hidden = !topic;
    panel.replaceChildren();
    if (!topic) return;
    panel.append(element("h2", topic.video ? "Short review video" : "Review this topic"), element("p", topic.name));
    if (!topic.video) {
      panel.append(element("p", "Use the official AWS references in the answer feedback to review this concept."));
      return;
    }
    const actions = element("div", "", "study-video-actions");
    const play = element("button", "Play video", "button button-secondary");
    play.type = "button";
    actions.append(play, videoLink(topic.video));
    panel.append(actions);
    play.addEventListener("click", () => {
      const frame = element("iframe", "", "study-video-player");
      frame.title = topic.video.title;
      frame.src = `https://www.youtube-nocookie.com/embed/${topic.video.id}?autoplay=1&rel=0`;
      frame.allow = "accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen";
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      play.remove();
      panel.append(frame);
      frame.focus();
    }, {once: true});
  }

  function initQuiz() {
    const notice = byId("study-start-note");
    if (notice) {
      notice.hidden = false;
      notice.textContent = tutor.studyIdentity() ? "This quiz saves submitted answers to your study history."
        : "Sign in from the course page to save this quiz to your study history.";
    }
    const progress = byId("results-study-link");
    const back = byId("course-return");
    if (progress && back?.href) {
      const url = new URL(back.href);
      url.searchParams.set("study", "1");
      progress.href = url;
      progress.hidden = false;
    }
    flush();
  }

  function initProgress(course) {
    const open = byId("open-study");
    const panel = byId("study-progress");
    const status = byId("study-status");
    const signIn = byId("study-sign-in");
    const report = byId("study-report");
    const history = byId("study-attempts");
    const older = byId("study-older");
    const topics = course.modules.flatMap(module => (module.studyTopics ?? []).map(topic => ({...topic, module})));
    const byQuestion = new Map(topics.flatMap(topic => topic.questions.map(id => [id, topic])));
    let cursor;
    let loading;

    function practiceLink(topic, text) {
      const link = element("a", text);
      const url = new URL("./exam.html", location.href);
      url.searchParams.set("module", topic.module.id);
      url.searchParams.set("focus", topic.id);
      url.hash = location.hash;
      link.href = url;
      return link;
    }

    function renderOverview(totals) {
      const byId = new Map(totals.map(total => [total.id, total]));
      const rights = totals.reduce((sum, total) => sum + total.right, 0);
      const wrongs = totals.reduce((sum, total) => sum + total.wrong, 0);
      const overview = document.getElementById("study-overview");
      overview.textContent = rights + wrongs ? `${rights} correct · ${wrongs} incorrect · ${totals.length} of ${course.questions.length} questions attempted`
        : "Start a module quiz to see your progress here.";
      const ranked = topics.map(topic => {
        const scores = topic.questions.map(id => byId.get(id)).filter(Boolean);
        const misses = scores.reduce((sum, score) => sum + score.wrong, 0);
        const count = scores.reduce((sum, score) => sum + score.right + score.wrong, 0);
        return {topic, misses, count};
      }).filter(entry => entry.misses).sort((a, b) => b.misses - a.misses || b.misses / b.count - a.misses / a.count);
      const list = document.getElementById("study-weak-areas");
      list.replaceChildren(...ranked.map(({topic, misses, count}) => {
        const row = element("li");
        const details = element("div");
        details.append(element("strong", topic.name), element("span", `${misses} missed of ${count} ${count === 1 ? "attempt" : "attempts"} · ${topic.module.name}`, "study-meta"));
        const notes = element("a", "Revision notes");
        const url = new URL("./", location.href);
        url.searchParams.set("module", topic.module.id);
        url.searchParams.set("view", "revision");
        url.searchParams.set("topic", topic.id);
        url.hash = location.hash;
        notes.href = url;
        row.append(details, notes, practiceLink(topic, "Practice this topic"));
        return row;
      }));
      if (!ranked.length) list.append(element("li", rights ? "No missed topics in your recorded attempts." : "Missed topics will appear here."));
    }

    function renderAttempts(attempts, append) {
      if (!append) history.replaceChildren();
      for (const attempt of attempts) {
        const row = element("li");
        const details = element("div");
        const topic = byQuestion.get(attempt.question);
        const heading = element("strong", `Question #${attempt.question} · ${attempt.correct ? "Correct" : "Incorrect"}`);
        const selected = `You picked ${attempt.selected.join(", ")}`;
        const wrong = attempt.selected.filter(letter => !attempt.answer.includes(letter));
        const missed = attempt.answer.filter(letter => !attempt.selected.includes(letter));
        const auto = attempt.review;
        const outcome = auto?.status === "alternative"
          ? `${selected} · Recommended ${auto.recommended} · Also accepted ${attempt.answer.join("")}`
          : auto?.status === "uncertain" ? `${selected} · Inconclusive review · Scored using ${attempt.answer.join("")}`
          : attempt.preferred
          ? `${selected} · Recommended ${attempt.preferred} · Also accepted ${attempt.answer[0]}`
          : attempt.correct ? selected : `${selected} · Wrong ${wrong.join(", ")} · Missed ${missed.join(", ")}`;
        const date = new Date(attempt.submittedAt).toLocaleString([], {dateStyle: "medium", timeStyle: "short"});
        details.append(heading, element("span", outcome, "study-meta"), element("span", date, "study-meta"));
        row.append(details);
        if (topic) row.append(practiceLink(topic, topic.name));
        if ((!attempt.correct || attempt.preferred || auto) && attempt.version) {
          const review = element("details", "", "study-attempt-review");
          const body = element("div", "", "tutor-feedback");
          review.append(element("summary", auto ? "View automatic review" : attempt.preferred ? "Review the disputed answer" : "Why this was wrong"), body);
          let loaded = false;
          let fetching = false;
          review.addEventListener("toggle", async () => {
            if (!review.open || loaded || fetching) return;
            fetching = true;
            body.textContent = "Loading answer feedback…";
            try {
              await tutor.explainAttempt(body, attempt);
              loaded = true;
            } catch {
              body.textContent = "This explanation is unavailable. You can still practice the topic.";
            } finally {
              fetching = false;
            }
          });
          row.append(review);
        }
        history.append(row);
      }
      if (!append && !attempts.length) history.append(element("li", "Your submitted answers will appear here."));
    }

    async function load(append = false) {
      if (loading) return;
      const identity = tutor.studyIdentity();
      report.hidden = !append;
      signIn.hidden = Boolean(identity);
      older.disabled = true;
      if (!identity) {
        status.textContent = "Sign in to save and see the answers linked to your account.";
        return;
      }
      loading = true;
      status.textContent = "Loading study progress…";
      try {
        await flush();
        const response = await tutor.studyRequest(identity, "GET", null, append ? cursor : undefined);
        if (response.status === 401 || response.status === 403) {
          signIn.hidden = false;
          status.textContent = "Sign in again to view study progress.";
          return;
        }
        if (!response.ok) throw new Error("Study progress is unavailable");
        const data = await response.json();
        if (!append) renderOverview(data.questions);
        renderAttempts(data.attempts, append);
        cursor = data.cursor;
        older.hidden = !cursor;
        report.hidden = false;
        status.textContent = queued(identity.subject).length ? "Some answers are still waiting to sync." : "";
      } catch {
        status.textContent = "Study progress is unavailable. Select Study progress to try again.";
      } finally {
        older.disabled = false;
        loading = false;
      }
    }

    function show() {
      panel.hidden = false;
      const url = new URL(location.href);
      if (url.searchParams.get("study") !== "1") {
        url.searchParams.set("study", "1");
        window.history.replaceState(null, "", url);
      }
      byId("study-title").focus();
      load();
    }

    open.hidden = !topics.length;
    open.addEventListener("click", show);
    older.addEventListener("click", () => load(true));
    signIn.addEventListener("click", async () => {
      try { await tutor.signIn(); }
      catch { status.textContent = "Sign-in is unavailable. Your existing quiz still works."; }
    });
    if (new URLSearchParams(location.search).get("study") === "1" && topics.length) show();
  }

  window.addEventListener("online", flush);
  window.addEventListener("pageshow", flush);
  window.AIP_STUDY = {record, showReviewVideo, initQuiz, initProgress};
})();
