import { build } from "esbuild";
import { fileURLToPath } from "node:url";
await build({
  absWorkingDir: fileURLToPath(new URL(".", import.meta.url)),
  entryPoints: ["main.ts"],
  outfile: "app.js",
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  define: { ngDevMode: "false" },
  tsconfigRaw: { compilerOptions: { experimentalDecorators: true } },
});
