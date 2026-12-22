// Small helpers to build elements, shared by the main page and the panel in the compose window.
const $ = (tag, props = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...children.filter(c => c !== null && c !== undefined && c !== false));
  return el;
};
const icon = name => {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("class", "i");
  svg.setAttribute("aria-hidden", "true");
  for (const d of ICONS[name]) {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
};
const iconButton = (name, label, onclick, cls = "icon") =>
  $("button", { class: cls, title: label, "aria-label": label, onclick }, icon(name));

// Dialogs exist only while they are open. `light` ones also close with a click outside.
function showDialog(dialog, light) {
  if (light)
    dialog.addEventListener("click", e => {
      if (e.target === dialog) dialog.close();
    });
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

const fmt = options => {
  const f = new Intl.DateTimeFormat(LOCALE, options.hour && LANG === "es" ? { ...options, hourCycle: "h23" } : options);
  return d => f.format(d);
};
const fTime = fmt({ hour: "2-digit", minute: "2-digit" }),
  fDay = fmt({ weekday: "short", day: "numeric" }),
  fMonth = fmt({ day: "numeric", month: "short" }),
  fYear = fmt({ day: "2-digit", month: "2-digit", year: "numeric" }),
  fFull = fmt({ weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
