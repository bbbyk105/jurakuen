import type { Metadata } from "next";
import { Loader2 } from "lucide-react";
import { Suspense } from "react";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// ページは静的に作り、session_id（URL のクエリ）はブラウザで読む。
// useSearchParams() を使うページは Suspense で包まないと静的に作れない。
// 読むまでの間は、ページの読み込み中と同じ表示を出す
export default function SuccessLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <Suspense fallback={<SuccessLoading />}>{children}</Suspense>;
}

function SuccessLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="flex items-center space-x-2">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span>Loading...</span>
      </div>
    </div>
  );
}
