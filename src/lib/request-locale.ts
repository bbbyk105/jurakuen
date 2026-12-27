import type { NextRequest } from "next/server";

/** API を呼んだ画面の言語。画面の URL（/ja/...・/en/...）から決める */
export function inferLocaleFromReferer(req: NextRequest): "ja" | "en" {
  try {
    const ref = req.headers.get("referer") || "";
    const u = new URL(ref);
    const seg = u.pathname.split("/").filter(Boolean)[0];
    return seg === "ja" || seg === "en" ? (seg as "ja" | "en") : "ja";
  } catch {
    return "ja";
  }
}
