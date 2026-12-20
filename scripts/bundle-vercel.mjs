// Bundles one service into a single ESM file for Vercel.
//
// Workspace packages (@sql-learn/*) export raw .ts files and use extensionless relative
// imports, which Node cannot load at runtime. Vercel's per-file TypeScript compile keeps
// those specifiers, so the deployed function fails with ERR_MODULE_NOT_FOUND. Bundling
// inlines all first-party code; npm dependencies stay external and are traced by Vercel.
//
// Usage: node scripts/bundle-vercel.mjs <entry.ts> <out.mjs>   (run from the app directory)
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { build } from "esbuild";

const [entry, outfile] = process.argv.slice(2);
if (!entry || !outfile) throw new Error("usage: bundle-vercel.mjs <entry> <outfile>");

// Packages bundled into the output instead of left external. pgsql-parser loads a WebAssembly
// file by a computed path that Vercel's file tracer cannot see, so it is inlined and the .wasm
// bytes are embedded in the bundle (see embedParserWasm below).
const INLINE_PACKAGES = ["pgsql-parser", "libpg-query", "pgsql-deparser", "@pgsql/"];
const isInlined = (specifier) => INLINE_PACKAGES.some((name) => specifier === name || specifier.startsWith(name.endsWith("/") ? name : `${name}/`));
const insideInlinedPackage = (importer) => {
  const normalized = importer.replaceAll("\\", "/");

  return INLINE_PACKAGES.some((name) => normalized.includes(`/node_modules/${name.endsWith("/") ? name : `${name}/`}`));
};

const externalizeNpmPackages = {
  name: "externalize-npm-packages",
  setup(b) {
    b.onResolve({ filter: /.*/ }, (args) => {
      if (args.kind === "entry-point") return undefined;
      const isRelative = args.path.startsWith(".") || path.isAbsolute(args.path);
      if (isRelative || args.path.startsWith("@sql-learn/")) return undefined;
      if (isInlined(args.path) || insideInlinedPackage(args.importer)) return undefined;

      return { path: args.path, external: true };
    });
  },
};

const findParserWasm = () => {
  const appRequire = createRequire(path.resolve("package.json"));
  const parserDir = path.dirname(fs.realpathSync(appRequire.resolve("pgsql-parser")));

  for (let dir = parserDir; ; dir = path.dirname(dir)) {
    for (const candidate of [
      path.join(dir, "node_modules", "libpg-query", "wasm", "libpg-query.wasm"),
      path.join(dir, "libpg-query", "wasm", "libpg-query.wasm"),
    ]) {
      if (fs.existsSync(candidate)) return candidate;
    }
    if (path.dirname(dir) === dir) throw new Error("Could not locate libpg-query.wasm for pgsql-parser");
  }
};

// libpg-query's Emscripten loader reads its .wasm from disk through readBinary(file). Pre-fill
// `wasmBinary` with the embedded bytes and make getBinarySync return them, so there is no file
// lookup at runtime. The build fails loudly if the loader's code ever changes shape.
const WASM_PATCHES = [
  ["var wasmBinary;", 'var wasmBinary=require("__vc_parser_wasm");'],
  ["function getBinarySync(file){if(readBinary){", "function getBinarySync(file){if(wasmBinary){return wasmBinary}if(readBinary){"],
];

const embedParserWasm = {
  name: "embed-parser-wasm",
  setup(b) {
    b.onResolve({ filter: /^__vc_parser_wasm$/ }, (args) => ({ path: args.path, namespace: "vc-wasm" }));
    b.onLoad({ filter: /.*/, namespace: "vc-wasm" }, () => ({ contents: fs.readFileSync(findParserWasm()), loader: "binary" }));
    b.onLoad({ filter: /[\\/]libpg-query[\\/]wasm[\\/]libpg-query\.js$/ }, (args) => {
      let source = fs.readFileSync(args.path, "utf8");

      for (const [from, to] of WASM_PATCHES) {
        if (!source.includes(from)) throw new Error(`libpg-query loader changed (missing: ${from}); cannot embed wasm`);
        source = source.replace(from, to);
      }

      return { contents: source, loader: "js" };
    });
  },
};

const result = await build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  logLevel: "info",
  legalComments: "none",
  metafile: true,
  // Inlined CommonJS packages (pgsql-parser) call require() and use __dirname/__filename,
  // which do not exist in an ES module. Provide them.
  banner: {
    js: [
      'import { createRequire as __cr } from "node:module";',
      'import { fileURLToPath as __fu } from "node:url";',
      'import { dirname as __dn } from "node:path";',
      "const require = __cr(import.meta.url);",
      "const __filename = __fu(import.meta.url);",
      "const __dirname = __dn(__filename);",
    ].join("\n"),
  },
  plugins: [embedParserWasm, externalizeNpmPackages],
});

if (result.errors.length > 0) process.exit(1);

// Every external import must resolve from the bundle's own location, otherwise the deployed
// function (and Vercel's file tracer) cannot find it. Declare the package in this app's package.json.
const packageName = (specifier) => {
  const parts = specifier.split("/");

  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
};

const resolvableFrom = (name, fromDir) => {
  for (let dir = fromDir; ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, "node_modules", name, "package.json"))) return true;
    if (path.dirname(dir) === dir) return false;
  }
};

const outputKey = Object.keys(result.metafile.outputs).find((key) => key.endsWith(path.basename(outfile)));
const outDir = path.dirname(path.resolve(outfile));
const externals = new Set(
  (result.metafile.outputs[outputKey]?.imports ?? [])
    .filter((entry) => entry.external && !entry.path.startsWith("node:") && !entry.path.startsWith("."))
    .map((entry) => packageName(entry.path)),
);

const builtins = new Set(["crypto", "fs", "path", "url", "http", "https", "os", "stream", "util", "events", "zlib", "net", "tls", "child_process", "buffer", "querystring", "assert", "dns", "worker_threads", "perf_hooks", "async_hooks", "string_decoder", "readline", "timers"]);
const missing = [...externals].filter((name) => !builtins.has(name) && !resolvableFrom(name, outDir));

if (missing.length > 0) {
  console.error(`\nThese packages are imported by the bundled code but are not installed for ${path.basename(outDir)}:`);
  for (const name of missing) console.error(`  - ${name}`);
  console.error("Add them to this app's package.json dependencies (same version as the app that owns the code).");
  process.exit(1);
}

console.log(`bundle ok: ${externals.size} external packages, all resolvable`);
