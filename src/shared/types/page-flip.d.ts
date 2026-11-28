/**
 * page-flip تایپ منتشرشده ندارد (فقط سورس TS داخل بسته)؛ فقط همان بخشی که نمایشگر کاتالوگ
 * (`src/features/catalogs/CatalogFlipbook.tsx`) صدا می‌زند این‌جا تعریف شده است.
 */
declare module 'page-flip/dist/js/page-flip.module.js' {
  export type PageFlipSettings = {
    width: number;
    height: number;
    size?: 'fixed' | 'stretch';
    minWidth?: number;
    maxWidth?: number;
    minHeight?: number;
    maxHeight?: number;
    startPage?: number;
    showCover?: boolean;
    usePortrait?: boolean;
    drawShadow?: boolean;
    maxShadowOpacity?: number;
    flippingTime?: number;
    mobileScrollSupport?: boolean;
    showPageCorners?: boolean;
    autoSize?: boolean;
  };

  export class PageFlip {
    constructor(element: HTMLElement, settings: PageFlipSettings);
    loadFromHTML(items: HTMLElement[]): void;
    on(event: 'flip' | 'changeOrientation' | 'init', callback: (e: { data: unknown }) => void): void;
    flipNext(): void;
    flipPrev(): void;
    flip(page: number): void;
    turnToPage(page: number): void;
    getCurrentPageIndex(): number;
    getPageCount(): number;
    getOrientation(): 'portrait' | 'landscape';
    update(): void;
    destroy(): void;
  }
}
