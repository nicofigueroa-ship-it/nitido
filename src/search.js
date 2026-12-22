// Search logic: understands a query, matches it and ranks the results. Pure, no Thunderbird calls.
// Accents and case are ignored without changing the length of the text, so positions stay valid.
const foldText = s => (s || "").toLowerCase().replace(/[\u00c0-\u024f]/g, c => c.normalize("NFD")[0]);
const FILE_TYPES = {
  pdf: /\.pdf\b/,
  excel: /\.(xls[xmb]?|csv|ods)\b/,
  word: /\.(docx?|odt|rtf)\b/,
  powerpoint: /\.(pptx?|odp)\b/,
  zip: /\.(zip|rar|7z)\b/
};
// The words of several languages as one set of patterns, made once for each combination.
const vocabularies = new Map();
function wordsOf(languages) {
  const id = languages.join();
  if (!vocabularies.has(id)) {
    const all = [...new Set(languages)].map(l => SEARCH_WORDS[l]);
    const any = key =>
      all
        .map(v => v[key])
        .filter(Boolean)
        .join("|");
    // A word before another one ends in a space, except when it is cut short: "de ", "d'".
    const before = key =>
      any(key)
        .split(/\|(?![^(]*\))/)
        .map(w => (w.endsWith("'") ? w : w + " "));
    const v = Object.fromEntries(Object.keys(all[0]).map(key => [key, key === "endings" ? all.map(x => x.endings) : any(key)]));
    v.months = all[0].months.map((_, i) => all.map(x => x.months[i]).join("|"));
    v.units = [0, 1, 2].map(i => all.map(x => x.units[i]).join("|"));
    v.stop = new Set(all.flatMap(x => x.stop.split(" ")));
    v.in = `(?:${before("in").join("|")})?`;
    v.with = `(?:(?:${v.with}) )*`;
    v.of = `(?: (?:${v.of}))?`;
    v.beforeFrom = before("from");
    v.beforeTo = before("to");
    vocabularies.set(id, v);
  }
  return vocabularies.get(id);
}

