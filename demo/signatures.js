// Stands in for signatures.js in the browser demos: invented signatures, kept only while the page is open.
const demoSignature = (role, phone) => `<p><b>Alex Morales</b><br>${role}<br>${phone}</p>`;
const es = LANG === "es";
let demoSaved = {
  list: [
    { id: "a", name: es ? "Comercial" : "Sales", html: demoSignature(es ? "Área Comercial" : "Sales", "+56 9 5555 0100") },
    { id: "b", name: es ? "Breve" : "Short", html: "<p>Alex</p>" }
  ],
  use: { i: "a" }
};
const signatures = {
  load: async () => demoSaved,
  save: async value => {
    demoSaved = value;
  },
  identities: async () => [
    { id: "i", email: "alex@example.com", label: "Alex Morales <alex@example.com>", signature: "" },
    { id: "j", email: "info@example.com", label: "Info <info@example.com>", signature: "" }
  ]
};
const signatureName = s => s.name || T.w.unnamed;
