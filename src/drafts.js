// The message being written. It lives in Thunderbird's own compose window, which stays minimized while Nítido's
// shows it: Thunderbird keeps the thread, the drafts and the attachments, and is the one that sends.
const TAB = Number(new URLSearchParams(location.search).get("tab"));
const tell = (what, more) => messenger.runtime.sendMessage({ write: what, tabId: TAB, ...more });
const drafts = {
  async open() {
    const [details, attachments, identities, session] = await Promise.all([
      messenger.compose.getComposeDetails(TAB),
      messenger.compose.listAttachments(TAB),
      this.identities(),
      messenger.storage.session.get(`remind:${TAB}`)
    ]);
    return { details, attachments, identities, days: session[`remind:${TAB}`] || 0 };
  },
  // The addresses one can write from, with the signature each has in Thunderbird. A signature that is kept in a
  // file is not told to add-ons, so it only appears in the messages of its own address.
  async identities() {
    const accounts = await messenger.accounts.list(false);
    return accounts
      .flatMap(a => a.identities)
      .map(i => ({
        id: i.id,
        email: i.email,
        label: i.label || formatAddress(i),
        signature: i.signatureIsPlainText ? $("p", {}, i.signature || "").innerHTML.replace(/\r?\n/g, "<br>") : i.signature || ""
      }));
  },
  details: () => messenger.compose.getComposeDetails(TAB),
  set: details => messenger.compose.setComposeDetails(TAB, details),
  async save() {
    const { messages } = await messenger.compose.saveMessage(TAB, { mode: "draft" });
    return messages[0]?.id;
  },
  attach: file => messenger.compose.addAttachment(TAB, { file }),
  detach: id => messenger.compose.removeAttachment(TAB, id),
  remind: days => messenger.storage.session.set({ [`remind:${TAB}`]: days }),
  // These end with this window closed. The rest happens in writer.js.
  // `asks`: Thunderbird will probably ask about a forgotten attachment.
  send: asks => tell("send", { asks }),
  schedule: (at, remindDays) => tell("schedule", { at, remindDays }),
  classic: () => tell("classic"),
  discard: draftId => tell("discard", { draftId }),
  close: (details, keep) => tell("close", { details, keep }),
  saveSize: writeSize => messenger.storage.local.set({ writeSize }),

  // People from past mail, the ones the user writes to first.
  async people(show) {
    const found = new Map();
    const folders = await messenger.folders.query({}); // asked for two uses, it only gives folders that have both
    const own = new Set((await this.identities()).map(i => i.email.toLowerCase()));
    const count = (raw, points) => {
      const p = parseAddress(raw);
      if (own.has(p.email) || !isEmail(p.email) || AUTO.test(p.email)) return;
      const known = found.get(p.email);
      if (!known) return void found.set(p.email, { ...p, points });
      known.points += points;
      if (known.name === p.email.split("@")[0]) known.name = p.name;
    };
    for (const use of ["sent", "inbox"]) {
      const folderId = folders.filter(f => f.specialUse.includes(use)).map(f => f.id);
      if (!folderId.length) continue;
      const listId = await messenger.messages.query({
        folderId,
        messagesPerPage: 500,
        fromDate: new Date(Date.now() - 730 * DAY),
        returnMessageListId: true
      });
      const abort = () => messenger.messages.abortList(listId); // Thunderbird keeps a list until it is read whole
      addEventListener("pagehide", abort);
      let page;
      do {
        page = await messenger.messages.continueList(listId);
        for (const h of page.messages)
          if (use === "sent") [...h.recipients, ...h.ccList].forEach(r => count(r, 3));
          else count(h.author, 1);
        show([...found.values()].sort((a, b) => b.points - a.points));
      } while (page.id);
      removeEventListener("pagehide", abort);
    }
  }
};
