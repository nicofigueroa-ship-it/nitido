// Stands in for backend.js in the browser demo: same functions, invented mail, no network.
const demoStore = [];
const A = (n, e) => ({ name: n === "me" ? "Alex" : n, email: addressOf(n, e), self: n === "me" });
(LANG === "es" ? MAIL : MAIL_EN).forEach((c, ci) =>
  c.msgs.forEach((m, i) =>
    demoStore.push({
      id: ci * 10 + i + 1,
      headerId: `d${ci}-${i}`,
      subject: (i ? "Re: " : "") + c.t,
      date: Date.now() - m.h * 36e5,
      from: A(m.f, m.e),
      to: [...(m.to || ["me"]), ...(m.cc || [])].map(n => A(n)),
      read: !m.u,
      flagged: !!m.s,
      mine: m.f === "me",
      where: m.f === "me" ? "sent" : "inbox",
      get inInbox() {
        return this.where === "inbox";
      },
      body: {
        html: m.html || "",
        text: m.b || "",
        calendar: m.ics,
        attachments: (m.a || []).map(name => ({ name, part: "1.2", size: 248000 }))
      }
    })
  )
);
const demoNote = () =>
  toast(
    LANG === "es"
      ? "En la extensión, esto abre la ventana de Thunderbird"
      : "In the extension, this opens Thunderbird's own window"
  );
const find = id => demoStore.find(m => m.id === id);
let demoSnippets =
  LANG === "es"
    ? [
        { id: "a", name: "Recibido", text: "Hola {nombre}:\n\nRecibido, lo reviso y te respondo hoy.\n\nSaludos" },
        {
          id: "b",
          name: "Pedir cotización",
          text: "Hola {nombre}:\n\n¿Me puedes enviar una cotización con plazo de entrega?\n\nGracias"
        }
      ]
    : [
        { id: "a", name: "Received", text: "Hi {name},\n\nGot it. I will look at it and reply today.\n\nBest" },
        { id: "b", name: "Ask for a quote", text: "Hi {name},\n\nCould you send me a quote with the delivery date?\n\nThanks" }
      ];
const demoLater = {
  snoozed: {},
  reminders: {},
  scheduled: [
    {
      id: "s1",
      at: new Date().setHours(32, 0, 0, 0),
      status: "waiting",
      subject: LANG === "es" ? "Cotización paneles solares" : "Solar panel quote",
      to: [LANG === "es" ? "Rodrigo Fuentes <rodrigo@example.org>" : "Robert Fields <robert@example.org>"]
    }
  ]
};
const backend = {
  accounts: async () => [
    {
      id: "a",
      name: "alex@example.com",
      folders: ["sent", "drafts", "archives", "trash", "junk"].map(use => ({ id: use, use, name: use, depth: 0 }))
    }
  ],
  load: async ({ folderId }) =>
    demoStore.filter(m => (folderId ? m.where === folderId : m.where === "inbox" || m.where === "sent")).map(m => m),
  allMessages: async () => demoStore.filter(m => m.where !== "junk" && m.where !== "trash"),
  extract: async id => {
    const b = find(id).body;
    return {
      text: b.text.replace(/^>.*$/gm, "") || new DOMParser().parseFromString(b.html, "text/html").body.textContent,
      files: b.attachments.map(a => a.name)
    };
  },
  body: async id => find(id).body,
  unsubscribeInfo: async id => (/newsletter/.test(find(id).from.email) ? "https://example.com" : null),
  unsubscribe: async () => demoNote(),
  snippets: async () => demoSnippets,
  saveSnippets: async s => {
    demoSnippets = s;
  },
  markRead: async (ids, read) =>
    ids.forEach(i => {
      find(i).read = read;
    }),
  flag: async (ids, f) =>
    ids.forEach(i => {
      find(i).flagged = f;
    }),
  archive: async ids =>
    ids.forEach(i => {
      find(i).where = "archives";
    }),
  remove: async ids =>
    ids.forEach(i => {
      find(i).where = "trash";
    }),
  move: async (ids, to) =>
    ids.forEach(i => {
      find(i).where = to;
    }),
  junk: async (ids, on) =>
    ids.forEach(i => {
      find(i).where = on ? "junk" : "inbox";
    }),
  saveMessage: async () => demoNote(),
  openClassic: async () => demoNote(),
  openAccount: async () => demoNote(),
  compose: async () => demoNote(),
  forward: async () => demoNote(),
  openNative: async () => demoNote(),
  openAttachment: async () => demoNote(),
  openLink: () => demoNote(),
  reply: async () => demoNote(),
  inTab: async () => false,
  checkMail: async () => 0,
  ownWindow: async () => {},
  classic: async () => demoNote(),
  postponed: async () => demoLater,
  saveSnoozed: async s => {
    demoLater.snoozed = s;
  },
  onPostponed() {},
  scheduled: async (action, id, at) => {
    demoLater.scheduled = demoLater.scheduled.flatMap(i =>
      i.id !== id ? [i] : action === "move" ? [{ ...i, at, status: "waiting" }] : []
    );
    await refreshLater();
  },
  prefs: async () => ({}),
  savePrefs: async () => {},
  onChange() {}
};
