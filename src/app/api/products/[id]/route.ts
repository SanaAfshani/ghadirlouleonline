import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, isAdmin } from '@/shared/lib/admin-auth';
import { prisma } from '@/shared/lib/prisma';
import { serializeProduct } from '@/shared/lib/serializers';
import { serializeFaqs } from '@/shared/lib/page-faqs';
import { serializeCatalogs } from '@/shared/lib/catalog-files';
import { slugify } from '@/shared/lib/utils';
import { recordRedirect } from '@/shared/lib/redirects';
import { pingIndexNow } from '@/shared/lib/indexnow';
import { isSupplyStatus } from '@/shared/lib/supply-status';
import { sanitizeTranslations } from '@/shared/lib/translations';
import { stripDangerousHtml } from '@/shared/content/sanitize';
import { revalidateLocalized } from '@/shared/i18n/server';
import { scheduleAutoTranslate } from '@/shared/lib/auto-translate';
import { affectsMirror, scheduleMirrorUpdate } from '@/shared/lib/catalog-mirror-run';

type Props = { params: Promise<{ id: string }> };

/** فیلد متنی اختیاری: رشته خالی را به null تبدیل می‌کند تا fallback سئو درست کار کند */
function optionalText(value: unknown): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  return text || null;
}

export async function GET(request: NextRequest, { params }: Props) {
  try {
    const { id } = await params;
    const admin = new URL(request.url).searchParams.get('admin') === 'true' && isAdmin(request);

    const product = await prisma.product.findFirst({
      where: {
        OR: [{ id }, { slug: id }],
        ...(admin ? {} : { published: true }),
      },
      include: { category: true },
    });

    if (!product) {
      return NextResponse.json({ success: false, error: 'محصول یافت نشد' }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: serializeProduct(product) });
  } catch (error) {
    console.error('Product GET error:', error);
    return NextResponse.json({ success: false, error: 'خطای سرور' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, { params }: Props) {
  const auth = requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await params;
    const body = await request.json();

    const data: Record<string, unknown> = {};
    if (body.name != null) data.name = String(body.name);
    if (body.slug != null) data.slug = slugify(String(body.slug));
    if (body.description != null) data.description = body.description;
    if (body.shortDescription != null) data.shortDescription = body.shortDescription;
    if (body.categoryId != null) data.categoryId = body.categoryId;
    if (body.inStock != null) data.inStock = Boolean(body.inStock);
    // وضعیت تأمین معتبر، inStock را هم هم‌سو نگه می‌دارد (schema و کدهای قدیمی‌تر inStock را می‌خوانند)
    if (isSupplyStatus(body.supplyStatus)) {
      data.supplyStatus = body.supplyStatus;
      data.inStock = body.supplyStatus === 'ready';
    }
    if (body.featured != null) data.featured = Boolean(body.featured);
    if (body.published != null) data.published = Boolean(body.published);
    if (body.quoteOnly != null) data.quoteOnly = Boolean(body.quoteOnly);
    if (body.images != null) data.images = JSON.stringify(body.images);
    if (body.specifications != null) data.specifications = JSON.stringify(body.specifications);
    if (body.price !== undefined) {
      data.price = body.price != null && body.price !== '' ? parseFloat(String(body.price)) : null;
    }
    // فیلدهای سئو — با ارسال رشته خالی پاک می‌شوند (null) تا دوباره fallback شوند
    if (body.metaTitle !== undefined) data.metaTitle = optionalText(body.metaTitle);
    if (body.metaDescription !== undefined) data.metaDescription = optionalText(body.metaDescription);
    if (body.focusKeyword !== undefined) data.focusKeyword = optionalText(body.focusKeyword);
    if (body.ogTitle !== undefined) data.ogTitle = optionalText(body.ogTitle);
    if (body.ogDescription !== undefined) data.ogDescription = optionalText(body.ogDescription);
    if (body.faqs !== undefined) data.faqs = serializeFaqs(body.faqs);
    if (body.catalogs !== undefined) data.catalogs = serializeCatalogs(body.catalogs);
    if (body.translations !== undefined) data.translations = sanitizeTranslations('product', body.translations, stripDangerousHtml);

    const before = await prisma.product.findUnique({
      where: { id },
      select: { slug: true, published: true, catalogs: true, category: { select: { slug: true } } },
    });

    const product = await prisma.product.update({
      where: { id },
      data,
      include: { category: true },
    });

    // تغییر دسته به ریدایرکت نیاز ندارد: صفحه محصول با اسلاگ یکتا آدرس درست را پیدا می‌کند
    if (before && before.slug !== product.slug) {
      await recordRedirect(
        `/products/${before.category.slug}/${before.slug}`,
        `/products/${product.category.slug}/${product.slug}`,
      );
    }

    if (product.published || before?.published) {
      pingIndexNow([
        `/products/${product.category.slug}`,
        `/products/${product.category.slug}/${product.slug}`,
        ...(before ? [`/products/${before.category.slug}/${before.slug}`] : []),
      ]);
    }

    // نسخه cache‌شده صفحه محصول، فهرست‌ها (layout /products همه زیرمسیرها از جمله آدرس قبلی را می‌گیرد) و صفحه اصلی
    revalidateLocalized(`/products/${product.category.slug}/${product.slug}`);
    revalidateLocalized('/products', 'layout');
    revalidateLocalized('/catalogs', 'layout');
    revalidateLocalized('/');

    scheduleAutoTranslate('product', product.id);
    // نسخه پشتیبان کاتالوگ‌ها خودکار، در پس‌زمینه — وقتی محصول قبل یا بعد از تغییر کاتالوگ داشته
    if (affectsMirror(before?.catalogs, product.catalogs)) scheduleMirrorUpdate();
    return NextResponse.json({ success: true, data: serializeProduct(product) });
  } catch (error) {
    console.error('Product PUT error:', error);
    return NextResponse.json({ success: false, error: 'خطای سرور' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: Props) {
  const auth = requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await params;
    const product = await prisma.product.delete({
      where: { id },
      select: { slug: true, published: true, catalogs: true, category: { select: { slug: true } } },
    });
    if (affectsMirror(product.catalogs)) scheduleMirrorUpdate();
    // آدرس حالا ۴۰۴ می‌دهد — خبر دادن باعث می‌شود Bing (و ChatGPT و Copilot) زودتر از نتایج برش دارند
    if (product.published) {
      pingIndexNow([`/products/${product.category.slug}`, `/products/${product.category.slug}/${product.slug}`]);
    }
    revalidateLocalized(`/products/${product.category.slug}/${product.slug}`);
    revalidateLocalized('/products', 'layout');
    revalidateLocalized('/catalogs', 'layout');
    revalidateLocalized('/');
    return NextResponse.json({ success: true, message: 'محصول حذف شد' });
  } catch (error) {
    console.error('Product DELETE error:', error);
    return NextResponse.json({ success: false, error: 'خطای سرور' }, { status: 500 });
  }
}
