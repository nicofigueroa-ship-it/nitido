// The right side: a conversation, its messages and the reply box.
function htmlFrame(html, dark, allowRemote) {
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
  const styled = /background|bgcolor/i.test(html);
  const css = doc.createElement("style");
  // Mail that brings its own background keeps a white page; the rest follows the light or dark mode.
  css.textContent =
    `:root{color-scheme:${dark && !styled ? "dark" : "light"}}html{background:${dark && !styled ? "transparent" : styled ? "#fff" : "transparent"}}` +
    `body{margin:0;font:14px/20px "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;color:${dark && !styled ? "#fff" : "#1b1b1b"};overflow-wrap:anywhere}img{max-width:100%;height:auto}.nitido-hidden{display:none!important}.nitido-quote{display:none}.show-quotes .nitido-quote{display:revert}`;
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
      frame.style.height = "0";
      frame.style.height = d.documentElement.scrollHeight + 2 + "px";
    }
  };
  frame.addEventListener("load", () => {
    fit();
    new ResizeObserver(fit).observe(frame.parentElement);
    frame.contentDocument.addEventListener("click", e => {
      const a = e.target.closest?.("a[href]");
      if (!a) return;
      e.preventDefault();
      if (/^https?:/i.test(a.href)) backend.openLink(a.href);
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

// Light text means a dark theme, whichever way it was chosen.
const isDark = () => Number(getComputedStyle(document.body).color.match(/\d+/)[0]) > 128;
const size = n => (n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
async function fillMessage(m, el, showRemote) {
  let b;
  try {
    b = await getBody(m.id);
  } catch (e) {
    return fail(e);
  }
  const out = [];
  if (b.html) {
    const f = htmlFrame(b.html, isDark(), showRemote || m.mine || state.prefs.images.includes(m.from.email));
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
    cmd("reply", T.reply, () => act.reply(c, false)),
    cmd("replyAll", T.replyAll, () => act.reply(c, true), true),
    cmd("forward", T.forward, () => backend.forward(c.last.id).catch(fail), true),
    $("div", { class: "gap" }),
    c.toReply || c.waiting || c.back === "followUp" ? iconButton("done", T.done, () => act.done(c)) : null,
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
  } // a background refresh must not wipe a half-written reply
  readerKey = key;
  const thread = $("div", { class: "thread" }, $("h2", {}, c.subject || T.noSubject), unsubscribeNote(c));
  c.messages.forEach((m, i) => {
    const content = $("div", { class: "content" }, $("div", { class: "note" }, T.loading));
    let filled = false;
    const toggle = on => {
      content.hidden = !on;
      head.setAttribute("aria-expanded", String(on));
      if (on && !filled) {
        filled = true;
        fillMessage(m, content);
      }
    };
    const head = $(
      "button",
      { class: "head", onclick: () => toggle(content.hidden) },
      $("span", { class: "av", "aria-hidden": "true" }, initials(m.from.name)),
      $("strong", {}, m.from.name),
      $("time", {}, fFull(m.date)),
      $("em", {}, `${T.to} ${m.to.map(a => (a.self ? T.toMe : a.name)).join(", ")}`)
    );
    thread.append($("article", { class: "msg" + (m.mine ? " mine" : "") }, head, content));
    toggle(m.id === ((state.results && state.hits.get(c.id)) || c.last.id));
  });
  if (!c.noReply) {
    const target = c.last.mine ? c.last.to[0]?.name : c.last.from.name;
    const text = $("textarea", { placeholder: `${T.quick} ${target || ""}`, "aria-label": `${T.quick} ${target || ""}` });
    const others = new Set([c.last.from, ...c.last.to].filter(a => !a.self).map(a => a.email)).size > 1;
    thread.append(
      $(
        "div",
        { class: "quick" },
        text,
        $(
          "div",
          {},
          iconButton("snippet", T.q.title, () => openSnippets(text, c.last.mine ? c.last.to[0] : c.last.from)),
          $("div", { class: "gap" }),
          others ? $("button", { class: "plain", onclick: () => act.reply(c, true, text.value) }, T.replyAll) : null,
          $("button", { class: "primary", onclick: () => act.reply(c, false, text.value) }, T.continue)
        )
      )
    );
  }
  ui.reader.replaceChildren(renderCommands(c), thread);
}
