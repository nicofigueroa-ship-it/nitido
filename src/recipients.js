// A line of recipients: every address is a chip, and people from past mail are suggested while typing.
let people = []; // [{ name, email }], the most used first
function suggestions(text, taken) {
  const words = fold(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const fits = p => {
    const at = fold(`${p.name} ${p.email}`);
    return words.every(w => at.startsWith(w) || at.includes(` ${w}`) || at.includes(`@${w}`) || at.includes(`.${w}`));
  };
  return people.filter(p => !taken.has(p.email) && fits(p)).slice(0, 6);
}

function recipientField(label, onChange) {
  const chosen = []; // { name, email }, or { raw } for a mailing list, which is kept as Thunderbird gave it
  const list = $("div", { class: "suggest", role: "listbox", hidden: true });
  const input = $("input", {
    type: "text",
    "aria-label": label,
    autocomplete: "off",
    spellcheck: "false",
    oninput: () => suggest(),
    onblur: () => {
      list.hidden = true;
      accept();
    },
    onkeydown: e => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      const options = [...list.children];
      if (step && !list.hidden) {
        e.preventDefault();
        mark((Math.max(marked, step < 0 ? 0 : -1) + step + options.length) % options.length);
      } else if (["Enter", ",", ";"].includes(e.key) || (e.key === "Tab" && input.value.trim())) {
        if (e.key === "," && (input.value.match(/"/g) || []).length % 2) return; // a comma inside a quoted name
        if (e.key === "Enter" && e.ctrlKey) return;
        e.preventDefault();
        if (!list.hidden && marked >= 0 && e.key !== "," && e.key !== ";") add(shown[marked]);
        else accept();
      } else if (e.key === "Backspace" && !input.value && chosen.length) remove(chosen.at(-1));
      else if (e.key === "Escape") list.hidden = dismissed = true;
    },
    onpaste: e => {
      const text = e.clipboardData.getData("text/plain");
      if (!text.includes("@")) return;
      e.preventDefault();
      input.value += text;
      accept();
    }
  });
  const chips = $("div", { class: "to", onclick: e => e.target === chips && input.focus() }, input, list);
  let shown = [],
    marked = 0, // -1 when what is typed is an address already and none of the suggestions is that one
    dismissed = false; // with Escape, until something else is typed

  const mark = i => {
    marked = i;
    [...list.children].forEach((o, n) => o.setAttribute("aria-selected", String(n === i)));
  };
  function suggest() {
    dismissed = false;
    shown = suggestions(input.value, new Set(chosen.map(p => p.email)));
    list.replaceChildren(
      ...shown.map(p =>
        $(
          "button",
          {
            class: "option-row",
            role: "option",
            tabindex: -1,
            onmousedown: e => {
              e.preventDefault();
              add(p);
            }
          },
          $("span", {}, p.name, $("small", {}, p.email))
        )
      )
    );
    list.hidden = !shown.length;
    const typed = input.value.trim().toLowerCase();
    mark(isEmail(typed) ? shown.findIndex(p => p.email === typed) : 0);
  }
  function draw() {
    chips.querySelectorAll(".person").forEach(e => e.remove());
    input.before(
      ...chosen.map(p =>
        $(
          "span",
          { class: "person" + (p.raw || isEmail(p.email) ? "" : " wrong"), title: p.email },
          p.name,
          $("button", { "aria-label": `${T.w.remove} ${p.name}`, onclick: () => remove(p) }, icon("dismiss"))
        )
      )
    );
  }
  function add(p) {
    if (!chosen.some(c => c.email === p.email)) chosen.push(p);
    input.value = "";
    list.hidden = true;
    draw();
    onChange();
    input.focus();
  }
  function remove(p) {
    chosen.splice(chosen.indexOf(p), 1);
    draw();
    onChange();
    input.focus();
  }
  // Turns what was typed or pasted into chips. Something that is not an address becomes one too, marked as wrong.
  function accept() {
    const typed = splitAddresses(input.value).map(parseAddress);
    if (!typed.length) return;
    input.value = "";
    list.hidden = true;
    for (const p of typed) if (!chosen.some(c => c.email === p.email)) chosen.push(p);
    draw();
    onChange();
  }
  return {
    row: $("div", { class: "field" }, $("span", {}, label), chips),
    focus: () => input.focus(),
    accept,
    // People arrive while the window is already in use: what is being typed may have suggestions now.
    refresh: () => document.activeElement === input && list.hidden && !dismissed && suggest(),
    get: () => chosen.map(p => p.raw || formatAddress(p)),
    get wrong() {
      return chosen.some(p => !p.raw && !isEmail(p.email));
    },
    set(values) {
      chosen.splice(
        0,
        Infinity,
        ...values.map(v => (typeof v === "string" ? parseAddress(v) : { raw: v, name: T.w.list, email: v.id }))
      );
      draw();
    }
  };
}
