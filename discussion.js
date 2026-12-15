(() => {
  "use strict";

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function appendCommentText(container, text) {
    const inline = /\*\*([^*\n]+)\*\*|`([^`\n]+)`|(https?:\/\/[^\s<>"`]+[^\s<>"`.,;!?)\]])/g;
    let offset = 0;
    for (const match of text.matchAll(inline)) {
      const [token, bold, code, url] = match;
      container.append(text.slice(offset, match.index));
      if (url) {
        const link = element("a", url);
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        container.append(link);
      } else {
        container.append(element(bold ? "strong" : "code", bold ?? code));
      }
      offset = match.index + token.length;
    }
    container.append(text.slice(offset));
  }

  function voteLabel(label, question) {
    return [...label].every(letter => question.choices.some(choice => choice.letter === letter))
      ? [...label].join(", ")
      : `Unclear in source (${label})`;
  }

  function renderVotes(votes, question) {
    const group = element("div", "", "discussion-votes");
    const list = element("ul");
    for (const vote of votes) {
      const row = element("li");
      row.append(element("span", voteLabel(vote.label, question)), element("strong", `${vote.percent}%`));
      list.append(row);
    }
    group.append(element("p", "Community vote distribution", "discussion-label"), list);
    return group;
  }

  function renderComments(comments, question) {
    const list = element("ol", "", "discussion-comments");
    for (const comment of comments) {
      const item = element("li");
      const header = element("div", "", "discussion-comment-header");
      header.append(element("strong", comment.author));
      if (comment.answer) {
        header.append(element("span", `Selected ${voteLabel(comment.answer, question)}`, "discussion-selection"));
      }
      if (comment.badge) header.append(element("span", comment.badge, "discussion-badge"));
      const meta = element("p", `${comment.date} · ${comment.upvotes} ${comment.upvotes === 1 ? "upvote" : "upvotes"}`, "discussion-meta");
      const copy = element("div", "", "discussion-copy");
      appendCommentText(copy, comment.text);
      item.append(header, meta, copy);
      list.append(item);
    }
    return list;
  }

  function renderPrompt(question) {
    const prompt = element("div", "", "discussion-prompt");
    const choices = element("ol");
    choices.type = "A";
    choices.append(...question.choices.map(choice => element("li", choice.text)));
    prompt.append(element("p", question.stem), choices);
    return prompt;
  }

  function create(question, showPrompt = false) {
    const { comments, votes } = question.discussion;
    const title = showPrompt ? `Question #${question.id}` : "Community discussion";
    const count = comments.length;
    const label = count ? `${count} ${count === 1 ? "comment" : "comments"}` : "Community votes";
    const thread = element("details", "", "discussion");
    const summary = element("summary", `${title} · ${label}`);
    const body = element("div", "", "discussion-body");
    thread.append(summary, body);

    thread.addEventListener("toggle", function loadThread() {
      if (!thread.open) return;
      if (showPrompt) body.append(renderPrompt(question));
      body.append(element("p", "Source · ExamTopics community snapshot", "discussion-meta"));
      if (votes.length) body.append(renderVotes(votes, question));
      if (count) body.append(renderComments(comments, question));
      thread.removeEventListener("toggle", loadThread);
    });
    return thread;
  }

  window.AIP_DISCUSSIONS = { create };
})();
