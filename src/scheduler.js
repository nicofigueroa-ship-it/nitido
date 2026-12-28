// Background part: scheduled sending, the seconds to undo a sending, and follow-up reminders.
// A scheduled mail is an ordinary draft plus an entry in storage, so nothing is lost if the add-on is removed.
let queue = Promise.resolve();
const serial = fn => {
  const run = queue.then(fn);
  queue = run.catch(() => {});
  return run;
};
const getScheduled = async () => (await messenger.storage.local.get("scheduled")).scheduled || [];
const setScheduled = scheduled => messenger.storage.local.set({ scheduled });
const change = (id, props) =>
  serial(async () => setScheduled((await getScheduled()).flatMap(i => (i.id !== id ? [i] : props ? [{ ...i, ...props }] : []))));
// Changes the status only if the mail is still as it was read. Alarms can go off at the same time, and only one of
// them may send it.
const take = (item, status) =>
  serial(async () => {
    const all = await getScheduled();
    const current = all.find(i => i.id === item.id && i.status === item.status && i.at === item.at);
    if (!current) return false;
    current.status = status;
    await setScheduled(all);
    return true;
  });
const setAlarm = item => messenger.alarms.create(`send:${item.id}`, { when: Math.max(item.at, Date.now() + 1000) });

async function findDraft(item) {
  for (const query of [{ folderId: item.folderId, headerMessageId: item.draft }, { headerMessageId: item.draft }]) {
    try {
      const { messages } = await messenger.messages.query(query);
      if (messages.length) return messages[0];
    } catch {
      /* the folder is gone: look everywhere */
    }
  }
  return null;
}
const dropDraft = async item => {
  const d = await findDraft(item);
  if (d) await messenger.messages.delete([d.id], { deletePermanently: true });
};

async function schedule({ tabId, at, remindDays }) {
  const details = await messenger.compose.getComposeDetails(tabId);
  const { messages } = await messenger.compose.saveMessage(tabId, { mode: "draft" });
  if (!messages?.length) throw new Error("The draft was not saved");
  const to = [details.to, details.cc, details.bcc]
    .flat()
    .filter(Boolean)
    .map(x => (typeof x === "string" ? x : ""));
  const item = {
    id: crypto.randomUUID(),
    at,
    remindDays,
    status: "waiting",
    subject: details.subject,
    to: to.filter(Boolean),
    draft: messages[0].headerMessageId,
    folderId: messages[0].folder?.id,
    identityId: details.identityId
  };
  await serial(async () => setScheduled([...(await getScheduled()), item]));
  await setAlarm(item);
  await messenger.tabs.remove(tabId);
}

// Opens a draft as a new message. The old draft is dropped once the new one is saved or sent.
async function openDraft(item) {
  const draft = await findDraft(item);
  if (!draft) return null;
  const tab = await messenger.compose.beginNew(draft.id, item.identityId ? { identityId: item.identityId } : {});
  await messenger.storage.session.set({ [`draft:${tab.id}`]: { draft: item.draft, folderId: item.folderId } });
  return tab;
}

// Thunderbird reports a failed sending like a good one, only without the id of a sent message.
const hasLeft = result => !!result && !result.error && (!!result.headerMessageId || result.mode === "sendLater");

// The window cannot close while it shows why the sending failed, so it is shown until that is read.
async function closeFailed(tabId) {
  for (let seconds = 0; seconds < 600; seconds++) {
    await messenger.tabs.remove(tabId).catch(() => {});
    await sleep(1000);
    if (!(await messenger.tabs.get(tabId).catch(() => null))) return;
    if (!seconds) await showNative(tabId);
  }
}

const automatic = new Set(); // compose tabs that this script is sending by itself
async function sendScheduled(item) {
  if (!(await take(item, "sending"))) return undefined;
  let tab;
  try {
    tab = await openDraft(item);
    if (!tab) return change(item.id, { status: "gone" });
    automatic.add(tab.id);
    await messenger.windows.update(tab.windowId, { state: "minimized" }).catch(() => {});
    if (item.remindDays) await messenger.storage.session.set({ [`remind:${tab.id}`]: item.remindDays });
    if (!hasLeft(await messenger.compose.sendMessage(tab.id, { mode: "sendNow" }))) throw new Error("The mail did not leave");
  } catch (e) {
    console.error(e);
    await change(item.id, { status: "failed" });
    if (tab) closeFailed(tab.id).catch(console.error); // not awaited: other mail may be due
    return undefined;
  } finally {
    if (tab) automatic.delete(tab.id);
  }
  await change(item.id, null);
}

