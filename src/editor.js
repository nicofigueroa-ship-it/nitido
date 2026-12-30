// A small editor for formatted text, for the window to write in.
// The text lives in a frame of its own, where no script can run, so the styles of quoted mail stay inside it.
const QUOTES = "blockquote[type=cite], .moz-cite-prefix";

function createEditor({ label, onInput = () => {}, onFiles = () => {} }) {
  const frame = $("iframe", { class: "editor", sandbox: "allow-same-origin", title: label });
  let doc = null;

  // The images keep their proportions without a change to the mail, which will be sent.
  const viewStyle = coloured => `${pageStyle(coloured)}
    body { margin: 0; padding: 16px 24px; min-height: calc(100vh - 32px); outline: 0; }
    img { object-fit: contain; }
    img[width][height] { height: auto !important; }
    img[src^="http" i], img[src^="//"] { display: none; }
    :root.folded :is(${QUOTES}) { display: none; }`;

  function clean(source) {
    source
      .querySelectorAll("script, base, iframe, object, embed, meta[http-equiv=refresh i], [data-nitido]")
      .forEach(e => e.remove());
    for (const e of source.querySelectorAll("*"))
      for (const { name, value } of [...e.attributes])
        if (/^on/i.test(name) || /^\s*javascript:/i.test(value)) e.removeAttribute(name);
    return source;
  }
  function withoutQuotes(body) {
    const own = body.cloneNode(true);
    own.querySelectorAll(QUOTES).forEach(e => e.remove());
    return own;
  }

  const editor = {
    frame,
    // The nodes of a piece of HTML, without anything active. The body tag keeps its styles in place.
    parse: html => [...clean(new DOMParser().parseFromString("<!DOCTYPE html><body>" + html, "text/html")).body.childNodes],
    // Shows a whole HTML document, or a piece of one.
    set(html) {
      const source = clean(new DOMParser().parseFromString(html, "text/html"));
      const policy = source.createElement("meta");
      policy.httpEquiv = "Content-Security-Policy";
      policy.content = "default-src 'none'; img-src data:; style-src 'unsafe-inline'";
      const style = source.createElement("style");
      style.textContent = viewStyle(hasColours(withoutQuotes(source.body)));
      for (const e of [policy, style]) e.dataset.nitido = "";
      source.head.prepend(policy);
      source.head.append(style);
      return new Promise(resolve => {
        frame.addEventListener("load", () => resolve(ready()), { once: true });
        frame.srcdoc = "<!DOCTYPE html>" + source.documentElement.outerHTML;
      });
    },
    // The document without what this editor added to show it.
    get() {
      const copy = clean(doc.cloneNode(true));
      copy.body.removeAttribute("contenteditable");
      copy.documentElement.removeAttribute("class");
      return "<!DOCTYPE html>" + copy.documentElement.outerHTML;
    },
    get body() {
      return doc.body;
    },
    // What the user wrote, without quoted mail.
    get text() {
      return withoutQuotes(doc.body).textContent.trim();
    },
    get isEmpty() {
      return !this.text && !withoutQuotes(doc.body).querySelector("img");
    },
    fold(on) {
      doc.documentElement.classList.toggle("folded", on);
    },
    // Puts the cursor where the user is expected to write: the first empty line, outside quoted mail.
    focus() {
      const empty = [...doc.body.children].find(
        e => /^(P|DIV|BR)$/.test(e.tagName) && !e.textContent.trim() && !e.matches(QUOTES)
      );
      frame.focus();
      doc.body.focus();
      if (empty) doc.getSelection().collapse(empty.tagName === "BR" ? doc.body : empty, 0);
    },
    run(command, value) {
      frame.focus();
      doc.execCommand(command, false, value);
    },
    is: command => !!doc?.queryCommandState(command),
    get selectedText() {
      return doc.getSelection().toString();
    },
    insertImage(file) {
      return readAsDataUrl(file).then(url => this.run("insertHTML", $("img", { src: url, alt: file.name }).outerHTML));
    },
    onSelection: () => {}
  };

  function ready() {
    doc = frame.contentDocument;
    doc.body.contentEditable = "true";
    doc.execCommand("defaultParagraphSeparator", false, "p");
    doc.addEventListener("input", onInput);
    doc.addEventListener("selectionchange", () => editor.onSelection());
    doc.addEventListener("click", e => {
      if (e.target.closest?.("a[href]")) e.preventDefault();
    });
    // The shortcuts of the page also work while writing.
    doc.addEventListener("keydown", e => {
      const copy = new KeyboardEvent("keydown", { key: e.key, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, cancelable: true });
      if (e.ctrlKey && !frame.dispatchEvent(copy)) e.preventDefault();
    });
    // Excel and Word offer a picture next to the text: the text is what people want to paste.
    doc.addEventListener("paste", e => {
      const images = [...e.clipboardData.files].filter(f => f.type.startsWith("image/"));
      if (!images.length || e.clipboardData.types.includes("text/html")) return;
      e.preventDefault();
      images.forEach(f => editor.insertImage(f));
    });
    doc.addEventListener("dragover", e => e.dataTransfer.types.includes("Files") && e.preventDefault());
    doc.addEventListener("drop", e => {
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      onFiles([...e.dataTransfer.files]);
    });
  }
  return editor;
}

