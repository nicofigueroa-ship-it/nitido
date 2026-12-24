// Signatures: as many as the user wants, and which one each address uses.
// Without a choice for an address, Thunderbird's own signature of that address stays.
const signatures = {
  async load() {
    const { signatures: saved } = await messenger.storage.local.get("signatures");
    return saved || { list: [], use: {} };
  },
  save: value => messenger.storage.local.set({ signatures: value }),
  // The addresses one can write from, with the signature each has in Thunderbird.
  async identities() {
    const accounts = await messenger.accounts.list(false);
    return accounts
      .flatMap(a => a.identities)
      .map(i => ({
        id: i.id,
        email: i.email,
        label: i.label || formatAddress(i),
        signature: i.signatureIsPlainText ? $("p", {}, i.signature || "").innerHTML.replace(/\r?\n/g, "<br>") : i.signature || ""
      }));
  }
};
const signatureName = s => s.name.trim() || T.w.unnamed;
