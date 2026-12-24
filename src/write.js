// The window to write in. What the user types is copied at once to the message in Thunderbird, and saved as a
// draft a few seconds later, so nothing is lost if this window, or Thunderbird, closes.
const COPY_AFTER = 400;
const SAVE_AFTER = 4000;
const message = { identityId: "", attachments: [], days: 0, draftId: null, subject: "" };
const ui = {};
let touched = false; // by the user, not by this script
let leaving = false; // the message was handed over: closing this window means nothing any more

// ---------- keeping the message in Thunderbird up to date ----------
const changed = new Set();
let copyTimer, saveTimer;
let work = Promise.resolve();
const inOrder = fn => {
  const run = work.then(fn);
  work = run.catch(() => {});
  return run;
};
function collect() {
  const details = {};
  for (const f of ["to", "cc", "bcc"]) if (changed.has(f)) details[f] = ui[f].get();
  if (changed.has("subject")) details.subject = ui.subject.value;
  if (changed.has("body")) details.body = ui.editor.get();
  changed.clear();
  return details;
}
const copy = () =>
  inOrder(async () => {
    clearTimeout(copyTimer);
    if (changed.size) await drafts.set(collect());
  });
async function save() {
  clearTimeout(saveTimer);
  await copy();
  await inOrder(async () => {
    message.draftId = await drafts.save();
  });
  say(T.w.saved(fTime(Date.now())));
}
function change(what) {
  touched = true;
  if (what) changed.add(what);
  clearTimeout(copyTimer);
  clearTimeout(saveTimer);
  copyTimer = setTimeout(() => copy().catch(fail), COPY_AFTER);
  saveTimer = setTimeout(() => save().catch(fail), SAVE_AFTER);
}

function say(text, problem) {
  ui.status.textContent = text;
  ui.status.classList.toggle("problem", !!problem);
}
const fail = e => {
  console.error(e);
  say(T.error, true);
};

// ---------- leaving ----------
// Hands the message over to writer.js, which closes this window. If that fails, one can keep writing.
async function leave(how) {
  leaving = true;
  clearTimeout(saveTimer);
  try {
    await copy();
    await how();
  } catch (e) {
    leaving = false;
    fail(e);
  }
}
const isAddressed = () => ["to", "cc", "bcc"].some(f => ui[f].get().length);
// What Thunderbird would refuse, told here where it can be corrected.
function isReady() {
  for (const f of ["to", "cc", "bcc"]) ui[f].accept();
  const wrong = ["to", "cc", "bcc"].find(f => ui[f].wrong);
  if (wrong || !isAddressed()) {
    say(wrong ? T.w.wrongAddress : T.l.noRecipient, true);
    ui[wrong || "to"].focus();
    return false;
  }
  if (!ui.subject.value.trim()) {
    if (!ui.subject.dataset.asked) {
      ui.subject.dataset.asked = "yes";
      say(T.w.askSubject, true);
      ui.subject.focus();
      return false;
    }
    ui.subject.value = T.noSubject;
    changed.add("subject");
  }
  return true;
}
const ATTACHED =
  /attach|enclos|adjunt|anex|anhang|anhäng|angehäng|anlage|beigefügt|ci-joint|pièces? jointe|allegat|curr[ií]cul|\.(pdf|docx?|xlsx?|pptx?|od[tsp]|rtf|zip)\b/i;
const forgotAttachment = () => !message.attachments.length && ATTACHED.test(`${ui.subject.value} ${ui.editor.text}`);
const send = () => !leaving && isReady() && leave(() => drafts.send(forgotAttachment()));
function openSendMenu() {
  const dialog = $("dialog", { class: "picker sendmenu", "aria-label": T.w.sendOptions });
  dialog.append(
    $(
      "div",
      { class: "options" },
      ...sendOptions({
        days: message.days,
        addressed: isAddressed(),
        async onDays(n) {
          message.days = n;
          showDays();
          await drafts.remind(n);
        },
        onTime(at, days) {
          dialog.close();
          if (isReady()) leave(() => drafts.schedule(at, days));
        }
      })
    )
  );
  showDialog(dialog, true);
}
const showDays = () => {
  ui.days.textContent = message.days ? T.w.reminder(T.l.inDays(message.days)) : "";
};

