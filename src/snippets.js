// Quick replies: short texts of the user's own, used from the reply box and from the compose window.
const completeSnippet = (text, person) => {
  const name =
    person?.name && !person.name.includes("@") && person.name !== person.email?.split("@")[0]
      ? person.name.replace(/^['"]|['"]$/g, "").split(/\s+/)[0]
      : "";
  return name ? text.replace(/\{(nombre|name|nome|nom)\}/gi, name) : text.replace(/ ?\{(nombre|name|nome|nom)\}/gi, "");
};

// Rows to choose from. `use(text)` receives the finished text.
function snippetRows(list, person, use, edit) {
  if (!list.length) return [$("p", { class: "hint" }, T.q.none)];
  return list.map(s =>
    $(
      "div",
      { class: "line" },
      $(
        "button",
        { class: "option-row", onclick: () => use(completeSnippet(s.text, person)) },
        $("span", {}, s.name, $("small", { class: "one" }, s.text.replace(/\s+/g, " ")))
      ),
      edit ? iconButton("edit", `${T.q.edit}: ${s.name}`, () => edit(s)) : null
    )
  );
}

async function openSnippets(textarea, person) {
  const list = await backend.snippets();
  const dialog = $("dialog", { class: "picker times", "aria-label": T.q.title });
  const written = textarea.value.trim();
  const edit = s => {
    dialog.close();
    editSnippet(s, list);
  };
  dialog.append(
    $(
      "div",
      { class: "options" },
      $(
        "section",
        {},
        $("h3", {}, T.q.title),
        ...snippetRows(
          list,
          person,
          text => {
            dialog.close();
            textarea.setRangeText(text, textarea.selectionStart, textarea.selectionEnd, "end");
            textarea.focus();
          },
          edit
        )
      ),
      $(
        "section",
        {},
        $(
          "button",
          { class: "option-row", onclick: () => edit({ name: written.split("\n")[0].slice(0, 40), text: written }) },
          icon("add"),
          $("span", {}, written ? T.q.save : T.q.create)
        )
      )
    )
  );
  showDialog(dialog, true);
}

function editSnippet(snippet, list) {
  const name = $("input", { type: "text", maxlength: 60 }),
    text = $("textarea", { rows: 8 });
  name.value = snippet.name;
  text.value = snippet.text;
  const dialog = $("dialog", { class: "form", "aria-label": T.q.title });
  const others = list.filter(s => s.id !== snippet.id);
  const save = next => {
    dialog.close();
    return backend.saveSnippets(next).catch(fail);
  };
  dialog.append(
    $("h2", {}, T.q.title),
    $("label", {}, T.q.name, name),
    $("label", {}, T.q.text, text),
    $("p", { class: "hint" }, T.q.none),
    $(
      "div",
      { class: "actions" },
      snippet.id
        ? $(
            "button",
            {
              class: "plain",
              onclick: () => {
                save(others);
                toast(T.q.deleted, () => backend.saveSnippets(list).catch(fail));
              }
            },
            T.q.del
          )
        : null,
      $("div", { class: "gap" }),
      $("button", { class: "plain", onclick: () => dialog.close() }, T.close),
      $(
        "button",
        {
          class: "primary",
          onclick: () => {
            if (!text.value.trim()) return text.focus();
            const item = {
              id: snippet.id || crypto.randomUUID(),
              name: name.value.trim() || text.value.trim().split("\n")[0].slice(0, 40),
              text: text.value.trim()
            };
            save(snippet.id ? list.map(s => (s.id === item.id ? item : s)) : [...list, item]);
          }
        },
        T.q.ok
      )
    )
  );
  showDialog(dialog);
}
