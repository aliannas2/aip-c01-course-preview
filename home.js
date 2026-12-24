(() => {
  "use strict";

  function el(tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function anchor(text, href, className) {
    const link = el("a", text, className);
    link.href = href;
    return link;
  }

  function external(text, href, className) {
    const link = anchor(text, href, className);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  window.renderHome = (container, course, {resume, started, pathTo}) => {
    const {curriculum, modules, questions} = course;
    const topics = new Map(modules.flatMap(module => module.studyTopics.map(topic => [topic.id, {...topic, module}])));
    const skills = curriculum.domains.flatMap(domain => domain.tasks.flatMap(task => task.skills));
    const gaps = skills.filter(skill => !skill.topics.length).length;

    function topicUrl(topic) {
      const url = new URL(pathTo("./", topic.module));
      url.searchParams.set("view", "revision");
      url.searchParams.set("topic", topic.id);
      return url.href;
    }

    const intro = el("header", "", "home-intro");
    const title = el("h1", "AIP-C01 curriculum");
    title.id = "home-title";
    title.tabIndex = -1;
    const {exam} = curriculum;
    intro.append(
      el("p", "AWS Certified Generative AI Developer – Professional", "module-label"), title,
      el("p", `Everything in the official exam guide, linked to the notes that cover it. ${curriculum.domains.length} domains, ${skills.length} skills, ${questions.length} practice questions.`, "module-summary"),
      el("p", `The exam has ${exam.questions} questions (${exam.scored} scored) in ${exam.minutes} minutes. You need ${exam.passing} out of 1,000 to pass.`, "module-summary")
    );
    const actions = el("div", "", "module-actions home-actions");
    actions.append(
      anchor(started ? `Continue: ${resume.name}` : "Start with module 1", pathTo("./", started ? resume : modules[0]), "button button-primary"),
      anchor("Take a practice exam", pathTo("./exam.html"), "button button-secondary"),
      external("Official exam guide", curriculum.guide, "button button-secondary")
    );
    intro.append(actions);

    const domains = el("section", "", "home-domains");
    domains.setAttribute("aria-label", "Exam domains");
    for (const domain of curriculum.domains) {
      const block = el("details", "", "home-domain");
      block.open = domain.number === 1;
      const summary = el("summary");
      const name = el("span", "", "home-domain-name");
      const domainSkills = domain.tasks.reduce((sum, task) => sum + task.skills.length, 0);
      name.append(el("strong", `Domain ${domain.number}: ${domain.name}`),
        el("small", `${domain.tasks.length} tasks · ${domainSkills} skills`));
      const weight = el("span", "", "home-weight");
      const bar = el("progress");
      bar.max = 100;
      bar.value = domain.weight;
      bar.setAttribute("aria-hidden", "true");
      weight.append(bar, el("span", `${domain.weight}% of exam`));
      summary.append(name, weight);
      block.append(summary);
      for (const task of domain.tasks) {
        const section = el("section", "", "home-task");
        const list = el("ul");
        for (const skill of task.skills) {
          const item = el("li");
          const copy = el("div", "", "home-skill");
          copy.append(el("span", skill.id, "home-skill-id"), el("span", skill.text));
          const links = el("div", "", "home-links");
          if (!skill.topics.length) links.append(el("span", "Not in the lessons yet", "home-gap"));
          for (const id of skill.topics) {
            const topic = topics.get(id);
            const link = anchor(topic.name, topicUrl(topic));
            link.title = `Module ${modules.indexOf(topic.module) + 1}: ${topic.module.name}`;
            links.append(link);
          }
          for (const doc of skill.docs ?? []) links.append(external(`AWS docs: ${doc.label}`, doc.url, "home-doc"));
          item.append(copy, links);
          list.append(item);
        }
        section.append(el("h3", `${task.id} ${task.name}`), list);
        block.append(section);
      }
      domains.append(block);
    }

    const services = el("details", "", "home-domain");
    const heading = el("summary");
    const label = el("span", "", "home-domain-name");
    label.append(el("strong", "AWS services in scope"),
      el("small", `${curriculum.services.reduce((sum, group) => sum + group.names.length, 0)} services and features`));
    heading.append(label);
    const table = el("dl", "", "home-services");
    for (const group of curriculum.services) table.append(el("dt", group.category), el("dd", group.names.join(", ")));
    services.append(heading, table);
    domains.append(services);

    const key = el("p", `Links open the revision notes for that topic. “AWS docs” links cover points the lessons only touch on${gaps ? `, including ${gaps} skills with no lesson yet` : ""}. Checked against the exam guide on ${new Date(curriculum.checked + "T00:00:00").toLocaleDateString([], {dateStyle: "medium"})}.`, "home-key");
    container.replaceChildren(intro, key, domains);
  };
})();
