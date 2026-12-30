import fs from "node:fs";
import path from "node:path";
import { get, list, put } from "@vercel/blob";

export const NOTES_DIR = path.join(process.cwd(), "data", "notes");
export const ALLOWED_EXT = [".md", ".markdown"];
export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

const BLOB_PREFIX = "notes/";
const ACCESS_MODES = ["public", "private"] as const;
type AccessMode = (typeof ACCESS_MODES)[number];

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

/** 上传：先按 public 写入，失败再尝试 private，兼容两种存储桶配置 */
async function putBlob(
  pathname: string,
  content: Buffer | string,
): Promise<AccessMode> {
  let lastError: unknown;
  for (const access of ACCESS_MODES) {
    try {
      await put(pathname, content, { access, addRandomSuffix: false });
      return access;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

/** 读取：依次尝试两种访问模式，兼容 public / private 存储桶 */
async function readBlob(pathname: string): Promise<string | null> {
  for (const access of ACCESS_MODES) {
    try {
      const result = await get(pathname, { access });
      if (!result || result.statusCode !== 200 || !result.stream) continue;
      return await new Response(result.stream).text();
    } catch {
      // 访问模式不匹配会抛错，继续尝试下一种
    }
  }
  return null;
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
    const content = await readBlob(BLOB_PREFIX + name);
    return content;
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

      await putBlob(BLOB_PREFIX + finalName, content);
      return { ok: true, name: finalName };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("[blob] put failed:", err);
      return { ok: false, error: `云端存储写入失败：${message}` };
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
