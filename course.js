(() => {
  "use strict";

  const { modules, questions } = window.AIP_COURSE;
  const questionBank = new Map(questions.map(question => [question.id, question]));
  const byId = id => document.getElementById(id);
  const progressKey = "aip-c01-course-preview-v1-lessons";
  const previewPrefix = "aip-c01-course-preview-v1";
  const moduleIds = new Set(modules.map(module => module.id));
  const videoIds = new Set(modules.flatMap(module => module.videos.map(video => video.id)));
  const moduleList = byId("module-list");
  const lessonList = byId("lesson-list");
  const moduleSelect = byId("module-select");
  const player = byId("lesson-player");
  const discussionButton = byId("show-discussions");
  const discussionSection = byId("module-discussions");
  const start = new URLSearchParams(location.search);
  let revising = start.get("view") === "revision";
  let home = !moduleIds.has(start.get("module")) && !revising && start.get("study") !== "1";
  let progress = loadProgress();
  let selectedModule = modules.find(module => module.id === new URLSearchParams(location.search).get("module"))
    ?? modules.find(module => module.id === progress.module)
    ?? modules[0];
  let selectedLesson = lessonFor(selectedModule);

  function loadProgress() {
    try {
      const saved = JSON.parse(localStorage.getItem(progressKey));
      if (saved?.completed && Array.isArray(saved.completed) && saved.selections && typeof saved.selections === "object") {
        return {
          module: moduleIds.has(saved.module) ? saved.module : null,
          selections: saved.selections,
          completed: new Set(saved.completed.filter(id => videoIds.has(id)))
        };
      }
    } catch { /* Continue with browser-local state when storage is unavailable. */ }
    return {module: null, selections: {}, completed: new Set()};
  }

  function saveProgress() {
    try {
      const { module, selections, completed } = progress;
      localStorage.setItem(progressKey, JSON.stringify({module, selections, completed: [...completed]}));
    } catch { /* The current session still works when storage is unavailable. */ }
  }

  function pathTo(file, module) {
    const url = new URL(file, location.href);
    if (module) url.searchParams.set("module", module.id);
    url.hash = location.hash;
    return url.href;
  }

  function duration(minutes) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (!hours) return `${rest} min`;
    return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
  }

  function lessonFor(module) {
    return module.videos.find(video => video.id === progress.selections[module.id]) ?? module.videos[0];
  }

  function listButton({style, index, title, metadata, current, done, onClick}) {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = `${style}-button`;
    if (current) button.setAttribute("aria-current", "true");
    const number = document.createElement("span");
    number.className = `${style}-number`;
    number.textContent = done ? "✓" : String(index + 1).padStart(2, "0");
    number.classList.toggle("done", done);
    number.setAttribute("aria-hidden", "true");

    const body = document.createElement("span");
    const name = document.createElement("span");
    name.className = `${style}-button-title`;
    name.textContent = title;
    const meta = document.createElement("span");
    meta.className = `${style}-button-meta`;
    meta.textContent = metadata;
    body.append(name, meta);
    button.append(number, body);
    button.addEventListener("click", onClick);
    li.append(button);
    return li;
  }

  function numberCompleted(module) {
    return module.videos.filter(video => progress.completed.has(video.id)).length;
  }

  function renderModules() {
    moduleList.replaceChildren(...modules.map((module, index) => {
      const done = numberCompleted(module);
      return listButton({
        style: "module", index, title: module.name, current: !home && module === selectedModule,
        done: done === module.videos.length,
        metadata: `${done}/${module.videos.length} lessons · ${module.questions.length} questions`,
        onClick: () => selectModule(module)
      });
    }));
    const bar = byId("overall-bar");
    bar.max = videoIds.size;
    bar.value = progress.completed.size;
    byId("overall-progress").textContent = `${progress.completed.size} of ${videoIds.size} lessons complete`;
  }

  function renderLessons() {
    lessonList.replaceChildren(...selectedModule.videos.map((video, index) => {
      const done = progress.completed.has(video.id);
      const instructor = video.instructorGroup === "Gap-Filler" ? video.channel : (video.instructorGroup ?? video.channel);
      return listButton({
        style: "lesson", index, title: video.title, current: video === selectedLesson, done,
        metadata: [duration(video.minutes), instructor, done ? "Complete" : ""].filter(Boolean).join(" · "),
        onClick: () => selectLesson(video)
      });
    }));
    const done = progress.completed.has(selectedLesson.id);
    const complete = byId("complete-lesson");
    complete.setAttribute("aria-pressed", String(done));
    complete.textContent = done ? "Completed" : "Mark complete";
    byId("lesson-progress").textContent = `${numberCompleted(selectedModule)} of ${selectedModule.videos.length} complete`;
    byId("next-lesson").disabled = selectedLesson === selectedModule.videos.at(-1);
  }

  function showPlayer(lesson) {
    const poster = document.createElement("button");
    poster.type = "button";
    poster.className = "lesson-poster";
    poster.setAttribute("aria-label", `Play lesson: ${lesson.title}`);
    const image = document.createElement("img");
    image.src = `https://i.ytimg.com/vi/${lesson.id}/hqdefault.jpg`;
    image.alt = "";
    image.addEventListener("error", () => image.remove(), {once: true});
    const label = document.createElement("span");
    label.className = "play-label";
    label.textContent = "Play lesson";
    poster.append(image, label);
    poster.addEventListener("click", () => {
      const frame = document.createElement("iframe");
      frame.src = `https://www.youtube-nocookie.com/embed/${lesson.id}?autoplay=1&rel=0`;
      frame.title = lesson.title;
      frame.allow = "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen";
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      player.replaceChildren(frame);
      frame.focus();
    }, {once: true});
    player.replaceChildren(poster);
  }

  function renderLesson() {
    byId("lesson-title").textContent = selectedLesson.title;
    byId("lesson-channel").textContent = `${selectedLesson.channel} · ${duration(selectedLesson.minutes)}`;
    const description = byId("lesson-description");
    description.textContent = selectedLesson.description;
    description.hidden = !selectedLesson.description;
    byId("open-youtube").href = `https://www.youtube.com/watch?v=${selectedLesson.id}`;
    showPlayer(selectedLesson);
    renderLessons();
  }

  function renderNotes(groups = []) {
    const container = byId("module-notes");
    container.hidden = !groups.length;
    container.replaceChildren(...groups.map(group => {
      const block = document.createElement("div");
      block.className = "study-note-group";
      const heading = document.createElement("h3");
      heading.textContent = group.title;
      const list = document.createElement("ul");
      list.replaceChildren(...group.items.map(entry => {
        const item = document.createElement("li");
        if (entry.label) {
          const strong = document.createElement("strong");
          strong.textContent = `${entry.label}: `;
          item.append(strong);
        }
        item.append(entry.text);
        return item;
      }));
      block.append(heading, list);
      return block;
    }));
  }

  function renderDiscussions() {
    if (!discussionSection || !window.AIP_DISCUSSIONS) return;
    const threads = selectedModule.questions
      .map(id => questionBank.get(id))
      .filter(question => question.discussion);
    discussionButton.hidden = discussionSection.hidden = !threads.length;
    const filter = byId("review-filter");
    const reviews = threads.filter(q => q.review || q.preferred);
    filter.hidden = !reviews.length || !window.AIP_TUTOR?.studyIdentity();
    if (filter.hidden) filter.setAttribute("aria-pressed", "false");
    const filtered = filter.getAttribute("aria-pressed") === "true";
    filter.textContent = filtered ? "Show all discussions" : `Tutor reviews (${reviews.length})`;
    byId("module-threads").replaceChildren(...(filtered ? reviews : threads).map(question => {
      const thread = window.AIP_DISCUSSIONS.create(question, true);
      window.AIP_TUTOR?.addReview(thread, question);
      return thread;
    }));
  }

  function setView(notes) {
    revising = notes;
    byId("module-lessons").hidden = notes;
    byId("revision").hidden = !notes;
    byId("view-lessons").setAttribute("aria-pressed", String(!notes));
    byId("view-revision").setAttribute("aria-pressed", String(notes));
    if (notes && player.querySelector("iframe")) showPlayer(selectedLesson);
    const url = new URL(location.href);
    if (notes) url.searchParams.set("view", "revision");
    else {
      url.searchParams.delete("view");
      url.searchParams.delete("topic");
    }
    history.replaceState(null, "", url);
  }

  byId("view-lessons").addEventListener("click", () => setView(false));
  byId("view-revision").addEventListener("click", () => setView(true));

  function renderModule() {
    const minutes = selectedModule.videos.reduce((sum, video) => sum + video.minutes, 0);
    const index = modules.indexOf(selectedModule);
    const count = selectedModule.videos.length;
    const questions = selectedModule.questions.length;
    byId("module-label").textContent = `Module ${index + 1} of ${modules.length} · ${selectedModule.domains}`;
    byId("module-title").textContent = selectedModule.name;
    byId("module-summary").textContent = `${count} lessons · About ${duration(minutes)} · ${questions} quiz questions`;
    byId("module-quiz").href = pathTo("./exam.html", selectedModule);
    moduleSelect.value = home ? "" : selectedModule.id;
    byId("module-skills").replaceChildren(...selectedModule.skills.map(skill => {
      const item = document.createElement("li");
      item.textContent = skill;
      return item;
    }));
    renderNotes(selectedModule.notes);
    window.renderRevision(byId("revision"), selectedModule, byId("module-quiz").href);
    setView(revising);
    renderDiscussions();
    window.AIP_TUTOR?.showAccount(selectedModule.id);
    let quizState;
    try { quizState = JSON.parse(localStorage.getItem(`${previewPrefix}-${selectedModule.id}`)); }
    catch { /* An unavailable or invalid attempt does not block the course. */ }
    byId("module-status").textContent = quizState?.finished === "complete" ? "Module quiz complete"
      : quizState?.finished === "expired" ? "Module quiz attempted"
      : quizState?.deadline ? "Module quiz in progress" : "";
    renderModules();
    renderLesson();
  }

  function showPage() {
    byId("course-home").hidden = !home;
    byId("module-view").hidden = home;
    if (home) byId("home-link").setAttribute("aria-current", "page");
    else byId("home-link").removeAttribute("aria-current");
  }

  function openHome() {
    home = true;
    history.replaceState(null, "", pathTo("./"));
    showPlayer(selectedLesson);
    renderModules();
    moduleSelect.value = "";
    showHome();
    byId("home-title").focus();
  }

  function showHome() {
    window.renderHome(byId("course-home"), window.AIP_COURSE, {resume: selectedModule, started: Boolean(progress.module), pathTo});
    showPage();
  }

  function selectModule(module) {
    if (home || selectedModule !== module) {
      home = false;
      selectedModule = module;
      selectedLesson = lessonFor(module);
      progress.module = module.id;
      saveProgress();
      history.replaceState(null, "", pathTo("./", module));
      renderModule();
      showPage();
    }
    byId("module-title").focus();
  }

  function selectLesson(lesson) {
    if (selectedLesson !== lesson) {
      selectedLesson = lesson;
      progress.selections[selectedModule.id] = lesson.id;
      saveProgress();
      renderLesson();
    }
    byId("lesson-title").focus();
  }

  moduleSelect.append(new Option("Home · Full curriculum", ""));
  for (const [index, module] of modules.entries()) {
    const option = document.createElement("option");
    option.value = module.id;
    option.textContent = `${index + 1}. ${module.name}`;
    moduleSelect.append(option);
  }

  moduleSelect.addEventListener("change", () => {
    const module = modules.find(entry => entry.id === moduleSelect.value);
    if (module) selectModule(module);
    else openHome();
  });
  byId("home-link").href = pathTo("./");
  byId("home-link").addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    openHome();
  });
  byId("review-filter").addEventListener("click", event => {
    const button = event.currentTarget;
    button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true"));
    renderDiscussions();
  });
  discussionButton?.addEventListener("click", () => byId("discussions-title").focus());
  byId("complete-lesson").addEventListener("click", () => {
    if (progress.completed.has(selectedLesson.id)) progress.completed.delete(selectedLesson.id);
    else progress.completed.add(selectedLesson.id);
    saveProgress();
    renderModules();
    renderLessons();
  });
  byId("next-lesson").addEventListener("click", () => {
    selectLesson(selectedModule.videos[selectedModule.videos.indexOf(selectedLesson) + 1]);
  });

  byId("exam-link").href = pathTo("./exam.html");
  window.AIP_STUDY?.initProgress(window.AIP_COURSE);
  byId("exam-link").hidden = false;
  renderModule();
  if (home) showHome();
  byId("course-app").hidden = false;
  const target = new URLSearchParams(location.search).get("topic");
  if (revising && target) byId("rev-" + target)?.focus();
})();
