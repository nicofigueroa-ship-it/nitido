// The middle: the list of conversations, search results and what each row shows.
const daysAgo = d => Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / DAY);
const shortDate = d => {
  const n = daysAgo(d);
  return n <= 0 ? fTime(d) : n < 7 ? fDay(d) : new Date(d).getFullYear() === new Date().getFullYear() ? fMonth(d) : fYear(d);
};
const groupOf = d => {
  const n = daysAgo(d);
  return n <= 0 ? "today" : n === 1 ? "yesterday" : n < 7 ? "week" : n < 31 ? "month" : "older";
};
const people = c => {
  const names = [];
  for (const m of c.messages) {
    const name = m.mine ? T.me : m.from.name;
    if (!names.includes(name)) names.push(name);
  }
  if (names.length === 1 && names[0] === T.me) return `${T.to} ${c.last.to.map(a => a.name).join(", ")}`;
  return (names.length > 1 ? names.map(n => (n === T.me ? n : n.split(" ")[0])) : names).join(", ");
};
const initials = n =>
  n
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0] || "")
    .join("")
    .toUpperCase();

function renderList() {
  const single = !state.prefs.pane || innerWidth <= 820;
  const reading = single && !!state.openId;
  ui.main.classList.toggle("single", single);
  ui.list.hidden = reading;
  ui.reader.hidden = single && !reading;
  ui.pane.title = state.prefs.pane ? T.paneOff : T.paneOn;
  ui.pane.setAttribute("aria-label", ui.pane.title);
  ui.pane.setAttribute("aria-pressed", String(state.prefs.pane));
  const list = visible();
  const checked = list.filter(c => state.checked.has(c.id));
  const title = state.results ? T.results : state.folder ? folderName(state.folder) : T[state.view];
  const scroll = ui.rows?.scrollTop || 0;
  ui.rows = $("div", { class: "rows" });
  if (state.loading) ui.rows.append($("p", { class: "empty" }, T.loading));
  else if (state.query && !mailIndex.ready) ui.rows.append($("p", { class: "empty" }, T.s.preparing));
  else if (!list.length) ui.rows.append($("p", { class: "empty" }, state.query ? T.s.none : T.empty));
  let group,
    best = 0;
  const inLater = state.view === "later" && !state.folder && !state.results;
  if (inLater && state.postponed.scheduled.length) {
    if (!list.length) ui.rows.replaceChildren();
    ui.rows.append(
      $("div", { class: "group" }, T.l.scheduled),
      ...state.postponed.scheduled.toSorted((a, b) => a.at - b.at).map(scheduledRow)
    );
  }
  if (state.query && state.found) {
    ui.rows.append(...searchHead());
    best = state.found.best.filter(r => !state.hiddenIds.has(r.c.id)).length;
    if (best) ui.rows.append($("div", { class: "group" }, T.s.best), ...list.slice(0, best).map(row));
  }
  for (const c of list.slice(best, state.shown)) {
    const g = inLater ? "snoozed" : groupOf(c.date);
    if (g !== group) ui.rows.append($("div", { class: "group" }, (group = g) === "snoozed" ? T.l.snoozedGroup : T[g]));
    ui.rows.append(row(c));
  }
  if (list.length > state.shown)
    ui.rows.append(
      $(
        "button",
        {
          class: "plain",
          onclick: () => {
            state.shown += 100;
            renderList();
          }
        },
        T.showMore
      )
    );
  else if (!state.loading && !state.results && !inLater && state.days)
    ui.rows.append(
      $(
        "button",
        {
          class: "plain",
          onclick: () => {
            state.days = state.days < 365 ? 365 : 0;
            state.loading = true;
            renderList();
            load().catch(fail);
          }
        },
        T.more
      )
    );
  ui.list.replaceChildren(
    $(
      "div",
      { class: "bar" },
      ...(checked.length
        ? [
            $("h1", {}, `${checked.length} ${T.selected}`),
            inTrash() && iconButton("restore", T.restore, () => act.restore(checked)),
            iconButton("archive", T.archive, () => act.archive(checked)),
            iconButton("remove", T.remove, () => act.remove(checked)),
            iconButton("snooze", T.l.snooze, () => openSnooze(checked)),
            iconButton("read", T.markRead, () => {
              state.checked.clear();
              act.read(checked, true);
            })
          ]
        : [
            $(
              "h1",
              {},
              title,
              state.results
                ? mailIndex.ready
                  ? $("small", {}, T.s.count(list.length))
                  : null
                : !state.results && !inLater && state.days
                  ? $("small", {}, T.pastPeriod(state.days))
                  : null
            ),
            iconButton("sync", `${T.checkMail} (F5)`, checkMail, "icon" + (state.checking ? " spin" : ""))
          ])
    ),
    ui.rows
  );
  ui.rows.scrollTop = scroll;
}

