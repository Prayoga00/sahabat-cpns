import type {
  PackageBillingCode,
  UserEntitlementRecord,
} from '../../src/types/domain.js';

const FULL_ACCESS_EMAILS = new Set(['prayogatama00@gmail.com']);

/**
 * Mengecek apakah email akun terdaftar memiliki privilege akses penuh seluruh soal dan fitur.
 */
export function isFullAccessEmail(email?: string | null): boolean {
  if (!email) return false;
  return FULL_ACCESS_EMAILS.has(email.trim().toLowerCase());
}

/**
 * Membentuk objek entitlement All-Access penuh untuk akun berakses tak terbatas.
 */
export function buildFullAccessEntitlement(
  userId: string,
  unlockedPackageIds: string[] = []
): UserEntitlementRecord {
  return {
    userId,
    hasAllAccess: true,
    tryoutQuota: 999,
    drillingQuota: 999,
    hasUnlimitedDrilling: true,
    unlockedPackageIds: unlockedPackageIds.slice(),
    updatedAt: new Date().toISOString(),
  };
}

export interface BillingPackageSpec {
  code: PackageBillingCode;
  tierId: 'satuan-1' | 'bundling-3' | 'bundling-6' | 'bundling-12' | 'all-access';
  name: string;
  shortLabel: string;
  amount: number;
  priceDisplay: string;
  quotaGranted: number;
  drillingQuotaGranted: number;
  grantUnlimitedDrilling: boolean;
  grantAllAccess: boolean;
  drillingLabel: string;
  packageCountLabel: string;
  description: string;
  targetPath: string;
}

export const BILLING_CATALOG: readonly BillingPackageSpec[] = [
  {
    code: 'SATUAN_1',
    tierId: 'satuan-1',
    name: 'Paket Try Out Satuan (1 Paket)',
    shortLabel: 'Satuan 1 Paket',
    amount: 15000,
    priceDisplay: 'Rp 15.000',
    quotaGranted: 1,
    drillingQuotaGranted: 1,
    grantUnlimitedDrilling: false,
    grantAllAccess: false,
    drillingLabel: '1x drilling soal',
    packageCountLabel: '1 Paket Try Out pilihan',
    description:
      'Menambah 1 kuota paket Try Out bebas pilih nomor + pembahasan lengkap + 1x sesi drilling soal.',
    targetPath: '/tryout',
  },
  {
    code: 'BUNDLING_3',
    tierId: 'bundling-3',
    name: 'Bundling 3 Paket Try Out',
    shortLabel: 'Bundling 3 Paket',
    amount: 15000,
    priceDisplay: 'Rp 15.000',
    quotaGranted: 3,
    drillingQuotaGranted: 12,
    grantUnlimitedDrilling: false,
    grantAllAccess: false,
    drillingLabel: '12x drilling soal',
    packageCountLabel: '3 Paket Try Out pilihan (Part 1–3)',
    description:
      'Menambah 3 kuota paket Try Out bebas pilih nomor + pembahasan lengkap + bonus 12x sesi drilling soal.',
    targetPath: '/tryout/bundling/bundling-3-to-skd',
  },
  {
    code: 'BUNDLING_6',
    tierId: 'bundling-6',
    name: 'Bundling 6 Paket Try Out',
    shortLabel: 'Bundling 6 Paket',
    amount: 30000,
    priceDisplay: 'Rp 30.000',
    quotaGranted: 6,
    drillingQuotaGranted: 30,
    grantUnlimitedDrilling: false,
    grantAllAccess: false,
    drillingLabel: '30x drilling soal',
    packageCountLabel: '6 Paket Try Out pilihan (Part 4–9)',
    description:
      'Menambah 6 kuota paket Try Out bebas pilih nomor + pembahasan lengkap + bonus 30x sesi drilling soal.',
    targetPath: '/tryout/bundling/bundling-6-to-skd',
  },
  {
    code: 'BUNDLING_12',
    tierId: 'bundling-12',
    name: 'Bundling 12 Paket Try Out',
    shortLabel: 'Bundling 12 Paket',
    amount: 55000,
    priceDisplay: 'Rp 55.000',
    quotaGranted: 12,
    drillingQuotaGranted: 0,
    grantUnlimitedDrilling: true,
    grantAllAccess: false,
    drillingLabel: 'Drilling soal sepuasnya',
    packageCountLabel: '12 Paket Try Out pilihan (Part 10–21)',
    description:
      'Menambah 12 kuota paket Try Out bebas pilih nomor + pembahasan lengkap + akses drilling soal sepuasnya.',
    targetPath: '/tryout/bundling/bundling-12-to-skd',
  },
  {
    code: 'ALL_ACCESS',
    tierId: 'all-access',
    name: 'Paket Lengkap All-Access',
    shortLabel: 'Paket Lengkap All-Access',
    amount: 99000,
    priceDisplay: 'Rp 99.000',
    quotaGranted: 0,
    drillingQuotaGranted: 0,
    grantUnlimitedDrilling: true,
    grantAllAccess: true,
    drillingLabel: 'Drilling semua TIU sepuasnya',
    packageCountLabel: 'Semua Paket Try Out tanpa batas',
    description:
      'Membuka seluruh 22 paket Try Out, semua pembahasan, Drilling semua jenis soal TIU tanpa batas, dan seluruh Materi TIU terstruktur.',
    targetPath: '/tryout',
  },
] as const;

