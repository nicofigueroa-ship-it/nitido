// node tools/test.js
const assert = require("assert");
const {
  buildConversations,
  parseAddress,
  splitAddresses,
  isEmail,
  parseMailto,
  formatAddress,
  baseSubject,
  sortFolders,
  orderWith,
  AUTO
} = require("../src/model.js");
const now = Date.now(),
  H = 36e5;
const me = { email: "yo@x.cl", name: "Yo", self: true },
  ana = { email: "ana@x.cl", name: "Ana" },
  bot = { email: "no-reply@banco.cl", name: "Banco" };
let n = 0;
const msg = (from, to, subject, h, extra = {}) => ({
  id: ++n,
  headerId: "h" + n,
  from,
  to,
  subject,
  date: now - h * H,
  read: true,
  flagged: false,
  mine: !!from.self,
  inInbox: !from.self,
  ...extra
});
let c = buildConversations([
  msg(ana, [me], "Hola", 5),
  msg(me, [ana], "Re: Hola", 4),
  msg(ana, [me], "RV: Re: hola", 3, { read: false })
]);
assert.equal(c.length, 1);
assert(c[0].unread && c[0].inInbox && !c[0].auto);
c = buildConversations([msg(bot, [me], "Cartola", 5)]);
assert(c[0].auto);
assert.equal(buildConversations([msg(ana, [me], "Hola", 5), msg(bot, [me], "Hola", 4)]).length, 2);
assert.equal(buildConversations([msg(ana, [me], "", 5), msg(ana, [me], "", 4)]).length, 2);
assert.equal(buildConversations([msg(ana, [me], "Cuenta", 24 * 40), msg(ana, [me], "Cuenta", 1)]).length, 2);
const dup = msg(ana, [me], "Copia", 2);
assert.equal(buildConversations([dup, { ...dup, id: 999 }])[0].messages.length, 1);
assert.deepEqual(parseAddress('"Pérez, Ana" <Ana@X.cl>'), { email: "ana@x.cl", name: "Pérez, Ana" });
const typed = '"Pérez, Ana" <ana@x.cl>; eva@y.cl,, Luz <luz@x.cl>\n';
assert.deepEqual(splitAddresses(typed), ['"Pérez, Ana" <ana@x.cl>', "eva@y.cl", "Luz <luz@x.cl>"]);
assert.deepEqual(splitAddresses(typed).map(parseAddress).map(formatAddress), splitAddresses(typed));
assert(isEmail("ana.p+1@mail.x.cl") && !["ana", "ana@x", "a b@x.cl", "ana@x.c", "ana@x.cl>"].some(isEmail));
assert.equal(baseSubject("Re: RV: Fwd: Plan"), "plan");
assert(!AUTO.test("newsom@x.cl") && !AUTO.test("ana.alertas.perez@x.cl") === false && AUTO.test("notificaciones@x.cl"));
const eva = { email: "eva@y.cl", name: "Eva" };
const bulk = ["a", "b", "c"].map((t, i) => msg(eva, [me], t, i + 1));
assert(buildConversations(bulk).every(c => !c.auto));
assert(buildConversations([...bulk, msg(me, [eva], "Re: a", 0.5)]).every(c => !c.auto));

// Search
const S = require("../src/search.js");
global.buildConversations = buildConversations;
global.DAY = 864e5;
global.SEARCH_WORDS = require("../src/searchwords.js").SEARCH_WORDS;
const irene = { email: "irene@x.cl", name: "Irene Salas" },
  luz = { email: "luz@x.cl", name: "Luz Díaz" };
const people = [ana, irene, { email: "irenev@y.cl", name: "Irene Vidal" }].map(p => ({ ...p, count: 1 }));
const at = new Date(2026, 11, 21, 12),
  on = (y, mo, d) => new Date(y, mo - 1, d, 10).getTime();