async function runDue() {
  let ask = false;
  for (const item of await getScheduled()) {
    const what = dueAction(item);
    if (what === "send") await sendScheduled(item);
    else if (what === "missed" && (await take(item, "missed"))) ask = true;
  }
  return ask;
}
// The page asks the user about anything that did not leave, so it has to be open.
const settleDue = async () => {
  if ((await runDue()) || (await getScheduled()).some(i => i.status !== "waiting" && i.status !== "sending")) await openWindow();
};

messenger.alarms.onAlarm.addListener(a => (a.name.startsWith("send:") ? settleDue() : undefined));
async function resumeSchedule() {
  // "sending" at startup means Thunderbird closed in the middle of it: nobody knows if the mail left.
  await serial(async () =>
    setScheduled((await getScheduled()).map(i => (i.status === "sending" ? { ...i, status: "unsure" } : i)))
  );
  for (const item of await getScheduled()) if (item.status === "waiting" && item.at > Date.now()) await setAlarm(item);
  await sleep(12000); // accounts and network first
  await settleDue();
}
messenger.runtime.onStartup.addListener(resumeSchedule);
messenger.runtime.onInstalled.addListener(resumeSchedule);

const scheduleActions = {
  async send(item) {
    await sendScheduled(item);
  },
  async cancel(item) {
    await messenger.alarms.clear(`send:${item.id}`);
    await change(item.id, null);
  },
  async move(item, at) {
    await change(item.id, { at, status: "waiting" });
    await setAlarm({ ...item, at });
  },
  async edit(item) {
    await this.cancel(item);
    const tab = await openDraft(item);
    if (tab) await openWriter(tab);
  }
};

// ---------- compose windows ----------
const undoable = new Map();
messenger.compose.onBeforeSend.addListener(async tab => {
  if (automatic.has(tab.id)) return {};
  const isWritten = sending.has(tab.id); // in Nítido's window, which comes back by itself after "undo"
  if (isWritten) showIfSlow(tab.id, 0);
  const { windowId } = await messenger.storage.session.get("windowId");
  const { undoSeconds = 10 } = (await messenger.storage.local.get("prefs")).prefs || {};
  if (windowId === undefined || !undoSeconds) return {}; // the button to undo is in Nítido's window
  await messenger.windows.update(tab.windowId, { state: "minimized" }).catch(() => {});
  await messenger.windows.update(windowId, { focused: true }).catch(() => {});
  if (isWritten) showIfSlow(tab.id, undoSeconds * 1000);
  const undone = await new Promise(resolve => {
    undoable.set(tab.id, resolve);
    setTimeout(resolve, undoSeconds * 1000, false);
    messenger.storage.session.set({ undo: { tabId: tab.id, until: Date.now() + undoSeconds * 1000 } });
  });
  undoable.delete(tab.id);
  if (!undone) return {};
  if (!isWritten) await messenger.windows.update(tab.windowId, { state: "normal", focused: true }).catch(() => {});
  return { cancel: true };
});

const forgetTab = tabId => messenger.storage.session.remove([`remind:${tabId}`, `draft:${tabId}`]);
messenger.compose.onAfterSend.addListener(async (tab, info) => {
  if (!hasLeft(info)) return;
  await messenger.storage.session.set({ sent: info.messages.map(m => m.id) });
  const { [`remind:${tab.id}`]: days, [`draft:${tab.id}`]: old } = await messenger.storage.session.get([
    `remind:${tab.id}`,
    `draft:${tab.id}`
  ]);
  await forgetTab(tab.id);
  if (old) await dropDraft(old);
  if (days && info.headerMessageId)
    await serial(async () => {
      const { reminders = {} } = await messenger.storage.local.get("reminders");
      const at = new Date();
      at.setDate(at.getDate() + days);
      at.setHours(MORNING, 0, 0, 0);
      await messenger.storage.local.set({ reminders: { ...reminders, [info.headerMessageId]: at.getTime() } });
    });
});
messenger.compose.onAfterSave.addListener(async (tab, info) => {
  if (info.error || info.mode === "autoSave") return;
  const { [`draft:${tab.id}`]: old } = await messenger.storage.session.get(`draft:${tab.id}`);
  if (!old) return;
  await messenger.storage.session.remove(`draft:${tab.id}`);
  if (info.messages[0]?.headerMessageId !== old.draft) await dropDraft(old);
});

async function onScheduleMessage(m) {
  if (m.undoSend) return void undoable.get(m.undoSend)?.(true);
  if (m.schedule) return schedule(m.schedule);
  const item = (await getScheduled()).find(i => i.id === m.id);
  if (item) await scheduleActions[m.scheduled](item, m.at);
  return undefined;
}
