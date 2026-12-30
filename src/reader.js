// The right side: a conversation, its messages and the ways to answer it.

// Mail can fix the height of an image while the window limits its width. The height gives way then.
// Tiny images are only used as space, and keep the size the mail gives them.
function keepProportions(doc) {
  for (const image of doc.images) {
    const { width, height, naturalWidth, naturalHeight, style } = image;
    if (!image.getClientRects().length || !width || !height || naturalWidth < 3 || naturalHeight < 3) continue;
    if (doc.defaultView.getComputedStyle(image).objectFit !== "fill") continue;
    const change = width / height / (naturalWidth / naturalHeight);
    if (Math.abs(change - 1) < 0.02) continue;
    if (change < 1) style.maxHeight = height + "px";
    style.setProperty("height", "auto", "important");
  }
}

function htmlFrame(html, allowRemote) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, meta, link, base, iframe, object, embed, form").forEach(e => e.remove());
  const external = doc.querySelectorAll('img[src^="http" i], img[src^="//"]');
  const remote =
    !allowRemote &&
    !!(external.length || doc.querySelector('[background^="http" i]') || /url\(\s*["']?(https?:)?\/\//i.test(html));
  // Blocked images are hidden, or their alternative text would break the layout.
  if (!allowRemote) external.forEach(i => i.classList.add("nitido-hidden"));
  doc.querySelectorAll('img:not([src]), img[src=""], img[src^="cid:" i]').forEach(i => i.classList.add("nitido-hidden"));
  const quotes = doc.querySelectorAll("blockquote[type=cite], .gmail_quote, .moz-cite-prefix");
  quotes.forEach(q => q.classList.add("nitido-quote"));
  const coloured = hasColours(doc.documentElement);
  const css = doc.createElement("style");
  css.textContent =
    pageStyle(coloured) +
    // On a dark window, a white page needs a margin of its own.
    (coloured ? "@media (prefers-color-scheme:dark){:root{padding:12px 16px}}" : "") +
    "body{margin:0}.nitido-hidden{display:none!important}.nitido-quote{display:none}.show-quotes .nitido-quote{display:revert}";
  const policy = doc.createElement("meta");
  policy.httpEquiv = "Content-Security-Policy";
  policy.content = `default-src 'none'; img-src data:${allowRemote ? " https: http:" : ""}; style-src 'unsafe-inline'`;
  doc.head.prepend(policy);
  doc.head.append(css);
  if (state.query && state.found?.words.length) {
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT),
      nodes = [];
    while (walker.nextNode())
      if (!/^(style|script)$/i.test(walker.currentNode.parentNode.nodeName)) nodes.push(walker.currentNode);
    for (const n of nodes) {
      const parts = markParts(n.data, state.found.words);
      if (parts.length > 1)
        n.replaceWith(
          ...parts.map((t, i) => {
            if (!(i % 2)) return t;
            const k = doc.createElement("mark");
            k.textContent = t;
            return k;
          })
        );
    }
  }
  // No allow-scripts: nothing inside the mail can run. Same origin only lets this page measure its height.
  const frame = $("iframe", { sandbox: "allow-same-origin", title: T.native });
  frame.srcdoc = "<!DOCTYPE html>" + doc.documentElement.outerHTML;
  const fit = () => {
    const d = frame.contentDocument;
    if (d?.body) {
      keepProportions(d);
      frame.style.height = "0";
      frame.style.height = d.documentElement.scrollHeight + 2 + "px";
    }
  };
  frame.addEventListener("load", () => {
    fit();
    new ResizeObserver(fit).observe(frame.parentElement);
    frame.contentWindow.matchMedia("(prefers-color-scheme:dark)").addEventListener("change", fit);
    frame.contentDocument.addEventListener("click", e => {
      const a = e.target.closest?.("a[href], area[href]");
      if (!a) return;
      e.preventDefault();
      if (/^https?:/i.test(a.href)) backend.openLink(a.href);
      else if (/^mailto:/i.test(a.href)) backend.writeTo(a.href).catch(fail);
    });
  });
  return {
    frame,
    remote,
    quotes: quotes.length,
    showQuotes() {
      frame.contentDocument.documentElement.classList.add("show-quotes");
      fit();
    }
  };
}

async function fillMessage(m, el, showRemote) {
  let b;
  try {
    b = await getBody(m.id);
  } catch (e) {
    return fail(e);
  }
  const out = [];
  if (b.html) {
    const f = htmlFrame(b.html, showRemote || m.mine || state.prefs.images.includes(m.from.email));
    if (f.remote)
      out.push(
        $(
          "div",
          { class: "note" },
          icon("image"),
          T.images,
          $("button", { class: "link", onclick: () => fillMessage(m, el, true) }, T.showImages),
          $(
            "button",
            {
              class: "link",
              onclick: () => {
                state.prefs.images.push(m.from.email);
                savePrefs();
                fillMessage(m, el);
              }
            },
            T.alwaysImages(m.from.name)
          )
        )
      );
    out.push(f.frame);
    if (f.quotes) {
      const q = $(
        "button",
        {
          class: "link",
          onclick: () => {
            f.showQuotes();
            q.remove();
          }
        },
        T.quote
      );
      out.push(q);
    }
  } else {
    const [text, quote] = splitQuote(b.text);
    out.push($("div", { class: "text" }, ...marked(text)));
    if (quote) {
      const q = $(
        "button",
        {
          class: "link",
          onclick: () => q.replaceWith($("div", { class: "text", style: "color:var(--soft);margin-top:12px" }, quote))
        },
        T.quote
      );
      out.push(q);
    }
  }
  if (b.calendar) {
    const card = inviteCard(b.calendar, m);
    if (card) out.unshift(card);
  }
  if (b.attachments.length)
    out.push(
      $(
        "div",
        { class: "files" },
        ...b.attachments.map(a =>
          $(
            "button",
            { class: "file", onclick: () => backend.openAttachment(m.id, a.part).catch(fail) },
            icon("attach"),
            a.name,
            $("small", {}, size(a.size))
          )
        )
      )
    );
  el.replaceChildren(...out);
}

function renderCommands(c) {
  const cmd = (name, label, fn, minor) =>
    $(
      "button",
      { class: "cmd" + (minor ? " minor" : ""), title: label, "aria-label": label, onclick: fn },
      icon(name),
      $("span", {}, label)
    );
  const single = ui.main.classList.contains("single");
  const bar = $(
    "div",
    { class: "cmds" },
    single && iconButton("back", T.back, close),
    inTrash() && cmd("restore", T.restore, () => act.restore([c])),
    ...(c.last.isDraft
      ? [cmd("compose", T.w.edit, () => act.write("edit", c))]
      : [
          cmd("replyAll", T.replyAll, () => act.write("replyAll", c)),
          cmd("reply", T.reply, () => act.write("reply", c), true),
          cmd("forward", T.forward, () => act.write("forward", c), true)
        ]),
    $("div", { class: "gap" }),
    c.back === "followUp" ? iconButton("done", T.done, () => act.done(c)) : null,
    iconButton("archive", T.archive, () => act.archive([c])),
    iconButton("remove", T.remove, () => act.remove([c])),
    iconButton("snooze", T.l.snooze, () => openSnooze([c])),
    iconButton("unread", T.markUnread, () => act.read([c], false)),
    iconButton(c.flagged ? "flagOn" : "flag", c.flagged ? T.unflag : T.flag, () => act.flag(c))
  );
  ui.reader.querySelector(".cmds")?.replaceWith(bar);
  return bar;
}

// Mail from a list says in its headers how to leave it.
function unsubscribeNote(c) {
  const last = c.messages.findLast(m => !m.mine),
    note = $("div", { class: "note" });
  note.hidden = true;
  if (last)
    backend
      .unsubscribeInfo(last.id)
      .then(link => {
        if (!link) return;
        note.append($("button", { class: "link", onclick: () => backend.unsubscribe(link).catch(fail) }, T.unsubscribe));
        note.hidden = false;
      })
      .catch(e => console.error(e));
  return note;
}

// One click selects the whole address, ready to copy.
const address = a => $("span", { class: "address" }, a.email);
// Everyone who got the message, with the addresses. `m.to` has the copies at the end.
function recipientList(m) {
  const groups = [
    [T.w.to, m.to.slice(0, m.to.length - m.copies)],
    [T.w.cc, m.to.slice(m.to.length - m.copies)]
  ];
  return $(
    "dl",
    { class: "recipients", hidden: true },
    ...groups
      .filter(([, list]) => list.length)
      .flatMap(([label, list]) => [$("dt", {}, label), $("dd", {}, ...list.map(a => $("div", {}, a.name, " ", address(a))))])
  );
}

let readerKey = "";
function renderReader() {
  const c = current();
  if (!c) {
    readerKey = "";
    ui.reader.replaceChildren($("p", { class: "empty" }, T.pick));
    return;
  }
  const key = c.id + c.messages.map(m => m.id);
  if (key === readerKey) {
    renderCommands(c);
    return;
  } // a background refresh must not close the messages that were opened or move the text
  readerKey = key;
  const thread = $("div", { class: "thread" }, $("h2", {}, c.subject || T.noSubject), unsubscribeNote(c));
  c.messages.forEach((m, i) => {
    const content = $("div", { class: "content" }, $("div", { class: "note" }, T.loading));
    let filled = false;
    const toggle = on => {
      content.hidden = !on;
      article.classList.toggle("open", on);
      name.setAttribute("aria-expanded", String(on));
      if (on && !filled) {
        filled = true;
        fillMessage(m, content);
      }
    };
    const name = $("button", { class: "name" }, m.from.name);
    const recipients = recipientList(m);
    const showRecipients = e => {
      if (content.hidden) return; // the click opens the message
      e.stopPropagation();
      recipients.hidden = !recipients.hidden;
      to.setAttribute("aria-expanded", String(!recipients.hidden));
    };
    const to = $(
      "button",
      { class: "to-line", "aria-expanded": "false", onclick: showRecipients },
      $("span", {}, `${T.to} ${m.to.map(a => (a.self ? T.toMe : a.name)).join(", ")}`),
      icon("chevron")
    );
    const head = $(
      "div",
      { class: "head", onclick: e => !e.target.matches(".address") && toggle(content.hidden) },
      $("span", { class: "av", "aria-hidden": "true" }, initials(m.from.name)),
      $("div", { class: "from" }, name, address(m.from)),
      $("time", {}, fFull(m.date)),
      m.to.length ? to : null
    );
    const forwarded = $("div", { class: "forwarded", "data-id": m.headerId }, icon("forward"), $("span"));
    const article = $("article", { class: "msg" + (m.mine ? " mine" : "") }, head, recipients, forwarded, content);
    thread.append(article);
    toggle(m.id === ((state.results && state.hits.get(c.id)) || c.last.id));
  });
  thread.append(
    $(
      "div",
      { class: "answer" },
      ...(c.last.isDraft
        ? [$("button", { class: "primary", onclick: () => act.write("edit", c) }, icon("compose"), T.w.edit)]
        : [
            $("button", { class: "primary", onclick: () => act.write("replyAll", c) }, icon("replyAll"), T.replyAll),
            $("button", { class: "plain", onclick: () => act.write("reply", c) }, icon("reply"), T.reply)
          ])
    )
  );
  ui.reader.replaceChildren(renderCommands(c), thread);
  forwards.draw();
}
