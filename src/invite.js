// The card shown above a message that carries an invitation.
function inviteCard(source, message) {
  const e = parseInvite(source);
  if (!e) return null;
  const sameDay = new Date(e.start).toDateString() === new Date(e.end - 1).toDateString();
  const dayFormat = fmt({ weekday: "long", day: "numeric", month: "long" });
  const when = e.allDay
    ? `${dayFormat(e.start)}${sameDay ? "" : ` \u2013 ${dayFormat(e.end - 1)}`} \u00b7 ${T.v.allDay}`
    : sameDay
      ? `${dayFormat(e.start)}, ${fTime(e.start)} \u2013 ${fTime(e.end)}`
      : `${fFull(e.start)} \u2013 ${fFull(e.end)}`;
  return $(
    "div",
    { class: "invite" },
    icon("calendar"),
    $(
      "div",
      {},
      $("strong", {}, e.title || T.noSubject),
      $("span", {}, when + (e.rule ? ` \u00b7 ${T.v.repeats}` : "")),
      e.place ? $("small", {}, e.place) : null,
      e.cancelled ? $("small", { class: "chase" }, T.v.cancelled) : null
    ),
    e.cancelled
      ? null
      : $("button", { class: "plain", title: T.v.info, onclick: () => backend.openNative(message.id).catch(fail) }, T.v.add)
  );
}
