# CLAUDE.md — لوله مشهد

## معرفی پروژه
وب‌سایت فروشگاهی **لوله مشهد** — فروش لوله، اتصالات، شیرآلات و تجهیزات مرتبط.  
فریم‌ورک: **Next.js 16** (App Router) + **Prisma** (PostgreSQL) + **Tailwind CSS v4**.

## ساختار پوشه‌ها

```
src/
  app/
    [lang]/(main)/   ← صفحات عمومی سایت (fa بدون پیشوند، en زیر /en) — root layout سایت در [lang]/layout.tsx
    admin/           ← پنل ادمین (root layout جدا، همیشه فارسی)
    api/             ← API Routes (REST)
  features/          ← کامپوننت‌های پیچیده هر بخش
  widgets/           ← ویجت‌های مشترک (Header, Footer, AdminSidebar)
  shared/
    lib/             ← prisma, auth, data fetching, utils, translations (ترجمه محتوای دیتابیس)
    i18n/            ← زبان‌ها، Link زبان‌دار، defineMessages، قالب‌بندی عدد/تاریخ
    content/         ← محتوای قابل‌ویرایش صفحات (تعریف بخش‌ها + پیش‌فرض fa/en)
    types/           ← تایپ‌های مشترک TypeScript
    ui/              ← کامپوننت‌های UI پایه (Button, Input, Card, ...)
    hooks/           ← custom hooks
    providers/       ← Context providers (Theme, SiteSettings)
  generated/prisma/  ← خودکار توسط prisma generate
```

## مدل‌های دیتابیس (Prisma)

| مدل | توضیح |
|-----|-------|
| User | کاربران ادمین (ADMIN / EDITOR / VIEWER) |
| Category | دسته‌بندی محصولات (درختی با parentId) |
| Product | محصولات، images و specifications به صورت JSON String |
| BlogPost | مقالات وبلاگ، content به صورت HTML |
| Project | پروژه‌های انجام‌شده |
| FAQ | سوالات متداول |
| Testimonial | نظرات مشتریان |
| SiteSettings | تنظیمات سایت (key/value)؛ متن‌های چندزبانه نسخه انگلیسی را در `<key>_en` دارند |
| ContentBlock | محتوای ویرایش‌شده بخش‌های صفحات (`{fa, en}` JSON) — `src/shared/content` |
| ContactMessage | پیام‌های تماس |

## نکات مهم فنی

- **دوزبانه (fa/en):** صفحه‌ها واقعاً زیر `/[lang]` هستند؛ `src/proxy.ts` آدرس فارسی بی‌پیشوند را داخلی به `/fa` بازنویسی می‌کند و `/fa/...` را ۳۰۸ به آدرس بی‌پیشوند می‌برد.
  - لینک داخلی سایت عمومی: `Link` از `@/shared/i18n/Link` (نه `next/link`)، ناوبری: `useLocalizedRouter`. زبان: `resolveLocale(params)` در سرور، `useLocale()` در کلاینت.
  - متن ثابت رابط (دکمه، برچسب فرم، خطا): `defineMessages({ fa, en })` کنار همان کامپوننت. عدد/تاریخ/قیمت: `digits`، `formatNumber`، `formatDate`، `formatToman` از `@/shared/i18n/format`.
  - **revalidatePath مستقیم کار نمی‌کند** (مسیر واقعی `/fa/...` است) — همیشه `revalidateLocalized` از `@/shared/i18n/server`.
  - متادیتا: `localeAlternates(path, locale, translated)` (canonical + hreflang؛ محتوای ترجمه‌نشده در /en noindex می‌شود). JSON-LD های `seo.ts` locale می‌گیرند.
  - کلاس‌های جهت‌دار فیزیکی (`ml/mr/pl/pr/left/right/text-left/right`) ممنوع؛ منطقی (`ms/me/ps/pe/start/end/text-start`) و فلش «جلو» با `ltr:rotate-180`.
- **محتوای صفحات از پنل:** هر بخش صفحه در `src/shared/content/pages/<page>.ts` با `defineSection` (فیلدها + متن پیش‌فرض فارسی و انگلیسی) تعریف و در `registry.ts` ثبت می‌شود؛ صفحه با `getSection(def, locale)` می‌خواند و پنل «محتوای صفحات» (`/admin/content`) فرمش را خودکار می‌سازد. عکس و لینک بین دو زبان مشترک‌اند؛ آیتم‌های فهرست `id` ثابت دارند. متن جدید صفحه = بخش جدید، نه متن ثابت در کامپوننت.
  دکمه «نمایش در سایت» هر بخش در پنل، صفحه را با hash ‎`#cms-locate=` باز می‌کند و `SectionLocator` (`src/shared/ui`) بخش را از روی متن/عکس خودش پیدا و کادر می‌کند (`src/shared/content/locate.ts`)؛ بخشی که در صفحه دیگری است `preview` می‌گیرد (مسیر، `ANY_PRODUCT_PATH`، یا `false` برای سئو).
