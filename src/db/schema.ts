import { pgTable, uuid, text, numeric, boolean, date, integer, timestamp, jsonb, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull(),
  image: text('image'),
  role: text('role').notNull().default('user'),
  createdAt: timestamp('created_at').notNull(),
  updatedAt: timestamp('updated_at').notNull(),
});

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at').notNull(),
  updatedAt: timestamp('updated_at').notNull(),
});

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').notNull(),
  updatedAt: timestamp('updated_at').notNull(),
});

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }),
});

export const accounts = pgTable('accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerUserId: text('owner_user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  namaPemilik: text('nama_pemilik').notNull(),
  email: text('email').notNull(),
  noWa: text('no_wa').notNull(),
  planStatus: text('plan_status').notNull().default('trial'),
  planName: text('plan_name'),
  trialEndsAt: timestamp('trial_ends_at', { withTimezone: true }).notNull(),
  subscriptionEndsAt: timestamp('subscription_ends_at', { withTimezone: true }),
  readOnlySince: timestamp('read_only_since', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const properties = pgTable('properties', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  namaKos: text('nama_kos').notNull(),
  alamat: text('alamat').notNull(),
  tanggalJatuhTempoDefault: integer('tanggal_jatuh_tempo_default').notNull().default(10),
  modeJatuhTempo: text('mode_jatuh_tempo').notNull().default('serentak'),
  theme: text('theme').notNull().default('light'),
  onboarding: jsonb('onboarding').notNull().default({
    isiNamaKos: false,
    tambahKamar: false,
    tambahPenghuni: false,
    lihatTagihanPertama: false,
    dismissed: false,
  }),
  infoRekening: jsonb('info_rekening').notNull().default('{"namaBank": "", "nomorRekening": "", "atasNama": ""}'),
  aturanDenda: jsonb('aturan_denda').notNull().default('{"aktif": false, "jenis": "nominal_per_hari", "nilai": 10000, "mulaiSetelahHari": 3}'),
  templateWa: text('template_wa').notNull().default('Halo Kak {nama}, tagihan sewa kamar {kamar} untuk periode {periode} sebesar {nominal} telah jatuh tempo pada {jatuh_tempo}. Mohon segera melakukan pembayaran. Terima kasih.'),
}, (table) => ({
  accountIdx: index('idx_properties_account').on(table.accountId),
}));

export const rooms = pgTable('rooms', {
  id: uuid('id').primaryKey().defaultRandom(),
  propertyId: uuid('property_id').notNull().references(() => properties.id, { onDelete: 'cascade' }),
  nomor: text('nomor').notNull(),
  harga: numeric('harga', { precision: 12, scale: 2 }).notNull().default('0'),
  status: text('status').notNull().default('kosong'),
  catatan: text('catatan'),
}, (table) => ({
  propertyIdx: index('idx_rooms_property').on(table.propertyId),
}));

export const tenants = pgTable('tenants', {
  id: uuid('id').primaryKey().defaultRandom(),
  roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
  nama: text('nama').notNull(),
  noWa: text('no_wa').notNull(),
  tglMasuk: date('tgl_masuk').notNull().defaultNow(),
  hariJatuhTempo: integer('hari_jatuh_tempo').notNull(),
  durasiSewaDefault: integer('durasi_sewa_default').notNull().default(1),
  tglKeluar: date('tgl_keluar'),
  catatan: text('catatan'),
}, (table) => ({
  roomIdx: index('idx_tenants_room').on(table.roomId),
}));

export const invoices = pgTable('invoices', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
  periode: text('periode').notNull(),
  nominalSewa: numeric('nominal_sewa', { precision: 12, scale: 2 }).notNull().default('0'),
  denda: numeric('denda', { precision: 12, scale: 2 }).notNull().default('0'),
  dendaDisesuaikanManual: boolean('denda_disesuaikan_manual').notNull().default(false),
  jatuhTempo: date('jatuh_tempo').notNull(),
  status: text('status').notNull().default('belum_bayar'),
  catatanPenyesuaian: text('catatan_penyesuaian'),
}, (table) => ({
  tenantPeriodeUnique: uniqueIndex('unique_tenant_periode').on(table.tenantId, table.periode),
  tenantPeriodeIdx: index('idx_invoices_tenant_periode').on(table.tenantId, table.periode),
}));

export const payments = pgTable('payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceId: uuid('invoice_id').notNull().references(() => invoices.id, { onDelete: 'cascade' }),
  tanggalBayar: date('tanggal_bayar').notNull().defaultNow(),
  nominal: numeric('nominal', { precision: 12, scale: 2 }).notNull().default('0'),
  metode: text('metode').notNull(),
  buktiUrl: text('bukti_url'),
  buktiNama: text('bukti_nama'),
}, (table) => ({
  invoiceIdx: index('idx_payments_invoice').on(table.invoiceId),
}));

export const maintenanceNotes = pgTable('maintenance_notes', {
  id: uuid('id').primaryKey().defaultRandom(),
  propertyId: uuid('property_id').notNull().references(() => properties.id, { onDelete: 'cascade' }),
  roomId: uuid('room_id').references(() => rooms.id, { onDelete: 'set null' }),
  lokasiLabel: text('lokasi_label').notNull(),
  judul: text('judul').notNull(),
  deskripsi: text('deskripsi').notNull(),
  tanggalDilaporkan: date('tanggal_dilaporkan').notNull().defaultNow(),
  status: text('status').notNull().default('dilaporkan'),
  biaya: numeric('biaya', { precision: 12, scale: 2 }),
  fotoUrl: text('foto_url'),
  fotoNama: text('foto_nama'),
}, (table) => ({
  propertyIdx: index('idx_maintenance_property').on(table.propertyId),
}));

