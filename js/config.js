// Site settings you can change without touching the app code.
export const SITE = {
  name: "LOCALKIT",
  // Your Buy Me a Coffee username, e.g. "nikki" for https://buymeacoffee.com/nikki.
  // Leave empty and the buttons say the page isn't set up yet.
  buyMeACoffee: "nikstarr123",
  // Optional extra ways to support or contact you. Leave empty to hide.
  githubSponsors: "", // GitHub username
  kofi: "", // Ko-fi username
  contactEmail: "nikkid1066@gmail.com", // "Add your company" / sponsor emails go here
  x: "https://x.com/localkitspace", // X (Twitter) profile, shown in the top bar and footer
  xAvatar: "icons/x-avatar.jpg", // your X profile picture, shown on the "DM me on X" card
  // Visitor counter (top left). Real visits from the free Abacus counter (abacus.jasoncameron.dev), plus offset.
  // +1 per visit (per browser tab session). offset = 999 (so the count started at 1000) + 16,894 visits
  // from before the rebuild that the counter lost (Nikki, 2026-12-07).
  // Nothing about the visitor is sent. Set namespace to "" to turn it off.
  counter: { namespace: "localkit-nikstarr123", key: "visits", offset: 999 + 16894 },
  // Sponsors shown on the Sponsors page and in the sidebar. Add real ones only.
  // { name: "Acme", tagline: "What they do", url: "https://acme.example", logo: "icons/sponsors/acme.svg" }
  sponsors: [],
};