const filterLabel = f => {
  const S = T.s;
  if (f.key === "from" || f.key === "to") return S[f.key](f.name.replace(/(^|\s)\p{L}/gu, x => x.toUpperCase()));
  if (f.key === "fileType") return S.types[f.type];
  if (f.key !== "date") return S[f.key];
  if (f.id === "last") return S.last(f.days);
  if (f.id === "inYear") return String(new Date(f.from).getFullYear());
  if (f.id === "inMonth") return new Intl.DateTimeFormat(LOCALE, { month: "long", year: "numeric" }).format(f.from);
  return S[f.id];
};
// What was understood from the query, always visible and removable.
function searchHead() {
  const { filters, suggestions, corrected, partial, lastWord } = state.found;
  const chips = [
    ...filters.map(f =>
      $(
        "button",
        {
          class: "chip on",
          title: T.s.remove,
          onclick: () => {
            if (f.operator)
              return setQuery(
                (" " + foldText(ui.search.value) + " ")
                  .replace(/[\u2018\u2019]/g, "'")
                  .replace(" " + f.raw + " ", " ")
                  .trim(),
                true
              );
            state.ignored.add(f.raw);
            runSearch();
          }
        },
        filterLabel(f),
        $("span", { "aria-hidden": "true" }, "\u00d7")
      )
    ),
    ...suggestions.map(p =>
      $(
        "button",
        {
          class: "chip",
          title: p.email,
          onclick: () => {
            const value = ui.search.value.trimEnd(),
              at = foldText(value).lastIndexOf(lastWord);
            setQuery(`${value.slice(0, at)}${SEARCH_WORDS[LANG].from.split("|")[0]}:${p.email} `, true);
            ui.search.focus();
          }
        },
        T.s.from(p.name)
      )
    )
  ];
  const notes = [
    corrected && T.s.corrected(corrected),
    partial && T.s.partial,
    mailIndex.reading && mailIndex.done < mailIndex.total && T.s.reading(Math.floor((100 * mailIndex.done) / mailIndex.total))
  ].filter(Boolean);
  return [
    chips.length ? $("div", { class: "chips" }, ...chips) : null,
    ...notes.map(n => $("p", { class: "hint", role: "status" }, n))
  ].filter(Boolean);
}
const marked = text =>
  state.query && state.found ? markParts(text, state.found.words).map((t, i) => (i % 2 ? $("mark", {}, t) : t)) : [text];

const previews = new Map();
const watcher = new IntersectionObserver(entries => {
  for (const e of entries)
    if (e.isIntersecting) {
      watcher.unobserve(e.target);
      fillPreview(e.target);
    }
});
async function fillPreview(el) {
  const id = Number(el.dataset.id);
  if (!previews.has(id)) {
    try {
      previews.set(
        id,
        ownText(await getBody(id))
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 10000)
      );
    } catch {
      return;
    }
  }
  showPreview(el, previews.get(id));
}
const showPreview = (el, text) =>
  el.replaceChildren(...(state.query && state.found ? marked(excerpt(text, state.found.words)) : [text.slice(0, 200)]));
function row(c) {
  const forwarded = c.messages.map(forwards.text).filter(Boolean).join("\n");
  const shownId = (state.results && state.hits.get(c.id)) || c.last.id;
  const preview = $("div", { class: "preview", "data-id": shownId }, "\u00a0");
  const chasing = c.back === "followUp" && !state.results;
  if (chasing) {
    preview.textContent = T.l.noAnswer(daysAgo(c.asked));
    preview.classList.add("chase");
  } else if (previews.has(shownId)) showPreview(preview, previews.get(shownId));
  else watcher.observe(preview);
  const stop = fn => e => {
    e.stopPropagation();
    fn();
  };
  const check = $("input", {
    type: "checkbox",
    class: "check",
    "aria-label": `${T.select}: ${c.subject}`,
    onclick: e => {
      e.stopPropagation();
      check.checked ? state.checked.add(c.id) : state.checked.delete(c.id);
      renderList();
    }
  });
  check.checked = state.checked.has(c.id);
  return $(
    "div",
    {
      class: `row${check.checked ? " checked" : ""}${c.unread ? " unread" : ""}${c.id === state.openId ? " open" : ""}`,
      role: "button",
      tabindex: 0,
      "data-conv": c.id,
      draggable: "true",
      ondragstart: e => startDrag(e, c),
      onclick: () => open(c),
      onkeydown: e => {
        if (e.key === "Enter" && e.target === e.currentTarget) open(c);
      }
    },
    check,
    $("div", { class: "who" }, ...marked(people(c)), c.messages.length > 1 ? $("i", {}, `  ${c.messages.length}`) : null),
    $("div", { class: "subject" }, ...marked(c.messages.at(0).subject || T.noSubject)),
    preview,
    $("div", { class: "star" }, c.flagged ? icon("flagOn") : null),
    $(
      "div",
      {
        class: "date",
        title: c.back === "snooze" ? T.l.back(fFull(c.date)) : c.remindAt ? T.l.remindOn(fFull(c.remindAt)) : undefined
      },
      forwarded ? $("span", { class: "sent-on", title: forwarded }, icon("forward")) : null,
      c.back || c.remindAt ? icon("snooze") : null,
      c.snoozed && !state.results ? fFull(c.snoozed) : shortDate(c.date)
    ),
    $(
      "div",
      { class: "acts" },
      chasing
        ? iconButton(
            "done",
            T.done,
            stop(() => act.done(c))
          )
        : null,
      inTrash() &&
        iconButton(
          "restore",
          T.restore,
          stop(() => act.restore([c]))
        ),
      iconButton(
        "archive",
        T.archive,
        stop(() => act.archive([c]))
      ),
      iconButton(
        "remove",
        T.remove,
        stop(() => act.remove([c]))
      ),
      iconButton(
        "snooze",
        T.l.snooze,
        stop(() => openSnooze([c]))
      ),
      chasing
        ? null
        : iconButton(
            c.unread ? "read" : "unread",
            c.unread ? T.markRead : T.markUnread,
            stop(() => act.read([c], c.unread))
          ),
      iconButton(
        c.flagged ? "flagOn" : "flag",
        c.flagged ? T.unflag : T.flag,
        stop(() => act.flag(c))
      )
    )
  );
}
