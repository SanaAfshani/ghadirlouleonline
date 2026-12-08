import { SmsError } from '@/shared/lib/sms';

/**
 * ارسال انبوه/منطقه‌ای ملی پیامک (وب‌سرویس Actions.asmx — SOAP): ارسال به «شاخه»‌های بانک شماره
 * (GetBranchs) به تعداد دلخواه و تصادفی؛ ملی پیامک شماره‌ها را خودش انتخاب می‌کند و ما هیچ شماره‌ای نمی‌بینیم.
 * هر ارسال اول «منتظر تأیید» ملی پیامک است و بعد در زمان DateToSend می‌رود (GetBulkStatus، کدها: BULK_STATUS در sms-config).
 * مستندات: melipayamak.com/help/راهنمای-وب-سرویس-actions
 */

const ACTIONS_URL = 'https://api.payamak-panel.com/post/Actions.asmx';

export type BulkBranch = { id: number; name: string; count: number; owner: number };

const escapeXml = (value: string) =>
  value.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c] ?? c);

const unescapeXml = (value: string) =>
  value.replace(/&(lt|gt|amp|apos|quot);/g, (match, e: string) => ({ lt: '<', gt: '>', amp: '&', apos: "'", quot: '"' })[e] ?? match);

const tag = (xml: string, name: string) => xml.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1];

async function soap(method: string, params: Record<string, string | number>): Promise<string> {
  const username = process.env.MELIPAYAMAK_USERNAME;
  const password = process.env.MELIPAYAMAK_PASSWORD;
  if (!username || !password) throw new SmsError('MELIPAYAMAK_USERNAME / MELIPAYAMAK_PASSWORD روی سرور تنظیم نشده است');

  const fields = Object.entries({ username, password, ...params })
    .map(([key, value]) => `<${key}>${escapeXml(String(value))}</${key}>`)
    .join('');
  const res = await fetch(ACTIONS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: `"http://tempuri.org/${method}"` },
    body:
      '<?xml version="1.0" encoding="utf-8"?>' +
      '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>' +
      `<${method} xmlns="http://tempuri.org/">${fields}</${method}>` +
      '</soap:Body></soap:Envelope>',
    signal: AbortSignal.timeout(20_000),
  });
  const xml = await res.text();
  if (!res.ok) throw new SmsError(`پاسخ نامعتبر از ملی پیامک (HTTP ${res.status})`);
  return xml;
}

/** شاخه‌های بانک شماره؛ owner = شاخه بالاتر (۰ = شاخه‌های اصلی) */
export async function getBranches(owner: number): Promise<BulkBranch[]> {
  const xml = await soap('GetBranchs', { owner });
  return [...xml.matchAll(/<Branchs>([\s\S]*?)<\/Branchs>/g)].map(([, block]) => ({
    id: Number(tag(block, 'BranchID')),
    name: unescapeXml(tag(block, 'BranchName') ?? '').trim(),
    count: Number(tag(block, 'NumberCount')) || 0,
    owner: Number(tag(block, 'BranchOwner')) || 0,
  }));
}

/** تعداد شماره‌های قابل ارسال یک شاخه در بازه پیش‌شماره */
export async function getBulkCount(branch: number, rangeFrom: string, rangeTo: string): Promise<number> {
  const xml = await soap('GetBulkCount', { branch, rangeFrom, rangeTo });
  return Number(tag(xml, 'GetBulkCountResult')) || 0;
}

/**
 * ثبت ارسال تصادفی (bulkType=1) به شاخه و بازه پیش‌شماره؛ خروجی: شناسه ارسال در ملی پیامک.
 * ترتیب فیلدها همان ترتیب WSDL است. DateToSend به UTC (ملی پیامک به وقت خودش تبدیل می‌کند).
 */
export async function addBulk(input: {
  from: string;
  branch: number;
  title: string;
  message: string;
  rangeFrom: string;
  rangeTo: string;
  sendAt: Date;
  count: number;
}): Promise<number> {
  const xml = await soap('AddBulk', {
    from: input.from,
    branch: input.branch,
    bulkType: 1,
    title: input.title,
    message: input.message,
    rangeFrom: input.rangeFrom,
    rangeTo: input.rangeTo,
    DateToSend: input.sendAt.toISOString(),
    requestCount: input.count,
    rowFrom: 0,
  });
  const id = Number(tag(xml, 'AddBulkResult'));
  if (id > 0) return id;
  throw new SmsError(id === 0 ? 'نام کاربری یا کلید وب‌سرویس اشتباه است' : `ملی پیامک ارسال منطقه‌ای را نپذیرفت (کد ${tag(xml, 'AddBulkResult') ?? '?'})`, String(id));
}

/** وضعیت و آمار یک ارسال تصادفی */
export async function getBulkStatus(bulkId: number): Promise<{ status: number; sent: number; failed: number }> {
  const xml = await soap('GetBulkStatus', { bulkId, sent: 0, failed: 0, status: 0 });
  if (tag(xml, 'GetBulkStatusResult') !== '1') throw new SmsError(`وضعیت ارسال ${bulkId} از ملی پیامک گرفته نشد`);
  return { status: Number(tag(xml, 'status')), sent: Number(tag(xml, 'sent')) || 0, failed: Number(tag(xml, 'failed')) || 0 };
}

/** حذف ارسالی که هنوز شروع نشده */
export async function removeBulk(bulkId: number): Promise<void> {
  const xml = await soap('RemoveBulk', { bulkId });
  if (tag(xml, 'RemoveBulkResult') !== '1') throw new SmsError('ملی پیامک این ارسال را حذف نکرد (شاید شروع شده باشد)');
}
