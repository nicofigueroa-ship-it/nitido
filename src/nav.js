// The left side: views, accounts and their folders.
const folderName = f => T[f.use] || f.name;
const accountOf = folderId => state.accounts.find(a => a.folders.some(f => f.id === folderId)) || state.accounts[0];
function renderNav() {
  ui.app.classList.toggle("narrow", state.prefs.narrow);
  const item = (label, iconName, on, count, onclick) =>
    $(
      "button",
      { class: "nav" + (on ? " on" : ""), title: label, "aria-current": on && "page", onclick },
      icon(iconName),
      $("span", {}, label),
      count ? $("b", {}, String(count)) : null
    );
  const base = state.folder ? null : state.conversations.filter(c => !state.hiddenIds.has(c.id));
  if (base)
    ui.counts = {
      inbox: base.filter(c => VIEWS.inbox.filter(c) && (c.unread || c.back === "followUp")).length,
      toReply: base.filter(VIEWS.toReply.filter).length,
      waiting: base.filter(VIEWS.waiting.filter).length,
      later: base.filter(VIEWS.later.filter).length + state.postponed.scheduled.length
    };
  const scroll = ui.nav.scrollTop;
  ui.nav.replaceChildren(
    $(
      "button",
      { class: "primary", title: T.compose, onclick: () => backend.compose().catch(fail) },
      icon("compose"),
      $("span", {}, T.compose)
    ),
    ...Object.entries(VIEWS)
      .filter(([k]) => k !== "later" || ui.counts?.later || (state.view === k && !state.folder))
      .map(([k, v]) => item(T[k], v.icon, !state.folder && state.view === k, ui.counts?.[k], () => go(k))),
    ...state.accounts.flatMap((a, i) => {
      const isOpen = state.prefs.expanded[a.id] ?? i === 0;
      const head = $(
        "button",
        {
          class: "account" + (isOpen ? " open" : ""),
          title: a.name,
          "aria-expanded": String(isOpen),
          onclick: () => {
            state.prefs.expanded[a.id] = !isOpen;
            savePrefs();
            renderNav();
          }
        },
        $("span", {}, a.name),
        icon("chevron")
      );
      return [
        head,
        ...(isOpen ? a.folders : [])
          .filter(f => f.use !== "inbox" || state.accounts.length > 1)
          .map(f => {
            const el = item(
              folderName(f),
              FOLDER_ICONS[f.use] || (f.use === "inbox" ? "inbox" : "folder"),
              state.folder?.id === f.id,
              0,
              () => go(state.view, f)
            );
            if (f.depth) el.style.paddingLeft = `${10 + Math.min(f.depth, 4) * 14}px`;
            return el;
          })
      ];
    }),
    $(
      "div",
      { class: "end" },
      !state.prefs.main
        ? item(T.toNew, "window", false, 0, () => setMain(true))
        : state.prefs.classicButton && item(T.toClassic, "classic", false, 0, () => setMain(false)),
      item(T.settings, "settings", false, 0, openSettings)
    )
  );
  ui.nav.scrollTop = scroll;
}
