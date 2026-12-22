// The list of suggested times plus one of your own, used to snooze and to schedule.
const timeLabel = at => fFull(at);
function timeOptions(pick, action) {
  const pad = n => String(n).padStart(2, "0");
  const d = new Date(Date.now() + DAY),
    local = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T09:00`;
  const input = $("input", { type: "datetime-local", value: local, "aria-label": T.l.custom });
  const go = () => {
    const at = new Date(input.value).getTime();
    if (at > Date.now()) pick(at);
    else input.focus();
  };
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      go();
    }
  });
  return [
    ...laterTimes().map(o =>
      $("button", { class: "option-row", onclick: () => pick(o.at) }, $("span", {}, T.l[o.id]), $("kbd", {}, timeLabel(o.at)))
    ),
    $("div", { class: "custom" }, input, $("button", { class: "plain", onclick: go }, action))
  ];
}
