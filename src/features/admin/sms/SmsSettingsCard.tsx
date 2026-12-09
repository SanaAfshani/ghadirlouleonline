'use client';

import { useState } from 'react';
import { Copy, Loader2, Save, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { faDigits } from '@/shared/lib/utils';
import { SMS_TEMPLATES, SMS_TEMPLATE_KEYS, type SmsConfig, type SmsTemplateKey } from '@/shared/lib/sms-config';
import { card, inputCls, ltrStyle } from './types';

type Form = { mobiles: string; line: string; templates: Record<SmsTemplateKey, string> };

const toForm = (config: SmsConfig): Form => ({
  mobiles: config.adminMobiles.join('\n'),
  line: config.line,
  templates: Object.fromEntries(SMS_TEMPLATE_KEYS.map((k) => [k, config.templates[k] ? String(config.templates[k]) : ''])) as Form['templates'],
});

const toBody = (form: Form) => ({
  adminMobiles: form.mobiles.split(/[\s,،]+/).filter(Boolean),
  line: form.line.trim(),
  templates: form.templates,
});

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('متن الگو کپی شد');
  } catch {
    toast.error('کپی نشد؛ متن را دستی انتخاب کنید');
  }
}

type Props = {
  config: SmsConfig;
  admins: string[];
  /** کلید API sms.ir روی سرور هست؛ بدون آن آزمایش ممکن نیست */
  configured: boolean;
  onSaved: (config: SmsConfig) => void;
};

