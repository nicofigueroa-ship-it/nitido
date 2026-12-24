# Nítido

Una interfaz de correo moderna para Thunderbird: conversaciones completas, buscador que entiende lo que escribes, correos pospuestos, envíos programados y aspecto de Windows 11. No está afiliada a Mozilla ni a Thunderbird.

A modern mail interface for Thunderbird. It is not affiliated with Mozilla or Thunderbird.

![Nítido with invented mail](docs/screenshots/en-1-conversation.png)

## What it does

- **Conversations.** Received and sent mail together, in one inbox for all accounts and in the one of each account. The section of all accounts can be hidden.
- **Writing** in a window of its own: recipients as chips, formatting, tables pasted from Excel, attachments, drafts saved as you type. "Reply all" comes first.
- **Signatures.** As many as you want, one chosen for each address, and another one picked while writing.
- **Forwarded mail** has a blue arrow, and says to whom and when it was forwarded.
- **Folders.** Drag one or several conversations to a folder, or restore them from the trash.
- **Search** in subjects, people, message text and attachment names, with filters and tolerance for typos.
- **Later.** Snooze a conversation, schedule a message, undo a sending, or be reminded when nobody answers.
- **Invitations** show a card. Thunderbird's own invitation bar saves the event, in any calendar connected to it.
- **Unsubscribe** opens the page the sender gives, or a message for you to send.
- **Rules** opens Thunderbird's own message filters. Calendar, contacts and account settings open from the menu.
- English, Spanish, German, French, Portuguese and Italian, in the language of Thunderbird. Light and dark. Full keyboard use.

## Privacy

- Nítido makes no network requests of its own and collects nothing. Remote images are blocked until you allow them.
- Full text: [PRIVACY.md](PRIVACY.md).
- The search index, preferences, signatures and reminders stay in your Thunderbird profile.
- It sends mail only when you do: on Send, or at the time you chose for a scheduled message.

## Install

Requires Thunderbird 140 or later. Add-ons and Themes > gear > Install Add-on From File > `nitido.xpi`, then restart Thunderbird.

Nítido opens as the main window. "Back to classic view" returns to the usual one, and Settings can change it for good.

## Permissions

| Permission | Why |
| --- | --- |
| Accounts, read messages | List folders and conversations, build the search index |
| Move, update, delete messages | Archive, move, mark, delete to trash |
| Compose, save, send | Replies, drafts of scheduled messages, and sending them on time |
| Alarms, storage | Scheduled messages and reminders, preferences |

## Develop

    python3 tools/build.py   # builds dist/nitido.xpi and the two demos
    node tools/test.js       # grouping, search, reminders and invitations

There is no build step for the code: the package holds `src/` as it is. `dist/demo.html` and `dist/demo-write.html` are the interface with invented mail, for a browser. The style is Prettier with `.prettierrc.json`.

| Files | Part |
| --- | --- |
| `app.js` | State, loading and keyboard |
| `nav.js`, `list.js`, `reader.js`, `settings.js` | What is on screen |
| `actions.js`, `drag.js` | Archive, move, restore, star and undo |
| `write.html`, `write.js`, `editor.js`, `recipients.js`, `sendoptions.js`, `drafts.js` | The window to write in |
| `writer.js` | Its background part, over Thunderbird's compose window |
| `signatures.js`, `signatureeditor.js` | Signatures |
| `forwards.js` | To whom each message was forwarded |
| `menu.js`, `postpone.js`, `invite.js` | Menu, later, invitations |
| `model.js`, `search.js`, `later.js`, `ics.js` | Logic without Thunderbird or a page, covered by the tests |
| `mailindex.js` | Local search database |
| `backend.js`, `background.js`, `scheduler.js` | Thunderbird: mail, windows, scheduled sending |
| `compose.js` | Panel in Thunderbird's compose window |
| `lang/`, `searchwords.js` | All text, and what the search box understands, by language |

## Languages

German, French, Portuguese and Italian are machine translations and need native eyes: corrections are welcome. To add a language, copy `src/lang/en.js`, add its words to `src/searchwords.js` and a folder in `src/_locales/`, load it in `app.html`, `write.html` and `compose.html`, and add it to the tests.

## Known limits

- Conversations are matched by subject and participants: the list API does not expose the `References` header.
- Plain text, encrypted and signed mail is written in Thunderbird's own window. Its window also stays minimized while you write in Nítido's, because it keeps the draft and sends.
- Signatures made in Nítido are not added to Thunderbird's settings. The ones in Thunderbird can be used too.
- The window for message filters cannot be opened by an add-on: "Rules" shows the page with the button for it.
- Snoozing is local. On your phone the message stays in the inbox.
- A scheduled message leaves only while Thunderbird is open. Otherwise Nítido asks what to do at the next start.
- Encrypted mail, and mail that is not downloaded, is found only by subject and people.
- Add-ons cannot replace the main window, so the classic one shows briefly at startup.
- "Send and receive" opens a minimized classic window for a few seconds, because add-ons cannot ask for new mail. It checks the accounts that have "Check for new messages at startup" on.
- Accepting an invitation inside the card needs the calendar API of bug 2035321.

## Path into Thunderbird

Nítido is written so that parts of it could move into Thunderbird: official WebExtension APIs only, no Experiments, the same licence, and Thunderbird calls kept in a few files.

## License

MPL-2.0. Icons: Fluent UI System Icons, © Microsoft Corporation, MIT.
