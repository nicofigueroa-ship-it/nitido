// The left side: views, accounts and their folders.
const folderName = f => T[f.use] || f.name;
const accountOf = folderId => state.accounts.find(a => a.folders.some(f => f.id === folderId)) || state.accounts[0];
// Rules are Thunderbird's message filters. An add-on cannot open that window, only the page with its button.
const openRules = () =>
  backend.openAccount(accountOf((state.folder || state.inbox)?.id || current()?.last.folder).id).catch(fail);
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
  const isNew = c => VIEWS.inbox.filter(c) && (c.unread || c.back === "followUp") && !state.hiddenIds.has(c.id);
  const count = {
    inbox: state.all.filter(isNew).length,
    later: state.all.filter(VIEWS.later.filter).length + state.postponed.scheduled.length
  };
  const unread = folder => state.inboxes.get(folder?.id)?.filter(isNew).length;
  const place = state.folder || state.inbox;
  // Without the section of all accounts, what was left for later still needs a place while there is something in it.
  const isShown = view => (view === "later" ? count.later || (state.view === view && !place) : state.prefs.allAccounts);
  const scroll = ui.nav.scrollTop;
  ui.nav.replaceChildren(
    $(
      "button",
      { class: "primary", title: T.compose, onclick: () => act.write("new") },
      icon("compose"),
      $("span", {}, T.compose)
    ),
    ...Object.entries(VIEWS)
      .filter(([k]) => isShown(k))
      .map(([k, v]) => item(T[k], v.icon, !place && state.view === k, count[k], () => go(k))),
    ...state.accounts.flatMap((a, i) => {
      const isOpen = state.prefs.expanded[a.id] ?? i === 0;
      const inbox = a.folders.find(f => f.use === "inbox");
      const isTwice = state.accounts.length === 1 && state.prefs.allAccounts; // its inbox is the one above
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
        !isOpen && unread(inbox) ? $("b", {}, String(unread(inbox))) : null,
        icon("chevron")
      );
      openOnDrag(head, () => !isOpen && head.click());
      return [
        head,
        ...(isOpen ? a.folders.filter(f => f !== inbox || !isTwice) : []).map(f => {
          const el = item(
            folderName(f),
            FOLDER_ICONS[f.use] || (f.use === "inbox" ? "inbox" : "folder"),
            place?.id === f.id,
            unread(f),
            () => go("inbox", f)
          );
          if (f.depth) el.style.paddingLeft = `${10 + Math.min(f.depth, 4) * 14}px`;
          acceptDrop(el, f);
          return el;
        })
      ];
    }),
    $(
      "div",
      { class: "end" },
      state.accounts.length > 0 && item(T.w.rules, "filter", false, 0, openRules),
      item(T.w.signatures, "signature", false, 0, () => openSignatures().catch(fail)),
      !state.prefs.main
        ? item(T.toNew, "window", false, 0, () => setMain(true))
        : state.prefs.classicButton && item(T.toClassic, "classic", false, 0, () => setMain(false)),
      item(T.settings, "settings", false, 0, openSettings)
    )
  );
  ui.nav.scrollTop = scroll;
}