const mails = [
  [msg(irene, [me], "Facturas de luz", 0, { date: on(2026, 12, 3) }), "Adjunto la boleta de noviembre", "factura 123.pdf"],
  [msg(irene, [me], "Reunión semanal", 0, { date: on(2026, 11, 5), read: false }), "Nos vemos en la planta", ""],
  [msg(ana, [me], "F29 noviembre 2026", 0, { date: on(2026, 12, 20) }), "Va el formulario", "F29.xlsx"],
  [msg(me, [ana], "Permiso", 0, { date: on(2025, 11, 5) }), "Consulta por la licitación pública", ""],
  [msg(luz, [me], "Cotización", 0, { date: on(2026, 12, 21) }), "Precio de la grúa", "Cotización grúa.PDF"]
];
const docs = new Map(
  mails.map(([m, b, a]) => [
    m.id,
    {
      s: S.foldText(m.subject),
      p: S.foldText([m.from, ...m.to].map(x => x.name).join(" ")),
      e: m.from.email,
      a: S.foldText(a),
      b: S.foldText(b)
    }
  ])
);
const convs = buildConversations(mails.map(m => m[0]));
const vocabulary = new Map([
  ["factura", 3],
  ["facturas", 2],
  ["cotizacion", 5],
  ["reunion", 2]
]);
const find = (q, ignored = new Set()) => {
  const p = S.parseQuery(q, { people, ignored, now: at });
  const r = S.searchConversations(convs, docs, p, () => vocabulary, +at);
  return {
    ...r,
    p,
    t: r.results
      .map(x => x.c.subject)
      .sort()
      .join("|")
  };
};
assert.equal(find("factura").t, "Facturas de luz");
assert.equal(find("REUNION").t, "Reunión semanal");
assert.equal(find("licitacion").t, "Permiso");
assert.equal(find("facturas de irene en diciembre con adjunto").t, "Facturas de luz");
assert.equal(
  find("facturas de irene en diciembre con adjunto")
    .p.filters.map(f => f.key)
    .sort()
    .join(),
  "date,files,from"
);
assert.equal(find("factura de luz").p.filters.length, 0);
assert.equal(find("factura de luz").t, "Facturas de luz");
assert.equal(find("de irene salas").t, "Facturas de luz|Reunión semanal");
assert.equal(find("de irene no leidos").t, "Reunión semanal");
assert.equal(find("de irene vidal").t, "");
assert.equal(find("f29 noviembre").t, "F29 noviembre 2026");
assert.equal(find("noviembre 2025").t, "Permiso");
assert.equal(find("noviembre").t, "F29 noviembre 2026|Reunión semanal");
assert.equal(find("noviembre", new Set(["noviembre"])).t, "F29 noviembre 2026|Facturas de luz");
assert.equal(find("pdf").t, "Cotización|Facturas de luz");
assert.equal(find("excel").t, "F29 noviembre 2026");
assert.equal(find("hoy").t, "Cotización");
assert.equal(find("ayer").t, "F29 noviembre 2026");
assert.equal(find("enviados").t, "Permiso");
assert.equal(find("ultimos 7 dias").t, "Cotización|F29 noviembre 2026");
assert.equal(find("para ana").t, "Permiso");
assert.equal(find("fcatura").corrected, "factura");
assert.equal(find("cotisacion").t, "Cotización");
const partly = find("grua permiso");
assert(partly.partial && partly.results.length === 2);
assert.equal(find('"la grua"').t, "Cotización");
assert.equal(find('"grua la"').t, "");
assert.equal(find("de:irene").t, "Facturas de luz|Reunión semanal");
assert.equal(find("from:luz@x.cl").t, "Cotización");
assert.deepEqual(S.markParts("La Grúa azul", ["grua"]), ["La ", "Grúa", " azul"]);
assert.equal(S.foldText("ÁÉÑÜ ß").length, 6);
assert.equal(find("nada").t, "");
assert.deepEqual(S.markParts("confirmar firma", ["firma"]), ["confirmar ", "firma", ""]);

// Postponing
const L = require("../src/later.js");
const mon = new Date(2026, 11, 21, 10),
  hourOf = (d, h) => new Date(2026, 11, d, h).getTime();
