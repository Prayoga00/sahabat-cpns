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

/**
 * Menghasilkan payload QRIS EMVCo dinamis-nominal yang terstandarisasi untuk transaksi internal / QRIS statis Sahabat CPNS.
 */
export function buildQrisPayloadString(input: {
  orderId: string;
  amount: number;
  merchantName?: string;
  merchantCity?: string;
}): string {
  const merchantName = (input.merchantName ?? 'SAHABAT CPNS').slice(0, 25);
  const merchantCity = (input.merchantCity ?? 'JAKARTA').slice(0, 15);
  const merchantAccount =
    tlv('00', 'ID.CO.QRIS.WWW') +
    tlv('01', '9360091400000020261') +
    tlv('02', 'SAHABATCPNS2026') +
    tlv('03', 'UMI');
  const additionalData = tlv('01', input.orderId.slice(0, 25));

  const bodyWithoutCrc =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('26', merchantAccount) +
    tlv('52', '8299') +
    tlv('53', '360') +
    tlv('54', String(Math.round(input.amount))) +
    tlv('58', 'ID') +
    tlv('59', merchantName) +
    tlv('60', merchantCity) +
    tlv('62', additionalData) +
    '6304';

  return `${bodyWithoutCrc}${crc16Ccitt(bodyWithoutCrc)}`;
}
