import { Loader2 } from 'lucide-react';

/** بدون این، اسکلت صفحه محصول (loading.tsx یک سطح بالاتر) جای صفحه کاتالوگ دیده می‌شد */
export default function CatalogLoading() {
  return (
    <div role="status" aria-busy="true" className="min-h-[60vh] grid place-items-center">
      <Loader2 className="w-8 h-8 animate-spin text-[var(--muted-foreground)]" />
    </div>
  );
}
