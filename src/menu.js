// The one menu that replaces the classic menu bar: grouped, searchable, opened with its button, Alt or F10.
// `words` are extra terms, mostly the names the commands had in the classic menus.
function commands() {
  const checked = visible().filter(c => state.checked.has(c.id));
  const c = current();
  const picked = checked.length ? checked : c ? [c] : [];
  const some = picked.length > 0,
    one = picked.length === 1 ? picked[0] : null;
  const inJunk = state.folder?.use === "junk";
  const list = visible().slice(0, state.shown),
    unread = list.filter(x => x.unread);
  const classic = space => () => backend.openClassic(space).catch(fail);
  const M = T.m;
  return [
    {
      group: some && !one ? `${picked.length} ${T.selected}` : M.conversation,
      items: [
        { label: T.replyAll, icon: "replyAll", key: "A", on: one, hidden: true, run: () => act.write("replyAll", one) },
        { label: T.reply, icon: "reply", key: "R", on: one, hidden: true, run: () => act.write("reply", one) },
        { label: T.forward, icon: "forward", on: one, hidden: true, run: () => act.write("forward", one) },
        { label: T.archive, icon: "archive", key: "E", on: some, hidden: true, run: () => act.archive(picked) },
        { label: T.remove, icon: "remove", key: M.del, on: some, hidden: true, run: () => act.remove(picked) },
        inTrash() && {
          label: T.restore,
          icon: "restore",
          on: some,
          hidden: true,
          words: M.restoreWords,
          run: () => act.restore(picked)
        },
        { label: T.markRead, icon: "read", on: some, hidden: true, run: () => act.read(picked, true) },
        { label: T.markUnread, icon: "unread", on: some, hidden: true, run: () => act.read(picked, false) },
        { label: T.l.snooze, icon: "snooze", key: "P", on: some, hidden: true, run: () => openSnooze(picked) },
        { label: M.move, icon: "move", key: "V", on: some, words: M.moveWords, run: () => openMove(picked) },
        { label: inJunk ? M.notJunk : M.junk, icon: "junk", on: some, words: "spam", run: () => act.junk(picked, !inJunk) },
        {
          label: M.save,
          icon: "save",
          on: one,
          words: M.saveWords,
          run: () => backend.saveMessage(one.last.id, one.subject).catch(fail)
        },
        { label: M.native, icon: "print", on: one, words: M.nativeWords, run: () => backend.openNative(one.last.id).catch(fail) }
      ].filter(Boolean)
    },
    {
      group: M.list,
      items: [
        {
          label: T.compose,
          icon: "compose",
          key: "C",
          on: true,
          hidden: true,
          words: M.composeWords,
          run: () => act.write("new")
        },
        { label: T.checkMail, icon: "sync", key: "F5", on: !state.checking, words: M.checkWords, run: checkMail },
        { label: M.selectAll, icon: "selectAll", key: "Ctrl+A", on: list.length, words: M.selectWords, run: selectAll },
        { label: M.allRead, icon: "allRead", on: unread.length, run: () => act.allRead(unread) },
        {
          label: state.prefs.pane ? T.paneOff : T.paneOn,
          icon: "pane",
          on: true,
          hidden: true,
          words: M.paneWords,
          run: () => ui.pane.click()
        }
      ]
    },
    {
      group: "Thunderbird",
      items: [
        {
          label: M.filters,
          text: M.filtersText,
          icon: "filter",
          on: state.accounts.length,
          words: M.filtersWords,
          run: openRules
        },
        { label: M.calendar, icon: "calendar", on: true, words: M.calendarWords, run: classic("calendar") },
        { label: M.contacts, icon: "contacts", on: true, words: M.contactsWords, run: classic("addressbook") },
        { label: M.tasks, icon: "tasks", on: true, words: M.tasksWords, run: classic("tasks") },
        { label: M.tbSettings, icon: "wrench", on: true, words: M.tbSettingsWords, run: classic("settings") },
        { label: M.classic, text: M.classicText, icon: "window", on: true, words: M.classicWords, run: classic("mail") }
      ]
    },
    {
      group: "Nítido",
      items: [
        { label: M.shortcuts, icon: "keyboard", on: true, words: M.shortcutsWords, run: openShortcuts },
        {
          label: T.w.signatures,
          icon: "signature",
          on: true,
          words: M.signatureWords,
          run: () => openSignatures().catch(fail)
        },
        { label: T.settings, icon: "settings", on: true, words: M.settingsWords, run: openSettings }
      ]
    }
  ];
}