assert.deepEqual(
  L.laterTimes(mon).map(t => [t.id, t.at]),
  [
    ["evening", hourOf(21, 18)],
    ["tomorrow", hourOf(22, 8)],
    ["monday", hourOf(28, 8)]
  ]
);
assert.deepEqual(
  L.laterTimes(new Date(2026, 11, 27, 22)).map(t => t.id),
  ["tomorrow", "inWeek"]
); // Sunday night
assert.deepEqual(
  L.laterTimes(new Date(2026, 11, 23, 2)).map(t => t.id),
  ["morning", "evening", "tomorrow", "monday", "inWeek"]
);
const item = { status: "waiting", at: 1e6 };
assert.equal(L.dueAction(item, 1e6 - 1), null);
assert.equal(L.dueAction(item, 1e6 + 1000), "send");
assert.equal(L.dueAction(item, 1e6 + 6 * 6e4), "missed");
assert.equal(L.dueAction({ ...item, status: "failed" }, 2e6), null);
const base = () => [
  msg(ana, [me], "Uno", 0, { headerId: "u1", date: 1000 }),
  msg(me, [ana], "Dos", 0, { headerId: "d1", date: 2000 })
];
const lateOf = (list, extra, t = 5000) =>
  Object.fromEntries(L.applyLater(buildConversations(list), extra, t).map(c => [c.subject, c]));
assert.equal(lateOf(base(), { snoozed: { u1: 9000 } }).Uno.snoozed, 9000);
assert.equal(lateOf(base(), { snoozed: { u1: 4000 } }).Uno.back, "snooze");
assert.equal(lateOf(base(), { snoozed: { u1: 4000 } }).Uno.date, 4000);
assert.equal(
  lateOf([...base(), msg(ana, [me], "Re: Uno", 0, { headerId: "u2", date: 3000 })], { snoozed: { u1: 9000 } }).Uno.snoozed,
  0
);
assert.equal(lateOf(base(), { reminders: { d1: 4000 } }).Dos.back, "followUp");
assert.equal(lateOf(base(), { reminders: { d1: 9000 } }).Dos.remindAt, 9000);
assert.equal(
  lateOf([...base(), msg(ana, [me], "Re: Dos", 0, { headerId: "d2", date: 3000 })], { reminders: { d1: 4000 } }).Dos.back,
  null
);
assert.equal(lateOf(base(), { reminders: { d1: 4000 }, done: { d1: 1 } }).Dos.back, null);

// Invitations
const I = require("../src/ics.js");
const ics = (event, head = "METHOD:REQUEST") =>
  `BEGIN:VCALENDAR\r\n${head}\r\nBEGIN:VEVENT\r\n${event.join("\r\n")}\r\nEND:VEVENT\r\nEND:VCALENDAR`;
const iso = t => new Date(t).toISOString();
let ev = I.parseInvite(
  ics([
    "SUMMARY:Reuni\u00f3n\\, parte 1",
    "DTSTART;TZID=America/Santiago:20270104T190000",
    "DTEND;TZID=America/Santiago:20270104T200000",
    "LOCATION:Sala 4",
    "DESCRIPTION:Hola\\nque ",
    " tal",
    'ORGANIZER;CN="Soto, Marcela":mailto:m@x.cl',
    "BEGIN:VALARM",
    "DESCRIPTION:otro",
    "END:VALARM"
  ])
);
assert.equal(ev.title, "Reuni\u00f3n, parte 1");
assert.equal(iso(ev.start), "2027-01-04T22:00:00.000Z");
assert.equal(iso(ev.end), "2027-01-04T23:00:00.000Z");
assert.equal(ev.details, "Hola\nque tal");
assert.equal(ev.organizer, "Soto, Marcela");
assert(!ev.cancelled && ev.asksReply);
ev = I.parseInvite(
  ics(["SUMMARY:X", "DTSTART;TZID=Pacific SA Standard Time:20270704T090000", "DURATION:PT1H30M", "RRULE:FREQ=WEEKLY;COUNT=4"])
);
assert.equal(iso(ev.start), "2027-07-04T13:00:00.000Z");
assert.equal(ev.end - ev.start, 54e5);
assert.equal(ev.rule, "FREQ=WEEKLY;COUNT=4");
ev = I.parseInvite(ics(["SUMMARY:Todo", "DTSTART;VALUE=DATE:20270105", "DTEND;VALUE=DATE:20270106"], "METHOD:CANCEL"));
assert(ev.allDay && ev.cancelled);
ev = I.parseInvite(
  "BEGIN:VCALENDAR\nBEGIN:VTIMEZONE\nTZID:Rara\nBEGIN:STANDARD\nDTSTART:16010101T000000\nTZOFFSETTO:-0300\nEND:STANDARD\nEND:VTIMEZONE\nBEGIN:VEVENT\nDTSTART;TZID=Rara:20270104T100000\nEND:VEVENT\nEND:VCALENDAR"
);
assert.equal(iso(ev.start), "2027-01-04T13:00:00.000Z");
assert.equal(I.parseInvite("nada"), null);

