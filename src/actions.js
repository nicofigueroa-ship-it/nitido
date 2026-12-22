// What the user can do with conversations, and the message at the bottom that can undo it.
let pendingAction = null;
function commit() {
  if (!pendingAction) return;
  const { run, timer } = pendingAction;
  clearTimeout(timer);
  pendingAction = null;
  ui.toast?.remove();
  Promise.resolve(run()).catch(fail);
}
// Archive and delete wait five seconds before they reach Thunderbird, so undo simply cancels them.
function withUndo(convs, text, run) {
  commit();
  const list = visible();
  const index = list.findIndex(c => c.id === state.openId);
  const ids = convs.map(c => c.id);
  ids.forEach(id => {
    state.hiddenIds.add(id);
    state.checked.delete(id);
  });
  if (ids.includes(state.openId)) {
    const next =
      list.slice(index + 1).find(c => !ids.includes(c.id)) ||
      list.slice(0, Math.max(index, 0)).findLast(c => !ids.includes(c.id));
    state.openId = state.prefs.pane && next ? next.id : null;
    renderReader();
  }
  pendingAction = { run, timer: setTimeout(commit, 5000) };
  renderList();
  renderNav();
  toast(text, () => {
    clearTimeout(pendingAction?.timer);
    pendingAction = null;
    ids.forEach(id => state.hiddenIds.delete(id));
    render();
  });
}
const settle = convs => () => convs.forEach(c => state.hiddenIds.delete(c.id));
async function checkMail() {
  if (state.checking) return;
  state.checking = true;
  renderList();
  try {
    const n = await backend.checkMail();
    toast(n ? T.newMail(n) : T.noNewMail);
  } catch (e) {
    fail(e);
  }
  state.checking = false;
  renderList();
}

const act = {
  archive(convs) {
    const ids = convs.flatMap(c => c.messages.filter(m => state.folder || m.inInbox).map(m => m.id));
    if (ids.length)
      withUndo(convs, convs.length > 1 ? `${convs.length} ${T.archivedN}` : T.archived, () =>
        backend.archive(ids).finally(settle(convs)).then(load)
      );
  },
  remove(convs) {
    const ids = convs.flatMap(c => c.messages.filter(m => state.folder || !m.mine).map(m => m.id));
    if (ids.length)
      withUndo(convs, convs.length > 1 ? `${convs.length} ${T.removedN}` : T.removed, () =>
        backend.remove(ids).finally(settle(convs)).then(load)
      );
  },
  async read(convs, read) {
    const msgs = convs.flatMap(c => (read ? c.messages.filter(m => !m.read) : c.messages.filter(m => !m.mine).slice(-1)));
    msgs.forEach(m => {
      m.read = read;
    });
    convs.forEach(c => {
      c.unread = !read;
    });
    render(true);
    await backend
      .markRead(
        msgs.map(m => m.id),
        read
      )
      .catch(fail);
  },
  async flag(c) {
    const on = !c.flagged;
    const msgs = on ? [c.last] : c.messages.filter(m => m.flagged);
    msgs.forEach(m => {
      m.flagged = on;
    });
    c.flagged = on;
    render(true);
    await backend
      .flag(
        msgs.map(m => m.id),
        on
      )
      .catch(fail);
  },
  move(convs, folder, text = T.m.moved(folderName(folder)), run) {
    const ids = convs.flatMap(c => c.messages.filter(m => m.folder !== folder.id && (state.folder || !m.mine)).map(m => m.id));
    if (ids.length)
      withUndo(convs, text, () => (run ? run(ids) : backend.move(ids, folder.id)).finally(settle(convs)).then(load));
  },
  junk(convs, on) {
    const account = accountOf(convs[0].last.folder);
    const target = account.folders.find(f => f.use === (on ? "junk" : "inbox"));
    this.move(convs, target || {}, on ? T.m.junked : T.m.unjunked, ids => backend.junk(ids, on, target?.id));
  },
  async allRead(convs) {
    const msgs = convs.flatMap(c => c.messages.filter(m => !m.read));
    const set = read => {
      msgs.forEach(m => {
        m.read = read;
      });
      convs.forEach(c => {
        c.unread = !read;
      });
      render(true);
      return backend
        .markRead(
          msgs.map(m => m.id),
          read
        )
        .catch(fail);
    };
    toast(T.m.allReadDone, () => set(false));
    await set(true);
  },
  done(c) {
    const key = c.last.headerId;
    const was = { toReply: c.toReply, waiting: c.waiting, back: c.back };
    const old = Date.now() - 90 * DAY; // long after a pending conversation or a reminder would have expired
    state.prefs.done = Object.fromEntries(Object.entries(state.prefs.done).filter(([, at]) => at > old));
    state.prefs.done[key] = Date.now();
    c.toReply = c.waiting = false;
    if (c.back === "followUp") c.back = null;
    savePrefs();
    render();
    toast(T.dismissed, () => {
      delete state.prefs.done[key];
      Object.assign(c, was);
      savePrefs();
      render();
    });
  },
  reply(c, all, text) {
    return backend.reply(c.last.id, all, text).catch(fail);
  }
};
const savePrefs = () => backend.savePrefs(state.prefs);

function toast(text, undo, time = 5000) {
  ui.toast?.remove();
  const el = (ui.toast = $(
    "div",
    { class: "toast", role: "status" },
    text,
    undo &&
      $(
        "button",
        {
          class: "link",
          onclick: () => {
            el.remove();
            undo();
          }
        },
        T.undo
      )
  ));
  document.body.append(el);
  setTimeout(() => el.remove(), time);
}
