// Shows which messages were forwarded, to whom and when. Thunderbird writes in every forwarded message the id of the
// original, so the sent mail tells it all, also for what was forwarded before Nítido or from its classic window.
const FORWARDED = /^\s*(fwd?|rv|wg|tr|enc|i|res)\s*:/i;
const forwards = {
  seen: new Set(), // sent messages already read
  of: {}, // id of the original -> [{ to: [names], date }]

  async start(sent) {
    const saved = await backend.forwards.load();
    this.seen = new Set(saved.seen);
    this.of = saved.of;
    await this.add(sent);
  },
  async add(messages) {
    const fresh = messages.filter(m => m.mine && !m.isDraft && FORWARDED.test(m.subject) && !this.seen.has(m.headerId));
    let n = 0;
    for (const m of fresh.sort((a, b) => b.date - a.date)) {
      this.seen.add(m.headerId);
      const originals = await backend.forwards.originals(m.id).catch(() => []); // not downloaded: nothing to tell
      for (const id of originals) (this.of[id] ||= []).push({ to: m.to.map(a => a.name), date: m.date });
      if (++n % 50 === 0) await this.show();
    }
    if (n % 50) await this.show();
  },
  async show() {
    renderList();
    this.draw();
    await backend.forwards.save({ seen: [...this.seen], of: this.of });
  },
  text: m =>
    (forwards.of[m.headerId] || [])
      .toSorted((a, b) => a.date - b.date)
      .map(f => T.forwarded(f.to.join(", "), fFull(f.date)))
      .join("\n"),
  // Fills the line below each message of the open conversation.
  draw() {
    for (const line of ui.reader.querySelectorAll(".forwarded")) {
      const text = this.text({ headerId: line.dataset.id });
      line.hidden = !text;
      line.lastChild.textContent = text;
    }
  }
};
