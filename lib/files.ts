import fs from "node:fs";
import path from "node:path";

export const NOTES_DIR = path.join(process.cwd(), "data", "notes");
export const ALLOWED_EXT = [".md", ".markdown"];
export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

function ensureDir() {
  if (!fs.existsSync(NOTES_DIR)) {
    fs.mkdirSync(NOTES_DIR, { recursive: true });
  }
}

export interface NoteItem {
  name: string;
  size: number;
  mtime: number;
}

export function getNoteList(): NoteItem[] {
  ensureDir();
  const entries = fs.readdirSync(NOTES_DIR, { withFileTypes: true });
  const items: NoteItem[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!ALLOWED_EXT.includes(ext)) continue;
    const full = path.join(NOTES_DIR, entry.name);
    const stat = fs.statSync(full);
    items.push({ name: entry.name, size: stat.size, mtime: stat.mtimeMs });
  }
  return items.sort((a, b) => b.mtime - a.mtime);
}

export function getNoteContent(slug: string): string | null {
  ensureDir();
  const name = path.basename(slug);
  const ext = path.extname(name).toLowerCase();
  if (!ALLOWED_EXT.includes(ext)) return null;
  const rootDir = path.resolve(NOTES_DIR);
  const full = path.resolve(path.join(NOTES_DIR, name));
  if (!full.startsWith(rootDir + path.sep)) return null;
  if (!fs.existsSync(full)) return null;
  return fs.readFileSync(full, "utf-8");
}

export function saveNote(
  filename: string,
  content: Buffer | string,
): { ok: boolean; name?: string; error?: string } {
  ensureDir();
  const base = path.basename(filename);
  const ext = path.extname(base).toLowerCase();
  if (!ALLOWED_EXT.includes(ext)) {
    return { ok: false, error: "仅支持 .md / .markdown 文件" };
  }
  const rootDir = path.resolve(NOTES_DIR);
  let target = path.resolve(path.join(NOTES_DIR, base));
  if (!target.startsWith(rootDir + path.sep)) {
    return { ok: false, error: "文件名非法" };
  }

  // 重名自动追加序号，避免覆盖
  let finalName = base;
  let counter = 1;
  while (fs.existsSync(target)) {
    const stem = base.slice(0, base.length - ext.length);
    finalName = `${stem}-${counter}${ext}`;
    target = path.resolve(path.join(NOTES_DIR, finalName));
    counter++;
    if (counter > 999) return { ok: false, error: "同名文件过多" };
  }
  fs.writeFileSync(target, content);
  return { ok: true, name: finalName };
}