- **ترجمه محتوای دیتابیس:** ستون `translations` (`{"en": {...}}`) روی Category/Product/BlogPost/Project/FAQ/Testimonial/PriceItem؛ خواندن با `localizeRecord` / `localizedSpecs` و ذخیره با `sanitizeTranslations` (`src/shared/lib/translations.ts`). فرم‌های پنل زبانه «English» با دکمه ترجمه خودکار دارند (`/api/admin/translate`، نیاز به `ANTHROPIC_API_KEY`).
  ترجمه گروهی همه محتوای بدون ترجمه (مدل‌ها، تنظیمات، بخش‌های ویرایش‌شده صفحات): صفحه «ترجمه انگلیسی» پنل (`/admin/translations`) یا `npx tsx scripts/translate-all.ts` (`--apply`، `--export`/`--import` برای ترجمه بیرونی) — `src/shared/lib/bulk-translate.ts`. فقط جاهای خالی پر می‌شوند. همان صفحه «دانلود متن‌های بدون ترجمه / بارگذاری فایل ترجمه» دارد (ترجمه بیرونی بدون کلید).
  ترجمه خودکار هنگام ذخیره: `scheduleAutoTranslate(target, id)` (`src/shared/lib/auto-translate.ts`) بعد از هر ذخیره در API های پنل، با `after()` متن‌های انگلیسیِ خالی همان رکورد را پر می‌کند — فقط وقتی سرویس ترجمه تنظیم شده باشد. API ذخیره تازه هم باید آن را صدا بزند.
  مترجم خودکار: پیش‌فرض Claude (`ANTHROPIC_API_KEY`)؛ با `TRANSLATE_API_BASE_URL` + `TRANSLATE_API_KEY` + `TRANSLATE_MODEL` هر سرویس سازگار با ChatGPT (`/chat/completions`) — `src/shared/lib/translate-core.ts`.
- **نقش‌ها:** تنظیمات، سئو، ریدایرکت و کاربران فقط ADMIN (`requireSuperAdmin`)؛ بقیه API های ادمین `requireAdmin`. کوکی `admin_token` httpOnly است.
- **Auth:** JWT در cookie httpOnly به نام `admin_token` (امضا در proxy هم بررسی می‌شود). هر API ادمین باید از `requireAdmin` / `requireSuperAdmin` در `src/shared/lib/admin-auth.ts` استفاده کند.
- **دیتابیس:** PostgreSQL (محلی از طریق `DATABASE_URL` در `.env`).  
  برای اعمال تغییر schema: `npx prisma db push` یا `npx prisma migrate dev`. دیپلوی Runflare migrate اجرا نمی‌کند: هر مایگریشن جدید را idempotent در `src/shared/lib/ensure-schema.ts` هم بگذارید.
- **لوگو و آیکون سایت:** از «تنظیمات ← لوگو و آیکون سایت» (`site_logo`، `site_icon`؛ خالی = `/images/logo.png` و `/images/site-icon.png`). آپلود با پروفایل `brand` (بدون واترمارک، `BRAND_PREFIX` در `media.ts`). favicon و آیکون آیفون PNG ساخته‌شده از همان تنظیم: `/api/brand/icon/[size]` و `/favicon.ico` (`src/shared/lib/site-icon.ts`) — فایل ثابت icon.png در `src/app` نگذارید، بر تنظیمات پنل غالب می‌شود.
- **آپلود فایل:** سرویس رانفلر دیسک دائمی ندارد و هر فایلی که داخل کانتینر نوشته شود با دیپلوی بعدی پاک می‌شود. عکس‌ها در دیتابیس (`Media`، مسیر `/media/<id>`). PDF های پنل (`/api/upload/pdf`) در فضای ابری (`CATALOG_MIRROR_*`، کلید `uploads/pdfs/<name>`، `src/shared/lib/object-storage.ts`) و با همان آدرس `/uploads/pdfs/<name>` از `src/app/uploads/pdfs/[file]` سرو می‌شوند؛ PDF های قدیمی داخل مخزن (`public/uploads/pdfs`) مستقیم از public. بدون کلیدهای فضای ابری (محلی) همان `public/uploads` نوشته می‌شود.
- **تصاویر:** Next.js Image با `fill` و `object-cover` برای تصاویر پوشش.
- **RTL/LTR:** جهت از `dir` تگ html می‌آید (fa: rtl، en: ltr) و globals.css جهت ثابت ندارد. در فرم‌ها `dir="ltr"` فقط برای فیلدهای slug/url/شماره (در صفحه فارسی راست‌چین می‌ماند؛ `text-left` یعنی عمداً چپ‌چین).
- **رنگ accent:** `var(--accent)` = amber-500، استایل دارک با کلاس‌های `slate-*`.