/** موبایل مدیر، خط اختصاصی و شناسه قالب‌های پیامک خدماتی + ارسال آزمایشی */
export function SmsSettingsCard({ config, admins, configured, onSaved }: Props) {
  const [form, setForm] = useState(() => toForm(config));
  const [saving, setSaving] = useState(false);
  const [testTo, setTestTo] = useState(admins[0] ?? '');
  const [testing, setTesting] = useState<SmsTemplateKey | 'line' | null>(null);
  const dirty = JSON.stringify(toForm(config)) !== JSON.stringify(form);

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/sms', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(toBody(form)) });
      const json = await res.json();
      if (!json.success) return toast.error(json.error || 'ذخیره نشد');
      setForm(toForm(json.data));
      onSaved(json.data);
      toast.success('تنظیمات پیامک ذخیره شد');
    } catch {
      toast.error('خطا در ارتباط با سرور');
    } finally {
      setSaving(false);
    }
  };

  const test = async (kind: SmsTemplateKey | 'line') => {
    if (dirty) return toast.error('ابتدا تغییرات را ذخیره کنید');
    setTesting(kind);
    try {
      const res = await fetch('/api/admin/sms/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to: testTo, kind }) });
      const json = await res.json();
      if (json.success) toast.success('پیام آزمایشی ارسال شد');
      else toast.error(json.error || 'ارسال نشد');
    } catch {
      toast.error('خطا در ارتباط با سرور');
    } finally {
      setTesting(null);
    }
  };

  const setTemplate = (key: SmsTemplateKey, value: string) =>
    setForm((f) => ({ ...f, templates: { ...f.templates, [key]: value.replace(/[^\d۰-۹]/g, '') } }));

  return (
    <section className={`${card} p-5 sm:p-6 space-y-6`} aria-labelledby="sms-settings-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="sms-settings-title" className="text-lg font-bold">تنظیمات و الگوها</h2>
        <button
          type="button"
          onClick={save}
          disabled={saving || !dirty}
          className="h-10 px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] text-sm font-bold flex items-center gap-1.5 disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          ذخیره
        </button>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="sms-admins" className="block text-sm font-medium mb-1.5">موبایل مدیر (خبر درخواست‌ها)</label>
          <textarea
            id="sms-admins"
            value={form.mobiles}
            onChange={(e) => setForm((f) => ({ ...f, mobiles: e.target.value }))}
            rows={3}
            placeholder="هر شماره در یک خط"
            style={ltrStyle}
            className={`${inputCls} py-2.5 leading-7 resize-y`}
          />
          <p className="mt-1.5 text-xs text-[var(--muted-foreground)] leading-6">
            خالی = موبایل تنظیمات سایت. الان خبر به <span className="num" dir="ltr">{faDigits(admins.join('، ') || '—')}</span> می‌رود.
          </p>
        </div>
        <div>
          <label htmlFor="sms-line" className="block text-sm font-medium mb-1.5">خط اختصاصی (فرستنده)</label>
          <input
            id="sms-line"
            value={form.line}
            onChange={(e) => setForm((f) => ({ ...f, line: e.target.value }))}
            inputMode="numeric"
            placeholder="مثلاً 50004001234567"
            style={ltrStyle}
            className={`${inputCls} h-11`}
          />
          <p className="mt-1.5 text-xs text-[var(--muted-foreground)] leading-6">
            لازم برای ارسال گروهی. پیام‌های خودکارِ بدون شناسه قالب هم از همین خط می‌روند.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="font-bold">پیامک‌های خودکار</h3>
          <p className="mt-1 text-xs text-[var(--muted-foreground)] leading-6">
            متن هر پیام را کپی کنید و در پنل sms.ir (برنامه‌نویسان ← لیست قالب‌ها ← افزودن قالب) ثبت کنید؛ متغیرها مثل #NAME# باید عیناً همین نام را داشته باشند.
            بعد از تأیید، شناسه قالب را این‌جا وارد کنید تا از خط خدماتی برود و به شماره‌هایی که تبلیغ را بسته‌اند هم برسد. بدون شناسه، اگر خط اختصاصی وارد
            شده باشد همین متن از آن خط می‌رود؛ وگرنه ارسال نمی‌شود.
          </p>
        </div>
        <ul className="grid gap-3">
          {SMS_TEMPLATE_KEYS.map((key) => {
            const t = SMS_TEMPLATES[key];
            return (
              <li key={key} className="rounded-xl border border-[var(--border)] p-4 grid gap-3 lg:grid-cols-[1fr_auto] lg:items-start">
                <div className="min-w-0">
                  <p className="font-bold text-sm">
                    {t.label}
                    <span className="ms-2 text-[11px] font-medium rounded-full bg-[var(--muted)] px-2 py-0.5 text-[var(--muted-foreground)]">به {t.to}</span>
                  </p>
                  <div className="mt-2 flex items-start gap-2">
                    <pre className="flex-1 min-w-0 whitespace-pre-wrap break-words text-xs leading-6 bg-[var(--muted)] rounded-lg px-3 py-2 font-[inherit]">{t.text}</pre>
                    <button
                      type="button"
                      onClick={() => copy(t.text)}
                      className="shrink-0 h-8 w-8 rounded-lg border border-[var(--border)] flex items-center justify-center hover:border-[var(--accent)]"
                      aria-label={`کپی متن قالب ${t.label}`}
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="flex items-end gap-2 lg:w-56">
                  <div className="flex-1">
                    <label htmlFor={`sms-tpl-${key}`} className="block text-xs text-[var(--muted-foreground)] mb-1">شناسه قالب</label>
                    <input
                      id={`sms-tpl-${key}`}
                      value={form.templates[key]}
                      onChange={(e) => setTemplate(key, e.target.value)}
                      inputMode="numeric"
                      placeholder="ثبت نشده"
                      style={ltrStyle}
                      className={`${inputCls} h-10 text-sm`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => test(key)}
                    disabled={testing !== null}
                    className="h-10 px-3 rounded-xl border border-[var(--border)] text-xs font-bold flex items-center gap-1 hover:border-[var(--accent)] disabled:opacity-50"
                  >
                    {testing === key ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    آزمایش
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="flex flex-wrap items-end gap-2 border-t border-[var(--border)] pt-5">
        <div className="w-full sm:w-64">
          <label htmlFor="sms-test-to" className="block text-sm font-medium mb-1.5">شماره پیام‌های آزمایشی</label>
          <input id="sms-test-to" value={testTo} onChange={(e) => setTestTo(e.target.value)} inputMode="tel" placeholder="09..." style={ltrStyle} className={`${inputCls} h-11`} />
        </div>
        <button
          type="button"
          onClick={() => test('line')}
          disabled={testing !== null}
          className="h-11 px-4 rounded-xl border border-[var(--border)] text-sm font-bold flex items-center gap-1.5 hover:border-[var(--accent)] disabled:opacity-50"
        >
          {testing === 'line' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          آزمایش خط اختصاصی
        </button>
        {/* چرا «آزمایش» کار نمی‌کند، همین‌جا — قبلاً فقط یک پیام لحظه‌ای (toast) بود */}
        {(!configured || dirty) && (
          <p className="w-full text-xs font-bold text-amber-700 dark:text-amber-400 leading-6">
            {!configured
              ? 'اتصال sms.ir روی سرور برقرار نیست؛ تا کادر «اتصال وب‌سرویس» بالای صفحه «وصل است» نشود، پیامکی ارسال نمی‌شود.'
              : 'تغییرات ذخیره نشده — برای آزمایش اول دکمه «ذخیره» بالای همین کادر را بزنید.'}
          </p>
        )}
      </div>
    </section>
  );
}