export const managedInvoices = pgTable('managed_invoices', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceNumber: text('invoice_number').notNull(),
  tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
  periode: text('periode').notNull(),
  siklusSewa: text('siklus_sewa').notNull().default('bulanan'),
  hargaSewaDasar: numeric('harga_sewa_dasar', { precision: 12, scale: 2 }).notNull().default('0'),
  biayaTambahanLabel: text('biaya_tambahan_label'),
  biayaTambahan: numeric('biaya_tambahan', { precision: 12, scale: 2 }).notNull().default('0'),
  diskon: numeric('diskon', { precision: 12, scale: 2 }).notNull().default('0'),
  totalTagihan: numeric('total_tagihan', { precision: 12, scale: 2 }).notNull().default('0'),
  jatuhTempo: date('jatuh_tempo').notNull(),
  status: text('status').notNull().default('BELUM_LUNAS'),
  receiptNumber: text('receipt_number'),
  receiptTanggalBayar: date('receipt_tanggal_bayar'),
  receiptMetode: text('receipt_metode'),
  receiptNominal: numeric('receipt_nominal', { precision: 12, scale: 2 }),
}, (table) => ({
  tenantIdx: index('idx_managed_invoices_tenant').on(table.tenantId),
}));

export const subscriptionPayments = pgTable('subscription_payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  midtransOrderId: text('midtrans_order_id').notNull().unique(),
  status: text('status').notNull(),
  metode: text('metode').notNull(),
  nominal: numeric('nominal', { precision: 12, scale: 2 }).notNull(),
  snapToken: text('snap_token'),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  dibayarPada: timestamp('dibayar_pada', { withTimezone: true }).notNull().defaultNow(),
  periodeDitambah: text('periode_ditambah').notNull(),
  appliedAt: timestamp('applied_at', { withTimezone: true }),
});

export const manualSubscriptionActivations = pgTable('manual_subscription_activations', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  durationMonths: integer('duration_months').notNull(),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  method: text('method').notNull(),
  transferReference: text('transfer_reference'),
  reason: text('reason').notNull(),
  note: text('note'),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  previousEndsAt: timestamp('previous_ends_at', { withTimezone: true }),
  previousPlanStatus: text('previous_plan_status'),
  previousPlanName: text('previous_plan_name'),
  previousReadOnlySince: timestamp('previous_read_only_since', { withTimezone: true }),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  status: text('status').notNull().default('active'),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  revokedBy: text('revoked_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  accountIdx: index('idx_manual_subscription_activations_account').on(table.accountId),
  statusIdx: index('idx_manual_subscription_activations_status').on(table.status),
}));

export const manualSubscriptionAuditLogs = pgTable('manual_subscription_audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  activationId: uuid('activation_id').references(() => manualSubscriptionActivations.id, { onDelete: 'set null' }),
  accountId: uuid('account_id').notNull(),
  adminUserId: text('admin_user_id'),
  action: text('action').notNull(),
  method: text('method').notNull(),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  transferReference: text('transfer_reference'),
  reason: text('reason').notNull(),
  note: text('note'),
  previousEndsAt: timestamp('previous_ends_at', { withTimezone: true }),
  newEndsAt: timestamp('new_ends_at', { withTimezone: true }),
  metadata: jsonb('metadata').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  accountIdx: index('idx_manual_subscription_audit_account').on(table.accountId),
  activationIdx: index('idx_manual_subscription_audit_activation').on(table.activationId),
  createdAtIdx: index('idx_manual_subscription_audit_created_at').on(table.createdAt),
}));

export const accountSecurityAuditLogs = pgTable('account_security_audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  action: text('action').notNull(),
  oldEmail: text('old_email'),
  newEmail: text('new_email'),
  metadata: jsonb('metadata').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userIdx: index('idx_account_security_audit_user').on(table.userId),
  actionIdx: index('idx_account_security_audit_action').on(table.action),
  createdAtIdx: index('idx_account_security_audit_created_at').on(table.createdAt),
}));

export const adminSettings = pgTable('admin_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  platformName: text('platform_name').notNull().default('Kosly SaaS'),
  monthlyPrice: numeric('monthly_price', { precision: 12, scale: 2 }).notNull().default('79000'),
  quarterlyPrice: numeric('quarterly_price', { precision: 12, scale: 2 }).notNull().default('210000'),
  yearlyPrice: numeric('yearly_price', { precision: 12, scale: 2 }).notNull().default('750000'),
  trialDays: integer('trial_days').notNull().default(7),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const feedbackTickets = pgTable('feedback_tickets', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerUserId: text('owner_user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  kosName: text('kos_name').notNull(),
  userEmail: text('user_email').notNull(),
  category: text('category').notNull(), // 'saran' | 'masukan' | 'komplain' | 'bug'
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  status: text('status').notNull().default('baru'), // 'baru' | 'diproses' | 'selesai'
  adminReply: text('admin_reply'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  ownerIdx: index('idx_feedback_owner').on(table.ownerUserId),
  statusIdx: index('idx_feedback_status').on(table.status),
}));