## دستورات مفید

```bash
npm run dev          # اجرای محلی
npm run build        # build نهایی
npx prisma db push   # اعمال تغییرات schema بدون migration
npx prisma studio    # رابط گرافیکی دیتابیس
npm run db:seed      # seed داده‌های اولیه
```

## فیچرهای پیاده‌سازی‌شده

- [ ] آپلود PDF در پست‌های وبلاگ و نمایش در صفحه پست (پیاده‌سازی شده در `pdfUrl` روی BlogPost)
- [x] قیمت روز هر کیلو (`pricePerKg` روی Product): قیمت هر متر = وزن ردیف × قیمت روز؛ از تابلوی قیمت ادمین تنظیم می‌شود (`src/shared/lib/price-per-kg.ts`)
- [x] مشخصات جدای ردیف قیمت (`size`، `grade` سبک/نیمه‌سنگین/سنگین، `spec`، `dimensions` روی PriceItem): title فقط «مدل» است و نام کامل با `itemLabel` در `src/shared/lib/price-item.ts`؛ جدول سایت و تابلوی ادمین بر اساس کلاس/سایز/قیمت مرتب و تفکیک می‌شوند
- [x] کاتالوگ محصول (`catalogs` روی Product — آرایه JSON از {title, url?, pages?}): آپلود کاتالوگ **PDF** یا **تصویری** (چند عکس = چند صفحه) در فرم ادمین (`src/features/admin/catalogs/CatalogEditor.tsx`) و نمایش در بخش «کاتالوگ و مدارک فنی» صفحه محصول با پیش‌نمایش تاشو و لایت‌باکس (`src/features/products/ProductCatalogs.tsx`)
- [x] کاتالوگ دریچه و منهول کامپوزیتی با برند خودمان: `GET /api/catalogs/composite-covers/pdf` از روی همان محصولات دیتابیس رندر می‌شود، پس کاتالوگ و سایت هیچ‌وقت از هم عقب نمی‌افتند
- [x] عکس محصول و دسته از صفحات کاتالوگ: `scripts/build-catalog-images.ts` (برش + واترمارک سایت + WebP) و `scripts/add-irrigation-products.ts` / `scripts/add-infra-products.ts` برای ثبت محصولات
- [x] پیش‌فاکتور آنلاین: سبد مشتری از جدول قیمت → درخواست → تأیید ادمین → صفحه `/q/[token]` + PDF (`Quote` / `QuoteItem`)
- [x] اتصال یوتیکس (تولید مقاله سئو): یوتیکس فقط در وردپرس/میکسین منتشر می‌کند، پس مقاله را خودمان از API آن (`YOUTIX_API_KEY`) می‌خوانیم؛ صفحه `/admin/youtix` تولید مقاله تازه و «ورود به وبلاگ» به‌صورت پیش‌نویس (`youtixId` یکتا روی BlogPost، عکس شاخص در Media) — `src/shared/lib/youtix.ts`؛ «سئوی محصولات» (`/admin/youtix/products`): ایده و مقاله محصول از API یوتیکس با کلید جدای `YOUTIX_PRODUCT_API_KEY` (سایت `.com` در یوتیکس محصولات فعلی را دارد)، لینک‌های `/product-category/` ووکامرسی هنگام ورود به صفحه دسته خودمان بازنویسی می‌شوند
- [x] کاتالوگ فقط سه محصول (مثل دیجی‌کالا، هر سایز یک صفحه): لوله کاروگیت ۱۱۰ تا ۱۲۰۰ (بدون ۹۰۰، کلاس SN4/SN8 — SN16 نداریم)، لوله اسپیرال ۹۰۰ تا ۲۰۰۰ و اتصالات کاروگیت (هر نوع یک صفحه). فهرست سایزها/انواع: `src/shared/config/product-lines.ts` و `pipe-dimensions.ts`؛ ساخت صفحه‌ها و منتشرنکردن بقیه با ریدایرکت: `scripts/restructure-catalog.ts` (پیش‌فرض آزمایشی، `--apply`). قیمت روز هر کیلو روی همه محصولات هم‌دسته اعمال می‌شود و تابلوی قیمت برای هر دسته یک جدول دارد (`groupLinesByCategory`)
- [x] صفحه «کارخانه و توانمندی تأمین» (`/factory`): فیلم‌های خط تولید و عکس‌های انبار/بارگیری/اتصالات جدا از هم، فهرست در `src/shared/config/factory-media.ts` (فایل‌ها در `public/images/factory` و `public/videos/factory`، با واترمارک)؛ افزودن همین عکس‌ها به گالری محصولات: `scripts/add-factory-photos.ts`
- [x] صفحه پیام رسمی نمایندگی (`/official-representative`): متن رسمی قدیر لوله پاسارگاد عیناً + گواهی نمایندگی؛ «تنها نماینده انحصاری» در هدر/هیرو/فوتر به آن لینک می‌دهد. سایت رسمی کارخانه `siteConfig.manufacturerUrl` (بک‌لینک فالو در فوتر و schema)
- [x] سایت دوزبانه فارسی/انگلیسی (`/en`) با سوییچ زبان در هدر، hreflang و sitemap دوزبانه؛ همه متن‌ها و عکس‌های صفحات ثابت از پنل «محتوای صفحات» قابل ویرایش (فارسی و انگلیسی) و ترجمه خودکار در پنل
- [x] پنل پیامک **sms.ir** (`/admin/sms`، فقط ADMIN؛ تا ۱۴۰۵/۰۹/۱۸ ملی پیامک بود): خبر درخواست مشاوره/تماس (`/api/contact`) و پیش‌فاکتور به مدیر، پیامک‌های سفارش به مشتری، ارسال گروهی تبلیغاتی از خط اختصاصی (با «لغو11»، به مشتری‌های سایت + فهرست دستی؛ فوری یا **زمان‌دار** با تقویم شمسی — زمان‌بند `startSmsScheduler` از `instrumentation.ts` هر دقیقه موعدرسیده‌ها را با UPDATE شرطی برمی‌دارد و می‌فرستد، قابل لغو تا پیش از موعد) و گزارش ارسال‌ها (`SmsLog`، `SmsCampaign`). API: `api.sms.ir/v1` با هدر `X-API-KEY` (`SMSIR_API_KEY` در env) — `/send/verify` برای قالب‌ها (متغیرها `#NAME#` به ترتیب `params` در `SMS_TEMPLATES`، هر مقدار حداکثر ۲۵ نویسه)، `/send/bulk` حداکثر ۱۰۰ شماره، `/send/{messageId}` برای وضعیت تحویل (`SMS_DELIVERY`، `sms-delivery.ts`)، `/credit`. تنظیمات (موبایل مدیر، خط، شناسه قالب‌ها) در ردیف `smsir_config` (ردیف قدیمی `sms_config` ملی پیامک هم از `/api/settings` حذف می‌شود). لینک صفحه سایت در ارسال گروهی به لینک کوتاه `/s/<code>` (`SmsLink`، `src/shared/lib/sms-links.ts`) تبدیل می‌شود: کلیک شمرده می‌شود و کوکی `sms_ref` درخواست مشاوره/پیش‌فاکتورِ بعد از کلیک را به همان ارسال نسبت می‌دهد؛ مقصد فقط مسیر داخلی (`parseSitePath`). هر باز شدن لینک یک «بازدید» (`SmsVisit`: ok / bot پیش‌نمایش‌گر پیام‌رسان‌ها که کلیک شمرده نمی‌شود / invalid کد خراب) و قدم‌هایش `SmsVisitEvent` (صفحه‌ها تا ۲۴ ساعت با `SmsJourneyTracker` و کوکی پرچم `sms_j`، تماس/واتس‌اپ/فرم/پیش‌فاکتور تا ۳۰ روز با کوکی httpOnly `sms_visit`) — `src/shared/lib/sms-journeys.ts`؛ گزارش در `/admin/sms/journeys` (درصد ورود، صفحه در هر بازدید، اقدام، مسیر هر بازدیدکننده، لینک‌های خراب). بدون IP/شماره/user-agent کامل. دکمه «پیامک برای این مقاله» در ویرایش مقاله صفحه پیامک را با متن، لینک و ارسال فردا ساعت ۱۰ پر می‌کند. لینک پیش‌فاکتور در پیامک `/q/s/<token>` است (توکن ۲۴ نویسه، hex قدیمی هم پذیرفته می‌شود). ارسال تصادفی منطقه‌ای/صنفی (بانک شماره) API ندارد و فقط دستی در پنل sms.ir انجام می‌شود؛ گزینه «بانک شماره sms.ir» در قدم گیرنده‌های سازنده پیامک چیزی نمی‌فرستد و فقط ردیف `BANK` + لینک کوتاه می‌سازد تا متن نهایی در sms.ir چسبانده شود؛ «رسیده به گوشی» را ادمین از گزارش sms.ir وارد می‌کند (`sent`) و درصد ورود به سایت = کلیک ÷ رسیده (حدود نیمی از شماره‌های تصادفی استانی در لیست سیاه تبلیغات‌اند — صنف‌های مرتبط بهترند)؛ ردیف‌های `BULK` قدیمی ملی پیامک فقط برای سابقه‌اند
- رنگ پیش‌فرض تم: «آبی صنعتی» (preset `water`)؛ رنگ ذخیره‌شده در پنل (`theme_color`) روی آن می‌نشیند
