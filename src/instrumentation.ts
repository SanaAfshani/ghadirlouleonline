/**
 * یک بار هنگام بالا آمدن سرور: ستون‌های لازمِ کد جدید را اگر دیتابیس ندارد اضافه می‌کند (shared/lib/ensure-schema)
 * و محتوای جدید را یک بار به دیتابیس همان محیط منتقل می‌کند (shared/lib/content-sync).
 * حداکثر ۲۰ ثانیه صبر — اگر دیتابیس در دسترس نبود سرور گیر نکند؛ خطا فقط لاگ می‌شود.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { ensureSchema } = await import('@/shared/lib/ensure-schema');
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 20_000));
  try {
    await Promise.race([ensureSchema(), timeout]);
    console.log('[schema] ok');
  } catch (error) {
    console.error('[schema] ensure columns failed:', error);
  }

  // انتقال یک‌باره محتوا (shared/lib/content-sync) — در پس‌زمینه تا بالا آمدن سرور منتظر آپلود عکس‌ها نماند
  const { syncContent, syncPriceTitles, syncSepticMainPhoto, syncVatOff, syncVatOffIssued, syncCertificates, syncRenewalCertificate, syncExclusiveText, syncGeneratedImages, syncBrandSpelling } = await import('@/shared/lib/content-sync');
  syncContent()
    .then((result) => console.log('[content-sync]', result))
    .catch((error) => console.error('[content-sync] failed, will retry on next start:', error));
  syncPriceTitles()
    .then((result) => console.log('[price-split]', result))
    .catch((error) => console.error('[price-split] failed, will retry on next start:', error));
  syncSepticMainPhoto()
    .then((result) => console.log('[septic-photo]', result))
    .catch((error) => console.error('[septic-photo] failed, will retry on next start:', error));
  syncCertificates()
    .then((result) => console.log('[certificates]', result))
    .catch((error) => console.error('[certificates] failed, will retry on next start:', error))
    // بعد از syncCertificates: روی همان تنظیم certificates می‌نویسد
    .then(() => syncRenewalCertificate())
    .then((result) => console.log('[cert-renewal]', result))
    .catch((error) => console.error('[cert-renewal] failed, will retry on next start:', error));
  syncExclusiveText()
    .then((result) => console.log('[exclusive-text]', result))
    .catch((error) => console.error('[exclusive-text] failed, will retry on next start:', error));
  syncBrandSpelling()
    .then((result) => console.log('[brand-spelling]', result))
    .catch((error) => console.error('[brand-spelling] failed, will retry on next start:', error));
  // هر بار اجرا می‌شود: نام عکس‌های تولیدشده هش محتوا دارد و با هر ساخت تازه عوض می‌شود
  syncGeneratedImages()
    .then((result) => console.log('[generated-images]', result))
    .catch((error) => console.error('[generated-images] failed, will retry on next start:', error));
  // پشت سر هم: هر دو روی ردیف‌های Quote کار می‌کنند
  syncVatOff()
    .then((result) => console.log('[vat-off]', result))
    .then(() => syncVatOffIssued())
    .then((result) => console.log('[vat-off-issued]', result))
    .catch((error) => console.error('[vat-off] failed, will retry on next start:', error));

  // پیامک‌های زمان‌دار (shared/lib/sms-campaign): هر دقیقه ارسال‌های موعدرسیده
  const { startSmsScheduler } = await import('@/shared/lib/sms-campaign');
  startSmsScheduler();
}
