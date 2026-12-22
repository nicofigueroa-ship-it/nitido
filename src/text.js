// Turns mail bodies into plain text and back. Shared by the main page and the panel in the compose window.
function htmlToText(html, gap) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("style, script, title, blockquote[type=cite], .moz-cite-prefix, .gmail_quote").forEach(e => e.remove());
  doc.querySelectorAll("p, div, h1, h2, h3, h4, li, td, br").forEach(e => e.after(gap));
  return doc.body.textContent;
}
// What the author of a message wrote, without the quoted mail below it.
const ownText = body => splitQuote(!body.text.trim() && body.html ? htmlToText(body.html, "\n") : body.text)[0];
// Everything from the first quoted block to the end is folded away.
function splitQuote(text) {
  const lines = text.replace(/\r/g, "").split("\n");
  let at = lines.findIndex(l => l.startsWith(">"));
  if (at < 0) return [text.trim(), ""];
  if (lines.slice(at).some(l => l.trim() && !l.startsWith(">"))) return [text.trim(), ""]; // replies between the quotes
  while (at > 0 && (!lines[at - 1].trim() || /:\s*$/.test(lines[at - 1]))) at--;
  return [lines.slice(0, at).join("\n").trim(), lines.slice(at).join("\n").trim()];
}
// Puts text at the top of an HTML message. An empty line starts a new paragraph.
function prependText(html, text) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.body.prepend(
    ...text.split(/\n{2,}/).map(part => {
      const p = doc.createElement("p");
      part.split("\n").forEach((line, i) => p.append(...(i ? [doc.createElement("br")] : []), line));
      return p;
    })
  );
  return doc.documentElement.outerHTML;
}
