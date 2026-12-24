// The choices behind "send": a reminder if nobody answers, and a later time.
// Shared by Nítido's window to write and by the panel it adds to Thunderbird's own.
function sendOptions({ days, onDays, addressed, onTime }) {
  const choice = $("div", { class: "segments", role: "group", "aria-label": T.l.remind });
  const draw = () =>
    choice.replaceChildren(
      ...[0, 2, 4, 7, 14].map(n =>
        $(
          "button",
          {
            "aria-pressed": String(n === days),
            onclick: async () => {
              await onDays(n);
              days = n;
              draw();
            }
          },
          n ? T.l.inDays(n) : T.l.no
        )
      )
    );
  draw();
  return [
    $("section", {}, $("h3", {}, T.l.remind), choice, $("p", { class: "hint" }, T.l.remindInfo)),
    $(
      "section",
      {},
      $("h3", {}, T.l.sendLater),
      ...(addressed
        ? [...timeOptions(at => onTime(at, days), T.l.schedule), $("p", { class: "hint" }, T.l.mustBeOpen)]
        : [$("p", { class: "hint" }, T.l.noRecipient)])
    )
  ];
}
