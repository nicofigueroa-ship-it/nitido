// Snoozing, scheduled mail and follow-ups in the main page. The sending itself happens in scheduler.js.
let wakeTimer;
// Marks what was postponed and redraws when the next one is due.
function addLater(conversations) {
  const { snoozed, reminders } = state.postponed,
    now = Date.now();
  const next = Math.min(...[...Object.values(snoozed), ...Object.values(reminders)].filter(t => t > now));
  clearTimeout(wakeTimer);
  if (Number.isFinite(next)) wakeTimer = setTimeout(() => load().catch(fail), Math.min(next - now + 500, 2 ** 31 - 1));
  return applyLater(conversations, { snoozed, reminders, done: state.prefs.done }, now);
}
async function refreshLater() {
  state.postponed = await backend.postponed();
  await load();
  askAboutMissed();
}

function saveSnoozed(change) {
  const old = Date.now() - 60 * DAY;
  const snoozed = Object.fromEntries(Object.entries({ ...state.postponed.snoozed, ...change }).filter(([, at]) => at > old));
  state.postponed.snoozed = snoozed;
  return Promise.all([backend.saveSnoozed(snoozed), load()]);
}
const snooze = (convs, at) => {
  commit();
  const keys = convs.map(c => c.last.headerId),
    before = keys.map(k => [k, state.postponed.snoozed[k] || 0]);
  if (convs.some(c => c.id === state.openId)) state.openId = null;
  convs.forEach(c => state.checked.delete(c.id));
  saveSnoozed(Object.fromEntries(keys.map(k => [k, at])))
    .then(() => render())
    .catch(fail);
  toast(at ? T.l.snoozed(timeLabel(at)) : T.l.wake, () => saveSnoozed(Object.fromEntries(before)).catch(fail));
};

function openTimes(title, action, pick, ...first) {
  const dialog = $("dialog", { class: "picker times", "aria-label": title });
  const close =
    fn =>
    (...args) => {
      dialog.close();
      fn(...args);
    };
  dialog.append(
    $(
      "div",
      { class: "options" },
      $(
        "section",
        {},
        $("h3", {}, title),
        ...first.map(([label, run]) => $("button", { class: "option-row", onclick: close(run) }, $("span", {}, label))),
        ...timeOptions(close(pick), action)
      )
    )
  );
  dialog.addEventListener("keydown", e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step || e.target.matches("input")) return;
    const all = [...dialog.querySelectorAll("button")];
    all.at((all.indexOf(document.activeElement) + step) % all.length).focus();
    e.preventDefault();
  });
  showDialog(dialog, true);
}
const openSnooze = convs =>
  openTimes(
    T.l.snoozeTitle,
    T.l.snooze,
    at => snooze(convs, at),
    ...(convs.some(c => c.snoozed) ? [[T.l.wake, () => snooze(convs, 0)]] : [])
  );

// ---------- scheduled mail ----------
const recipients = item => item.to.map(a => parseAddress(a).name).join(", ");
const STATUS = { missed: "due", failed: "failed", gone: "gone", unsure: "unsure", waiting: "leaves", sending: "inProgress" };
const statusText = item => {
  const t = T.l[STATUS[item.status]];
  return typeof t === "function" ? t(timeLabel(item.at)) : t;
};
const runScheduled = (action, item, at) =>
  backend
    .scheduled(action, item.id, at)
    .then(() => {
      if (action === "cancel" && item.status !== "gone") toast(T.l.cancelled);
      if (action === "move") toast(T.l.moved(timeLabel(at)));
    })
    .catch(fail);
function scheduledButtons(item, done) {
  const button = (label, action, primary) =>
    $(
      "button",
      {
        class: primary ? "primary" : "plain",
        onclick: () => {
          done();
          action();
        }
      },
      label
    );
  if (item.status === "gone") return [button(T.l.ok, () => runScheduled("cancel", item), true)];
  const waiting = item.status === "waiting";
  return [
    button(T.l.dont, () => runScheduled("cancel", item)),
    waiting ? button(T.l.edit, () => runScheduled("edit", item)) : null,
    button(T.l.otherTime, () => openTimes(T.l.sendLater, T.l.schedule, at => runScheduled("move", item, at))),
    button(T.l.sendNow, () => runScheduled("send", item), !waiting && item.status !== "unsure")
  ].filter(Boolean);
}
function scheduledRow(item) {
  const show = () => openScheduled([item]);
  return $(
    "div",
    {
      class: "row",
      role: "button",
      tabindex: 0,
      onclick: show,
      onkeydown: e => {
        if (e.key === "Enter") show();
      }
    },
    $("div", { class: "who" }, `${T.to} ${recipients(item)}`),
    $("div", { class: "subject" }, item.subject || T.noSubject),
    $("div", { class: "snippet" + (item.status === "waiting" ? "" : " chase") }, statusText(item)),
    $("div", { class: "date" }, icon("sendLater"))
  );
}
function openScheduled(items, missed) {
  const dialog = $("dialog", { "aria-label": missed ? T.l.missedTitle : T.l.scheduled });
  const cards = items.map(item => {
    const card = $(
      "div",
      { class: "due" },
      $("strong", {}, item.subject || T.noSubject),
      $("small", {}, `${T.to} ${recipients(item)}`),
      $("small", {}, statusText(item))
    );
    if (item.status !== "sending")
      card.append(
        $(
          "div",
          { class: "actions" },
          ...scheduledButtons(item, () => {
            card.remove();
            if (!dialog.querySelector(".due")) dialog.close();
          })
        )
      );
    return card;
  });
  dialog.append(
    $("h2", {}, missed ? T.l.missedTitle : T.l.scheduled),
    missed ? $("p", {}, T.l.missedText) : "",
    ...cards,
    $("p", { class: "hint" }, T.l.dontInfo),
    $("div", { class: "actions" }, $("button", { class: "plain", onclick: () => dialog.close() }, missed ? T.l.decide : T.close))
  );
  showDialog(dialog);
}
const asked = new Set(); // asked once each time Nítido opens; after that they wait in the list
function askAboutMissed() {
  const items = state.postponed.scheduled.filter(
    i => !["waiting", "sending"].includes(i.status) && !asked.has(i.id + i.status + i.at)
  );
  if (!items.length || document.querySelector("dialog[open]")) return;
  items.forEach(i => asked.add(i.id + i.status + i.at));
  openScheduled(items, true);
}

// The seconds in which a message that is being sent can still be stopped.
function showSending(until, undo) {
  toast(T.l.sending, undo, until - Date.now());
}