// ---------- attachments ----------
function renderAttachments() {
  ui.attachments.replaceChildren(
    ...message.attachments.map(a =>
      $(
        "span",
        { class: "file" },
        icon("attach"),
        a.name,
        $("small", {}, size(a.size)),
        $(
          "button",
          {
            "aria-label": `${T.w.remove} ${a.name}`,
            onclick: () =>
              inOrder(() => drafts.detach(a.id))
                .then(() => {
                  message.attachments = message.attachments.filter(x => x !== a);
                  renderAttachments();
                  change();
                })
                .catch(fail)
          },
          icon("dismiss")
        )
      )
    )
  );
}
const attach = files =>
  inOrder(async () => {
    for (const file of files) message.attachments.push(await drafts.attach(file));
    renderAttachments();
    change();
  }).catch(fail);

// ---------- signature and sender ----------
const isQuoted = e => e.closest("blockquote, .moz-forward-container");
const findSignature = body => [...body.querySelectorAll(".moz-signature")].find(e => !isQuoted(e));
// Replaces the signature of a message. Without one, it goes below what is being written, before any quoted mail
// that comes after.
function placeSignature(body, html) {
  const old = findSignature(body);
  if (!html) return old?.remove();
  const div = body.ownerDocument.createElement("div");
  div.className = "moz-signature";
  div.innerHTML = html;
  if (old) return old.replaceWith(div);
  const parts = [...body.children];
  const line = parts.findIndex(e => !e.matches(`${QUOTES}, .moz-forward-container`));
  const after = parts.slice(line + 1).find(e => e.matches(`${QUOTES}, .moz-forward-container`));
  if (line < 0) body.prepend(body.ownerDocument.createElement("br"), div);
  else body.insertBefore(div, after || null);
}

let own = ""; // the signature that Thunderbird put
let saved = { list: [], use: {} };
const signatureHtml = id => (id === "thunderbird" ? own : saved.list.find(s => s.id === id)?.html || "");
function renderSignatures(selected) {
  const options = [...(own ? [["thunderbird", T.w.thunderbirds]] : []), ...saved.list.map(s => [s.id, signatureName(s)])];
  ui.signature.hidden = options.length < 2;
  ui.signature.lastChild.replaceChildren(
    ...[...options, ["", T.w.noSignature]].map(([value, label]) => $("option", { value, selected: value === selected }, label))
  );
}
const setSignature = id => {
  placeSignature(ui.editor.body, signatureHtml(id));
  changed.add("body");
};
// A new message gets the signature chosen for its address. One that was already begun keeps the one it has.
function startSignature(isNew) {
  const old = findSignature(ui.editor.body);
  const text = old?.textContent.trim();
  const known = text && saved.list.find(s => $("div", {}, ...bodyOf(s.html)).textContent.trim() === text);
  own = old && !known ? old.innerHTML : "";
  let selected = known ? known.id : own ? "thunderbird" : "";
  const wanted = saved.use[message.identityId];
  if (isNew && wanted !== undefined && wanted !== selected) {
    selected = wanted;
    setSignature(wanted);
  }
  renderSignatures(selected);
}
const bodyOf = html => new DOMParser().parseFromString(html, "text/html").body.childNodes;
// Thunderbird changes its own signature with the sender, so the text is read again.
async function setSender(identityId) {
  await copy();
  await inOrder(() => drafts.set({ identityId }));
  message.identityId = identityId;
  await showText((await drafts.details()).body, true);
  change();
}

async function showText(html, isNew) {
  await ui.editor.set(html);
  startSignature(isNew);
  const quoted = !!ui.editor.body.querySelector(QUOTES);
  ui.quote.hidden = !quoted;
  ui.editor.fold(quoted);
}

