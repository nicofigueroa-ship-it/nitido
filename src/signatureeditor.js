// The window to edit signatures and choose which one each address uses.
async function openSignatures() {
  const [saved, identities] = await Promise.all([backend.signatures.load(), backend.signatures.identities()]);
  const { list, use } = structuredClone(saved);
  // The first time, the signatures that Thunderbird already has are offered to start from.
  if (!list.length)
    for (const i of identities) if (i.signature) list.push({ id: crypto.randomUUID(), name: i.email, html: i.signature });
  let selected = null;

  const editor = createEditor({ label: T.w.signature });
  const name = $("input", {
    type: "text",
    "aria-label": T.w.signatureName,
    placeholder: T.w.signatureName,
    oninput: () => {
      selected.name = name.value;
      draw();
    }
  });
  const names = $("div", { class: "names" });
  const uses = $("div", {});
  const form = $("div", { class: "signature" }, name, $("div", { class: "sheet" }, editor.frame, formatBar(editor)));
  const keep = () => {
    if (selected && editor.frame.contentDocument?.body) selected.html = editor.isEmpty ? "" : editor.body.innerHTML;
  };
  async function select(s) {
    selected = s;
    form.hidden = !s;
    draw();
    if (!s) return;
    name.value = s.name;
    await editor.set(s.html || "<p><br></p>");
  }
  function draw() {
    names.replaceChildren(
      ...list.map(s =>
        $(
          "button",
          {
            class: "option-row",
            "aria-pressed": String(s === selected),
            onclick: () => {
              keep();
              select(s).catch(fail);
            }
          },
          $("span", {}, signatureName(s))
        )
      ),
      $("button", { class: "link", onclick: add }, T.w.newSignature)
    );
    uses.replaceChildren(
      ...identities.map(i =>
        $(
          "label",
          { class: "use" },
          $("span", {}, i.email),
          $(
            "select",
            {
              onchange: e => {
                if (e.target.value === "thunderbird") delete use[i.id];
                else use[i.id] = e.target.value;
              }
            },
            ...[["thunderbird", T.w.thunderbirds], ...list.map(s => [s.id, signatureName(s)]), ["", T.w.noSignature]].map(
              ([value, label]) => $("option", { value, selected: value === (use[i.id] ?? "thunderbird") }, label)
            )
          )
        )
      )
    );
  }
  function add() {
    keep();
    const s = { id: crypto.randomUUID(), name: "", html: "" };
    list.push(s);
    select(s)
      .then(() => name.focus())
      .catch(fail);
  }
  const drop = () => {
    list.splice(list.indexOf(selected), 1);
    for (const id in use) if (use[id] === selected.id) delete use[id];
    selected = null;
    select(list[0]).catch(fail);
  };
  form.append($("button", { class: "link", onclick: drop }, T.w.deleteSignature));

  const dialog = $(
    "dialog",
    { class: "signatures", "aria-label": T.w.signatures },
    $("h2", {}, T.w.signatures),
    $("div", { class: "columns" }, names, form),
    $("h3", {}, T.w.useIn),
    uses,
    $(
      "div",
      { class: "actions" },
      $("button", { class: "plain", onclick: () => dialog.close() }, T.w.cancel),
      $(
        "button",
        {
          class: "primary",
          onclick: () => {
            keep();
            dialog.close();
            backend.signatures.save({ list, use }).catch(fail);
          }
        },
        T.w.save
      )
    )
  );
  showDialog(dialog);
  await select(list[0]);
}
