import { build } from "vite";
import { mkdir, writeFile } from "node:fs/promises";
import { basename } from "node:path";

// Preserve ES module boundaries for Rapier's asynchronous WASM initialization.
// Inline every asset, including the JSON worlds, for use from a local file.
const result = await build({
  configFile: false,
  build: {
    write: false,
    target: "es2022",
    assetsInlineLimit: 10_000_000,
    modulePreload: false,
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("@dimforge")) return "rapier";
          if (id.includes("node_modules/three")) return "three";
        },
      },
    },
  },
});
const imports = {};
let entry;
let html;
let css;
const chunks = result.output.filter((part) => part.type === "chunk");
for (const part of result.output) {
  if (part.type === "asset") {
    if (part.fileName.endsWith(".html")) html = part.source;
    else if (part.fileName.endsWith(".css")) css = part.source;
    else throw Error("Unexpected external asset " + part.fileName);
    continue;
  }
  let code = part.code;
  for (const other of chunks) {
    const name = basename(other.fileName);
    code = code.replaceAll("./" + name, "game/" + name);
  }
  const spec = "game/" + basename(part.fileName);
  imports[spec] = "data:text/javascript;base64," + Buffer.from(code).toString("base64");
  if (part.isEntry) entry = spec;
}
if (!entry || !html || !css) throw Error("Incomplete game build");
const out = html
  .replace(/<script type="module"[^>]+><\/script>/, "")
  .replace(/<link rel="stylesheet"[^>]+>/, () => "<style>" + css + "</style>")
  .replace(
    "</body>",
    () => `<script type="importmap">${JSON.stringify({ imports })}</script>
    <script type="module">import "${entry}"</script></body>`,
  );
await mkdir(".artifacts", { recursive: true });
await writeFile(".artifacts/HinddY.html", out);
