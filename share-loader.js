(() => {
  "use strict";

  const panel = document.getElementById("share-panel");
  const message = document.getElementById("share-message");
  const version = new URL(document.currentScript.src).searchParams.get("v");
  const asset = file => version ? `${file}?v=${encodeURIComponent(version)}` : file;
  const match = /^#access=([A-Za-z0-9_-]{43})$/.exec(location.hash);
  window.addEventListener("hashchange", () => location.reload());
  if (!match) return;

  function selectCoursePage(data) {
    if (document.documentElement.dataset.coursePage === "learn") {
      window.AIP_COURSE = data;
      return "./course.js";
    }

    const params = new URLSearchParams(location.search);
    const moduleId = params.get("module");
    const module = data.modules.find(entry => entry.id === moduleId);
    const back = new URL("./", location.href);
    if (module) back.searchParams.set("module", module.id);
    back.hash = location.hash;
    const backLink = document.getElementById("course-return");
    backLink.href = back.href;
    backLink.hidden = false;

    const prefix = "aip-c01-course-preview-v1";
    if (!module) {
      window.AIP_QUESTIONS = data.questions;
      window.AIP_QUIZ_CONFIG = {
        defaultSet: "mock", storageKey: `${prefix}-exam`, tutorEnabled: window.AIP_TUTOR?.enabled()
      };
      if (window.AIP_QUIZ_CONFIG.tutorEnabled) window.AIP_STUDY?.initQuiz();
      return "./quiz.js";
    }

    const questionsById = new Map(data.questions.map(question => [question.id, question]));
    const topic = module.studyTopics?.find(entry => entry.id === params.get("focus"));
    const selectedQuestions = topic?.questions ?? module.questions;
    const label = topic?.name ?? module.name;
    window.AIP_QUESTIONS = selectedQuestions.map(id => questionsById.get(id));
    window.AIP_QUIZ_CONFIG = {
      defaultSet: "full", fullLabel: label, storageKey: `${prefix}-${module.id}${topic ? `-focus-${topic.id}` : ""}`,
      tutorEnabled: window.AIP_TUTOR?.enabled(module.id)
    };
    const mode = document.getElementById("mode");
    mode.replaceChildren(new Option(`${selectedQuestions.length} ${topic ? "topic" : "module"} questions`, "full"));
    document.getElementById("start-title").textContent = topic ? `Focus quiz · ${label}` : `Module quiz · ${label}`;
    document.title = `${label} · AIP-C01 Module Quiz`;
    if (topic) {
      const revising = params.get("from") === "revision";
      if (revising) {
        back.searchParams.set("view", "revision");
        back.searchParams.set("topic", topic.id);
      } else back.searchParams.set("study", "1");
      backLink.href = back.href;
      backLink.textContent = revising ? "Back to revision notes" : "Back to study progress";
    }
    if (window.AIP_QUIZ_CONFIG.tutorEnabled) window.AIP_STUDY?.initQuiz();
    return "./quiz.js";
  }

  async function openQuiz() {
    message.textContent = "Opening the practice exam…";
    const rawKey = Uint8Array.from(atob(match[1].replace(/-/g, "+").replace(/_/g, "/")), char => char.charCodeAt(0));
    const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["decrypt"]);
    const response = await fetch(asset("./question-bank.bin"), {referrerPolicy: "no-referrer"});
    if (!response.ok) throw new Error("The question bank could not be loaded.");

    const payload = new Uint8Array(await response.arrayBuffer());
    const ivLength = 12;
    const plaintext = await crypto.subtle.decrypt(
      {name: "AES-GCM", iv: payload.subarray(0, ivLength)},
      key,
      payload.subarray(ivLength)
    );
    const data = JSON.parse(new TextDecoder("utf-8", {fatal: true}).decode(plaintext));

    const app = document.createElement("script");
    if (Array.isArray(data)) {
      window.AIP_QUESTIONS = data;
      app.src = asset("./quiz.js");
    } else {
      app.src = asset(selectCoursePage(data));
      if (window.AIP_TUTOR) await window.AIP_TUTOR.loadReviews(data.questions);
    }
    app.addEventListener("load", () => { panel.hidden = true; }, {once: true});
    app.addEventListener("error", () => {
      delete window.AIP_QUESTIONS;
      delete window.AIP_COURSE;
      message.textContent = "The quiz could not load. Try opening your invitation again.";
    }, {once: true});
    document.head.append(app);
  }

  openQuiz().catch(() => {
    message.textContent = "This invitation could not open the quiz. Check that you copied the complete link.";
  });
})();
