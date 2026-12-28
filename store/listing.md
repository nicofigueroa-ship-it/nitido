# Texts for addons.thunderbird.net

Kept here so that anyone can correct them. The link to the source goes in the fields of the store that are made for links, and the description points to them.

- Name: Nítido
- Address: https://addons.thunderbird.net/thunderbird/addon/nitido-mail/ (without an accent; `nitido` was taken)
- Icon: `src/icon.svg` as a PNG of 128 pixels
- Category: Appearance / Message and news reading
- License: MPL-2.0
- Privacy policy: the text of `PRIVACY.md`
- Homepage: https://github.com/nicofigueroa-ship-it/nitido
- Support site: https://github.com/nicofigueroa-ship-it/nitido/issues
- Mark as experimental: yes
- Screenshots: `docs/screenshots/en-*.png`, in the order of their names

## English

**Summary:** A modern interface for your mail: whole conversations, search that understands you, snoozed messages and scheduled sending, with a Windows 11 look.

**Description:**

Nítido changes how you read and answer mail in Thunderbird. Your accounts, folders and settings stay exactly as they are, and one button brings the classic view back.

- Whole conversations, with what you sent and what you received together.
- An inbox for all accounts, which you can hide, and one for each account. Nothing is sorted by guessing.
- A clean window to write in, with drafts saved as you type.
- See at a glance what you forwarded, to whom and when.
- Search inside messages and attachment names. Write "invoices from irene last month" and it understands.
- Snooze a message, send later, undo a sending, or be reminded when nobody answers.
- Every action in one menu that you can search, and full keyboard use.
- Light and dark. English, Spanish, German, French, Portuguese and Italian.

Privacy: Nítido collects nothing and connects to no server of its own. For fast search it keeps a copy of the text of your messages in your Thunderbird profile, which you can turn off. Scheduled messages leave only while Thunderbird is open.

Before you use it: this is the first public version, made by one person with the help of an AI assistant. It is used every day on Windows 11 with POP3 accounts, and was tested with invented mail on Linux, with POP3 and IMAP. It was NOT tested on macOS, nor with Gmail, Outlook.com or Exchange accounts. Send a message to yourself before you rely on scheduled sending: in one of some sixty tests with an IMAP account, a scheduled message was lost because its draft never reached the server, and the cause is not known. German, French, Portuguese and Italian are machine translations.

Open source: anyone can read the code, report a problem or correct a translation on GitHub. The link is the homepage of this add-on.

Good to know: calendar, contacts and account settings open in the classic view. The classic window shows for a moment when Thunderbird starts. Nítido is not affiliated with Mozilla or Thunderbird.

## Español

**Resumen:** Una interfaz moderna para tu correo: conversaciones completas, un buscador que te entiende, correos pospuestos y envíos programados, con aspecto de Windows 11.

**Descripción:**

Nítido cambia la forma de leer y responder correos en Thunderbird. Tus cuentas, carpetas y ajustes quedan tal como están, y un botón te devuelve a la vista clásica.

- Conversaciones completas, con lo que enviaste y lo que recibiste en un solo lugar.
- Una bandeja para todas las cuentas, que puedes ocultar, y una por cuenta. Nada se clasifica adivinando.
- Una ventana sencilla para redactar, con borradores automáticos.
- Ve de inmediato qué reenviaste, a quién y cuándo.
- Búsqueda dentro de los correos y en los nombres de los adjuntos. Escribe «facturas de irene el mes pasado» y lo entiende.
- Pospón un correo, prográmalo para después, deshaz un envío o recibe un aviso si nadie responde.
- Todas las acciones en un menú con buscador, y uso completo con el teclado.
- Claro y oscuro. Español, inglés, alemán, francés, portugués e italiano.

Privacidad: Nítido no recopila nada ni se conecta a ningún servidor propio. Para buscar rápido guarda una copia del texto de tus correos en tu perfil de Thunderbird, y puedes desactivarlo. Los correos programados salen solo si Thunderbird está abierto.

Antes de usarlo: esta es la primera versión pública, hecha por una persona con ayuda de un asistente de IA. Se usa a diario en Windows 11 con cuentas POP3, y se probó con correos inventados en Linux, con POP3 e IMAP. NO se ha probado en macOS ni con cuentas de Gmail, Outlook.com o Exchange. Envíate un correo de prueba antes de confiar en los envíos programados: en una de unas sesenta pruebas con una cuenta IMAP, un correo programado se perdió porque su borrador nunca llegó al servidor, y no se conoce la causa. Alemán, francés, portugués e italiano son traducciones automáticas.

Código abierto: cualquiera puede revisar el código, avisar de un problema o corregir una traducción en GitHub. El enlace es la página principal de este complemento.

Conviene saber: el calendario, los contactos y los ajustes de cuentas se abren en la vista clásica. La ventana clásica aparece un momento al abrir Thunderbird. Nítido no está afiliado a Mozilla ni a Thunderbird.

## Notes for reviewers

- No Experiments and no libraries. The package is identical to the folder `src/`, and nothing in it is minified. `python3 tools/build.py` zips that folder into `dist/nitido.xpi`.
- Only `icons.js` is generated. It holds paths of Fluent UI System Icons (Microsoft, MIT), from the npm package `@fluentui/svg-icons` 1.1.348. To get the same file: `npm pack @fluentui/svg-icons@1.1.348`, extract it, and run `python3 tools/icons.py package/icons src/icons.js`. Python 3 without other modules is enough.
- The source is at https://github.com/nicofigueroa-ship-it/nitido, and the package holds the same files. The code was written with the help of an AI assistant (Claude).
- No account or service is needed to test. Any mail account in Thunderbird works.
- "Send and receive" opens a minimized classic window for eight seconds, because no API checks for mail or updates an IMAP folder.
- `compose.send` sends what the user writes in Nítido's window when they press Send, and scheduled messages at the time they chose. `compose.save` keeps drafts. `messagesDelete` moves mail to the trash and removes the draft of a scheduled message once it was sent.
- HTML mail is shown in a sandboxed iframe with a Content Security Policy that blocks scripts and, until the user allows them, remote images.
