// The settings of Nítido, and the change between it and the classic interface.
async function setMain(value) {
  state.prefs.main = value;
  await savePrefs();
  renderNav();
  await (value ? backend.ownWindow() : backend.classic()).catch(fail);
}

function openSettings() {
  const dialog = $("dialog", { "aria-label": T.settings });
  const choice = (value, label, text) => {
    const input = $("input", {
      type: "radio",
      name: "iface",
      checked: state.prefs.main === value,
      onchange: () => {
        dialog.close();
        setMain(value);
      }
    });
    return $("label", { class: "choice" }, input, $("span", {}, $("strong", {}, label), $("small", {}, text)));
  };
  const senders = $(
    "div",
    {},
    ...state.prefs.images.map(email => {
      const line = $(
        "div",
        { class: "sender" },
        $("span", {}, email),
        $(
          "button",
          {
            class: "link",
            onclick: () => {
              state.prefs.images = state.prefs.images.filter(e => e !== email);
              savePrefs();
              line.remove();
            }
          },
          T.forget
        )
      );
      return line;
    })
  );
  dialog.append(
    $("h2", {}, T.settings),
    $("h3", {}, T.iface),
    choice(true, T.ifaceNew, T.ifaceNewText),
    choice(false, T.ifaceOld, T.ifaceOldText),
    $(
      "label",
      { class: "option" },
      $("input", {
        type: "checkbox",
        checked: state.prefs.classicButton,
        onchange: e => {
          state.prefs.classicButton = e.target.checked;
          savePrefs();
          renderNav();
        }
      }),
      T.showClassic
    ),
    $("h3", {}, T.folders),
    $(
      "label",
      { class: "option" },
      $("input", {
        type: "checkbox",
        checked: state.prefs.allAccounts,
        onchange: e => {
          state.prefs.allAccounts = e.target.checked;
          savePrefs();
          goHome();
        }
      }),
      $("span", {}, T.allAccounts, $("small", {}, T.allAccountsInfo))
    ),
    $("h3", {}, T.search2),
    $(
      "label",
      { class: "option" },
      $("input", {
        type: "checkbox",
        checked: state.prefs.searchText,
        onchange: e => {
          state.prefs.searchText = e.target.checked;
          savePrefs();
          mailIndex.setEnabled(e.target.checked).catch(fail);
        }
      }),
      $("span", {}, T.searchText, $("small", {}, T.searchTextInfo))
    ),
    $("h3", {}, T.compose),
    $(
      "label",
      { class: "option" },
      $("input", {
        type: "checkbox",
        checked: state.prefs.ownWriter,
        onchange: e => {
          state.prefs.ownWriter = e.target.checked;
          savePrefs();
        }
      }),
      $("span", {}, T.w.writer, $("small", {}, T.w.writerInfo))
    ),
    $("h3", {}, T.undoSend),
    $(
      "div",
      { class: "segments", role: "group" },
      ...[0, 5, 10, 30].map(n =>
        $(
          "button",
          {
            "aria-pressed": String(state.prefs.undoSeconds === n),
            onclick: e => {
              state.prefs.undoSeconds = n;
              savePrefs();
              for (const b of e.target.parentNode.children) b.setAttribute("aria-pressed", String(b === e.target));
            }
          },
          T.seconds(n)
        )
      )
    ),
    ...(state.prefs.images.length ? [$("h3", {}, T.imagesFrom), senders] : []),
    $("div", { class: "actions" }, $("button", { class: "plain", onclick: () => dialog.close() }, T.close))
  );
  showDialog(dialog);
}
