import "server-only";

import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

type ZipEntry = { dir: boolean };

type ZipFile = {
  async(type: "string"): Promise<string>;
  async(type: "nodebuffer"): Promise<Buffer>;
};

type ZipArchive = {
  files: Record<string, ZipEntry>;
  remove(name: string): unknown;
  file(name: string): ZipFile | null;
  file(name: string, data: string | Buffer): unknown;
  generateAsync(options: { type: "nodebuffer"; compression: "DEFLATE" }): Promise<Buffer>;
};

type ZipModule = {
  loadAsync(data: Buffer): Promise<ZipArchive>;
};

function loadZip(): ZipModule {
  // Turbopack rewrites `require.resolve("exceljs")` to an external id, which is not a path.
  const appRequire = createRequire(pathToFileURL(path.join(process.cwd(), "package.json")).href);
  return createRequire(appRequire.resolve("exceljs"))("jszip") as ZipModule;
}

function relationshipAttr(tag: string, name: string) {
  const match = new RegExp(`${name}="([^"]*)"`).exec(tag);
  return match?.[1] ?? "";
}

/** ExcelJS indexes worksheet parts from `xl/worksheets/_rels` as `../...`. */
function excelJsWorksheetTarget(target: string) {
  const relative = target.replace(/^\/xl\//, "../").replace(/^xl\//, "../");
  return relative
    .replace(/^\.\.\/comments\/comment(\d+)\.xml$/i, "../comments$1.xml")
    .replace(/^\.\.\/drawings\/commentsDrawing(\d+)\.vml$/i, "../drawings/vmlDrawing$1.vml");
}

function rewriteWorksheetRels(xml: string) {
  return xml.replace(/<Relationship\b[^>]*\/>/g, (tag) => {
    const target = relationshipAttr(tag, "Target");
    if (!target) return tag;
    const next = excelJsWorksheetTarget(target);
    if (next === target) return tag;
    return tag.replace(`Target="${target}"`, `Target="${next}"`);
  });
}

/** ExcelJS only reads comment text inside rich-text runs, not a plain `<t>` node. */
function normalizeCommentXml(xml: string) {
  return xml.replace(/<text>([\s\S]*?)<\/text>/g, (block, inner: string) => {
    if (/<r[\s>]/.test(inner)) return block;
    const text = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/.exec(inner)?.[1];
    if (text == null) return block;
    return `<text><r><t>${text}</t></r></text>`;
  });
}

async function movePart(zip: ZipArchive, from: string, to: string) {
  const entry = zip.file(from);
  if (!entry || from === to) return false;
  zip.file(to, await entry.async("nodebuffer"));
  zip.remove(from);
  return true;
}

/**
 * ExcelJS 4.4.0 only opens comments as `xl/commentsN.xml` and VML notes as
 * `xl/drawings/vmlDrawingN.vml`, then looks those parts up by the relative
 * relationship target. Workbooks that store `xl/comments/commentN.xml` or
 * absolute `/xl/...` targets make `reconcile` read `.comments` of undefined.
 * The parts stay in the package; only their paths are aligned with ExcelJS.
 */
export async function prepareXlsxForExcelJS(bytes: Buffer) {
  const zip = await loadZip().loadAsync(bytes);
  let changed = false;

  for (const name of Object.keys(zip.files)) {
    if (zip.files[name]?.dir) continue;
    const comment = /^xl\/comments\/comment(\d+)\.xml$/i.exec(name);
    if (comment?.[1] && (await movePart(zip, name, `xl/comments${comment[1]}.xml`))) {
      changed = true;
      continue;
    }
    const drawing = /^xl\/drawings\/commentsDrawing(\d+)\.vml$/i.exec(name);
    if (drawing?.[1] && (await movePart(zip, name, `xl/drawings/vmlDrawing${drawing[1]}.vml`))) {
      changed = true;
    }
  }

  for (const name of Object.keys(zip.files)) {
    if (!/^xl\/comments\d+\.xml$/i.test(name) || zip.files[name]?.dir) continue;
    const entry = zip.file(name);
    if (!entry) continue;
    const xml = await entry.async("string");
    const next = normalizeCommentXml(xml);
    if (next === xml) continue;
    zip.file(name, next);
    changed = true;
  }

  const types = zip.file("[Content_Types].xml");
  if (types) {
    const xml = await types.async("string");
    const next = xml.replaceAll("/xl/comments/comment", "/xl/comments");
    if (next !== xml) {
      zip.file("[Content_Types].xml", next);
      changed = true;
    }
  }

  for (const name of Object.keys(zip.files)) {
    if (!name.startsWith("xl/worksheets/_rels/") || !name.endsWith(".rels")) continue;
    const entry = zip.file(name);
    if (!entry) continue;
    const xml = await entry.async("string");
    const next = rewriteWorksheetRels(xml);
    if (next === xml) continue;
    zip.file(name, next);
    changed = true;
  }

  if (!changed) return bytes;
  return Buffer.from(await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
}
