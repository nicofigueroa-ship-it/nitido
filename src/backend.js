// The only file that talks to Thunderbird. demo.js offers the same functions with invented mail.
const backend = {
  selves: new Set(),
  folders: new Map(),

  async accounts() {
    const accounts = (await messenger.accounts.list(true)).filter(a => a.type !== "nntp");
    const out = [];
    for (const a of accounts) {
      for (const i of a.identities) this.selves.add(i.email.toLowerCase());
      const folders = [];
      const walk = (f, depth, parent) => {
        const use = (f.specialUse || [])[0];
        const item = { id: f.id, name: f.name, use, depth, parent };
        if (!f.isRoot) {
          folders.push(item);
          this.folders.set(f.id, item);
        }
        for (const s of f.subFolders || []) walk(s, f.isRoot ? 0 : depth + 1, f.id);
      };
      walk(a.rootFolder, 0, null);
      if (folders.length) out.push({ id: a.id, name: a.name, email: a.identities[0]?.email, imap: a.type === "imap", folders });
    }
    return out;
  },

  address(raw) {
    const a = parseAddress(raw);
    a.self = this.selves.has(a.email);
    return a;
  },

  header(h) {
    const folder = this.folders.get(h.folder?.id);
    const from = this.address(h.author);
    return {
      id: h.id,
      headerId: h.headerMessageId,
      subject: h.subject || "",
      date: +new Date(h.date),
      from,
      to: [...h.recipients, ...h.ccList].map(r => this.address(r)),
      copies: h.ccList.length, // how many of them, at the end, got a copy
      read: h.read,
      flagged: h.flagged,
      mine: from.self || folder?.use === "sent",
      folder: h.folder?.id,
      inInbox: folder?.use === "inbox",
      isDraft: folder?.use === "drafts"
    };
  },

  async collect(query) {
    let page = await messenger.messages.query({ messagesPerPage: 500, ...query });
    const out = [...page.messages];
    while (page.id) {
      page = await messenger.messages.continueList(page.id);
      out.push(...page.messages);
    }
    return out.map(h => this.header(h));
  },

  async load({ folderId, days }) {
    const wanted = folderId
      ? [folderId]
      : [...this.folders.values()].filter(f => f.use === "inbox" || f.use === "sent").map(f => f.id);
    if (!wanted.length) return [];
    const query = { folderId: wanted };
    if (days) query.fromDate = new Date(Date.now() - days * DAY);
    return this.collect(query);
  },

  // Everything except junk and trash.
  async allMessages() {
    const wanted = [...this.folders.values()].filter(f => f.use !== "junk" && f.use !== "trash").map(f => f.id);
    return wanted.length ? this.collect({ folderId: wanted }) : [];
  },

  // The text and attachment names of a message, for the search. Encrypted parts stay encrypted.
  async extract(id) {
    const text = [],
      files = [];
    const walk = part => {
      const disposition = (part.headers?.["content-disposition"] || [""])[0];
      if (part.name && (/^attachment/i.test(disposition) || !/^(image|text)\//.test(part.contentType))) files.push(part.name);
      else if (part.body && part.contentType === "text/plain") text.push({ plain: part.body });
      else if (part.body && part.contentType === "text/html") text.push({ html: part.body });
      for (const p of part.parts || []) walk(p);
    };
    walk(await messenger.messages.getFull(id, { decrypt: false }));
    const plain = text.filter(t => t.plain?.trim()).map(t => t.plain.replace(/^>.*$/gm, ""));
    return {
      files,
      text: plain.length
        ? plain.join("\n")
        : text
            .filter(t => t.html)
            .map(t => htmlToText(t.html, " "))
            .join("\n")
    };
  },

  async body(id) {
    const [parts, attachments] = await Promise.all([
      messenger.messages.listInlineTextParts(id),
      messenger.messages.listAttachments(id)
    ]);
    let html = parts
      .filter(p => p.contentType === "text/html")
      .map(p => p.content)
      .join("<hr>");
    const text = parts
      .filter(p => p.contentType === "text/plain")
      .map(p => p.content)
      .join("\n");
    // Images that travel inside the mail, such as logos in signatures, are referred to as cid:<content id>.
    const embedded = new Set();
    for (const a of attachments) {
      const cid = (a.contentId || "").replace(/^<|>$/g, "");
      if (!cid || !/^image\//.test(a.contentType)) continue;
      const refs = [...new Set([`cid:${cid}`, `cid:${encodeURIComponent(cid)}`])].filter(r => html.includes(r));
      if (!refs.length) continue;
      embedded.add(a.partName);
      const file = await messenger.messages.getAttachmentFile(id, a.partName);
      const url = (await readAsDataUrl(file)).replace(/^data:[^;,]*/, `data:${a.contentType}`);
      for (const r of refs) html = html.replaceAll(r, url);
    }
    let calendar = parts.find(p => p.contentType === "text/calendar")?.content || null;
    const file = !calendar && attachments.find(a => a.contentType === "text/calendar" || /\.ics$/i.test(a.name || ""));
    if (file) calendar = await (await messenger.messages.getAttachmentFile(id, file.partName)).text();
    return {
      html,
      text,
      calendar,
      attachments: attachments
        .filter(a => !embedded.has(a.partName) && !(a.contentDisposition === "inline" && a.contentId))
        .map(a => ({ name: a.name || a.partName, part: a.partName, size: a.size }))
    };
  },

  // Where a newsletter says one can unsubscribe. Only what its own header offers: a web page or an address.
  async unsubscribeInfo(id) {
    const { headers = {} } = await messenger.messages.getFull(id, { decrypt: false });
    const links = [...(headers["list-unsubscribe"] || []).join(",").matchAll(/<([^>]+)>/g)].map(x => x[1].trim());
    return links.find(l => /^https:\/\//i.test(l)) || links.find(l => /^mailto:/i.test(l)) || null;
  },
  // Opens the page in the browser, or a message ready to be sent by the user.
  async unsubscribe(link) {
    if (/^https:/i.test(link)) return this.openLink(link);
    const { to, subject, body } = parseMailto(link);
    return messenger.compose.beginNew({
      to,
      subject: subject || "unsubscribe",
      plainTextBody: body || "unsubscribe",
      isPlainText: true
    });
  },

  async openAttachment(id, part) {
    const tab = await messenger.tabs.getCurrent();
    return messenger.messages.openAttachment(id, part, tab.id);
  },
  markRead: (ids, read) => Promise.all(ids.map(id => messenger.messages.update(id, { read }))),
  flag: (ids, flagged) => Promise.all(ids.map(id => messenger.messages.update(id, { flagged }))),
  archive: ids => messenger.messages.archive(ids),
  // Uses the account's own deletion setting, which by default moves mail to the trash.
  remove: ids => messenger.messages.delete(ids, { deletePermanently: false, isUserAction: true }),
  move: (ids, folderId) => messenger.messages.move(ids, folderId, { isUserAction: true }),
  async wasDraft(id) {
    const { headers = {} } = await messenger.messages.getFull(id, { decrypt: false });
    return "x-mozilla-draft-info" in headers;
  },
  async junk(ids, junk, folderId) {
    await Promise.all(ids.map(id => messenger.messages.update(id, { junk })));
    if (folderId) await messenger.messages.move(ids, folderId);
  },
  async saveMessage(id, subject) {
    const url = URL.createObjectURL(await messenger.messages.getRaw(id, { data_format: "File" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${
      subject
        .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
        .trim()
        .slice(0, 80) || "mail"
    }.eml`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  },
  async openNative(id) {
    if (await this.inTab()) return messenger.messageDisplay.open({ messageId: id, location: "tab", active: true });
    return messenger.runtime.sendMessage({ openNative: id });
  },
  openLink: url => messenger.windows.openDefaultBrowser(url),

  // Opens a window to write in: "new", "reply", "replyAll", "forward", or "edit" for a draft. Never sends by itself.
  write: (kind, id) => messenger.runtime.sendMessage({ write: "open", kind, id }),
  // A new message for a link to an address, with what the link brings.
  writeTo(link) {
    const { body, ...details } = parseMailto(link);
    if (body) details.body = $("p", {}, body).innerHTML.replace(/\r?\n/g, "<br>");
    return messenger.runtime.sendMessage({ write: "open", kind: "new", details });
  },

  // Thunderbird shows an address bar above extension tabs; a window of our own has none.
  async inTab() {
    return (await messenger.windows.getCurrent()).type === "normal";
  },
  ownWindow: () => messenger.runtime.sendMessage("own-window"),
  // Resolves to how many messages arrived. A folder of an IMAP account is brought up to date too.
  checkMail: folderId => messenger.runtime.sendMessage({ checkMail: true, folderId }),
  // Shows one part of classic Thunderbird in a window next to Nítido, which stays the main interface.
  openClassic: space => messenger.runtime.sendMessage({ openClassic: space }),
  classic: () => messenger.runtime.sendMessage("classic"),

  forwards: {
    load: async () => (await messenger.storage.local.get("forwards")).forwards || { seen: [], of: {} },
    save: value => messenger.storage.local.set({ forwards: value }),
    // The ids of the messages that a sent one forwards.
    async originals(id) {
      const { headers = {} } = await messenger.messages.getFull(id, { decrypt: false });
      return [...(headers["x-forwarded-message-id"] || []).join(" ").matchAll(/<([^>]+)>/g)].map(x => x[1]);
    }
  },

  // Snoozed conversations, follow-up reminders and scheduled mail, kept by the add-on.
  async postponed() {
    return messenger.storage.local.get({ snoozed: {}, reminders: {}, scheduled: [] });
  },
  saveSnoozed: snoozed => messenger.storage.local.set({ snoozed }),
  scheduled: (action, id, at) => messenger.runtime.sendMessage({ scheduled: action, id, at }),
  onPostponed(changed, sending, drafted) {
    messenger.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && (changes.reminders || changes.scheduled)) changed();
      if (area === "session" && changes.undo?.newValue)
        sending(changes.undo.newValue.until, () => messenger.runtime.sendMessage({ undoSend: changes.undo.newValue.tabId }));
      if (area === "session" && changes.drafted?.newValue) drafted(changes.drafted.newValue.kept);
    });
  },

  async prefs() {
    return (await messenger.storage.local.get("prefs")).prefs || {};
  },
  savePrefs: prefs => messenger.storage.local.set({ prefs }),

  onChange(callback) {
    const m = messenger.messages;
    const all = async page => {
      const out = [...page.messages];
      while (page.id) {
        page = await m.continueList(page.id);
        out.push(...page.messages);
      }
      return out;
    };
    const wanted = h => !["junk", "trash"].includes(this.folders.get(h.folder?.id)?.use);
    const changed = async (gone, come) => {
      const removed = gone ? (await all(gone)).map(h => h.id) : [];
      const added = come ? await all(come) : [];
      // Mail in a folder that did not exist when Nítido opened, for example in a new account.
      const accounts = added.some(h => h.folder && !this.folders.has(h.folder.id)) ? await this.accounts() : null;
      callback(
        removed,
        added.filter(wanted).map(h => this.header(h)),
        accounts
      );
    };
    m.onNewMailReceived.addListener((folder, list) => changed(null, list), true); // also what was sent from another device
    m.onUpdated.addListener(h => changed(null, { messages: [h] }));
    m.onMoved.addListener((from, to) => changed(from, to));
    m.onCopied.addListener((from, to) => changed(null, to));
    m.onDeleted.addListener(list => changed(list, null));
    // Thunderbird does not report the copy of what was just sent, so the background part does.
    messenger.storage.session.onChanged.addListener(async ({ sent }) => {
      if (sent?.newValue) await changed(null, { messages: await Promise.all(sent.newValue.map(id => m.get(id))) });
    });
  }
};
