// State, loading and keyboard of the main page. What it draws is in nav.js, list.js, reader.js and settings.js.
const VIEWS = {
  inbox: { icon: "inbox", filter: c => (c.inInbox || c.back === "followUp") && !c.snoozed },
  flagged: { icon: "flag", filter: c => c.flagged },
  later: { icon: "later", filter: c => c.snoozed } // only listed while there is something in it
};
const FOLDER_ICONS = { sent: "send", drafts: "drafts", archives: "archive", trash: "remove", junk: "junk" };

const state = {
  accounts: [],
  view: "inbox",
  inbox: null, // the inbox of one account, or null for all of them together
  folder: null, // any other folder
  days: 60,
  shown: 100,
  conversations: [], // the ones of the open view
  all: [], // the ones of every account, and of each inbox
  inboxes: new Map(),
  results: null,
  query: "",
  openId: null,
  checked: new Set(),
  found: null,
  hits: new Map(),
  ignored: new Set(),
  hiddenIds: new Set(),
  postponed: { snoozed: {}, reminders: {}, scheduled: [] },
  prefs: {
    pane: true,
    undoSeconds: 10,
    narrow: false,
    main: true,
    classicButton: true,
    searchText: true,
    ownWriter: true,
    allAccounts: true,
    images: [],
    done: {},
    expanded: {},
    folderOrder: {}
  },
  loading: true
};
const ui = {};
const bodies = new Map();
const getBody = id => {
  if (!bodies.has(id))
    bodies.set(
      id,
      backend.body(id).catch(e => {
        bodies.delete(id);
        throw e;
      })
    );
  return bodies.get(id);
};

const allInboxes = () => state.accounts.flatMap(a => a.folders.filter(f => f.use === "inbox"));
// The same mail can be in two inboxes, so each one has its own conversations. Sent mail completes them.
function inboxOf(folder, messages) {
  const account = accountOf(folder.id);
  const isOwn = m => m.from.email === account.email || account.folders.some(f => f.id === m.folder);
  return addLater(buildConversations(messages.filter(m => m.mine || m.folder === folder.id))).filter(
    c => c.messages.some(m => m.folder === folder.id) || isOwn(c.last)
  );
}
const showInbox = () => (state.conversations = (state.inbox && state.inboxes.get(state.inbox.id)) || state.all);

let loadTicket = 0;
async function load() {
  const ticket = ++loadTicket;
  const { folder, days } = state;
  const [messages, inFolder] = await Promise.all([backend.load({ days }), folder && backend.load({ folderId: folder.id, days })]);
  if (ticket !== loadTicket) return;
  state.all = addLater(buildConversations(messages));
  state.inboxes = new Map(allInboxes().map(f => [f.id, inboxOf(f, messages)]));
  if (!state.folder) showInbox();
  else if (state.folder === folder) state.conversations = addLater(buildConversations(inFolder));
  else return; // another folder was opened meanwhile, and its mail is on the way
  state.loading = false;
  if (state.query) runSearch();
  else render(true);
}
function runSearch() {
  if (mailIndex.ready) {
    // Snoozed mail is found too, with its original date.
    state.found = mailIndex.search(state.query, state.ignored);
    state.results = state.found.results.map(r => r.c);
    state.hits = new Map(state.found.results.map(r => [r.c.id, r.hit]));
  }
  render(true);
}
let searchTimer;
function setQuery(text, now) {
  state.query = text.trim();
  if (ui.search.value !== text) ui.search.value = text;
  state.shown = 100;
  clearTimeout(searchTimer);
  if (!state.query) {
    state.results = state.found = null;
    state.ignored.clear();
    render(true);
    return;
  }
  state.results ||= [];
  searchTimer = setTimeout(runSearch, now ? 0 : 120);
}
let reloadTimer;
const reload = () => {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => load().catch(fail), 400);
};
const fail = e => {
  console.error(e);
  state.loading = false;
  toast(T.error);
};

function visible() {
  const source = state.results || state.conversations.filter(state.folder ? () => true : VIEWS[state.view].filter);
  const list = source.filter(c => !state.hiddenIds.has(c.id));
  const best = state.results && state.found ? state.found.best.map(r => r.c) : [];
  return best.length ? [...best.filter(c => list.includes(c)), ...list.filter(c => !best.includes(c))] : list;
}
const current = () => (state.results || state.conversations).find(c => c.id === state.openId);

