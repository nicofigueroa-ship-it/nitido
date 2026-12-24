// The panel behind the one button Nítido adds to Thunderbird's own compose window.
(async () => {
  document.documentElement.lang = LANG;
  const [tab] = await messenger.tabs.query({ active: true, currentWindow: true });
  const key = `remind:${tab.id}`;
  const days = (await messenger.storage.session.get(key))[key] || 0;
  // getComposeState() returns an empty object in Thunderbird 140 to 162, so the recipients are checked here.
  const { to, cc, bcc } = await messenger.compose.getComposeDetails(tab.id);
  const problem = $("p", { class: "hint", role: "alert" });
  document.body.append(
    ...sendOptions({
      days,
      addressed: [to, cc, bcc].flat().filter(Boolean).length > 0,
      async onDays(n) {
        await messenger.storage.session.set({ [key]: n });
        await messenger.composeAction.setBadgeText({ tabId: tab.id, text: n ? T.l.badge(n) : "" });
      },
      async onTime(at, remindDays) {
        try {
          await messenger.runtime.sendMessage({ schedule: { tabId: tab.id, at, remindDays } });
          window.close();
        } catch (e) {
          console.error(e);
          problem.textContent = T.error;
        }
      }
    }),
    problem
  );
})();
