import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/shared/lib/prisma';
import { requireSuperAdmin } from '@/shared/lib/admin-auth';
import { serverErrorResponse } from '@/shared/lib/api-errors';
import { parseJsonArray } from '@/shared/lib/serializers';
import { isSmsContentKind, type SmsContentItem } from '@/shared/lib/sms-config';

const PAGE_SIZE = 24;
const MAX_QUERY = 100;
const dateLabel = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', day: 'numeric', month: 'long', year: 'numeric' });

/**
 * فهرست محتوای منتشرشده سایت برای «سازنده پیامک» (معرفی مقاله، محصول یا پروژه با لینک کوتاه):
 * ?kind=blog|product|project&q=جستجو — تازه‌ترین‌ها اول.
 */
export async function GET(request: NextRequest) {
  const auth = requireSuperAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const params = request.nextUrl.searchParams;
    const kind = params.get('kind');
    if (!isSmsContentKind(kind)) return NextResponse.json({ success: false, error: 'نوع محتوا نامعتبر است' }, { status: 400 });
    const q = params.get('q')?.trim().slice(0, MAX_QUERY) ?? '';
    const contains = q ? { contains: q, mode: 'insensitive' as const } : undefined;

    let items: SmsContentItem[];
    if (kind === 'blog') {
      const posts = await prisma.blogPost.findMany({
        where: { published: true, ...(contains && { title: contains }) },
        orderBy: { createdAt: 'desc' },
        take: PAGE_SIZE,
        select: { id: true, title: true, slug: true, coverImage: true, createdAt: true },
      });
      items = posts.map((p) => ({
        id: p.id,
        kind,
        title: p.title,
        path: `/blog/${p.slug}`,
        image: p.coverImage || null,
        meta: dateLabel.format(p.createdAt),
      }));
    } else if (kind === 'product') {
      const products = await prisma.product.findMany({
        where: { published: true, ...(contains && { name: contains }) },
        orderBy: { createdAt: 'desc' },
        take: PAGE_SIZE,
        select: { id: true, name: true, slug: true, images: true, category: { select: { name: true, slug: true } } },
      });
      items = products.map((p) => ({
        id: p.id,
        kind,
        title: p.name,
        path: `/products/${p.category.slug}/${p.slug}`,
        image: parseJsonArray(p.images)[0] ?? null,
        meta: p.category.name,
      }));
    } else {
      const projects = await prisma.project.findMany({
        where: { published: true, ...(contains && { title: contains }) },
        orderBy: { createdAt: 'desc' },
        take: PAGE_SIZE,
        select: { id: true, title: true, slug: true, images: true, createdAt: true },
      });
      items = projects.map((p) => ({
        id: p.id,
        kind,
        title: p.title,
        path: `/projects/${p.slug}`,
        image: parseJsonArray(p.images)[0] ?? null,
        meta: dateLabel.format(p.createdAt),
      }));
    }

    return NextResponse.json({ success: true, data: items }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverErrorResponse(error, 'SMS content list error:');
  }
}
