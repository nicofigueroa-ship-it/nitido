// Pure logic: turns message headers into conversations. No Thunderbird calls here.
const DAY = 864e5;
const AUTO =
  /(^|[._+-])(no-?_?reply|noreply|no-?responder|do-?not-?reply|nao-?respond[ae]r?|ne-?pas-?repondre|non-?rispondere|nicht-?antworten|keine-?antwort|notif\w*|newsletter|boletin\w*|mailer(-daemon)?|alert\w*|avisos?|news|marketing|promo\w*|updates?|automated|bounce\w*|postmaster|info|informacion\w*|recordatorio\w*|comunicacion\w*|comunicado\w*)([._+@-]|$)/i;
const NO_REPLY =
  /(^|[._+-])(no-?_?reply|no-?responder|do-?not-?reply|nao-?respond[ae]r?|ne-?pas-?repondre|non-?rispondere|nicht-?antworten|keine-?antwort|mailer-daemon|bounce\w*)([._+@-]|$)/i;

function parseAddress(raw) {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(raw || "");
  const email = (m ? m[2] : raw || "").trim().toLowerCase();
  return { email, name: (m && m[1].trim()) || email.split("@")[0] || "?" };
}

const baseSubject = s =>
  (s || "")
    .replace(/^(\s*(re|rv|fw|fwd|enc|aw|antw|wg|tr|res|r|rif|i)(\[\d+\])?\s*:\s*)+/i, "")
    .trim()
    .toLowerCase();

// Thunderbird's message list does not expose the References header, so conversations are
// matched by subject, a shared participant and a gap of at most 30 days.
function buildConversations(messages, done = {}, now = Date.now()) {
  const writtenTo = new Set(messages.filter(m => m.mine).flatMap(m => m.to.map(a => a.email)));
  const bySubject = new Map();
  const all = [];
  const seen = new Set();
  for (const m of [...messages].sort((a, b) => a.date - b.date)) {
    if (m.headerId && seen.has(m.headerId)) continue; // Gmail keeps copies in several folders
    seen.add(m.headerId);
    const others = (m.mine ? m.to : [m.from]).map(a => a.email);
    const key = baseSubject(m.subject);
    const open = key ? bySubject.get(key) || [] : [];
    let conv = open.findLast(c => others.some(o => c.others.has(o)) && m.date - c.last.date < 30 * DAY);
    if (!conv) {
      conv = { id: m.headerId || String(m.id), messages: [], others: new Set() };
      all.push(conv);
      if (key) bySubject.set(key, [...open, conv]);
    }
    conv.messages.push(m);
    conv.last = m;
    for (const a of [...(m.mine ? [] : [m.from]), ...m.to]) if (!a.self) conv.others.add(a.email);
  }
  // Someone who starts three or more conversations and never gets a reply is not waiting for one.
  const started = new Map();
  for (const c of all) {
    const first = c.messages[0];
    if (!first.mine) started.set(first.from.email, (started.get(first.from.email) || 0) + 1);
  }
  for (const c of all) {
    const received = c.messages.filter(m => !m.mine);
    c.subject = c.messages[0].subject;
    c.date = c.last.date;
    c.unread = received.some(m => !m.read);
    c.flagged = c.messages.some(m => m.flagged);
    c.inInbox = received.some(m => m.inInbox);
    const sender = received.at(-1)?.from;
    const unknown = !!sender && !sender.self && !writtenTo.has(sender.email);
    c.auto = unknown && AUTO.test(sender.email);
    c.noReply = !!sender && NO_REPLY.test(sender.email); // no use in offering a reply box
    const oneWay = c.auto || (unknown && started.get(sender.email) >= 3);
    const pending = !done[c.last.headerId] && now - c.date < 30 * DAY;
    c.toReply = pending && c.inInbox && !c.last.mine && !oneWay && c.last.direct !== false; // copied-in mail rarely needs an answer
    c.waiting = pending && c.last.mine && c.others.size > 0;
  }
  return all.sort((a, b) => b.date - a.date);
}
if (typeof module !== "undefined") module.exports = { buildConversations, parseAddress, baseSubject, AUTO, NO_REPLY };
