// src/data/index.ts
export * from "./types";

// 国際化対応のユーティリティ関数をエクスポート
export {
  getProducts,
  getHeroData,
  getCategories,
  getSortOptions,
  formatPrice,
  formatPriceWithWeight,
  formatPriceWithVolume, // 追加：これでエラーが解決
  getProductDetails,
  getProductById,
  getProductsByCategory,
  sortProducts,
} from "./utils";

// products のエクスポート - デフォルトは日本語
export { products } from "./locales/ja";
export { categories, sortOptions } from "./locales/ja";
export { heroData } from "./locales/ja";
