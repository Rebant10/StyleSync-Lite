const [major, minor] = process.versions.node.split(".").map(Number);
const ok = (major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22;

if (!ok) {
  console.error(`
  StyleSync needs Node.js 20.19+ or 22.12+ (you have ${process.versions.node}).
  Install the current LTS version from https://nodejs.org, close this terminal,
  open a new one and run "npm run setup" again.
`);
  process.exit(1);
}
console.log(`Node.js ${process.versions.node} — OK`);
