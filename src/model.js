// Pure logic: turns message headers into conversations. No Thunderbird calls here.
const DAY = 864e5;
const AUTO =
  /(^|[._+-])(no-?_?reply|noreply|no-?responder|do-?not-?reply|nao-?respond[ae]r?|ne-?pas-?repondre|non-?rispondere|nicht-?antworten|keine-?antwort|notif\w*|newsletter|boletin\w*|mailer(-daemon)?|alert\w*|avisos?|news|marketing|promo\w*|updates?|automated|bounce\w*|postmaster|info|informacion\w*|recordatorio\w*|comunicacion\w*|comunicado\w*)([._+@-]|$)/i;

function parseAddress(raw) {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(raw || "");
  const email = (m ? m[2] : raw || "").trim().toLowerCase();
  return { email, name: (m && m[1].trim()) || email.split("@")[0] || "?" };
}

// `orders` has the folders that the user arranged: the id of their parent -> their ids. New ones go last.
function sortFolders(folders, orders) {
  const branch = parent => {
    const order = orders[parent] || [];
    const place = f => (order.includes(f.id) ? order.indexOf(f.id) : order.length);
    return folders
      .filter(f => f.parent === parent)
      .sort((a, b) => place(a) - place(b))
      .flatMap(f => [f, ...branch(f.id)]);
  };
  return folders.length ? branch(folders[0].parent) : [];
}
// The ids of a folder and its siblings, once it is put before or after one of them.
function orderWith(folders, moved, target, before) {
  const ids = folders.filter(f => f.parent === moved.parent && f !== moved).map(f => f.id);
  ids.splice(ids.indexOf(target.id) + (before ? 0 : 1), 0, moved.id);
  return ids;
}

// "Pérez, Juan" <juan@x.cl>; ana@x.cl -> one text for each address. Commas inside quotes do not separate.
const splitAddresses = text => (text.match(/(?:"[^"]*"|[^",;\n])+/g) || []).map(t => t.trim()).filter(Boolean);
const isEmail = email => /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:.]{2,}$/.test(email);
// The way Thunderbird expects an address, with quotes around a name that has marks of its own.
const formatAddress = ({ name, email }) =>
  !name || name === email.split("@")[0]
    ? email
    : `${/[",;:<>()@[\]\\.]/.test(name) ? `"${name.replace(/["\\]/g, "")}"` : name} <${email}>`;

// A link to an address can bring more recipients, a subject and a text. Anything else in it is ignored.
function parseMailto(link) {
  const url = new URL(link.replace(/\+/g, "%2B")); // a plus sign is no space here
  const more = {};
  for (const [key, value] of url.searchParams) more[key.toLowerCase()] ||= value;
  const to = [decodeURIComponent(url.pathname), more.to || ""].flatMap(splitAddresses);
  return { to, cc: splitAddresses(more.cc || ""), subject: more.subject || "", body: more.body || "" };
}

const baseSubject = s =>
  (s || "")
    .replace(/^(\s*(re|rv|fw|fwd|enc|aw|antw|wg|tr|res|r|rif|i)(\[\d+\])?\s*:\s*)+/i, "")
    .trim()
    .toLowerCase();

// Thunderbird's message list does not expose the References header, so conversations are
// matched by subject, a shared participant and a gap of at most 30 days.
function buildConversations(messages) {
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
  for (const c of all) {
    const received = c.messages.filter(m => !m.mine);
    c.subject = c.messages[0].subject;
    c.date = c.last.date;
    c.unread = received.some(m => !m.read);
    c.flagged = c.messages.some(m => m.flagged);
    c.inInbox = received.some(m => m.inInbox);
    const sender = received.at(-1)?.from;
    c.auto = !!sender && !sender.self && !writtenTo.has(sender.email) && AUTO.test(sender.email); // the search puts these last
  }
  return all.sort((a, b) => b.date - a.date);
}
if (typeof module !== "undefined")
  module.exports = {
    buildConversations,
    parseAddress,
    splitAddresses,
    isEmail,
    formatAddress,
    parseMailto,
    baseSubject,
    sortFolders,
    orderWith,
    AUTO
  };
