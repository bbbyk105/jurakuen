import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// next-intlのプラグインを初期化
const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  // メタデータのストリーミングを止め、canonical・hreflang・title を常に <head> に出す。
  // 既定では Googlebot に <body> 側で返し、Search Console で canonical が「指定なし」扱いになっていた
  htmlLimitedBots: /.*/,
  images: {
    // 変換した画像を 31 日持つ（既定の 4 時間だと、期限が切れるたびに変換し直し、Vercel の Image Transformations を使う）。
    // 再デプロイでは消えないので、public/ の画像を差し替えるときはファイル名を変える
    minimumCacheTTL: 2678400,
  },
};

// next-intlプラグインを適用
export default withNextIntl(nextConfig);