// What the search box understands in every language, always with the same mails.
const understood = (languages, q) =>
  S.parseQuery(q, { people, now: at, languages })
    .filters.map(f => f.id || f.key)
    .sort()
    .join();
const phrases = {
  de: [
    "rechnungen von irene letzte woche mit anhang",
    "gestern",
    "in den letzten 7 tagen",
    "dezember 2025",
    "ungelesen",
    "an ana",
    "von mir gesendet",
    "diesen monat",
    "letztes jahr",
    "markiert",
    "Rechnungen",
    "rechnung"
  ],
  fr: [
    "factures d’Irene la semaine dernière avec pièce jointe",
    "hier",
    "7 derniers jours",
    "décembre 2025",
    "non lus",
    "à ana",
    "envoyés par moi",
    "ce mois-ci",
    "l’année dernière",
    "suivis",
    "factures",
    "facture"
  ],
  pt: [
    "faturas da irene na semana passada com anexo",
    "ontem",
    "últimos 7 dias",
    "dezembro de 2025",
    "não lidos",
    "para ana",
    "enviados por mim",
    "este mês",
    "ano passado",
    "com estrela",
    "reuniões",
    "reuni"
  ],
  it: [
    "fatture di irene la settimana scorsa con allegato",
    "ieri",
    "ultimi 7 giorni",
    "dicembre 2025",
    "non letti",
    "a ana",
    "inviati da me",
    "questo mese",
    "l’anno scorso",
    "speciali",
    "fatture",
    "fattur"
  ],
  es: [
    "facturas de irene la semana pasada con adjunto",
    "ayer",
    "últimos 7 días",
    "diciembre de 2025",
    "no leídos",
    "para ana",
    "enviados por mí",
    "este mes",
    "el año pasado",
    "destacados",
    "facturas",
    "factura"
  ],
  en: [
    "invoices from irene last week with attachment",
    "yesterday",
    "last 7 days",
    "december 2025",
    "unread",
    "to ana",
    "sent by me",
    "this month",
    "last year",
    "starred",
    "invoices",
    "invoice"
  ]
};
const meaning = ["files,from,lastWeek", "yesterday", "last", "inMonth", "unread", "to", "mine", "month", "lastYear", "flagged"];
for (const [l, list] of Object.entries(phrases)) {
  meaning.forEach((m, i) => assert.equal(understood([l, "en"], list[i]), m, `${l}: ${list[i]}`));
  assert.deepEqual(S.parseQuery(list[10], { languages: [l, "en"] }).words, [{ text: list[11] }], list[10]);
  assert.equal(S.parseQuery(list[0], { people, languages: [l, "en"] }).words.length, 1, list[0]);
}

// Every language has the same texts as English, with functions in the same places.
const fs = require("fs"),
  path = require("path"),
  folder = path.join(__dirname, "../src/lang");
const STRINGS = new Function(
  ["en", "es", "de", "fr", "pt", "it"].map(l => fs.readFileSync(path.join(folder, `${l}.js`), "utf8")).join("\n") +
    "\nreturn STRINGS;"
)();
const shape = (x, at = "") =>
  Array.isArray(x)
    ? [`${at}[${x.length}]`]
    : x && typeof x === "object"
      ? Object.keys(x)
          .sort()
          .flatMap(k => shape(x[k], `${at}.${k}`))
      : [`${at}:${typeof x}`];
