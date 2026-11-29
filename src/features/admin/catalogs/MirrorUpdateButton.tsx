'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { CloudUpload, ExternalLink, Loader2 } from 'lucide-react';

type Result = { count: number; skipped: { id: string; reason: string }[]; url: string | null };

/**
 * «به‌روزرسانی نسخه پشتیبان کاتالوگ‌ها» — کاتالوگ‌های منتشرشده را روی فضای ابری می‌گذارد تا وقتی سایت
 * در دسترس نیست هم (و QR چاپ‌شده) باز شوند. ذخیره محصولِ دارای کاتالوگ خودکار همین کار را می‌کند؛ دکمه برای دستی است.
 */
export function MirrorUpdateButton() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const update = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/catalogs/mirror', { method: 'POST' });
      const json = (await res.json().catch(() => null)) as { success?: boolean; data?: Result; error?: string } | null;
      if (!res.ok || !json?.success || !json.data) {
        toast.error(json?.error || 'به‌روزرسانی نسخه پشتیبان ناموفق بود');
        return;
      }
      setResult(json.data);
      toast.success(`نسخه پشتیبان به‌روز شد (${json.data.count} کاتالوگ)`);
      if (json.data.skipped.length) toast.error(`${json.data.skipped.length} کاتالوگ فایلش گرفته نشد و کنار گذاشته شد`);
    } catch {
      toast.error('خطا در ارتباط با سرور');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={update}
        disabled={busy}
        title="ذخیره هر محصولِ دارای کاتالوگ این کار را خودکار انجام می‌دهد؛ این دکمه برای به‌روزرسانی دستی است"
        className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border)] text-sm font-semibold text-[var(--foreground)] hover:border-[var(--accent)] transition-colors disabled:opacity-60"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
        {busy ? 'در حال به‌روزرسانی…' : 'به‌روزرسانی نسخه پشتیبان کاتالوگ‌ها'}
      </button>
      {result?.url && (
        <a href={result.url} target="_blank" rel="noopener" className="flex items-center gap-1 text-xs text-[var(--accent-text)] hover:underline">
          مشاهده نسخه پشتیبان ({result.count} کاتالوگ)
          <ExternalLink className="w-3 h-3" />
        </a>
      )}
    </div>
  );
}
