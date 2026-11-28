/**
 * کاتالوگ‌های PDF سایت. هر کاتالوگ از روی همان محصولات دیتابیس رندر می‌شود
 * (`/api/catalogs/<slug>/pdf`)، پس کاتالوگ و صفحه محصول هیچ‌وقت از هم عقب نمی‌افتند.
 * برای افزودن کاتالوگ تازه فقط یک ردیف این‌جا اضافه می‌شود.
 */
export type CatalogDef = {
  /** عنوان روی جلد و در <title> فایل */
  title: string;
  /** زیرعنوان جلد — با \n چند خط می‌شود */
  subtitle: string;
  /** متن معرفی روی جلد */
  intro: string;
  /** عنوان و معرفی صفحه ورق‌زدنی در نسخه انگلیسی سایت — خود فایل PDF فارسی است */
  en: { title: string; intro: string };
  /** اسلاگ محصول‌ها، به همین ترتیب در کاتالوگ می‌آیند */
  products: string[];
  /** صفحه پایانی — راهنمای انتخاب و سفارش */
  closing: {
    title: string;
    intro: string;
    table?: { head: string[]; rows: string[][] };
    note: string;
  };
};

export const CATALOGS: Record<string, CatalogDef> = {
  'composite-covers': {
    title: 'کاتالوگ دریچه و منهول کامپوزیتی',
    subtitle:
      'دریچه، درب و طوقه پایه سیمانی تقویت‌شده با نانوذرات\nآب و فاضلاب · مخابرات · گاز · برق · شهرک صنعتی · مبلمان شهری',
    intro:
      'مجموعه‌ای از دریچه و تجهیزات پیش‌ساخته کامپوزیتی که به‌جای چدن در شبکه‌های شهری نصب می‌شوند: بدون ارزش بازیافتی و در نتیجه بدون انگیزه سرقت، مقاوم در برابر خوردگی و سبک‌تر از نمونه چدنی هم‌اندازه.',
    en: {
      title: 'Composite manhole covers catalogue',
      intro:
        'Prefabricated composite covers and frames installed in urban networks in place of cast iron: no scrap value and so no reason to steal them, corrosion-resistant and lighter than a cast-iron cover of the same size.',
    },
    products: [
      'composite-manhole-covers',
      'telecom-covers',
      'gas-covers-manholes',
      'industrial-park-covers',
      'electrical-duct-boxes',
      'urban-furniture-composite',
    ],
    closing: {
      title: 'راهنمای کلاس باربری و سفارش',
      intro:
        'کلاس باربری بر اساس استاندارد EN 124 و استاندارد ملی ایران INSO 14976 و بر پایه محل نصب انتخاب می‌شود. انتخاب کلاس پایین‌تر از نیاز واقعی، شکستن دریچه زیر بار ترافیک را در پی دارد.',
      table: {
        head: ['کلاس', 'محل نصب'],
        rows: [
          ['A15', 'مکان‌هایی که فقط عابر پیاده تردد دارد'],
          ['B125', 'پارکینگ خودرو و معابر پیاده با تردد نادر خودرو'],
          ['C250', 'دریچه شانه جاده و کناره خیابان'],
          ['D400', 'جاده، خیابان و پارکینگ با تردد انواع وسایل نقلیه'],
          ['E600', 'محل تردد وسایل نقلیه سنگین مثل فرودگاه و اسکله'],
          ['F900', 'بارها و فشارهای شدید ترافیکی'],
        ],
      },
      note: 'قیمت بر اساس سایز، کلاس باربری و تیراژ سفارش اعلام می‌شود. تولید در ابعاد و طرح سفارشی، شامل حک لوگو و نام سازمان کارفرما روی درب، امکان‌پذیر است.',
    },
  },

  'irrigation-valves': {
    title: 'کاتالوگ شیرآلات و تجهیزات آبیاری',
    subtitle:
      'شیرآلات پلیمری · آبیاری بارانی و آبپاش\nلوله لی‌فلت و نخدار · اتصالات قطره‌ای · اتصالات رزوه‌ای U-PVC',
    intro:
      'تجهیزات کامل شبکه آبیاری تحت فشار، از شیر و رایزر و آبپاش تا نوار تیپ و اتصالات: مقاوم در برابر آفتاب و املاح آب، سبک و بدون خوردگی، با قیمت و نصبی مقرون‌به‌صرفه‌تر از نمونه فلزی هم‌اندازه.',
    en: {
      title: 'Irrigation valves and equipment catalogue',
      intro:
        'Complete equipment for pressurised irrigation networks, from valves, risers and sprinklers to drip tape and fittings: resistant to sunlight and water minerals, light and corrosion-free, and cheaper to buy and install than metal parts of the same size.',
    },
    products: [
      'polymer-valves',
      'sprinkler-irrigation-equipment',
      'sprinklers',
      'layflat-hose',
      'drip-fittings',
      'upvc-threaded-fittings',
    ],
    closing: {
      title: 'راهنمای انتخاب و سفارش',
      intro:
        'انتخاب درست قطعات یک شبکه آبیاری به سه عدد بستگی دارد: دبی و فشار کاری پمپ، سایز خط اصلی، و نوع محصول و فاصله کاشت. جدول زیر خلاصه انتخاب روش آبیاری است.',
      table: {
        head: ['روش آبیاری', 'مناسب برای', 'نکته کلیدی'],
        rows: [
          ['بارانی', 'گندم، جو، یونجه، چمن و فضای سبز', 'فاصله آبپاش‌ها حدود ۶۰٪ قطر پوشش'],
          ['قطره‌ای', 'باغ، گلخانه، صیفی‌جات و درختکاری', 'نصب فیلتر در ابتدای خط الزامی است'],
          ['نشتی و انتقال موقت', 'کرت‌بندی و انتقال آب بین قطعات', 'لی‌فلت با فشار کاری ۴ بار'],
        ],
      },
      note: 'قیمت بر اساس سایز، جنس و تیراژ سفارش اعلام می‌شود. برای طراحی شبکه و برآورد تعداد قطعات، مشاوره فنی رایگان است.',
    },
  },
};

/** عنوانی که روی کارت کاتالوگ در صفحه محصول می‌نشیند */
export const catalogEntry = (slug: string) => ({
  title: CATALOGS[slug].title,
  url: `/api/catalogs/${slug}/pdf`,
});
