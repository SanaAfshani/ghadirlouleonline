import { NextResponse } from 'next/server';
import { GetObjectCommand, NoSuchKey } from '@aws-sdk/client-s3';
import { objectStorage, uploadedPdfKey } from '@/shared/lib/object-storage';

type Props = { params: Promise<{ file: string }> };

/**
 * PDF های آپلودی پنل از فضای ابری: /uploads/pdfs/<timestamp>-<name>.pdf
 * PDF های قدیمی که در public/uploads/pdfs داخل مخزن هستند مستقیم از public داده می‌شوند و به این مسیر نمی‌رسند.
 * نام فایل زمان آپلود را دارد و هرگز بازنویسی نمی‌شود، پس کش یک‌ساله immutable امن است.
 */
export async function GET(_request: Request, { params }: Props) {
  const { file } = await params;
  // همان نویسه‌هایی که مسیر آپلود در نام می‌گذارد؛ بدون / یا .. پس کلید از uploads/pdfs/ بیرون نمی‌رود
  if (!/^[a-zA-Z0-9._-]+\.pdf$/.test(file) || file.includes('..')) return new NextResponse('Not found', { status: 404 });

  const storage = objectStorage();
  if (!storage) return new NextResponse('Not found', { status: 404 });

  try {
    const object = await storage.s3.send(new GetObjectCommand({ Bucket: storage.bucket, Key: uploadedPdfKey(file) }));
    if (!object.Body) return new NextResponse('Not found', { status: 404 });
    return new NextResponse(object.Body.transformToWebStream(), {
      headers: {
        'Content-Type': 'application/pdf',
        ...(object.ContentLength ? { 'Content-Length': String(object.ContentLength) } : {}),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof NoSuchKey) return new NextResponse('Not found', { status: 404 });
    console.error('uploaded PDF read failed:', file, error);
    return new NextResponse('Temporarily unavailable', { status: 503 });
  }
}