function build() {
  document.documentElement.lang = LANG;
  ui.app = document.getElementById("app");
  ui.search = $("input", {
    type: "search",
    placeholder: T.search,
    "aria-label": T.search,
    onfocus: () => mailIndex.refresh().catch(e => console.error(e)),
    oninput: () => setQuery(ui.search.value),
    onkeydown: e => {
      if (e.key === "Enter" || e.key === "ArrowDown") {
        e.preventDefault();
        ui.rows.querySelector(".row")?.focus();
      }
      if (e.key === "Escape") {
        setQuery("");
        ui.search.blur();
      }
    }
  });
  ui.pane = iconButton("pane", "", () => {
    state.prefs.pane = !state.prefs.pane;
    savePrefs();
    render();
  });
  ui.ownWindow = iconButton("window", T.ownWindow, () => backend.ownWindow().catch(fail));
  ui.ownWindow.hidden = true;
  ui.nav = $("nav", { "aria-label": T.folders });
  ui.main = $("main");
  ui.list = $("section", { class: "list" });
  ui.reader = $("section", { class: "reader" });
  ui.main.append(ui.list, ui.reader);
  ui.app.append(
    $(
      "header",
      {},
      $(
        "div",
        {},
        iconButton("menu", T.menu, () => {
          state.prefs.narrow = !state.prefs.narrow;
          savePrefs();
          renderNav();
        }),
        $("span", { class: "brand" }, "Nítido")
      ),
      $("div", { class: "search" }, icon("search"), ui.search),
      $("div", {}, ui.ownWindow, ui.pane, iconButton("more", T.m.open, openMenu))
    ),
    ui.nav,
    ui.main
  );
}

function render(keepReader) {
  const c = current();
  if (state.openId && !c) state.openId = null;
  renderNav();
  renderList();
  if (!keepReader || !c) renderReader();
  else renderCommands(c);
}

// Opens a view, or a folder of an account. An inbox is a view too: it shows the answers sent from any folder.
function go(view, place = null) {
  const inbox = place?.use === "inbox" ? place : null;
  const folder = inbox ? null : place;
  Object.assign(state, { view, inbox, folder, openId: null, shown: 100, results: null, found: null, query: "" });
  state.ignored.clear();
  state.checked.clear();
  ui.search.value = "";
  if (folder) {
    state.loading = true;
    state.conversations = [];
  } else showInbox();
  render();
  if (folder) load().catch(fail);
}
// Where Nítido opens: all the inboxes together or, without that section, the first one.
const goHome = () => go("inbox", state.prefs.allAccounts ? null : allInboxes()[0]);

function open(c) {
  state.openId = c.id;
  if (c.unread) act.read([c], true);
  else renderList();
  renderReader();
}
function close() {
  state.openId = null;
  renderList();
  renderReader();
}

document.addEventListener("keydown", e => {
  if (
    e.key.toLowerCase() === "a" &&
    e.ctrlKey &&
    !e.altKey &&
    !e.shiftKey &&
    !document.querySelector("dialog[open]") &&
    !e.target.matches("input:not([type=checkbox])")
  ) {
    e.preventDefault();
    return selectAll();
  }
  if (e.key === "F5") {
    e.preventDefault();
    return void checkMail();
  }
  if (
    document.querySelector("dialog[open]") ||
    e.target.matches("input:not([type=checkbox]), select") ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey
  )
    return;
  const list = visible(),
    c = current(),
    i = list.indexOf(c);
  const move = step => {
    const n = list[c ? i + step : 0];
    if (n) {
      open(n);
      ui.rows.querySelector(".open")?.scrollIntoView({ block: "nearest" });
    }
  };
  const keys = {
    j: () => move(1),
    k: () => move(-1),
    "/": () => ui.search.focus(),
    c: () => act.write("new"),
    Escape: close,
    e: () => c && act.archive([c]),
    r: () => c && act.write("reply", c),
    a: () => c && act.write("replyAll", c),
    s: () => c && act.flag(c),
    v: () => {
      const some = list.filter(x => state.checked.has(x.id));
      if (some.length || c) openMove(some.length ? some : [c]);
    },
    p: () => {
      const some = list.filter(x => state.checked.has(x.id));
      if (some.length || c) openSnooze(some.length ? some : [c]);
    },
    Delete: () => c && act.remove([c])
  };
  if (keys[e.key]) {
    e.preventDefault();
    keys[e.key]();
  }
});
addEventListener("pagehide", commit);
let wasSmall = innerWidth <= 820;
addEventListener("resize", () => {
  const s = innerWidth <= 820;
  if (s !== wasSmall) {
    wasSmall = s;
    renderList();
    const c = current();
    if (c) renderCommands(c);
  }
});

(async () => {
  build();
  Object.assign(state.prefs, await backend.prefs());
  const inTab = await backend.inTab();
  ui.ownWindow.hidden = !inTab;
  if (inTab && state.prefs.main) return void backend.ownWindow(); // this tab is about to be replaced by the window
  state.accounts = await backend.accounts();
  state.postponed = await backend.postponed();
  goHome();
  await load();
  backend.onPostponed(
    () => refreshLater().catch(fail),
    showSending,
    kept => toast(kept ? T.w.kept : T.w.discarded)
  );
  askAboutMissed();
  backend.onChange((removed, added, accounts) => {
    if (accounts) {
      state.accounts = accounts;
      renderNav();
    }
    if (mailIndex.ready) {
      mailIndex.remove(removed);
      mailIndex.add(added);
      mailIndex.read();
      forwards.add(added).catch(e => console.error(e));
    }
    reload();
  });
  let shown = 0;
  mailIndex
    .start(state.prefs.searchText, () => {
      // While mail is being read, open results are refreshed at most every two seconds.
      if (state.query && (!mailIndex.reading || Date.now() - shown > 2000)) {
        shown = Date.now();
        runSearch();
      }
    })
    .then(list => forwards.start(list))
    .catch(e => console.error(e));
})().catch(fail);
