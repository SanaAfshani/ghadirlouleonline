import type { NextConfig } from "next";
import path from "path";
import { siteConfig } from "./src/shared/config/site";

const nextConfig: NextConfig = {
  // هدر x-powered-by: Next.js فقط فریم‌ورک سایت را لو می‌دهد
  poweredByHeader: false,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
      },
    ],
    // فقط WebP: ساخت AVIF روی سرور هر عکس ~۱۶ ثانیه طول می‌کشید و عکس‌ها در اولین بازدید لود نمی‌شدند
    formats: ['image/webp'],
    // نسخه بهینه‌شده /media/<id> با هدر یک‌ساله خود آن آدرس همچنان یک سال کش می‌ماند (Next بیشینه این دو را می‌گیرد).
    // این عدد عمر نسخه‌ای است که بهینه‌سازی‌اش شکست خورده: Next همان فایل اصلی سنگین را می‌فرستد و با
    // minimumCacheTTL کش می‌کند — با یک سال، کاور ۴۰۰ کیلوبایتی مقاله‌ها یک سال به‌جای نسخه ۶۰ کیلوبایتی می‌رفت.
    // بعد از یک ساعت دوباره ساخته می‌شود؛ عکس سالم با etag یکسان دوباره فشرده نمی‌شود.
    minimumCacheTTL: 3600,
    // کیفیت‌های مجاز (Next 16 فقط همین‌ها را می‌پذیرد): ۵۰ برای تصویر پس‌زمینه زیر لایه تیره،
    // ۹۰ برای عکس محصولات، ۹۵ برای اسلاید هرو که تمام‌عرض است و هر افتی رویش دیده می‌شود
    qualities: [50, 75, 90, 95],
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'framer-motion'],
    // سرور build رانفلر ۷۹ هسته دارد و Next به همان تعداد worker می‌سازد؛ هر worker استخر اتصال جدای Prisma دارد و
    // صدها اتصال هم‌زمان باعث می‌شد دیتابیس اتصال‌ها را ببندد (57P01) و دیپلوی وسط ساخت صفحه‌ها بشکند.
    cpus: 4,
    // صفحه‌ای که با قطع لحظه‌ای دیتابیس ساخته نشد دوباره امتحان می‌شود، نه این‌که کل build شکست بخورد
    staticGenerationRetryCount: 3,
    // sharp روی این سرور یک رشته دارد (watermark.ts) و با چند عکس هم‌زمان صفحه از سقف ۷ ثانیه پیش‌فرض رد می‌شد؛
    // آن وقت به‌جای عکس فشرده، فایل اصلی چندصد کیلوبایتی به موبایل می‌رسید
    imgOptTimeoutInSeconds: 20,
  },
  turbopack: {
    root: __dirname,
  },
  // service worker کاتالوگ‌های آفلاین: مرورگر همیشه نسخه تازه‌اش را بگیرد تا تغییر آن بلافاصله برسد
  async headers() {
    return [{ source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }] }];
  },
  // هر دامنه‌ای جز دامنه اصلی همان محتوا را با ۲۰۰ برمی‌گرداند و برای گوگل محتوای تکراری است.
  // فهرست در siteConfig.altDomains است: www و دامنه .com هر دو با ۳۰۱ به دامنه اصلی می‌روند تا
  // اعتبار و لینک‌ها بین چند آدرس تقسیم نشود.
  async redirects() {
    return [
      ...siteConfig.altDomains.map((host) => ({
        source: '/:path*',
        has: [{ type: 'host' as const, value: host }],
        destination: `${siteConfig.url}/:path*`,
        permanent: true,
      })),
      // دو صفحه جامع برای سه دسته تکراری بود؛ /products تنها صفحه جامع است و اعتبار /categories به آن می‌رود
      { source: '/categories', destination: '/products', permanent: true },
    ];
  },
};

export default nextConfig;
