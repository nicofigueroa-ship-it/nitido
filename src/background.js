// Registers the space button and, unless the classic interface was chosen in Nítido's settings,
// makes Nítido the only window Thunderbird shows.
// Nothing here is kept in variables between events: Thunderbird may stop this script when it is idle.
const PAGE = messenger.runtime.getURL("app.html");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const isMain = async () => ((await messenger.storage.local.get("prefs")).prefs || {}).main !== false;
const classicWindows = () => messenger.windows.getAll({ windowTypes: ["normal"] });

async function register() {
  const own = await messenger.spaces.query({ isSelfOwned: true });
  if (own.length) return;
  await messenger.spaces.create("nitido", "app.html", { title: "Nítido", defaultIcons: "icon.svg" });
}

let opening = null;
const openWindow = () =>
  (opening ||= doOpen().finally(() => {
    opening = null;
  }));
async function doOpen() {
  const main = await isMain();
  let { windowId } = await messenger.storage.session.get("windowId");
  if (windowId !== undefined) {
    try {
      await messenger.windows.update(windowId, { focused: true });
    } catch {
      windowId = undefined;
    }
  }
  if (windowId === undefined) {
    windowId = (await messenger.windows.create({ type: "popup", url: "app.html", state: "maximized" })).id;
    await messenger.storage.session.set({ windowId });
  }
  for (const w of await classicWindows()) {
    if (main) await messenger.windows.update(w.id, { state: "minimized" });
    for (const t of await messenger.tabs.query({ windowId: w.id }))
      if (t.url?.startsWith(PAGE)) await messenger.tabs.remove(t.id);
  }
  if (!main) return;
  // The classic window starts Thunderbird's mail checks, so it gets time to finish loading before it is closed.
  await sleep(5000);
  try {
    await messenger.windows.get(windowId);
  } catch {
    return;
  } // Nítido was closed meanwhile: do not close the last window behind the user's back
  if (await isMain()) for (const w of await classicWindows()) await messenger.windows.remove(w.id).catch(() => {});
}

async function useClassic() {
  const { windowId } = await messenger.storage.session.get("windowId");
  const [w] = await classicWindows();
  if (w) await messenger.windows.update(w.id, { focused: true });
  else await messenger.windows.create({ type: "normal", state: "maximized" });
  await sleep(1500);
  if (windowId !== undefined) await messenger.windows.remove(windowId).catch(() => {});
}

// Thunderbird can only open a message from a classic window, so one is made for that moment.
async function openNative(messageId) {
  let helper;
  if (!(await classicWindows()).length) {
    await messenger.storage.session.set({ helping: true });
    helper = await messenger.windows.create({ type: "normal", state: "minimized" });
  }
  try {
    const tab = await messenger.messageDisplay.open({ messageId, location: "window" });
    if (helper) await messenger.windows.remove(helper.id);
    await messenger.windows.update(tab.windowId, { focused: true });
  } finally {
    await messenger.storage.session.remove("helping");
  }
}

// Add-ons cannot ask Thunderbird to check for mail. Thunderbird does it by itself whenever a classic window opens,
// for every account set to check at startup, and sends what waits in the outbox. So one opens minimized for a moment.
// It also shows the open folder, because that is what brings a folder on an IMAP server up to date.
const LOAD_TIME = 2000;
const CHECK_TIME = 8000;
const OUTBOX_TIME = 30000;
let checking;
async function outboxHasMail() {
  for (const { id } of await messenger.folders.query({ specialUse: ["outbox"] }))
    if ((await messenger.folders.getFolderInfo(id)).totalMessageCount) return true;
  return false;
}
const checkMail = folderId =>
  (checking ||= (async () => {
    let count = 0;
    const onMail = (_, { messages }) => void (count += messages.length);
    messenger.messages.onNewMailReceived.addListener(onMail);
    try {
      // Thunderbird asks before it sends the outbox, and that question has to be seen.
      const waiting = await outboxHasMail();
      await messenger.storage.session.set({ helping: true });
      const w = await messenger.windows
        .create({ type: "normal", state: waiting ? "normal" : "minimized" })
        .finally(() => messenger.storage.session.remove("helping"));
      try {
        await sleep(LOAD_TIME);
        if (folderId) {
          const [tab] = await messenger.tabs.query({ windowId: w.id, type: "mail" });
          if (tab) await messenger.mailTabs.update(tab.id, { displayedFolderId: folderId });
        }
        await sleep(CHECK_TIME - LOAD_TIME);
        for (let time = CHECK_TIME; waiting && time < OUTBOX_TIME && (await outboxHasMail()); time += 1000) await sleep(1000);
      } finally {
        await messenger.windows.remove(w.id).catch(() => {});
      }
      return count;
    } finally {
      messenger.messages.onNewMailReceived.removeListener(onMail);
      checking = null;
    }
  })());

// One part of classic Thunderbird next to Nítido, which stays the main interface. It closes by itself when the
// user goes back to Nítido: on Windows, Thunderbird 162 does not react to the title bar buttons of a classic
// window that an add-on opened.
async function openClassic(name) {
  await messenger.storage.session.set({ helping: true });
  try {
    await messenger.storage.session.remove("helper");
    const w = (await classicWindows())[0] || (await messenger.windows.create({ type: "normal", state: "maximized" }));
    const [space] = await messenger.spaces.query({ isBuiltIn: true, name });
    if (space) await messenger.spaces.open(space.id, w.id);
    await messenger.windows.update(w.id, { focused: true });
    await messenger.storage.session.set({ helper: w.id });
  } finally {
    await messenger.storage.session.remove("helping");
  }
}
async function closeHelper(focusedId) {
  const { windowId, helper } = await messenger.storage.session.get(["windowId", "helper"]);
  if (helper === undefined || focusedId !== windowId || !(await isMain())) return;
  const tabs = await messenger.tabs.query({ windowId: helper }).catch(() => []);
  if (tabs.some(t => t.type === "calendarEvent" || t.type === "calendarTask")) return; // may hold unsaved changes
  await messenger.storage.session.remove("helper");
  await messenger.windows.remove(helper).catch(() => {});
}

messenger.runtime.onStartup.addListener(async () => {
  for (let i = 0; i < 60 && !(await classicWindows()).length; i++) await sleep(250);
  if (await isMain()) await openWindow();
});
// An update closes every window of Nítido, also one with a message half written. Thunderbird puts it off until it
// starts again as long as someone listens here.
messenger.runtime.onUpdateAvailable.addListener(() => {});
// Starting Thunderbird again, or clicking a mail notification, opens a classic window: show Nítido instead.
messenger.windows.onCreated.addListener(async w => {
  if (w.type !== "normal" || !(await isMain())) return;
  const { helping } = await messenger.storage.session.get("helping");
  if (!helping) await openWindow();
});
messenger.windows.onFocusChanged.addListener(closeHelper);
messenger.windows.onRemoved.addListener(async id => {
  const { windowId } = await messenger.storage.session.get("windowId");
  if (id === windowId) await messenger.storage.session.remove("windowId");
});
messenger.runtime.onMessage.addListener(m => {
  if (m === "own-window") return openWindow();
  if (m?.checkMail) return checkMail(m.folderId);
  if (m === "classic") return useClassic();
  if (m?.openNative) return openNative(m.openNative);
  if (m?.openClassic) return openClassic(m.openClassic);
  if (m?.write) return writeActions[m.write](m);
  if (m?.schedule || m?.scheduled || m?.undoSend) return onScheduleMessage(m);
  return undefined;
});
register();
