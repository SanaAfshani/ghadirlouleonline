import { defineSection, type ContentPage } from '../types';
import { seoSection } from '../seo-section';

export const calculatorSeo = seoSection('calculator.seo', {
  fa: {
    metaTitle: 'محاسبه هزینه لوله کاروگیت و اسپیرال',
    metaDescription: 'هزینه لوله کاروگیت و اسپیرال پروژه را با قیمت روز کارخانه حساب کنید: سایز، کلاس SN4 یا SN8 و متراژ را وارد کنید و نتیجه را به پیش‌فاکتور ببرید.',
  },
  en: {
    metaTitle: 'Corrugated and spiral pipe cost calculator',
    metaDescription: 'Estimate the cost of corrugated and spiral pipe for your project at today’s factory price: choose size, SN4 or SN8 class and length, then send it to a quote.',
  },
});

export const calculatorHero = defineSection({
  key: 'calculator.hero',
  title: 'بالای صفحه',
  fields: {
    label: { type: 'text', label: 'برچسب کوچک بالای عنوان' },
    title: { type: 'text', label: 'عنوان' },
    description: { type: 'text', label: 'توضیح', multiline: true },
  },
  defaults: {
    fa: {
      label: 'ابزار محاسبه',
      title: 'محاسبه هزینه لوله پروژه',
      description: 'سایز، کلاس و متراژ هر مسیر را وارد کنید؛ هزینه با قیمت روز هر متر حساب می‌شود و با یک دکمه به پیش‌فاکتور می‌رود. هزینه حمل و ارزش افزوده جداگانه محاسبه می‌شود.',
    },
    en: {
      label: 'Calculator',
      title: 'Project pipe cost calculator',
      description: 'Enter the size, class and length of each run; the cost is calculated at today’s price per metre and can be sent to a quote in one click. Shipping and VAT are calculated separately.',
    },
  },
});

export const calculatorGuide = defineSection({
  key: 'calculator.guide',
  title: 'راهنمای محاسبه (زیر ابزار)',
  fields: {
    title: { type: 'text', label: 'عنوان' },
    body: { type: 'html', label: 'متن' },
  },
  defaults: {
    fa: {
      title: 'هزینه لوله چطور حساب می‌شود؟',
      body:
        '<p>قیمت لوله کاروگیت و اسپیرال <strong>متری</strong> اعلام می‌شود: قیمت هر متر برابر وزن هر متر همان سایز و کلاس، ضرب در قیمت روز هر کیلو است. به همین دلیل کلاس SN8 که مواد بیشتری در هر متر دارد از SN4 گران‌تر است.</p><p>هزینه هر مسیر = متراژ × قیمت روز هر متر. اگر پروژه چند سایز دارد، برای هر سایز یک ردیف اضافه کنید. انتخاب کلاس SN4 یا SN8 به عمق دفن، نوع خاک و بار ترافیکی مسیر بستگی دارد؛ برای انتخاب درست با کارشناس فروش مشورت کنید.</p>',
    },
    en: {
      title: 'How is the pipe cost calculated?',
      body:
        '<p>Corrugated and spiral pipes are priced <strong>per metre</strong>: the price per metre is the weight per metre of that size and class multiplied by today’s price per kilogram. That is why SN8, which has more material per metre, costs more than SN4.</p><p>Cost of a run = length × today’s price per metre. If your project uses several sizes, add a row for each one. Choosing SN4 or SN8 depends on burial depth, soil type and traffic load along the route; talk to our sales specialist to choose correctly.</p>',
    },
  },
});

export const calculatorPage: ContentPage = {
  key: 'calculator',
  title: 'ابزار محاسبه هزینه',
  path: '/calculator',
  sections: [calculatorSeo, calculatorHero, calculatorGuide],
};
