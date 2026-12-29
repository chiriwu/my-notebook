import fs from "node:fs";
import path from "node:path";
import { list, put } from "@vercel/blob";

export const NOTES_DIR = path.join(process.cwd(), "data", "notes");
export const ALLOWED_EXT = [".md", ".markdown"];
export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

const BLOB_PREFIX = "notes/";

/** 配置了 Blob Token 时走云端存储（Vercel 部署必需） */
function useBlob(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function correctExt(name: string): boolean {
  return ALLOWED_EXT.includes(path.extname(name).toLowerCase());
}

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

export async function getNoteList(): Promise<NoteItem[]> {
  if (useBlob()) {
    const { blobs } = await list({ prefix: BLOB_PREFIX, limit: 1000 });
    return blobs
      .filter((b) => correctExt(b.pathname))
      .map((b) => ({
        name: path.basename(b.pathname),
        size: b.size,
        mtime: new Date(b.uploadedAt).getTime(),
      }))
      .sort((a, b) => b.mtime - a.mtime);
  }

  // 本地开发：读项目目录；线上未配置 Blob 时目录只读，直接返回空列表
  try {
    ensureDir();
    const entries = fs.readdirSync(NOTES_DIR, { withFileTypes: true });
    const items: NoteItem[] = [];
    for (const entry of entries) {
      if (!entry.isFile() || !correctExt(entry.name)) continue;
      const stat = fs.statSync(path.join(NOTES_DIR, entry.name));
      items.push({ name: entry.name, size: stat.size, mtime: stat.mtimeMs });
    }
    return items.sort((a, b) => b.mtime - a.mtime);
  } catch {
    return [];
  }
}

export async function getNoteContent(slug: string): Promise<string | null> {
  const name = path.basename(slug);
  if (!correctExt(name)) return null;

  if (useBlob()) {
    const target = BLOB_PREFIX + name;
    const { blobs } = await list({ prefix: target, limit: 1000 });
    const hit = blobs.find((b) => b.pathname === target);
    if (!hit) return null;
    const res = await fetch(hit.url, { cache: "no-store" });
    if (!res.ok) return null;
    return await res.text();
  }

  const rootDir = path.resolve(NOTES_DIR);
  const full = path.resolve(path.join(NOTES_DIR, name));
  if (!full.startsWith(rootDir + path.sep)) return null;
  if (!fs.existsSync(full)) return null;
  return fs.readFileSync(full, "utf-8");
}

export async function saveNote(
  filename: string,
  content: Buffer | string,
): Promise<{ ok: boolean; name?: string; error?: string }> {
  const base = path.basename(filename);
  const ext = path.extname(base).toLowerCase();
  if (!ALLOWED_EXT.includes(ext)) {
    return { ok: false, error: "仅支持 .md / .markdown 文件" };
  }

  if (useBlob()) {
    try {
      const { blobs } = await list({ prefix: BLOB_PREFIX, limit: 1000 });
      const taken = new Set(blobs.map((b) => b.pathname));

      let finalName = base;
      const stem = base.slice(0, base.length - ext.length);
      let counter = 1;
      while (taken.has(BLOB_PREFIX + finalName)) {
        finalName = `${stem}-${counter}${ext}`;
        counter++;
        if (counter > 999) return { ok: false, error: "同名文件过多" };
      }

      await put(BLOB_PREFIX + finalName, content, {
        access: "public",
        addRandomSuffix: false,
        contentType: "text/plain; charset=utf-8",
      });
      return { ok: true, name: finalName };
    } catch {
      return { ok: false, error: "云端存储写入失败" };
    }
  }

  if (process.env.VERCEL) {
    return {
      ok: false,
      error: "线上未配置存储（BLOB_READ_WRITE_TOKEN），无法保存文件",
    };
  }

  try {
    ensureDir();
    const rootDir = path.resolve(NOTES_DIR);
    let target = path.resolve(path.join(NOTES_DIR, base));
    if (!target.startsWith(rootDir + path.sep)) {
      return { ok: false, error: "文件名非法" };
    }

    // 重名自动追加序号，避免覆盖
    let finalName = base;
    const stem = base.slice(0, base.length - ext.length);
    let counter = 1;
    while (fs.existsSync(target)) {
      finalName = `${stem}-${counter}${ext}`;
      target = path.resolve(path.join(NOTES_DIR, finalName));
      counter++;
      if (counter > 999) return { ok: false, error: "同名文件过多" };
    }
    fs.writeFileSync(target, content);
    return { ok: true, name: finalName };
  } catch {
    return { ok: false, error: "文件写入失败" };
  }
}