export const BILLING_BY_CODE = new Map<PackageBillingCode, BillingPackageSpec>(
  BILLING_CATALOG.map((item) => [item.code, item])
);

export const BILLING_BY_TIER_ID = new Map<string, BillingPackageSpec>(
  BILLING_CATALOG.map((item) => [item.tierId, item])
);

function crc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(tag: string, value: string): string {
  return `${tag}${String(value.length).padStart(2, '0')}${value}`;
}

function parseEmvTlv(raw: string): Array<{ tag: string; len: number; val: string }> {
  const entries: Array<{ tag: string; len: number; val: string }> = [];
  let cursor = 0;
  while (cursor + 4 <= raw.length) {
    const tag = raw.slice(cursor, cursor + 2);
    const len = Number.parseInt(raw.slice(cursor + 2, cursor + 4), 10);
    if (!Number.isFinite(len) || len < 0 || cursor + 4 + len > raw.length) {
      break;
    }
    const val = raw.slice(cursor + 4, cursor + 4 + len);
    entries.push({ tag, len, val });
    cursor += 4 + len;
  }
  return entries;
}

/**
 * Metadata resmi QRIS GoPay Merchant SAHABAT CPNS (diverifikasi dari QRIS statis merchant).
 */
export const GOPAY_MERCHANT_QRIS_META = {
  merchantName: 'Sahabat CPNS',
  nmid: 'ID1026678576483',
  merchantCity: 'KLATEN',
  postalCode: '57463',
  terminalId: 'A01',
  gopayMerchantId: 'G242651441',
  nnsCode: '93600914',
} as const;

/**
 * Payload EMVCo QRIS Statis resmi GoPay Merchant SAHABAT CPNS (NMID ID1026678576483).
 */
export const GOPAY_MERCHANT_STATIC_QRIS =
  '00020101021126610014COM.GO-JEK.WWW01189360091432426514410210G2426514410303UMI51440014ID.CO.QRIS.WWW0215ID10266785764830303UMI5204899953033605802ID5912Sahabat CPNS6006KLATEN61055746362070703A01630455DF';

/**
 * Menghasilkan payload QRIS EMVCo resmi GoPay Merchant SAHABAT CPNS.
 * Mode `dynamic` menyisipkan nominal transaksi persis (Tag 54) serta Order ID (Tag 62) dengan CRC16-CCITT valid.
 */
export function buildQrisPayloadString(input: {
  orderId: string;
  amount: number;
  mode?: 'dynamic' | 'static';
}): string {
  if (input.mode === 'static' || input.amount <= 0) {
    return GOPAY_MERCHANT_STATIC_QRIS;
  }

  const sanitizedAmount = String(Math.round(input.amount));
  const billRef = input.orderId.replace(/[^A-Za-z0-9-]/g, '').slice(0, 25);
  const parsed = parseEmvTlv(GOPAY_MERCHANT_STATIC_QRIS).filter((t) => t.tag !== '63');
  const chunks: string[] = [];

  for (const tagItem of parsed) {
    if (tagItem.tag === '01') {
      chunks.push(tlv('01', '12'));
    } else if (tagItem.tag === '54') {
      // Digantikan oleh nominal tagihan transaksi saat ini
      continue;
    } else if (tagItem.tag === '58') {
      chunks.push(tlv('54', sanitizedAmount));
      chunks.push(tlv('58', tagItem.val));
    } else if (tagItem.tag === '62') {
      const subTags = parseEmvTlv(tagItem.val).filter((s) => s.tag !== '01');
      const rebuilt62 =
        (billRef ? tlv('01', billRef) : '') +
        subTags.map((s) => tlv(s.tag, s.val)).join('');
      chunks.push(tlv('62', rebuilt62));
    } else {
      chunks.push(tlv(tagItem.tag, tagItem.val));
    }
  }

  const bodyWithoutCrc = `${chunks.join('')}6304`;
  return `${bodyWithoutCrc}${crc16Ccitt(bodyWithoutCrc)}`;
}