const COLORS = ["#1b1b1b", "#5d5d5d", "#c42b1c", "#a15c00", "#0f7b0f", "#0f6cbd", "#5c2e91"];
function formatBar(editor, ...more) {
  const toggles = {};
  const button = (name, label, run) => {
    const b = iconButton(name, label, run);
    b.addEventListener("mousedown", e => e.preventDefault()); // the selection stays in the text
    return b;
  };
  const toggle = (name, command, label) => (toggles[command] = button(name, label, () => editor.run(command)));
  const pickImage = $("input", {
    type: "file",
    accept: "image/*",
    hidden: true,
    onchange: () => {
      [...pickImage.files].forEach(f => editor.insertImage(f));
      pickImage.value = "";
    }
  });
  const line = () => $("span", { class: "line" });
  const bar = $(
    "div",
    { class: "format", role: "toolbar", "aria-label": T.w.format },
    toggle("bold", "bold", T.w.bold),
    toggle("italic", "italic", T.w.italic),
    toggle("underline", "underline", T.w.underline),
    button("color", T.w.color, () => openColors(editor)),
    line(),
    toggle("bullets", "insertUnorderedList", T.w.bullets),
    toggle("numbers", "insertOrderedList", T.w.numbers),
    line(),
    button("link", T.w.link, () => openLink(editor)),
    button("picture", T.w.picture, () => pickImage.click()),
    pickImage,
    ...more
  );
  editor.onSelection = () => {
    for (const command in toggles) toggles[command].setAttribute("aria-pressed", String(editor.is(command)));
  };
  return bar;
}
function openColors(editor) {
  const dialog = $(
    "dialog",
    { class: "colors", "aria-label": T.w.color },
    ...COLORS.map((color, i) => {
      const b = $("button", {
        title: T.w.colors[i],
        "aria-label": T.w.colors[i],
        onclick: () => {
          dialog.close();
          editor.run("foreColor", color);
        }
      });
      b.style.background = color;
      return b;
    })
  );
  showDialog(dialog, true);
}
function openLink(editor) {
  const text = editor.selectedText;
  const input = $("input", { type: "text", placeholder: "https://", "aria-label": T.w.link, spellcheck: "false" });
  const add = e => {
    e.preventDefault();
    const value = input.value.trim();
    if (!value) return;
    const url = isEmail(value) ? `mailto:${value}` : /^(https?|mailto|tel):/i.test(value) ? value : `https://${value}`;
    dialog.close();
    if (text) editor.run("createLink", url);
    else {
      const a = $("a", { href: url }, value);
      editor.run("insertHTML", a.outerHTML);
    }
  };
  const dialog = $(
    "dialog",
    { "aria-label": T.w.link },
    $("h2", {}, T.w.link),
    $("form", { class: "custom", onsubmit: add }, input, $("button", { class: "primary" }, T.w.add))
  );
  showDialog(dialog, true);
}
