# Changelog

## 0.9.5

- Choosing another signature removes scripts from it before it reaches the message, as already happened with the rest of the text.
- Script attributes and links are removed too, from signatures and from quoted mail.

## 0.9.4

- An update from the store waits until Thunderbird starts again, so it never closes Nítido or a message being written.

## 0.9.3

Found in the review of 0.9.2:

- Pictures keep their proportions also when their width is automatic, a percentage or set in a style sheet, when the window is resized, and when the message was closed while they loaded.
- Large pictures have no empty bands in the window to write in.
- The window to write in never opens too small to use.
- A message with its background on the whole page is never shown as white text on white, and the colours of quoted mail no longer turn the window to write in white.

## 0.9.2

- Pictures inside a message keep their proportions when they are wider than the window.
- An open message, and one being written, change between light and dark together with the rest of the window.
- Messages with text colours of their own are shown on white, so that dark text is never lost on a dark page.

## 0.9.1

First public version.

- Two messages scheduled for the same time leave once each. Before, both could be sent twice.
- A complete address that is typed is used as it is, and not replaced by a similar one from past mail. Suggestions closed with Escape stay closed.
- Links to an address open a new message, and links inside image maps open in the browser.
- Closing the window to write in also ends its search for people.

## 0.9.0

- "Send and receive" also brings the open folder of an IMAP account up to date. Until now, a folder other than the inbox could take minutes to show changes made on another device.
- Mail sent from another device joins its conversation as soon as Thunderbird knows about it.
- An answer written below the quoted text is shown first, in the list and in the conversation.
- While writing, people from past mail are suggested as their name is typed. The suggestions never appeared.

## 0.8.3

- The folders of an account can be arranged by dragging them. The order is kept, and "Move to" uses it too.

## 0.8.2

- An open message shows the address of its sender, and those of everyone who got it with a click on "to". One click selects an address, ready to copy.

## 0.8.1

- "Rules" and "Signatures" are gone: Nítido adds no tools of its own next to Thunderbird's, and an add-on cannot open those directly.
- The choice while writing offers the signatures of Thunderbird.

## 0.8.0

- A window of its own to write in, with recipients as chips, formatting, attachments and automatic drafts. Thunderbird still keeps the message and sends it, and its own window is one click away.
- Signatures: several, one for each address, and a choice while writing. They open from the left side, like Rules, which leads to Thunderbird's message filters.
- Forwarded mail shows a blue arrow, and to whom and when it was forwarded.
- "To reply" and "Waiting for reply" are gone: nothing is sorted by guessing.
- The inbox of each account counts its unread mail and shows your answers. The section of all accounts can be hidden.
- Conversations can be dragged to a folder, and restored from the trash.
- Fixed: a scheduled message that could not be sent was taken as sent, and its draft was deleted.

## 0.7.5

- Replies are written in Thunderbird's compose window only. The text box under a conversation is gone.
- "Reply all" comes first and is the main button.

## 0.7.4

- Quick replies were removed, for a tidier reply box.

## 0.7.3

- "Send and receive" checks for new mail at once: the button above the list, F5, or the menu.

## 0.7.2

- German, French, Portuguese and Italian, on screen and in the phrases that search understands.
- The reply box also appears for addresses such as info@, and stays hidden only for no-reply addresses.
- A reply keeps its line breaks and paragraphs.
- The code was reorganised into smaller files.

## 0.7.1

- Thunderbird's message filters are one step away from the menu.
- Quick replies, a card for invitations, and unsubscribing from lists.

## 0.5

- Snooze, scheduled sending, undo send, and reminders when nobody answers.

## 0.4

- Search inside messages and attachment names, with filters and tolerance for typos.
