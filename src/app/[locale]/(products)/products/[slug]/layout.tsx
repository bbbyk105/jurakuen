import type { Metadata } from "next";
import { buildPageMeta } from "@/lib/seo/meta";
import { getSiteUrl } from "@/lib/seo/site-url";
import { getProductById, getProducts } from "@/data/utils";
import type { Product } from "@/data/types";
import { JsonLd } from "@/components/JsonLd";

function buildProductJsonLd(product: Product, locale: string, path: string) {
  const siteUrl = getSiteUrl();
  const isJa = locale === "ja";
  const imageUrl = product.image.url.startsWith("http")
    ? product.image.url
    : `${siteUrl}${product.image.url}`;

  const priceCurrency = isJa ? "JPY" : "USD";
  const price = isJa ? Math.round(product.price * 1.1) : product.price;

  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${siteUrl}${path}#product`,
    name: product.name,
    description:
      product.description.length > 200
        ? product.description.slice(0, 197) + "..."
        : product.description,
    image: imageUrl,
    category: product.category,
    brand: {
      "@type": "Brand",
      name: isJa ? "聚楽苑" : "Jurakuen",
      logo: `${siteUrl}/images/logos/logo_horizontal.png`,
    },
    offers: {
      "@type": "Offer",
      url: `${siteUrl}${path}`,
      priceCurrency,
      price,
      availability:
        product.availableForPurchase === false
          ? "https://schema.org/OutOfStock"
          : "https://schema.org/InStock",
      seller: {
        "@type": "Organization",
        name: isJa ? "聚楽苑" : "Jurakuen",
      },
    },
    ...(product.details.origin && {
      productionLocation: product.details.origin,
    }),
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: isJa ? "ホーム" : "Home",
        item: `${siteUrl}/${locale}`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: isJa ? "商品一覧" : "Products",
        item: `${siteUrl}/${locale}/products`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: product.name,
        item: `${siteUrl}${path}`,
      },
    ],
  };

  return [productSchema, breadcrumbSchema];
}

// 商品ごとのページをビルド時に作る（アクセスのたびにサーバーで描画しない）。
// dynamicParams = false にはしない。一覧に無い番号がサイト独自の 404（[locale]/not-found.tsx）を通らず、
// Next.js の既定の 404 になってしまう
export async function generateStaticParams({
  params,
}: {
  params: { locale: string };
}) {
  return getProducts(params.locale).map((product) => ({
    slug: String(product.id),
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const path = `/${locale}/products/${slug}`;
  const productId = parseInt(slug, 10);
  const product = getProductById(productId, locale);
  const isJa = locale === "ja";

  if (!product) {
    return buildPageMeta({
      title: isJa
        ? "商品が見つかりません | 聚楽苑"
        : "Product Not Found | Jurakuen",
      description: isJa
        ? "指定の商品は見つかりませんでした。"
        : "The requested product was not found.",
      canonicalPath: path,
      locale,
    });
  }

  const siteUrl = getSiteUrl();
  const imageUrl = product.image.url.startsWith("http")
    ? product.image.url
    : `${siteUrl}${product.image.url}`;

  const baseMeta = buildPageMeta({
    title: `${product.name} | ${isJa ? "聚楽苑" : "Jurakuen"}`,
    description:
      product.description.length > 160
        ? product.description.slice(0, 157) + "..."
        : product.description,
    canonicalPath: path,
    locale,
    image: product.image.url.startsWith("http")
      ? product.image.url
      : `${siteUrl}${product.image.url}`,
  });

  return {
    ...baseMeta,
    openGraph: {
      ...baseMeta.openGraph,
      images: [
        { url: imageUrl, width: 400, height: 400, alt: product.image.alt },
      ],
    },
  };
}

export default async function ProductSlugLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  const product = getProductById(parseInt(slug, 10), locale);

  if (!product) {
    return children;
  }

  const path = `/${locale}/products/${slug}`;

  return (
    <>
      <JsonLd data={buildProductJsonLd(product, locale, path)} />
      {children}
    </>
  );
}
