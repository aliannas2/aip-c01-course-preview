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

  function box(label, sub, className) {
    const node = el("div", "", className);
    node.append(el("strong", label));
    if (sub) node.append(el("small", sub));
    return node;
  }

  const visuals = {
    flow(figure, spec) {
      const row = el("ol", "", "rev-chain");
      for (const step of spec.steps) {
        const item = el("li");
        item.append(box(step.label, step.sub, "rev-node"));
        row.append(item);
      }
      figure.append(row);
      if (spec.loop) figure.append(el("p", "↺ " + spec.loop, "rev-loop"));
    },
    decision(figure, spec) {
      const tree = el("div", "", "rev-tree");
      tree.append(box(spec.root, "", "rev-node rev-root"));
      const branches = el("ul");
      for (const branch of spec.branches) {
        const item = el("li");
        item.append(el("span", branch.if, "rev-if"), box(branch.then, branch.q?.map(q => "Q" + q).join(" · "), "rev-node"));
        branches.append(item);
      }
      tree.append(branches);
      figure.append(tree);
    },
    compare(figure, spec) {
      const wrap = el("div", "", "rev-table");
      const table = el("table");
      const head = el("tr");
      for (const cell of spec.head) head.append(el("th", cell));
      table.append(el("thead"), el("tbody"));
      table.tHead.append(head);
      spec.rows.forEach((cells, i) => {
        const row = el("tr", "", i === spec.pick ? "rev-pick" : "");
        cells.forEach((cell, j) => row.append(el(j ? "td" : "th", cell)));
        table.tBodies[0].append(row);
      });
      wrap.append(table);
      figure.append(wrap);
    },
    bars(figure, spec) {
      const chart = el("div", "", "rev-bars");
      for (const item of spec.items) {
        const row = el("div", "", item.flag ? "rev-bar flag" : "rev-bar");
        const track = el("span", "", "rev-track");
        const fill = el("span", "", "rev-fill");
        fill.style.width = `${100 * item.value / spec.max}%`;
        track.append(fill);
        if (spec.threshold) {
          const line = el("span", "", "rev-threshold");
          line.style.left = `${100 * spec.threshold.value / spec.max}%`;
          track.append(line);
        }
        row.append(el("span", item.label), track, el("strong", item.value + spec.unit));
        chart.append(row);
      }
      if (spec.threshold) chart.append(el("p", "┆ " + spec.threshold.label, "rev-hint"));
      figure.append(chart);
    },
    layers(figure, spec) {
      const stack = el("ol", "", "rev-layers");
      for (const layer of spec.items) {
        const item = el("li");
        item.append(box(layer.label, layer.sub, "rev-node"));
        stack.append(item);
      }
      figure.append(stack);
    },
    sequence(figure, spec) {
      const grid = el("div", "", "rev-sequence");
      grid.style.setProperty("--actors", spec.actors.length);
      for (const actor of spec.actors) grid.append(el("strong", actor, "rev-actor"));
      spec.messages.forEach((message, i) => {
        const from = Math.min(message.from, message.to);
        const to = Math.max(message.from, message.to);
        const arrow = el("div", "", message.to < message.from ? "rev-msg back" : "rev-msg");
        arrow.style.gridColumn = `${from + 1} / ${to + 2}`;
        arrow.style.gridRow = String(i + 2);
        arrow.style.setProperty("--span", to - from + 1);
        arrow.append(el("span", `${i + 1}. ${message.label}`));
        grid.append(arrow);
      });
      figure.append(grid);
    }
  };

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
      const notes = guide.sections[topic.id];
      section.append(heading, el("p", notes.summary, "rev-summary"));
      for (const spec of notes.visuals) {
        const art = el("figure", "", "rev-visual");
        art.append(el("figcaption", spec.title));
        visuals[spec.type](art, spec);
        if (spec.caption) art.append(el("p", spec.caption, "rev-takeaway"));
        section.append(art);
      }
      const list = el("dl");
      for (const item of notes.points) {
        const term = el("dt", item.term);
        const text = el("dd", item.text);
        if (item.q?.length) text.append(" ", el("span", item.q.map(q => "Q" + q).join(" · "), "rev-qref"));
        list.append(term, text);
      }
      section.append(list);
      const exam = el("div", "", "rev-exam");
      const cues = el("div", "", "rev-cues");
      cues.append(el("h4", "Exam cue → what to pick"));
      for (const cue of notes.cues) {
        const row = el("div", "", "rev-cue");
        row.append(el("span", cue.cue), el("strong", cue.pick));
        cues.append(row);
      }
      const traps = el("div", "", "rev-traps");
      traps.append(el("h4", "Distractor traps"));
      const trapList = el("ul");
      for (const trap of notes.traps) {
        const item = el("li");
        item.append(el("strong", trap.wrong), " " + trap.why);
        trapList.append(item);
      }
      traps.append(trapList);
      exam.append(cues, traps);
      section.append(exam);
      const footer = el("div", "", "rev-practice");
      const url = new URL(quizUrl);
      url.searchParams.set("focus", topic.id);
      url.searchParams.set("from", "revision");
      const link = el("a", "Practice this topic →");
      link.href = url;
      link.setAttribute("aria-label", "Practice " + topic.name);
      footer.append(el("span", topic.questions.map(q => "Q" + q).join(" · ")), link);
      section.append(footer);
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