for (const l in STRINGS) assert.deepEqual(shape(STRINGS[l]), shape(STRINGS.en), l);
{
  const f = (id, parent) => ({ id, parent });
  const folders = [f("in", "root"), f("a", "root"), f("a1", "a"), f("a2", "a"), f("b", "root")];
  const ids = orders =>
    sortFolders(folders, orders)
      .map(x => x.id)
      .join();
  assert.equal(ids({}), "in,a,a1,a2,b");
  const [, a, a1, a2, b] = folders;
  assert.deepEqual(orderWith(folders, a, b, false), ["in", "b", "a"]);
  assert.equal(ids({ root: ["in", "b", "a"], a: orderWith(folders, a2, a1, true) }), "in,b,a,a2,a1");
  assert.equal(ids({ root: ["b", "gone", "in"] }), "b,in,a,a1,a2"); // a new folder goes last
}
{
  const { splitQuote } = require("../src/text.js");
  const quote = "Ana wrote:\n> one\n>\n> two";
  assert.deepEqual(splitQuote(`Thanks\n\n${quote}`), ["Thanks", quote]);
  assert.deepEqual(splitQuote(`${quote}\n\nThanks\n`), ["Thanks", quote]);
  assert.equal(splitQuote("yes\n> one\nno\n> two")[1], "");
}
assert.deepEqual(parseMailto("mailto:ana+obra@x.cl?subject=Hola%20Ana&CC=luis@x.cl,eva@x.cl&body=1%0D%0A2&attach=/etc/passwd"), {
  to: ["ana+obra@x.cl"],
  cc: ["luis@x.cl", "eva@x.cl"],
  subject: "Hola Ana",
  body: "1\r\n2"
});
assert.deepEqual(parseMailto("mailto:?to=ana@x.cl").to, ["ana@x.cl"]);

// Two mails are due at the same time and both alarms go off: each one leaves once.
async function testSchedule() {
  const wait = (value, ms = 1) => new Promise(r => setTimeout(r, ms, structuredClone(value)));
  const area = data => ({
    get: keys => wait(Object.fromEntries([keys].flat().map(k => [k, data[k]]))),
    set: values => wait(values).then(v => void Object.assign(data, v)),
    remove: () => wait()
  });
  const event = () => ({ addListener: () => {} });
  const due = Date.now() - 10;
  const local = { scheduled: ["A", "B"].map(id => ({ id, at: due, status: "waiting", draft: id })) };
  local.scheduled.push({ id: "C", at: due - 864e5, status: "waiting", draft: "C" }); // too late to leave by itself
  const sent = [];
  let ring,
    asked = 0;
  const messenger = {
    storage: { local: area(local), session: area({}) },
    alarms: { onAlarm: { addListener: f => (ring = f) } },
    runtime: { onStartup: event(), onInstalled: event() },
    compose: {
      onBeforeSend: event(),
      onAfterSend: event(),
      onAfterSave: event(),
      beginNew: id => wait({ id, windowId: 1 }, 10),
      sendMessage: id => wait({ headerMessageId: sent.push(id) + "@x" }, 10)
    },
    messages: { query: ({ headerMessageId: id }) => wait({ messages: [{ id }] }) },
    windows: { update: () => wait() }
  };
  const source = ["later.js", "scheduler.js"].map(f => fs.readFileSync(path.join(__dirname, "../src", f), "utf8")).join("\n");
  new Function("messenger", "sleep", "openWindow", "module", source)(messenger, wait, async () => asked++, undefined);
  await Promise.all([ring({ name: "send:A" }), ring({ name: "send:B" })]);
  assert.deepEqual(sent.sort(), ["A", "B"]);
  assert.deepEqual(
    local.scheduled.map(i => i.id + i.status),
    ["Cmissed"]
  );
  assert(asked);
}
testSchedule().then(() => console.log("ok"));
