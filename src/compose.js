// The panel behind the one button Nítido adds to the compose window.
(async () => {
  document.documentElement.lang = LANG;
  const [tab] = await messenger.tabs.query({ active: true, currentWindow: true });
  const key = `remind:${tab.id}`;
  let days = (await messenger.storage.session.get(key))[key] || 0;
  // getComposeState() returns an empty object in Thunderbird 140 to 162, so the recipients are checked here.
  const { to, cc, bcc } = await messenger.compose.getComposeDetails(tab.id);
  const addressed = [to, cc, bcc].flat().filter(Boolean).length > 0;
  const problem = $("p", { class: "hint", role: "alert" });
  const pick = async at => {
    try {
      await messenger.runtime.sendMessage({ schedule: { tabId: tab.id, at, remindDays: days } });
      window.close();
    } catch (e) {
      console.error(e);
      problem.textContent = T.error;
    }
  };
  const choice = $("div", { class: "segments", role: "group", "aria-label": T.l.remind });
  const draw = () =>
    choice.replaceChildren(
      ...[0, 2, 4, 7, 14].map(n =>
        $(
          "button",
          {
            "aria-pressed": String(n === days),
            onclick: async () => {
              days = n;
              await messenger.storage.session.set({ [key]: n });
              await messenger.composeAction.setBadgeText({ tabId: tab.id, text: n ? T.l.badge(n) : "" });
              draw();
            }
          },
          n ? T.l.inDays(n) : T.l.no
        )
      )
    );
  draw();
  document.body.append(
    $("section", {}, $("h3", {}, T.l.remind), choice, $("p", { class: "hint" }, T.l.remindInfo)),
    $(
      "section",
      {},
      $("h3", {}, T.l.sendLater),
      ...(addressed
        ? [...timeOptions(pick, T.l.schedule), $("p", { class: "hint" }, T.l.mustBeOpen)]
        : [$("p", { class: "hint" }, T.l.noRecipient)]),
      problem
    )
  );
})();