// Returns { words, filters }. A filter has: key, raw (the text it came from), label parts and test(message, doc).
// `ignored` holds raw texts that the user asked to read as plain words. `people` is [{ name, email, count }].
function parseQuery(query, { people = [], ignored = new Set(), now = new Date(), languages = ["es", "en"] } = {}) {
  const V = wordsOf(languages);
  let rest =
    " " +
    foldText(query)
      .replace(/[\u201c\u201d\u201e\u00ab\u00bb]/g, '"')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/\s+/g, " ") +
    " ";
  const filters = [],
    words = [];
  const take = (re, make) => {
    rest = rest.replace(re, (...m) => {
      const raw = m[0].trim();
      const f = ignored.has(raw) ? null : make(...m);
      if (!f) return m[0];
      filters.push({ raw, ...f });
      return " ";
    });
  };
  const day = (y, m, d) => new Date(y, m, d).getTime();
  const Y = now.getFullYear(),
    M = now.getMonth(),
    D = now.getDate(),
    monday = D - ((now.getDay() + 6) % 7);
  const range = (id, from, to) => ({ key: "date", id, from, to, test: m => m.date >= from && m.date < to });
  const person = (key, who) => {
    const exact = people.find(p => p.email === who);
    const parts = who.split(/[\s,]+/).filter(Boolean);
    const known = exact
      ? [exact]
      : people.filter(p => {
          const n = foldText(p.name).split(/[^a-z0-9]+/);
          return parts.every(w => n.some(x => x.startsWith(w)));
        });
    if (!known.length) return null;
    const emails = new Set(known.map(p => p.email));
    const names = new Set(known.map(p => p.name));
    return {
      key,
      name: names.size === 1 ? known[0].name : who,
      test: key === "from" ? m => emails.has(m.from.email) : m => m.to.some(a => emails.has(a.email))
    };
  };

  // "exact phrase"
  rest = rest.replace(/ "([^"]+)"(?= )/g, (_, p) => {
    words.push({ text: p.trim(), phrase: true });
    return " ";
  });
  // de:irene, from:"irene salas", para:..., to:...
  const pattern = text => new RegExp(` ${text}(?= )`, "g");
  const froms = V.from.split("|");
  take(pattern(`(${V.from}|${V.to}):\\s?(?:"([^"]+)"|(\\S+))`), (_, k, a, b) => {
    const key = froms.includes(k) ? "from" : "to",
      who = a || b;
    const found = person(key, who) || {
      key,
      name: who,
      test: m => (key === "from" ? [m.from] : m.to).some(x => foldText(x.name + " " + x.email).includes(who))
    };
    return { ...found, operator: true };
  });
  const units = `(?:(${V.units[0]})|(${V.units[1]})|(${V.units[2]}))`;
  const lastDays = (_, n, inDays, inWeeks) => {
    const days = n * (inDays ? 1 : inWeeks ? 7 : 30);
    return { ...range("last", day(Y, M, D - days), Infinity), days };
  };
  take(pattern(`(?:${V.last}) (\\d{1,3}) ${units}`), lastDays);
  take(pattern(`(?:les )?(\\d{1,3}) (?:${V.last}) ${units}`), lastDays); // "7 derniers jours"
  for (const [id, from, to] of [
    ["today", day(Y, M, D), Infinity],
    ["yesterday", day(Y, M, D - 1), day(Y, M, D)],
    ["week", day(Y, M, monday), Infinity],
    ["lastWeek", day(Y, M, monday - 7), day(Y, M, monday)],
    ["month", day(Y, M, 1), Infinity],
    ["lastMonth", day(Y, M - 1, 1), day(Y, M, 1)],
    ["year", day(Y, 0, 1), Infinity],
    ["lastYear", day(Y - 1, 0, 1), day(Y, 0, 1)]
  ])
    take(pattern(`${V.in}(?:${V[id]})`), () => range(id, from, to));
  // A month or a year is also ordinary text ("F29 noviembre"), so it matches by date or by what the mail says.
  const soft = (r, ...terms) => ({
    ...r,
    soft: true,
    test: (m, doc) => r.test(m) || terms.every(t => hit(doc.s, t) || hit(doc.a, t))
  });
  take(pattern(`${V.in}(${V.months.join("|")})(?:${V.of} (20\\d\\d))?`), (_, name, year) => {
    const month = V.months.findIndex(x => x.split("|").includes(name));
    const y = year ? +year : month > M ? Y - 1 : Y;
    return soft({ ...range("inMonth", day(y, month, 1), day(y, month + 1, 1)) }, name, ...(year ? [year] : []));
  });
  take(pattern(`${V.in}(20\\d\\d)`), (_, y) => soft(range("inYear", day(+y, 0, 1), day(+y + 1, 0, 1)), y));
  take(pattern(`${V.with}(?:${V.files})`), () => ({ key: "files", test: (m, doc) => !!doc.a }));
  take(pattern(`${V.with}(pdfs?|excel|word|powerpoint|zip)`), (_, t) => {
    const type = t.replace(/^pdfs$/, "pdf");
    return { key: "fileType", type, soft: true, test: (m, doc) => FILE_TYPES[type].test(doc.a) || hit(doc.s, type) > 0 };
  });
  take(pattern(`(?:${V.unread})`), () => ({ key: "unread", test: m => !m.read && !m.mine }));
  take(pattern(`(?:${V.flagged})`), () => ({ key: "flagged", test: m => m.flagged }));
  take(pattern(`(?:${V.mine})`), () => ({ key: "mine", test: m => m.mine }));
  // "de irene salas": only when it names somebody who is known, or "factura de luz" would become a sender.
  for (const n of [2, 1, 0])
    take(pattern(`(${[...V.beforeFrom, ...V.beforeTo].join("|")})([^\\s":]+(?: [^\\s":]+){${n}})`), (_, k, who) =>
      who.split(" ").some(w => V.stop.has(w) || w.length < 3) ? null : person(V.beforeFrom.includes(k) ? "from" : "to", who)
    );

  for (const w of rest.split(/[^\p{L}\p{N}@._+-]+/u)) {
    const text = w.replace(/^[._+-]+|[._+-]+$/g, "");
    if (text && !V.stop.has(text)) words.push({ text: stem(text, V.endings) });
  }
  if (!words.length && !filters.length) for (const w of rest.split(" ")) if (w) words.push({ text: w });
  return { words, filters };
}
// The start of a word is what gets matched, so dropping a plural ending is enough: facturas, factura.
const stem = (word, endings) => {
  const ending = endings.find(e => e.test(word));
  return ending ? word.replace(ending, "") : word;
};

const wordStart = (text, w, from = 0) => {
  let i = text.indexOf(w, from);
  while (i >= 0) {
    if (i === 0 || !/[a-z0-9]/.test(text[i - 1])) return i;
    i = text.indexOf(w, i + 1);
  }
  return -1;
};
// 1 at the start of a word, 0.4 in the middle of one, 0 when absent.
const hit = (text, w) => (wordStart(text, w) >= 0 ? 1 : w.length > 2 && text.includes(w) ? 0.4 : 0);
const WEIGHTS = [
  ["p", 8],
  ["s", 6],
  ["a", 5],
  ["e", 3],
  ["b", 2]
];
const wordScore = (doc, w) => {
  let best = 0;
  for (const [k, weight] of WEIGHTS)
    if (weight > best) {
      // In a subject or a text the middle of a word is noise: "firma" is not about "confirmar".
      const h = hit(doc[k], w);
      if (h === 1 || (k !== "b" && k !== "s")) best = Math.max(best, weight * h);
    }
  return best;
};

