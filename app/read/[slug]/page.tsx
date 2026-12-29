import Link from "next/link";
import { notFound } from "next/navigation";
import MarkdownRenderer from "@/components/MarkdownRenderer";
import { getNoteContent } from "@/lib/files";

// 文件读取与动态 slug 无法在构建期完成，改为请求时按需渲染
export const instant = false;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  return { title: `${decodeURIComponent(slug)} - 在线阅读器` };
}

export default async function ReadPage({ params }: PageProps) {
  const { slug } = await params;
  const content = await getNoteContent(decodeURIComponent(slug));
  if (content === null) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-700 transition-colors hover:bg-zinc-50 active:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:active:bg-zinc-700"
        >
          ← 返回目录
        </Link>
        <span className="hidden truncate text-xs text-zinc-500 dark:text-zinc-400 sm:block">
          {decodeURIComponent(slug)}
        </span>
      </div>
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:p-10">
        <MarkdownRenderer content={content} />
      </div>
    </div>
  );
}
