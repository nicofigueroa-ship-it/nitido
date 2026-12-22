// Times to choose from when a mail is snoozed or its sending is scheduled. Pure logic.
const MORNING = 8;
function laterTimes(now = new Date()) {
  const at = (days, hour) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour).getTime();
  const hour = now.getHours(),
    weekday = now.getDay();
  const out = [];
  if (hour < 17) out.push({ id: "evening", at: at(0, 18) });
  else if (hour < 21) out.push({ id: "tonight", at: at(0, hour + 3) });
  if (hour < 5) out.unshift({ id: "morning", at: at(0, MORNING) });
  out.push({ id: "tomorrow", at: at(1, MORNING) });
  const monday = (8 - weekday) % 7 || 7;
  if (monday > 1) out.push({ id: "monday", at: at(monday, MORNING) });
  if (monday !== 7) out.push({ id: "inWeek", at: at(7, MORNING) });
  return out;
}
// What to do with a scheduled mail when its time comes. After a few minutes nobody is waiting for it to leave on
// its own any more, so the user decides: Thunderbird was closed, or the computer was asleep.
const LATE = 5 * 6e4;
const dueAction = (item, now = Date.now()) =>
  item.status !== "waiting" || item.at > now ? null : now - item.at <= LATE ? "send" : "missed";

// Adds what the user postponed to the conversations: hides the snoozed ones until their time and brings back
// sent mail that nobody answered. A new message in a snoozed conversation ends the snooze, because its key changes.
function applyLater(conversations, { snoozed = {}, reminders = {}, done = {} }, now = Date.now()) {
  for (const c of conversations) {
    const until = snoozed[c.last.headerId] || 0;
    c.snoozed = until > now ? until : 0;
    c.back = until && until <= now ? "snooze" : null;
    if (c.back) c.date = Math.max(c.date, until);
    c.remindAt = 0;
    const asked = c.messages.findLast(m => reminders[m.headerId]);
    if (asked && !done[c.last.headerId] && !c.messages.some(m => !m.mine && m.date > asked.date)) {
      const when = reminders[asked.headerId];
      if (when > now) c.remindAt = when;
      else if (now - when < 60 * 864e5) {
        c.back = "followUp";
        c.asked = asked.date;
        c.date = Math.max(c.date, when);
      }
    }
  }
  return conversations.sort((a, b) => b.date - a.date);
}
if (typeof module !== "undefined") module.exports = { laterTimes, dueAction, applyLater };