// docs: message id -> { p: people, s: subject, e: addresses, a: attachment names, b: body }, all folded.
function searchConversations(conversations, docs, { words, filters }, getVocabulary, now = Date.now()) {
  const run = list => {
    const out = [];
    for (const c of conversations) {
      const candidates = c.messages.filter(m => filters.every(f => f.test(m, docs.get(m.id))));
      if (!candidates.length) continue;
      let score = 0,
        found = 0,
        bestMessage = candidates.at(-1),
        bestScore = -1;
      const top = list.map(() => 0);
      // The filters pick the message; the words may be anywhere in its conversation.
      for (const m of c.messages) {
        let own = 0;
        list.forEach((w, i) => {
          const s = wordScore(docs.get(m.id), w.text);
          own += s;
          if (s > top[i]) top[i] = s;
        });
        if (own >= bestScore && candidates.includes(m)) {
          bestScore = own;
          bestMessage = m;
        }
      }
      for (const s of top) {
        score += s;
        if (s) found++;
      }
      score += 4 * 2 ** (-(now - c.date) / (60 * DAY)) + (c.messages.some(m => m.mine) ? 1 : 0) - (c.auto ? 1.5 : 0);
      out.push({ c, score, found, hit: bestMessage.id });
    }
    return out;
  };
  let used = words,
    corrected = null,
    partial = false;
  let all = run(used);
  let results = all.filter(r => r.found === used.length);
  if (!results.length && words.length) {
    const seen = w => w.phrase || [...docs.values()].some(d => wordScore(d, w.text));
    const vocabulary = getVocabulary();
    const fixed = words.map(w => (seen(w) ? w : { text: closest(w.text, vocabulary) || w.text }));
    if (fixed.some((w, i) => w.text !== words[i].text)) {
      all = run(fixed);
      results = all.filter(r => r.found === fixed.length);
      if (results.length || all.some(r => r.found)) {
        used = fixed;
        corrected = fixed.map(w => w.text).join(" ");
      }
    }
    if (!results.length && used.length > 1) {
      const most = Math.max(0, ...all.map(r => r.found));
      if (most) {
        results = all.filter(r => r.found === most);
        partial = true;
      }
    }
  }
  results.sort((a, b) => b.c.date - a.c.date);
  const best = used.length && results.length > 5 ? [...results].sort((a, b) => b.score - a.score).slice(0, 3) : [];
  return { results, best, words: used.map(w => w.text), corrected, partial };
}

function closest(word, vocabulary) {
  const max = word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0;
  let best = null,
    bestDistance = max + 1,
    bestCount = 0;
  if (max)
    for (const [v, count] of vocabulary) {
      if (Math.abs(v.length - word.length) > max) continue;
      const d = distance(word, v, max);
      if (d < bestDistance || (d === bestDistance && d <= max && count > bestCount)) {
        best = v;
        bestDistance = d;
        bestCount = count;
      }
    }
  return best;
}
// Edit distance in which swapping two neighbouring letters counts as one mistake.
function distance(a, b, max) {
  let before = [],
    prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > max) return max + 1;
    before = prev;
    prev = row;
  }
  return prev[b.length];
}

// Splits text into [plain, marked, plain, ...] so that matches can be highlighted.
function markParts(text, words) {
  const folded = foldText(text),
    spans = [];
  if (folded.length !== text.length) return [text];
  for (const w of words) {
    const next = wordStart(folded, w) >= 0 || w.length < 3 ? from => wordStart(folded, w, from) : from => folded.indexOf(w, from);
    for (let i = next(0); i >= 0; i = next(i + w.length)) spans.push([i, i + w.length]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const out = [];
  let at = 0;
  for (const [from, to] of spans) {
    if (from < at) continue;
    out.push(text.slice(at, from), text.slice(from, to));
    at = to;
  }
  out.push(text.slice(at));
  return out;
}
// The part of a text around its first match.
function excerpt(text, words) {
  const folded = foldText(text);
  const at = Math.min(...words.map(w => wordStart(folded, w)).filter(i => i >= 0));
  if (!Number.isFinite(at) || at < 50) return text.slice(0, 200);
  const from = text.indexOf(" ", at - 35) + 1;
  return "\u2026" + text.slice(from > at ? at : from, at + 170);
}
if (typeof module !== "undefined") module.exports = { foldText, parseQuery, searchConversations, closest, markParts, excerpt };
