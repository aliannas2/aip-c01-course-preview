(() => {
  "use strict";

  const panel = document.getElementById("share-panel");
  const message = document.getElementById("share-message");
  const match = /^#access=([A-Za-z0-9_-]{43})$/.exec(location.hash);
  window.addEventListener("hashchange", () => location.reload());
  if (!match) return;

  function selectCoursePage(data) {
    if (document.documentElement.dataset.coursePage === "learn") {
      window.AIP_COURSE = data;
      return "./course.js";
    }

    const moduleId = new URLSearchParams(location.search).get("module");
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
      window.AIP_QUIZ_CONFIG = {defaultSet: "mock", storageKey: `${prefix}-exam`};
      return "./quiz.js";
    }

    const questionsById = new Map(data.questions.map(question => [question.id, question]));
    window.AIP_QUESTIONS = module.questions.map(id => questionsById.get(id));
    window.AIP_QUIZ_CONFIG = {
      defaultSet: "full", fullLabel: module.name, storageKey: `${prefix}-${module.id}`,
      tutorEnabled: window.AIP_TUTOR?.enabled(module.id)
    };
    const mode = document.getElementById("mode");
    mode.replaceChildren(new Option(`${module.questions.length} module questions`, "full"));
    document.getElementById("start-title").textContent = `Module quiz · ${module.name}`;
    document.title = `${module.name} · AIP-C01 Module Quiz`;
    return "./quiz.js";
  }

  async function openQuiz() {
    message.textContent = "Opening the practice exam…";
    const rawKey = Uint8Array.from(atob(match[1].replace(/-/g, "+").replace(/_/g, "/")), char => char.charCodeAt(0));
    const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["decrypt"]);
    const response = await fetch("./question-bank.bin", {referrerPolicy: "no-referrer"});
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
      app.src = "./quiz.js";
    } else {
      app.src = selectCoursePage(data);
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
