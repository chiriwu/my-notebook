import { NextResponse } from "next/server";
import { saveNote, MAX_FILE_SIZE } from "@/lib/files";

export async function POST(request: Request) {
  const form = await request.formData();
  const files = form.getAll("files");
  if (files.length === 0) {
    return NextResponse.json({ ok: false, error: "未收到文件" }, { status: 400 });
  }

  const saved: string[] = [];
  const errors: string[] = [];

  for (const file of files) {
    if (!(file instanceof File)) continue;
    if (file.size > MAX_FILE_SIZE) {
      errors.push(`${file.name}: 超过 5MB 限制`);
      continue;
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const result = await saveNote(file.name, buf);
    if (result.ok && result.name) saved.push(result.name);
    else errors.push(`${file.name}: ${result.error ?? "保存失败"}`);
  }

  if (saved.length === 0) {
    return NextResponse.json(
      { ok: false, error: errors.join("；") || "上传失败" },
      { status: 400 },
    );
  }

  return NextResponse.json({ ok: true, saved, errors });
}
