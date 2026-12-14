import { S3Client } from '@aws-sdk/client-s3';

/**
 * فضای ابری رانفلر (S3) با کلیدهای CATALOG_MIRROR_* — هم نسخه پشتیبان کاتالوگ‌ها و هم PDF های آپلودی پنل.
 * سرویس سایت دیسک دائمی ندارد و هر فایلی که داخل کانتینر نوشته شود با دیپلوی بعدی پاک می‌شود.
 * فقط سمت سرور؛ این کلیدها هیچ‌وقت NEXT_PUBLIC نیستند. تنظیم‌نشده (محیط محلی) = null.
 */
export function objectStorage(): { s3: S3Client; bucket: string } | null {
  const { CATALOG_MIRROR_S3_ENDPOINT: endpoint, CATALOG_MIRROR_BUCKET: bucket, CATALOG_MIRROR_ACCESS_KEY: accessKeyId, CATALOG_MIRROR_SECRET_KEY: secretAccessKey } = process.env;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) return null;
  return { s3: new S3Client({ endpoint, region: 'us-east-1', forcePathStyle: true, credentials: { accessKeyId, secretAccessKey } }), bucket };
}

/** کلید PDF آپلودی در فضای ابری؛ آدرس سایت همان /uploads/pdfs/<name> قبلی می‌ماند */
export const uploadedPdfKey = (name: string) => `uploads/pdfs/${name}`;
