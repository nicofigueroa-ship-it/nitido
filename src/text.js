// Turns mail bodies into plain text.
function htmlToText(html, gap) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("style, script, title, blockquote[type=cite], .moz-cite-prefix, .gmail_quote").forEach(e => e.remove());
  doc.querySelectorAll("p, div, h1, h2, h3, h4, li, td, br").forEach(e => e.after(gap));
  return doc.body.textContent;
}
// What the author of a message wrote, without the quoted mail below it.
const ownText = body => splitQuote(!body.text.trim() && body.html ? htmlToText(body.html, "\n") : body.text)[0];
// Folds away the quoted mail when the answer is all above it, or all below it.
function splitQuote(text) {
  const lines = text.replace(/\r/g, "").split("\n");
  const whole = [text.trim(), ""];
  let start = lines.findIndex(l => l.startsWith(">"));
  if (start < 0) return whole;
  const end = lines.findLastIndex(l => l.startsWith(">")) + 1;
  if (lines.slice(start, end).some(l => l.trim() && !l.startsWith(">"))) return whole; // answers between the quotes
  while (start > 0 && (!lines[start - 1].trim() || /:\s*$/.test(lines[start - 1]))) start--;
  const above = lines.slice(0, start).join("\n").trim();
  const below = lines.slice(end).join("\n").trim();
  return above && below ? whole : [above || below, lines.slice(start, end).join("\n").trim()];
}
if (typeof module !== "undefined") module.exports = { splitQuote };
