// Keeps what the search needs: every header in memory, and the text of the mail in a database inside
// Thunderbird's profile on this computer. Nothing is sent anywhere. Encrypted mail is not opened for this.
const mailIndex = {
  messages: new Map(),
  docs: new Map(),
  texts: new Map(),
  total: 0,
  done: 0,
  ready: false,
  db: null,
  enabled: true,
  conversations: null,
  vocabulary: null,
  people: null,
  failed: new Set(), // could not be read, for example because it is not downloaded; tried again after a restart

  add(list) {
    for (const m of list) {
      const text = this.texts.get(m.headerId);
      this.messages.set(m.id, m);
      this.docs.set(m.id, {
        s: foldText(m.subject),
        p: foldText([m.from, ...m.to].map(a => a.name).join(" ")),
        e: [m.from, ...m.to].map(a => a.email).join(" "),
        a: text?.a || "",
        b: text?.b || ""
      });
    }
    this.conversations = this.vocabulary = this.people = null;
  },
  remove(ids) {
    for (const id of ids) {
      this.messages.delete(id);
      this.docs.delete(id);
    }
    this.conversations = this.vocabulary = this.people = null;
  },

  async start(enabled, progress) {
    this.enabled = enabled;
    this.progress = progress;
    if (enabled) await this.open();
    await this.scan();
  },
  // Folders can fill in after startup, when Thunderbird downloads or rebuilds them, so the scan is repeated
  // when a search begins and the last one is not recent.
  scanned: 0,
  async refresh() {
    if (this.ready && Date.now() - this.scanned > 3 * 6e4) await this.scan();
  },
  async scan() {
    this.scanned = Date.now();
    const list = await backend.allMessages();
    this.messages.clear();
    this.docs.clear();
    this.add(list);
    this.ready = true;
    this.progress();
    this.read();
  },

  async open() {
    try {
      this.db = await new Promise((resolve, reject) => {
        const r = indexedDB.open("text", 2);
        r.onupgradeneeded = () => {
          if (r.result.objectStoreNames.contains("mail")) r.result.deleteObjectStore("mail");
          r.result.createObjectStore("mail");
        };
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      const store = this.db.transaction("mail").objectStore("mail");
      const [keys, values] = await Promise.all(
        [store.getAllKeys(), store.getAll()].map(
          r =>
            new Promise((resolve, reject) => {
              r.onsuccess = () => resolve(r.result);
              r.onerror = () => reject(r.error);
            })
        )
      );
      keys.forEach((k, i) => {
        this.texts.set(k, values[i]);
      });
    } catch (e) {
      console.warn("The search index is only kept in memory", e);
    }
  },
  write(fn) {
    try {
      if (this.db) fn(this.db.transaction("mail", "readwrite").objectStore("mail"));
    } catch (e) {
      console.warn(e);
    }
  },

  // Reads the mail that is not in the database yet, newest first and with pauses, so that Thunderbird stays responsive.
  reading: false,
  again: false,
  async read() {
    if (this.reading) this.again = true;
    if (this.reading || !this.enabled) return;
    this.reading = true;
    const pending = [...this.messages.values()]
      .filter(m => !this.texts.has(m.headerId) && !this.failed.has(m.headerId))
      .sort((a, b) => b.date - a.date);
    this.total = this.messages.size;
    this.done = this.total - pending.length;
    for (const m of pending) {
      if (!this.enabled) break;
      if (this.messages.has(m.id) && !this.texts.has(m.headerId)) {
        try {
          const { text, files } = await backend.extract(m.id);
          const entry = { b: foldText(text).replace(/\s+/g, " ").slice(0, 10000), a: foldText(files.join("  ")) };
          this.texts.set(m.headerId, entry);
          const doc = this.docs.get(m.id);
          if (doc) Object.assign(doc, entry);
          if (m.headerId) this.write(store => store.put(entry, m.headerId));
        } catch {
          this.failed.add(m.headerId);
        }
        await new Promise(r => setTimeout(r, 10));
      }
      if (++this.done % 25 === 0) this.progress();
    }
    this.reading = false;
    this.vocabulary = null;
    if (this.again) {
      this.again = false;
      return this.read();
    }
    this.done = this.total;
    this.progress();
    // Forget the text of mail that no longer exists.
    const alive = new Set([...this.messages.values()].map(m => m.headerId));
    const gone = [...this.texts.keys()].filter(k => !alive.has(k));
    if (this.enabled && this.ready && gone.length)
      this.write(store =>
        gone.forEach(k => {
          store.delete(k);
          this.texts.delete(k);
        })
      );
  },
  async setEnabled(on) {
    this.enabled = on;
    if (on) {
      if (!this.db) await this.open();
      return this.read();
    }
    this.write(store => store.clear());
    this.texts.clear();
    for (const d of this.docs.values()) d.a = d.b = "";
    this.progress();
  },

  // Every word in the mail and how often it appears, to correct typing mistakes. Built when first needed.
  words() {
    if (!this.vocabulary) {
      this.vocabulary = new Map();
      for (const d of this.docs.values())
        for (const w of `${d.s} ${d.p} ${d.b}`.split(/[^a-z0-9]+/))
          if (w.length > 3 && w.length < 25) this.vocabulary.set(w, (this.vocabulary.get(w) || 0) + 1);
    }
    return this.vocabulary;
  },

  search(query, ignored, done) {
    if (!this.people) {
      const people = new Map();
      for (const m of this.messages.values())
        for (const a of m.mine ? m.to : [m.from]) {
          if (a.self) continue;
          const p = people.get(a.email);
          if (p) p.count++;
          else people.set(a.email, { name: a.name, email: a.email, count: 1 });
        }
      this.people = [...people.values()].sort((a, b) => b.count - a.count);
    }
    this.conversations ||= buildConversations([...this.messages.values()], done, Date.now());
    const parsed = parseQuery(query, { people: this.people, ignored, languages: [LANG, "en"] });
    const found = searchConversations(this.conversations, this.docs, parsed, () => this.words());
    // Somebody whose name is being typed can be turned into a sender filter with one click.
    const last = parsed.words.at(-1);
    const suggestions =
      parsed.filters.some(f => f.key === "from") || !last || last.phrase || last.text.length < 2
        ? []
        : this.people
            .filter(p =>
              foldText(p.name)
                .split(/[^a-z0-9]+/)
                .some(n => n.startsWith(last.text))
            )
            .slice(0, 3);
    return { ...found, filters: parsed.filters, suggestions, lastWord: last?.text };
  }
};
