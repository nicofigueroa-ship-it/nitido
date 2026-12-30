// Background part of the window to write in: opens it over Thunderbird's own compose window, which stays minimized,
// and ends it when the message is sent, scheduled, kept as a draft or discarded.
// An entry write:<compose tab> in the session storage says which windows belong together.
const WRITE_SIZE = { width: 920, height: 720 };
const writeKey = tabId => `write:${tabId}`;
const getWriting = async tabId => (await messenger.storage.session.get(writeKey(tabId)))[writeKey(tabId)];
const setWriting = (tabId, entry) => messenger.storage.session.set({ [writeKey(tabId)]: entry });
const stopWriting = tabId => messenger.storage.session.remove(writeKey(tabId));
async function findWriting(test) {
  for (const [key, entry] of Object.entries(await messenger.storage.session.get(null)))
    if (key.startsWith("write:") && test(entry)) return { tabId: Number(key.slice(6)), ...entry };
  return null;
}

const begin = {
  new: (_, details = {}) => messenger.compose.beginNew(details),
  reply: id => messenger.compose.beginReply(id, "replyToSender"),
  replyAll: id => messenger.compose.beginReply(id, "replyToAll"),
  forward: id => messenger.compose.beginForward(id),
  async edit(id) {
    const { headerMessageId, folder } = await messenger.messages.get(id);
    return openDraft({ draft: headerMessageId, folderId: folder.id });
  }
};
// Thunderbird's own window stays for what Nítido's cannot do: plain text and encrypted or signed mail.
async function openWriter(tab, again) {
  const { ownWriter = true } = (await messenger.storage.local.get("prefs")).prefs || {};
  if (!ownWriter) return;
  await messenger.windows.update(tab.windowId, { state: "minimized" });
  const { isPlainText, selectedEncryptionTechnology: secret } = await messenger.compose.getComposeDetails(tab.id);
  if (isPlainText || secret?.encryptBody || secret?.signMessage) return showNative(tab.id);
  const { writeSize = WRITE_SIZE } = await messenger.storage.local.get("writeSize");
  const w = await messenger.windows.create({
    type: "popup",
    url: `write.html?tab=${tab.id}${again ? "&again" : ""}`,
    // Some systems open a window tiny before it gets its size, and that size may have been the one kept.
    width: Math.max(writeSize.width, 480),
    height: Math.max(writeSize.height, 360)
  });
  await setWriting(tab.id, { windowId: w.id, nativeId: tab.windowId });
}
async function showNative(tabId) {
  const tab = await messenger.tabs.get(tabId).catch(() => null);
  if (tab) await messenger.windows.update(tab.windowId, { state: "normal", focused: true });
}

// Closes Nítido's window and leaves only Thunderbird's.
async function handOver(tabId) {
  const entry = await getWriting(tabId);
  await stopWriting(tabId);
  if (entry) await messenger.windows.remove(entry.windowId).catch(() => {});
}
// After the seconds to undo, Thunderbird may still ask something, and its window is minimized. So it is shown when a
// question is expected, and in any case when the sending takes long.
const SLOW_TIME = 12000;
const sending = new Map(); // compose tab -> { asks, timer }
function showIfSlow(tabId, undoTime) {
  const s = sending.get(tabId);
  clearTimeout(s.timer);
  s.timer = setTimeout(() => showNative(tabId).catch(e => console.error(e)), undoTime + (s.asks ? 0 : SLOW_TIME));
}
async function sendWritten(tabId, asks) {
  await handOver(tabId);
  sending.set(tabId, { asks });
  let sent;
  try {
    sent = await messenger.compose.sendMessage(tabId, { mode: "default" });
  } catch {
    sent = null; // the user stopped it, with "undo" or in that question
  }
  clearTimeout(sending.get(tabId).timer);
  sending.delete(tabId);
  if (hasLeft(sent)) return;
  if (sent) return showNative(tabId); // it failed, and Thunderbird explains why in its window
  const tab = await messenger.tabs.get(tabId).catch(() => null);
  if (tab) await openWriter(tab, true);
}

const writeActions = {
  async open({ kind, id, details }) {
    const tab = await begin[kind](id, details);
    if (tab) await openWriter(tab);
  },
  send: ({ tabId, asks }) => sendWritten(tabId, asks),
  async schedule({ tabId, at, remindDays }) {
    const entry = await getWriting(tabId);
    await stopWriting(tabId);
    try {
      await schedule({ tabId, at, remindDays });
    } catch (e) {
      await setWriting(tabId, entry);
      throw e;
    }
    await messenger.windows.remove(entry.windowId);
  },
  async classic({ tabId }) {
    await handOver(tabId);
    await showNative(tabId);
  },
  async discard({ tabId, draftId }) {
    await handOver(tabId);
    await messenger.tabs.remove(tabId);
    if (draftId) await messenger.messages.delete([draftId], { deletePermanently: false });
    await messenger.storage.session.set({ drafted: { kept: false, at: Date.now() } });
  },
  // The window was closed. What was written stays as a draft.
  async close({ tabId, details = {}, keep }) {
    if (!(await getWriting(tabId))) return;
    await stopWriting(tabId);
    if (keep) {
      if (Object.keys(details).length) await messenger.compose.setComposeDetails(tabId, details);
      await messenger.compose.saveMessage(tabId, { mode: "draft" });
      await messenger.storage.session.set({ drafted: { kept: true, at: Date.now() } });
    }
    await messenger.tabs.remove(tabId);
  }
};
messenger.windows.onRemoved.addListener(async id => {
  await sleep(1500); // the page says goodbye by itself; this is for when it could not
  const lost = await findWriting(e => e.windowId === id);
  if (lost) await writeActions.close({ tabId: lost.tabId, keep: true });
});
// Someone closed Thunderbird's window from the taskbar, which asks whether to keep the draft.
messenger.tabs.onRemoved.addListener(async tabId => {
  if (await getWriting(tabId)) await handOver(tabId);
});
// Two windows must not show the same message at once.
messenger.windows.onFocusChanged.addListener(async id => {
  const entry = await findWriting(e => e.nativeId === id);
  if (!entry) return;
  await messenger.windows.update(id, { state: "minimized" });
  await messenger.windows.update(entry.windowId, { focused: true });
});
