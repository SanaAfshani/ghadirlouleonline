import { defineSection, type ContentPage } from '../types';
import { seoSection } from '../seo-section';

export const catalogsSeo = seoSection('catalogs.seo', {
  fa: {
    metaTitle: 'کاتالوگ محصولات — ورق بزنید و PDF دانلود کنید',
    metaDescription:
      'کاتالوگ ورق‌زدنی لوله، اتصالات، دریچه کامپوزیتی و تجهیزات آبیاری: صفحه‌به‌صفحه آنلاین ببینید، فایل PDF را دانلود کنید و لینک یا QR کاتالوگ را برای همکارانتان بفرستید.',
  },
  en: {
    metaTitle: 'Product catalogues: flip through and download PDF',
    metaDescription:
      'Flip-through catalogues of pipes, fittings, composite covers and irrigation equipment: browse page by page online, download the PDF and send the catalogue link or QR code to your team.',
  },
});

export const catalogsHero = defineSection({
  key: 'catalogs.hero',
  title: 'بالای صفحه',
  fields: {
    label: { type: 'text', label: 'برچسب کوچک بالای عنوان' },
    title: { type: 'text', label: 'عنوان' },
    text: { type: 'text', label: 'توضیح', multiline: true },
  },
  defaults: {
    fa: {
      label: 'کاتالوگ‌ها',
      title: 'کاتالوگ محصولات',
      text: 'هر کاتالوگ را مثل یک کتاب ورق بزنید، فایل PDF آن را دانلود کنید یا لینک و QR آن را برای مشتری و همکارتان بفرستید.',
    },
    en: {
      label: 'Catalogues',
      title: 'Product catalogues',
      text: 'Flip through each catalogue like a book, download its PDF, or send its link and QR code to your customers and colleagues.',
    },
  },
});

export const catalogsPage: ContentPage = {
  key: 'catalogs',
  title: 'کاتالوگ‌ها',
  path: '/catalogs',
  sections: [catalogsSeo, catalogsHero],
};
