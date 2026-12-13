export type Language = 'fr' | 'ar' | 'en';

export type OrgRole = 'cabinet_admin' | 'accountant' | 'collaborator' | 'read_only';

export type PlanId = 'starter' | 'professional' | 'business';

export type DocumentCategory =
  | 'invoice'
  | 'purchase_order'
  | 'delivery_note'
  | 'bank_statement'
  | 'tax_record';

export type DocumentStatus =
  | 'uploaded'
  | 'ocr_processing'
  | 'ai_extracted'
  | 'validated'
  | 'rejected'
  | 'failed';

export type InvoiceType = 'purchase' | 'sale';
export type PaymentStatus = 'unpaid' | 'partial' | 'paid';
export type PaymentMethod =
  | 'virement'
  | 'cheque'
  | 'especes'
  | 'traite'
  | 'carte'
  | 'non_specifie';
export type SubscriptionPaymentMethod =
  | 'carte_bancaire'
  | 'virement'
  | 'cheque'
  | 'flouci';
export type ValidationStatus = 'pending_validation' | 'validated' | 'rejected';

export type ReconciliationStatus =
  | 'matched'
  | 'partially_matched'
  | 'unmatched'
  | 'requires_review';

export type AnomalySeverity = 'low' | 'medium' | 'high';

export type SubscriptionStatus = 'trial' | 'active' | 'pending_verification';

export interface Organization {
  id: string;
  ownerUid: string;
  name: string;
  slug: string;
  taxId?: string | null;
  city: string;
  defaultCurrency: 'TND';
  plan: PlanId;
  billingCycle: 'monthly' | 'yearly';
  subscriptionStatus?: SubscriptionStatus;
  subscriptionPaymentMethod?: SubscriptionPaymentMethod | null;
  monthlyDocLimit: number;
  docsUsed: number;
  maxUsers: number;
  createdAt?: string;
}

export interface SubscriptionPayment {
  id: string;
  organizationId: string;
  plan: PlanId;
  billingCycle: 'monthly' | 'yearly';
  paymentMethod: SubscriptionPaymentMethod;
  amountTnd: number;
  currency: 'TND';
  status: 'paid' | 'pending_verification';
  reference: string;
  maskedAccount?: string | null;
  paidBy: string;
  createdAt?: string;
}

export interface OrgMember {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  role: OrgRole;
  isActive: boolean;
  createdAt?: string;
}

export interface Party {
  id: string;
  organizationId: string;
  name: string;
  taxId?: string | null;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  createdAt?: string;
}

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitPriceHt: number;
  vatRate: number;
  totalHt: number;
}

export interface AccountingDocument {
  id: string;
  organizationId: string;
  uploadedBy: string;
  filename: string;
  contentType: string;
  fileSizeBytes: number;
  fileSha256: string;
  documentCategory: DocumentCategory;
  status: DocumentStatus;
  ocrText?: string | null;
  aiConfidenceScore?: number | null;
  retentionUntil?: string | null;
  archiveStoragePath?: string | null;
  archiveDownloadUrl?: string | null;
  previewDataUrl?: string | null;
  createdAt?: string;
}

export interface Invoice {
  id: string;
  organizationId: string;
  documentId?: string | null;
  invoiceType: InvoiceType;
  invoiceNumber?: string | null;
  supplierName?: string | null;
  supplierTaxId?: string | null;
  customerName?: string | null;
  customerTaxId?: string | null;
  invoiceDate?: string | null;
  dueDate?: string | null;
  currency: string;
  subtotalHt: number;
  vatRate: number;
  vatAmount: number;
  timbreFiscal: number;
  totalTtc: number;
  paymentStatus: PaymentStatus;
  paymentMethod?: PaymentMethod | null;
  validationStatus: ValidationStatus;
  aiConfidence?: number | null;
  missingFields: string[];
  isPossibleDuplicate: boolean;
  duplicateReason?: string | null;
  lineItems: InvoiceLineItem[];
  validatedBy?: string | null;
  rejectionReason?: string | null;
  createdAt?: string;
}

export interface Transaction {
  id: string;
  organizationId: string;
  invoiceId?: string | null;
  reference: string;
  description: string;
  amount: number;
  currency: string;
  direction: 'debit' | 'credit';
  transactionDate: string;
  bankAccount?: string | null;
  paymentMethod?: PaymentMethod | null;
  isReconciled: boolean;
  createdAt?: string;
}

export interface ReconciliationResult {
  id: string;
  organizationId: string;
  invoiceId?: string | null;
  transactionId?: string | null;
  sourceDocLabel: string;
  matchingDocLabel: string;
  expectedAmount: number;
  actualAmount: number;
  differenceAmount: number;
  confidenceScore: number;
  explanation: string;
  status: ReconciliationStatus;
  reviewedBy?: string | null;
  createdAt?: string;
}

export interface Anomaly {
  id: string;
  organizationId: string;
  invoiceId?: string | null;
  anomalyType: string;
  severity: AnomalySeverity;
  explanation: string;
  referenceLabel?: string | null;
  isResolved: boolean;
  resolvedBy?: string | null;
  createdAt?: string;
}

export interface AgentTask {
  id: string;
  organizationId: string;
  documentId?: string | null;
  agentName: string;
  status: 'completed' | 'failed' | 'pending';
  summary?: string | null;
  executionMs?: number | null;
  createdAt?: string;
}

export interface FinancialReport {
  id: string;
  organizationId: string;
  title: string;
  reportType: 'monthly_vat' | 'pnl' | 'cashflow';
  periodLabel: string;
  totalRevenueTnd: number;
  totalExpensesTnd: number;
  netVatTnd: number;
  createdAt?: string;
}

export interface AuditLog {
  id: string;
  organizationId: string;
  userId: string;
  userEmail?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  details?: string | null;
  createdAt?: string;
}

export interface DashboardKpis {
  totalInvoicesProcessed: number;
  totalPurchasesTnd: number;
  totalSalesTnd: number;
  unpaidInvoicesCount: number;
  unpaidInvoicesTnd: number;
  pendingValidationsCount: number;
  openAnomaliesCount: number;
  monthlyOverview: Array<{
    month: string;
    purchasesTnd: number;
    salesTnd: number;
  }>;
}

export type WorkspaceModule =
  | 'dashboard'
  | 'agents'
  | 'documents'
  | 'invoices'
  | 'suppliers'
  | 'customers'
  | 'transactions'
  | 'reconciliation'
  | 'anomalies'
  | 'reports'
  | 'assistant'
  | 'settings';
