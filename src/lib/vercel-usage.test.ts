// Vercel（Hobby）の使用量が上限に近づいた原因（2026-11-26 に確認）を戻さないためのテスト。
// このサイトは全ページがアクセスのたびにサーバーで描画されていて（Cache-Control: no-store、毎回 MISS）、
// 30 日の Fluid Active CPU の 35% を使っていた。中身は固定なので、ビルド時に静的に作る。
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";

const root = join(__dirname, "..", "..");
const localeDir = join(root, "src", "app", "[locale]");
const THIRTY_ONE_DAYS = 60 * 60 * 24 * 31;

function read(...parts: string[]): string {
  return readFileSync(join(...parts), "utf8");
}

function layoutsAndPages(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return layoutsAndPages(p);
    return /^(page|layout)\.tsx$/.test(e.name) ? [p] : [];
  });
}

test("言語（ja・en）ごとのページをビルド時に作る", () => {
  assert.match(
    read(localeDir, "layout.tsx"),
    /export (async )?function generateStaticParams/,
  );
});

test("商品ページも商品ごとにビルド時に作る", () => {
  assert.match(
    read(localeDir, "(products)", "products", "[slug]", "layout.tsx"),
    /export (async )?function generateStaticParams/,
  );
});

// dynamicParams = false にすると、一覧に無い番号（/products/999）が [locale]/not-found.tsx を通らず、
// Next.js の既定の黒い 404 になる（2026-12-04 にプレビューと本番を比べて見つけた）。本番と同じ、サイト独自の 404 を出す
test("商品ページで一覧に無い番号を開いても、サイト独自の 404 ページを出す（dynamicParams = false にしない）", () => {
  assert.doesNotMatch(
    read(localeDir, "(products)", "products", "[slug]", "layout.tsx"),
    /export const dynamicParams = false/,
  );
});

test("決済完了ページは、ブラウザで session_id を読むまでの間も読み込み中を出す（空白にしない）", () => {
  const layout = read(localeDir, "(payment)", "success", "layout.tsx");
  assert.match(layout, /<Suspense fallback=\{<[A-Za-z]/);
});

test("layout と page で getLocale() を使わない（リクエストを読みに行き、ページ全体が毎回描画になる）", () => {
  const uses = layoutsAndPages(localeDir)
    .filter((file) => /\bgetLocale\(\)/.test(readFileSync(file, "utf8")))
    .map((file) => relative(root, file));
  assert.deepEqual(uses, []);
});

test("最適化した画像のキャッシュを 31 日持つ（既定の 4 時間だと、期限が切れるたびに変換し直す）", () => {
  const m = read(root, "next.config.ts").match(/minimumCacheTTL:\s*(\d+)/);
  assert.ok(m, "next.config.ts に images.minimumCacheTTL がない");
  assert.ok(Number(m[1]) >= THIRTY_ONE_DAYS, `minimumCacheTTL が ${m[1]} 秒`);
});
