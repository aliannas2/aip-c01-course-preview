(() => {
  "use strict";

  function el(tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function diagram(figure, guide) {
    const names = {
      "Amazon-Simple-Storage-Service": "Amazon S3",
      "Amazon-Simple-Queue-Service": "Amazon SQS",
      "AWS-Identity-and-Access-Management": "AWS IAM"
    };
    const readout = el("div", "", "rev-detail");
    readout.setAttribute("aria-live", "polite");
    let active;
    figure.append(el("p", "Select a step to see what it does.", "rev-hint"));
    for (const lane of guide.lanes) {
      const row = el("div", "", lane.parallel ? "rev-flow alternatives" : "rev-flow");
      figure.append(el("h4", lane.label), row);
      for (const step of lane.steps) {
        const button = el("button", "", "rev-step");
        button.type = "button";
        button.setAttribute("aria-pressed", "false");
        const logo = el("img");
        logo.alt = "";
        logo.src = "./icons/" + step.icon + ".svg";
        const label = names[step.icon] ?? step.icon.replaceAll("-", " ");
        const copy = el("span");
        copy.append(el("strong", step.action), el("small", label));
        copy.append(el("span", step.detail, "rev-inline"));
        button.append(logo, copy);
        function explain() {
          active?.setAttribute("aria-pressed", "false");
          active = button;
          active.setAttribute("aria-pressed", "true");
          readout.replaceChildren(el("strong", step.action + ". "), step.detail);
        }
        button.addEventListener("click", () => {
          explain();
          button.scrollIntoView({block: "nearest"});
        });
        row.append(button);
        if (!active) explain();
      }
    }
    figure.append(readout);
  }

  function chart(figure, hits) {
    const total = hits.filter(Boolean).length;
    const control = el("input");
    control.type = "range";
    control.min = 1;
    control.max = hits.length;
    control.value = 3;
    const label = el("label", "", "rev-depth");
    const depth = el("strong");
    label.append(depth, control);
    const ranks = el("div", "", "rev-ranks");
    const output = el("div", "", "rev-output");
    output.setAttribute("aria-live", "polite");
    const passages = hits.map((hit, i) => {
      const item = el("span", String(i + 1), hit ? "hit" : "");
      item.setAttribute("aria-label", `Rank ${i + 1}, ${hit ? "relevant" : "irrelevant"}`);
      ranks.append(item);
      return item;
    });
    const bars = ["Precision", "Recall"].map(name => {
      const bar = el("progress");
      bar.setAttribute("aria-label", name);
      const value = el("strong");
      output.append(el("span", name), bar, value);
      return (n, d) => {
        bar.max = d;
        bar.value = n;
        value.textContent = `${n}/${d} · ${Math.round(100 * n/d)}%`;
      };
    });
    const summary = el("p", "", "rev-detail");
    function compute() {
      const k = Number(control.value);
      const count = hits.slice(0, k).filter(Boolean).length;
      depth.textContent = "Passages retrieved (k) = " + k;
      passages.forEach((node, i) => node.classList.toggle("excluded", i >= k));
      bars[0](count, k);
      bars[1](count, total);
      summary.textContent = `Of the ${k} retrieved, ${count} ${count === 1 ? "is" : "are"} relevant. You found ${count} of ${total} relevant passages in the corpus. ` +
        (count === total ? "Going deeper adds noise without increasing recall." :
          hits[k] ? "The next passage adds new evidence." : "The next passage lowers precision without increasing recall.");
    }
    control.addEventListener("input", compute);
    compute();
    figure.append(el("p", "Worked example · Three passages are relevant (✓). Move the slider to include more results in rank order.", "rev-hint"), label, ranks, output, summary);
  }

  window.renderRevision = (container, module, quizUrl) => {
    const guide = module.revision;
    if (!guide) return;
    const title = el("h2", guide.title);
    title.id = "revision-title";
    const intro = el("div", "", "rev-intro");
    intro.append(title, el("p", guide.lead));
    const jumps = el("div", "", "rev-jumps");
    const figure = el("figure", "", "rev-figure");
    figure.append(el("figcaption", guide.caption));
    if (guide.relevance) chart(figure, guide.relevance);
    else diagram(figure, guide);
    container.replaceChildren(intro, figure, jumps);

    for (const [i, topic] of module.studyTopics.entries()) {
      const section = el("section", "", "rev-section");
      const heading = el("h3", topic.name);
      heading.id = "rev-" + topic.id;
      heading.tabIndex = -1;
      const jump = el("button", `${i + 1}. ${topic.name}`);
      jump.type = "button";
      jump.addEventListener("click", () => {
        heading.focus({preventScroll: true});
        heading.scrollIntoView({block:"start"});
      });
      jumps.append(jump);
      const list = el("dl");
      for (const item of guide.sections[topic.id]) list.append(el("dt", item.term), el("dd", item.text));
      const footer = el("div", "", "rev-practice");
      const url = new URL(quizUrl);
      url.searchParams.set("focus", topic.id);
      url.searchParams.set("from", "revision");
      const link = el("a", "Practice this topic →");
      link.href = url;
      link.setAttribute("aria-label", "Practice " + topic.name);
      footer.append(el("span", topic.questions.map(q => "Q" + q).join(" · ")), link);
      section.append(heading, list, footer);
      container.append(section);
    }

    const check = el("details", "", "rev-check");
    check.append(el("summary", "Reveal answer"), el("p", guide.answer));
    const recap = el("section", "", "rev-section");
    recap.append(el("h3", "Check your understanding"), el("p", guide.question), check);
    const sources = el("section", "", "rev-section");
    const links = el("div", "", "rev-links");
    for (const item of guide.links) {
      const link = el("a", item.label + " ↗");
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      links.append(link);
    }
    sources.append(el("h3", "AWS documentation"), links);
    container.append(recap, sources);
  };
})();
