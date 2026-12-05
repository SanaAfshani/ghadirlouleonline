import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/shared/lib/prisma';
import { requireAdmin } from '@/shared/lib/admin-auth';
import { serverErrorResponse } from '@/shared/lib/api-errors';
import { CONTENT_PAGES } from '@/shared/content/registry';
import { countUntranslated, editableSection } from '@/shared/content/resolve';
import { locateHash, locateHints } from '@/shared/content/locate';
import { ANY_PRODUCT_PATH, type AnySection, type StoredBlock } from '@/shared/content/types';
import { localizePath } from '@/shared/i18n/config';

/**
 * لینک «نمایش این بخش در سایت» برای هر زبان: صفحه + hash با متن و عکس‌های همان بخش (shared/content/locate.ts).
 * در انگلیسی متن ترجمه‌نشده با متن فارسی نمایش داده می‌شود، پس متن‌های فارسی هم پشت متن‌های انگلیسی جستجو می‌شوند.
 */
function previewLinks(section: AnySection, stored: StoredBlock | undefined, path: string | false | null) {
  if (!path) return null;
  const fa = locateHints(section.fields, editableSection(section, stored, 'fa'));
  const en = locateHints(section.fields, editableSection(section, stored, 'en'));
  const link = (locale: 'fa' | 'en', texts: string[]) =>
    localizePath(path, locale) + locateHash({ label: section.title, texts: [...new Set(texts)], images: fa.images });
  return { fa: link('fa', fa.texts), en: link('en', [...en.texts, ...fa.texts]) };
}

/** فهرست صفحه‌ها و بخش‌های قابل‌ویرایش، با آخرین ویرایش و تعداد متن ترجمه‌نشده هر صفحه */
export async function GET(request: NextRequest) {
  const auth = requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const [rows, product] = await Promise.all([
      prisma.contentBlock.findMany(),
      // صفحه محصولی که جدول قیمت دارد — توضیح SN زیر همان جدول است
      prisma.product.findFirst({
        where: { published: true },
        orderBy: [{ priceItems: { _count: 'desc' } }, { updatedAt: 'desc' }],
        select: { slug: true, category: { select: { slug: true } } },
      }),
    ]);
    const stored = new Map(rows.map((row) => [row.key, { data: JSON.parse(row.data) as StoredBlock, updatedAt: row.updatedAt }]));
    const productPath = product ? `/products/${encodeURIComponent(product.category.slug)}/${encodeURIComponent(product.slug)}` : null;

    const pages = CONTENT_PAGES.map((page) => {
      const sections = page.sections.map((section) => {
        const block = stored.get(section.key);
        return {
          key: section.key,
          title: section.title,
          description: section.description ?? null,
          preview: previewLinks(section, block?.data, section.preview === ANY_PRODUCT_PATH ? productPath : (section.preview ?? page.path ?? null)),
          customized: Boolean(block),
          updatedAt: block?.updatedAt ?? null,
          untranslated: countUntranslated(section, block?.data, 'en'),
        };
      });
      const updates = sections.map((s) => s.updatedAt).filter((d): d is Date => d !== null);
      return {
        key: page.key,
        title: page.title,
        path: page.path ?? null,
        sections,
        updatedAt: updates.length ? new Date(Math.max(...updates.map((d) => d.getTime()))) : null,
        untranslated: sections.reduce((sum, s) => sum + s.untranslated, 0),
      };
    });

    return NextResponse.json({ success: true, data: pages });
  } catch (error) {
    return serverErrorResponse(error, 'Content list');
  }
}
