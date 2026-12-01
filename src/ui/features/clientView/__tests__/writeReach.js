/**
 * Which UI files can reach a write of the API, found by reading the code (no execution).
 *
 * 1. Writers of `src/api`: the functions whose body posts/puts/patches/deletes.
 * 2. Symbols of every other non-JSX module (adapters, hooks, helpers) become writers when their body (or a
 *    helper of the same file they call) uses a writer, through any chain of imports and re-exports.
 * 3. A `.jsx` file is a "reacher" when it uses a writer symbol outside its import lines.
 *
 * It is an over-approximation on purpose (a screen that only reads through a hook that also writes is
 * listed): the test makes every reacher say, explicitly, how it shows the strip or why not.
 */
import fs from "node:fs";
import path from "node:path";

const EXTS = ["", ".js", ".jsx", ".ts", ".tsx", "/index.js", "/index.jsx", "/index.ts", "/index.tsx"];
const CODE = /\.(jsx?|tsx?)$/;

export function walk(dir, skip = () => false) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" || skip(full) ? [] : walk(full, skip);
    return CODE.test(entry.name) && !/\.(test|spec)\./.test(entry.name) && !/\.d\.ts$/.test(entry.name) ? [full] : [];
  });
}

const resolveImport = (from, spec) => {
  if (!spec.startsWith(".")) return null;
  const base = path.resolve(path.dirname(from), spec);
  for (const ext of EXTS) {
    const candidate = base + ext;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  return null;
};

/** `{ local -> {file, name} }` of the named imports (aliases resolved) and the text without import lines. */
function parseImports(file, source) {
  const map = new Map();
  const body = source.replace(/^import\s+([\s\S]*?)\s+from\s+["']([^"']+)["'];?/gm, (_, clause, spec) => {
    const target = resolveImport(file, spec);
    if (target) {
      const named = /\{([\s\S]*?)\}/.exec(clause);
      for (const part of (named ? named[1] : "").split(",")) {
        const [orig, alias] = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/);
        if (orig) map.set((alias ?? orig).trim(), { file: target, name: orig.trim() });
      }
      const def = /^([A-Za-z_$][\w$]*)\s*(?:,|$)/.exec(clause.trim());
      if (def) map.set(def[1], { file: target, name: "default" });
    }
    return "";
  });
  return { map, body };
}

/** Top-level declarations: name -> body text (up to the next top-level declaration). */
function declarations(body) {
  const out = [];
  const re = /^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?\s+([A-Za-z_$][\w$]*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=)/gm;
  let match;
  const starts = [];
  while ((match = re.exec(body))) starts.push({ name: match[1] ?? match[2], at: match.index });
  starts.forEach((start, index) => out.push({ name: start.name, text: body.slice(start.at, starts[index + 1]?.at ?? body.length) }));
  return out;
}

const idents = (text) => new Set(text.match(/[A-Za-z_$][\w$]*/g) ?? []);

/**
 * @param {string} srcDir absolute path of `src`
 * @param {{ apiIgnored: RegExp, skipUi: (rel: string) => boolean }} options
 * @returns {{ reachers: string[], writers: Set<string> }} `reachers`: `.jsx` paths relative to `src/ui`
 */
export function writeReach(srcDir, { apiIgnored, skipUi }) {
  const files = walk(srcDir);
  const info = new Map();
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    const { map, body } = parseImports(file, source);
    const reexports = new Map();
    const stars = [];
    for (const m of body.matchAll(/^export\s*\{([\s\S]*?)\}\s*from\s*["']([^"']+)["']/gm)) {
      const target = resolveImport(file, m[2]);
      if (!target) continue;
      for (const part of m[1].split(",")) {
        const [orig, alias] = part.trim().split(/\s+as\s+/);
        if (orig) reexports.set((alias ?? orig).trim(), { file: target, name: orig.trim() });
      }
    }
    for (const m of body.matchAll(/^export\s*\*\s*from\s*["']([^"']+)["']/gm)) {
      const target = resolveImport(file, m[1]);
      if (target) stars.push(target);
    }
    info.set(file, { map, body, decls: declarations(body), reexports, stars });
  }
  /** Follows `export { x } from` and `export * from` to the file that really declares `name`. */
  const canon = (file, name, seen = new Set()) => {
    const key = `${file}::${name}`;
    if (seen.has(key) || !info.has(file)) return key;
    seen.add(key);
    const entry = info.get(file);
    if (entry.reexports.has(name)) return canon(entry.reexports.get(name).file, entry.reexports.get(name).name, seen);
    if (!entry.decls.some((d) => d.name === name)) {
      for (const star of entry.stars) {
        const found = canon(star, name, new Set(seen));
        const [f, n] = found.split("::");
        if (info.get(f)?.decls.some((d) => d.name === n)) return found;
      }
    }
    return key;
  };

  const writers = new Set(); // `${file}::${name}`
  const apiDir = path.join(srcDir, "api") + path.sep;
  // Seeds: functions of src/api that write.
  for (const file of files.filter((f) => f.startsWith(apiDir) && !apiIgnored.test(path.basename(f)))) {
    for (const decl of info.get(file).decls) {
      if (/\bapiClient\s*\.\s*(post|put|patch|delete)\b/.test(decl.text) || /\bapiClient\s*\(\s*\{[^}]*method\s*:\s*['"](post|put|patch|delete)/i.test(decl.text)) writers.add(`${file}::${decl.name}`);
    }
  }
  // Reads that go over POST save nothing.
  for (const key of [...writers]) {
    if (/::(previewTransactionImpact|simulateFinancialImpact|sendChatMessage|askCopiloto)$/.test(key)) writers.delete(key);
  }

  const usesWriter = (file, text, ownDecls) => {
    const { map } = info.get(file);
    for (const token of idents(text)) {
      const imported = map.get(token);
      if (imported && writers.has(canon(imported.file, imported.name))) return true;
      if (ownDecls && ownDecls.has(token) && writers.has(`${file}::${token}`)) return true;
    }
    return false;
  };

  const nonJsx = files.filter((f) => !f.endsWith(".jsx") && !f.startsWith(apiDir));
  for (let changed = true; changed;) {
    changed = false;
    for (const file of nonJsx) {
      const { decls } = info.get(file);
      const own = new Set(decls.map((d) => d.name));
      for (const decl of decls) {
        const key = `${file}::${decl.name}`;
        if (writers.has(key)) continue;
        if (usesWriter(file, decl.text.slice(decl.text.indexOf(decl.name) + decl.name.length), own)) { writers.add(key); changed = true; }
      }
    }
    // `export { a as b } from "./x"` and `export * from`: not used for writers in this code base.
  }

  const uiDir = path.join(srcDir, "ui") + path.sep;
  const reachers = [];
  for (const file of files) {
    if (!file.endsWith(".jsx") || !file.startsWith(uiDir)) continue;
    const rel = path.relative(uiDir, file).split(path.sep).join("/");
    if (skipUi(rel)) continue;
    if (usesWriter(file, info.get(file).body, null)) reachers.push(rel);
  }
  return { reachers: reachers.sort(), writers };
}