function selectAll() {
  visible()
    .slice(0, state.shown)
    .forEach(c => state.checked.add(c.id));
  renderList();
}

// A panel with a text box that filters the buttons below it. `fill(words)` returns what to show.
function picker(cls, placeholder, fill) {
  const input = $("input", { type: "text", placeholder, "aria-label": placeholder, autocomplete: "off", spellcheck: "false" });
  const body = $("div", { class: "options" });
  const dialog = $(
    "dialog",
    { class: "picker " + cls, "aria-label": placeholder },
    $("div", { class: "search" }, icon("search"), input),
    body
  );
  const enabled = () => [...body.querySelectorAll("button:not([disabled])")];
  const show = () =>
    body.replaceChildren(
      ...fill(fold(input.value).split(/\s+/).filter(Boolean), run => () => {
        dialog.close();
        run();
      })
    );
  input.addEventListener("input", show);
  dialog.addEventListener("keydown", e => {
    const all = enabled(),
      i = all.indexOf(document.activeElement);
    if (e.key === "ArrowDown") (all[i + 1] || all[0])?.focus();
    else if (e.key === "ArrowUp") (i > 0 ? all[i - 1] : input).focus();
    else if (e.key === "Enter" && e.target === input) all[0]?.click();
    else return;
    e.preventDefault();
  });
  show();
  showDialog(dialog, true);
  input.focus();
}
// "Configuración" is found by typing "configuracion".
const matches = (text, words) => {
  const t = fold(text);
  return words.every(w => t.includes(w));
};

function openMenu() {
  if (document.querySelector("dialog[open]")) return;
  const groups = commands();
  picker("menu", T.m.find, (words, then) => {
    const shown = groups
      .map(g => [
        g.group,
        g.items.filter(i => (words.length ? matches(`${i.label} ${i.text || ""} ${i.words || ""}`, words) : !i.hidden))
      ])
      .filter(g => g[1].length);
    if (!shown.length) return [$("p", { class: "empty" }, T.m.nothing)];
    return shown.map(([name, items]) =>
      $(
        "section",
        {},
        $("h3", {}, name),
        ...items.map(i =>
          $(
            "button",
            { class: "option-row", disabled: !i.on, onclick: then(i.run) },
            icon(i.icon),
            $("span", {}, i.label, i.text ? $("small", {}, i.text) : null),
            i.key ? $("kbd", {}, i.key) : null
          )
        )
      )
    );
  });
}

function openMove(convs) {
  picker("move", T.m.moveTo, (words, then) => {
    const shown = state.accounts
      .map(a => [a, a.folders.filter(f => f.id !== state.folder?.id && matches(`${folderName(f)} ${f.name} ${a.name}`, words))])
      .filter(x => x[1].length);
    if (!shown.length) return [$("p", { class: "empty" }, T.m.nothing)];
    return shown.map(([a, folders]) =>
      $(
        "section",
        {},
        $("h3", {}, a.name),
        ...folders.map(f => {
          const el = $(
            "button",
            { class: "option-row", onclick: then(() => act.move(convs, f)) },
            icon(FOLDER_ICONS[f.use] || (f.use === "inbox" ? "inbox" : "folder")),
            $("span", {}, folderName(f))
          );
          if (f.depth && !words.length) el.style.paddingLeft = `${10 + Math.min(f.depth, 4) * 14}px`;
          return el;
        })
      )
    );
  });
}

function openShortcuts() {
  const dialog = $(
    "dialog",
    { "aria-label": T.m.shortcuts },
    $("h2", {}, T.m.shortcuts),
    $("dl", {}, ...T.m.keys.flatMap(([k, text]) => [$("dt", {}, $("kbd", {}, k)), $("dd", {}, text)])),
    $("div", { class: "actions" }, $("button", { class: "plain", onclick: () => dialog.close() }, T.close))
  );
  showDialog(dialog);
}

// Alt on its own, like the menu bar in Windows. Alt+Tab and Alt+key combinations do not count.
let altAlone = false;
addEventListener("keydown", e => {
  altAlone = e.key === "Alt" && !e.ctrlKey && !e.shiftKey;
  if (e.key === "F10" && !e.shiftKey) {
    e.preventDefault();
    openMenu();
  }
});
addEventListener("keyup", e => {
  if (e.key === "Alt" && altAlone) {
    e.preventDefault();
    openMenu();
  }
  altAlone = false;
});
addEventListener("blur", () => {
  altAlone = false;
});
addEventListener("mousedown", () => {
  altAlone = false;
});