// ---------- the window ----------
function build(identities) {
  document.documentElement.lang = LANG;
  for (const f of ["to", "cc", "bcc"]) ui[f] = recipientField(T.w[f], () => change(f));
  ui.subject = $("input", {
    type: "text",
    class: "about",
    spellcheck: "true",
    "aria-label": T.w.subject,
    oninput: () => {
      setTitle();
      change("subject");
    }
  });
  ui.sender = $(
    "select",
    { "aria-label": T.w.from, onchange: e => setSender(e.target.value).catch(fail) },
    ...identities.map(i => $("option", { value: i.id, selected: i.id === message.identityId }, i.label))
  );
  ui.editor = createEditor({ label: T.w.text, onInput: () => change("body"), onFiles: attach });
  ui.status = $("span", { class: "status", role: "status" });
  ui.days = $("span", { class: "status" });
  ui.attachments = $("div", { class: "files" });
  ui.quote = $(
    "button",
    {
      class: "link",
      onclick: () => {
        ui.editor.fold(false);
        ui.quote.hidden = true;
      }
    },
    T.quote
  );
  ui.signature = $(
    "label",
    { class: "pick" },
    T.w.signature,
    $("select", {
      onchange: e => {
        setSignature(e.target.value);
        change("body");
      }
    })
  );
  const pickFiles = $("input", {
    type: "file",
    multiple: true,
    hidden: true,
    onchange: () => {
      attach([...pickFiles.files]);
      pickFiles.value = "";
    }
  });
  document.body.append(
    $(
      "div",
      { class: "sendbar" },
      $(
        "div",
        { class: "split" },
        $("button", { class: "primary", title: "Ctrl+Enter", onclick: send }, icon("send"), T.w.send),
        $(
          "button",
          { class: "primary", title: T.w.sendOptions, "aria-label": T.w.sendOptions, onclick: openSendMenu },
          icon("chevron")
        )
      ),
      $("button", { class: "cmd", onclick: () => pickFiles.click() }, icon("attach"), T.w.attach),
      pickFiles,
      ui.days,
      $("div", { class: "gap" }),
      ui.status,
      iconButton("remove", T.w.discard, () => leave(() => drafts.discard(message.draftId))),
      iconButton("window", T.w.classic, () => leave(drafts.classic))
    ),
    $(
      "main",
      { class: "sheet" },
      $("div", { class: "field", hidden: identities.length < 2 }, $("span", {}, T.w.from), ui.sender),
      ui.to.row,
      ui.cc.row,
      ui.bcc.row,
      $("div", { class: "field" }, $("span", {}, T.w.subject), ui.subject),
      ui.editor.frame,
      ui.quote,
      ui.attachments,
      formatBar(ui.editor, $("div", { class: "gap" }), ui.signature)
    )
  );
}
// Copies are shown when there are any; otherwise a button brings each line.
function hideEmpty(field) {
  if (ui[field].get().length) return;
  ui[field].row.hidden = true;
  const show = $(
    "button",
    {
      class: "more",
      onclick: () => {
        ui[field].row.hidden = false;
        show.remove();
        ui[field].focus();
      }
    },
    T.w[field]
  );
  ui.to.row.append(show);
}
const setTitle = () => {
  document.title = ui.subject.value.trim() || T.w.untitled;
};

document.addEventListener("keydown", e => {
  if (!e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
  const run = { Enter: send, s: () => save().catch(fail), k: () => openLink(ui.editor) }[e.key];
  if (!run) return;
  e.preventDefault();
  run();
});
document.addEventListener("dragover", e => e.dataTransfer.types.includes("Files") && e.preventDefault());
document.addEventListener("drop", e => {
  if (!e.dataTransfer.files.length) return;
  e.preventDefault();
  attach([...e.dataTransfer.files]);
});
addEventListener("resize", () => {
  if (outerWidth < screen.availWidth) drafts.saveSize({ width: outerWidth, height: outerHeight });
});
addEventListener("pagehide", () => {
  if (leaving) return;
  const hasContent = isAddressed() || ui.subject.value.trim() || message.attachments.length || !ui.editor.isEmpty;
  drafts.close(collect(), touched && !!hasContent);
});

(async () => {
  const params = new URLSearchParams(location.search);
  const { details, attachments, identities, signatures: list, days } = await drafts.open();
  Object.assign(message, { identityId: details.identityId, attachments, days });
  saved = list;
  const both = f => [details[f] || []].flat();
  build(identities);
  for (const f of ["to", "cc", "bcc"]) ui[f].set(both(f));
  ["cc", "bcc"].forEach(hideEmpty);
  ui.subject.value = details.subject;
  setTitle();
  renderAttachments();
  showDays();
  await showText(details.body, params.has("new"));
  if (params.has("again")) touched = true; // it came back after "undo", with what was written
  if (!both("to").length) ui.to.focus();
  else ui.editor.focus();
  people = await drafts.people();
})().catch(fail);
