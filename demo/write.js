// Stands in for drafts.js in the browser demo of the window to write in: an invented reply, nothing is sent.
const es = LANG === "es";
const demoSignature = (role, phone) => `<p><b>Alex Morales</b><br>${role}<br>${phone}</p>`;
const demoReply = {
  to: es ? ["Carolina Reyes <carolina@example.org>", "Pedro Soto <pedro@example.org>"] : ["Carol Hayes <carol@example.org>"],
  cc: es ? ["Marcela Soto <marcela@example.org>"] : ["Martha Stone <martha@example.org>"],
  subject: es ? "Re: Presupuesto cocina" : "Re: Kitchen quote",
  identityId: "i",
  body: es
    ? `<p>Estimada Carolina:</p><p>Confirmamos el martes 5 de enero a las 10:00. Adjunto la orden de compra firmada.</p><p><br></p><div class="moz-signature">${demoSignature("Área Comercial", "+56 9 5555 0100")}</div><div class="moz-cite-prefix">El jueves, Carolina Reyes escribió:<br></div><blockquote type="cite"><p>¿Te acomoda el martes 5 o el jueves 7?</p></blockquote>`
    : `<p>Dear Carol,</p><p>We confirm Tuesday 5 January at 10:00. The signed purchase order is attached.</p><p><br></p><div class="moz-signature">${demoSignature("Sales", "+56 9 5555 0100")}</div><div class="moz-cite-prefix">On Thursday, Carol Hayes wrote:<br></div><blockquote type="cite"><p>Does Tuesday 5 or Thursday 7 suit you?</p></blockquote>`
};
const drafts = {
  open: async () => ({
    details: demoReply,
    attachments: [{ id: 1, name: es ? "Orden de compra.pdf" : "Purchase order.pdf", size: 86000 }],
    identities: [
      {
        id: "i",
        email: "alex@example.com",
        label: "Alex Morales <alex@example.com>",
        signature: demoSignature(es ? "Área Comercial" : "Sales", "+56 9 5555 0100")
      },
      { id: "j", email: "info@example.com", label: "Info <info@example.com>", signature: "<p>Info</p>" }
    ],
    days: 0
  }),
  details: async () => demoReply,
  set: async details => void Object.assign(demoReply, details),
  save: async () => 1,
  attach: async file => ({ id: Math.random(), name: file.name, size: file.size }),
  detach: async () => {},
  remind: async () => {},
  send: async () => say("Demo"),
  schedule: async () => say("Demo"),
  classic: async () => say("Demo"),
  discard: async () => say("Demo"),
  close: () => {},
  saveSize: () => {},
  people: async show =>
    show([
      { name: "Carolina Reyes", email: "carolina@example.org" },
      { name: "Javiera Montt", email: "javiera@example.org" },
      { name: "Marcela Soto", email: "marcela@example.org" }
    ])
};
