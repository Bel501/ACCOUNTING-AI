import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { createDemoSeedState } from './demoSeed';
import type {
  AccountingDocument,
  AgentTask,
  Anomaly,
  AuditLog,
  FinancialReport,
  Invoice,
  Organization,
  OrgMember,
  Party,
  PaymentMethod,
  PlanId,
  ReconciliationResult,
  SubscriptionPayment,
  SubscriptionPaymentMethod,
  SubscriptionStatus,
  Transaction,
} from '../types/accounting';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function safeText(value: unknown, fallback: string, maxLen: number): string {
  const raw = typeof value === 'string' ? value.trim() : String(value ?? '').trim();
  return (raw || fallback).slice(0, maxLen);
}

function safeOptionalId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return /^[a-zA-Z0-9_-]{1,128}$/.test(trimmed) ? trimmed : null;
}

export async function ensureUserProfile(uid: string, email: string, displayName: string) {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        email,
        displayName: displayName || email.split('@')[0],
        preferredLanguage: 'fr',
        activeOrgId: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { activeOrgId: null as string | null };
    }
    return snap.data() as { activeOrgId: string | null };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function normalizeFirestoreData(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === 'object' && typeof (v as { toDate?: unknown }).toDate === 'function') {
      try {
        const d = (v as { toDate: () => Date }).toDate();
        out[k] = d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
      } catch {
        out[k] = null;
      }
    } else {
      out[k] = v;
    }
  }
  return out;
}

export async function listUserOrganizations(uid: string): Promise<Organization[]> {
  const path = 'organizations';
  try {
    const q = query(
      collection(db, 'organizations'),
      where('ownerUid', '==', uid),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) =>
        ({
          id: d.id,
          ...normalizeFirestoreData(d.data() as Record<string, unknown>),
        }) as Organization
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createOrganizationWithDemoSeed(params: {
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  orgName: string;
  taxId?: string;
  city?: string;
  seedDemo?: boolean;
}): Promise<Organization> {
  await ensureUserProfile(params.ownerUid, params.ownerEmail, params.ownerName);

  const orgId = makeId('org');
  let slug = params.orgName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  if (slug.length < 2) {
    slug = `cabinet-${orgId.slice(-6).toLowerCase()}`;
  }

  const cleanOrgName = params.orgName.trim().slice(0, 200);
  const cleanCity = (params.city || 'Tunis').trim().slice(0, 100) || 'Tunis';
  const cleanOwnerName =
    (params.ownerName || params.ownerEmail.split('@')[0] || 'Expert-Comptable').trim().slice(0, 150) ||
    'Expert-Comptable';

  const orgBatch = writeBatch(db);
  const orgRef = doc(db, 'organizations', orgId);
  const memberRef = doc(db, 'organizations', orgId, 'members', params.ownerUid);
  const userRef = doc(db, 'users', params.ownerUid);

  const orgPayload = {
    ownerUid: params.ownerUid,
    name: cleanOrgName,
    slug,
    taxId: params.taxId?.trim() ? params.taxId.trim().slice(0, 50) : null,
    city: cleanCity,
    defaultCurrency: 'TND' as const,
    plan: 'professional' as PlanId,
    billingCycle: 'monthly' as const,
    monthlyDocLimit: 500,
    docsUsed: params.seedDemo ? 4 : 0,
    maxUsers: 5,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  orgBatch.set(orgRef, orgPayload);
  orgBatch.set(memberRef, {
    uid: params.ownerUid,
    email: params.ownerEmail,
    fullName: cleanOwnerName,
    role: 'cabinet_admin',
    isActive: true,
    createdAt: serverTimestamp(),
  });
  orgBatch.update(userRef, {
    activeOrgId: orgId,
    updatedAt: serverTimestamp(),
  });

  try {
    await orgBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organizations/${orgId}`);
  }

  if (params.seedDemo) {
    const seedBatch = writeBatch(db);
    const demo = createDemoSeedState(orgId, params.ownerUid, params.ownerEmail, params.orgName);

    for (const sup of demo.suppliers) {
      const { id, createdAt: _c, ...rest } = sup;
      seedBatch.set(doc(db, 'organizations', orgId, 'suppliers', id), {
        ...rest,
        organizationId: orgId,
        createdAt: serverTimestamp(),
      });
    }
    for (const cli of demo.customers) {
      const { id, createdAt: _c, ...rest } = cli;
      seedBatch.set(doc(db, 'organizations', orgId, 'clients', id), {
        ...rest,
        organizationId: orgId,
        createdAt: serverTimestamp(),
      });
    }
    for (const d of demo.documents) {
      const { id, previewDataUrl: _ignored, createdAt: _c, ...rest } = d;
      seedBatch.set(doc(db, 'organizations', orgId, 'documents', id), {
        ...rest,
        organizationId: orgId,
        uploadedBy: params.ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const inv of demo.invoices) {
      const { id, createdAt: _c, ...rest } = inv;
      seedBatch.set(doc(db, 'organizations', orgId, 'invoices', id), {
        ...rest,
        organizationId: orgId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const tx of demo.transactions) {
      const { id, createdAt: _c, ...rest } = tx;
      seedBatch.set(doc(db, 'organizations', orgId, 'transactions', id), {
        ...rest,
        organizationId: orgId,
        createdAt: serverTimestamp(),
      });
    }
    for (const rec of demo.reconciliations) {
      const { id, createdAt: _c, ...rest } = rec;
      seedBatch.set(doc(db, 'organizations', orgId, 'reconciliations', id), {
        ...rest,
        organizationId: orgId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const an of demo.anomalies) {
      const { id, createdAt: _c, ...rest } = an;
      seedBatch.set(doc(db, 'organizations', orgId, 'anomalies', id), {
        ...rest,
        organizationId: orgId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const t of demo.agentTasks) {
      const { id, createdAt: _c, executionMs, ...rest } = t;
      seedBatch.set(doc(db, 'organizations', orgId, 'agentTasks', id), {
        ...rest,
        ...(typeof executionMs === 'number' ? { executionMs: Math.round(executionMs) } : {}),
        organizationId: orgId,
        createdAt: serverTimestamp(),
      });
    }
    for (const r of demo.reports) {
      const { id, createdAt: _c, ...rest } = r;
      seedBatch.set(doc(db, 'organizations', orgId, 'reports', id), {
        ...rest,
        organizationId: orgId,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await seedBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `organizations/${orgId}/seed`);
    }
  }

  return {
    id: orgId,
    ownerUid: params.ownerUid,
    name: params.orgName,
    slug,
    taxId: params.taxId || null,
    city: params.city || 'Tunis',
    defaultCurrency: 'TND',
    plan: 'professional',
    billingCycle: 'monthly',
    monthlyDocLimit: 500,
    docsUsed: params.seedDemo ? 4 : 0,
    maxUsers: 5,
  };
}

async function fetchScopedCollection<T>(
  orgId: string,
  subcollection: string,
  maxDocs = 50
): Promise<T[]> {
  const path = `organizations/${orgId}/${subcollection}`;
  try {
    const q = query(
      collection(db, 'organizations', orgId, subcollection),
      where('organizationId', '==', orgId),
      limit(maxDocs)
    );
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...normalizeFirestoreData(d.data() as Record<string, unknown>) }) as T
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadOrganizationWorkspace(orgId: string) {
  try {
    const membersSnap = await getDocs(
      query(collection(db, 'organizations', orgId, 'members'), limit(30))
    );
    const members = membersSnap.docs.map(
      (d) => ({
        id: d.id,
        ...normalizeFirestoreData(d.data() as Record<string, unknown>),
      }) as OrgMember
    );

    const [
      suppliers,
      customers,
      documents,
      invoices,
      transactions,
      reconciliations,
      anomalies,
      agentTasks,
      reports,
      auditLogs,
      subscriptionPayments,
    ] = await Promise.all([
      fetchScopedCollection<Party>(orgId, 'suppliers'),
      fetchScopedCollection<Party>(orgId, 'clients'),
      fetchScopedCollection<AccountingDocument>(orgId, 'documents'),
      fetchScopedCollection<Invoice>(orgId, 'invoices'),
      fetchScopedCollection<Transaction>(orgId, 'transactions', 200),
      fetchScopedCollection<ReconciliationResult>(orgId, 'reconciliations'),
      fetchScopedCollection<Anomaly>(orgId, 'anomalies'),
      fetchScopedCollection<AgentTask>(orgId, 'agentTasks'),
      fetchScopedCollection<FinancialReport>(orgId, 'reports'),
      fetchScopedCollection<AuditLog>(orgId, 'auditLogs'),
      fetchScopedCollection<SubscriptionPayment>(orgId, 'subscriptionPayments'),
    ]);

    return {
      members,
      suppliers,
      customers,
      documents,
      invoices,
      transactions,
      reconciliations,
      anomalies,
      agentTasks,
      reports,
      auditLogs,
      subscriptionPayments,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `organizations/${orgId}`);
  }
}

export async function saveExtractedDocumentAndInvoice(
  orgId: string,
  docRecord: AccountingDocument,
  invoiceRecord: Invoice,
  taskRecord: AgentTask,
  auditRecord: AuditLog
) {
  const path = `organizations/${orgId}`;
  try {
    const batch = writeBatch(db);
    const { id: docId, previewDataUrl: _p, createdAt: _dc, ...docClean } = docRecord;
    batch.set(doc(db, 'organizations', orgId, 'documents', docId), {
      ...docClean,
      ocrText: docClean.ocrText ? safeText(docClean.ocrText, '', 35000) || null : null,
      retentionUntil: docClean.retentionUntil
        ? safeText(docClean.retentionUntil, '', 32) || null
        : null,
      archiveStoragePath: docClean.archiveStoragePath
        ? safeText(docClean.archiveStoragePath, '', 500) || null
        : null,
      archiveDownloadUrl: docClean.archiveDownloadUrl
        ? safeText(docClean.archiveDownloadUrl, '', 1000) || null
        : null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const { id: invId, createdAt: _ic, ...invClean } = invoiceRecord;
    batch.set(doc(db, 'organizations', orgId, 'invoices', invId), {
      ...invClean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const { id: taskId, createdAt: _tc, executionMs, ...taskClean } = taskRecord;
    batch.set(doc(db, 'organizations', orgId, 'agentTasks', taskId), {
      ...taskClean,
      ...(typeof executionMs === 'number' ? { executionMs: Math.round(executionMs) } : {}),
      createdAt: serverTimestamp(),
    });
    const { id: auditId, createdAt: _ac, ...auditClean } = auditRecord;
    batch.set(doc(db, 'organizations', orgId, 'auditLogs', auditId), {
      ...auditClean,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistInvoiceValidation(
  orgId: string,
  invoiceId: string,
  documentId: string | null | undefined,
  updates: Partial<Invoice>,
  auditRecord: AuditLog
) {
  const path = `organizations/${orgId}/invoices/${invoiceId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'organizations', orgId, 'invoices', invoiceId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    if (documentId) {
      batch.update(doc(db, 'organizations', orgId, 'documents', documentId), {
        status: updates.validationStatus === 'validated' ? 'validated' : 'rejected',
        updatedAt: serverTimestamp(),
      });
    }
    const { id: auditId, createdAt: _ac, ...auditClean } = auditRecord;
    batch.set(doc(db, 'organizations', orgId, 'auditLogs', auditId), {
      ...auditClean,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistReconciliationUpdate(
  orgId: string,
  reconId: string,
  updates: Partial<ReconciliationResult>,
  auditRecord: AuditLog
) {
  const path = `organizations/${orgId}/reconciliations/${reconId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'organizations', orgId, 'reconciliations', reconId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    const { id: auditId, createdAt: _ac, ...auditClean } = auditRecord;
    batch.set(doc(db, 'organizations', orgId, 'auditLogs', auditId), {
      ...auditClean,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistAnomalyResolution(
  orgId: string,
  anomalyId: string,
  resolvedBy: string,
  auditRecord: AuditLog
) {
  const path = `organizations/${orgId}/anomalies/${anomalyId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'organizations', orgId, 'anomalies', anomalyId), {
      isResolved: true,
      resolvedBy,
      updatedAt: serverTimestamp(),
    });
    const { id: auditId, createdAt: _ac, ...auditClean } = auditRecord;
    batch.set(doc(db, 'organizations', orgId, 'auditLogs', auditId), {
      ...auditClean,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistParty(orgId: string, type: 'suppliers' | 'clients', party: Party) {
  const path = `organizations/${orgId}/${type}/${party.id}`;
  try {
    const { id, createdAt: _c, ...rest } = party;
    await setDoc(doc(db, 'organizations', orgId, type, id), {
      ...rest,
      organizationId: orgId,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistReport(orgId: string, report: FinancialReport) {
  const path = `organizations/${orgId}/reports/${report.id}`;
  try {
    const { id, createdAt: _c, ...rest } = report;
    await setDoc(doc(db, 'organizations', orgId, 'reports', id), {
      ...rest,
      organizationId: orgId,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOrganizationPlan(
  orgId: string,
  plan: PlanId,
  billingCycle: 'monthly' | 'yearly'
) {
  const limits: Record<PlanId, { monthlyDocLimit: number; maxUsers: number }> = {
    starter: { monthlyDocLimit: 100, maxUsers: 1 },
    professional: { monthlyDocLimit: 500, maxUsers: 5 },
    business: { monthlyDocLimit: 2500, maxUsers: 25 },
  };
  const path = `organizations/${orgId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId), {
      plan,
      billingCycle,
      monthlyDocLimit: limits[plan].monthlyDocLimit,
      maxUsers: limits[plan].maxUsers,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrganizationPaymentMethod(
  orgId: string,
  subscriptionPaymentMethod: SubscriptionPaymentMethod
) {
  const path = `organizations/${orgId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId), {
      subscriptionPaymentMethod,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistSubscriptionPayment(
  orgId: string,
  payment: SubscriptionPayment,
  orgUpdates: {
    plan: PlanId;
    billingCycle: 'monthly' | 'yearly';
    subscriptionStatus: SubscriptionStatus;
    subscriptionPaymentMethod: SubscriptionPaymentMethod;
    monthlyDocLimit: number;
    maxUsers: number;
  },
  auditRecord: AuditLog
) {
  const path = `organizations/${orgId}/subscriptionPayments/${payment.id}`;
  try {
    const batch = writeBatch(db);
    const { id, createdAt: _c, ...paymentRest } = payment;
    batch.set(doc(db, 'organizations', orgId, 'subscriptionPayments', id), {
      ...paymentRest,
      organizationId: orgId,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'organizations', orgId), {
      ...orgUpdates,
      updatedAt: serverTimestamp(),
    });
    const { id: auditId, createdAt: _ac, ...auditClean } = auditRecord;
    batch.set(doc(db, 'organizations', orgId, 'auditLogs', auditId), {
      ...auditClean,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitDemoRequest(payload: {
  fullName: string;
  email: string;
  organizationName: string;
  notes?: string;
}) {
  const id = makeId('demo');
  const path = `demoRequests/${id}`;
  try {
    await setDoc(doc(db, 'demoRequests', id), {
      fullName: payload.fullName.trim(),
      email: payload.email.trim(),
      organizationName: payload.organizationName.trim(),
      notes: payload.notes?.trim() || null,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistTransaction(
  orgId: string,
  tx: Transaction,
  auditRecord: AuditLog
) {
  const path = `organizations/${orgId}/transactions/${tx.id}`;
  try {
    const batch = writeBatch(db);
    const { id, createdAt: _c, ...rest } = tx;
    batch.set(doc(db, 'organizations', orgId, 'transactions', id), {
      ...rest,
      organizationId: orgId,
      createdAt: serverTimestamp(),
    });
    const { id: auditId, createdAt: _ac, ...auditClean } = auditRecord;
    batch.set(doc(db, 'organizations', orgId, 'auditLogs', auditId), {
      ...auditClean,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistTransactionsBatch(
  orgId: string,
  items: Transaction[],
  auditRecord: AuditLog
) {
  const path = `organizations/${orgId}/transactions`;
  try {
    const chunkSize = 250;
    for (let start = 0; start < items.length; start += chunkSize) {
      const chunk = items.slice(start, start + chunkSize);
      const batch = writeBatch(db);
      for (const tx of chunk) {
        const { id, createdAt: _c, ...rest } = tx;
        batch.set(doc(db, 'organizations', orgId, 'transactions', id), {
          ...rest,
          invoiceId: safeOptionalId(rest.invoiceId),
          reference: safeText(rest.reference, `TX-${id.slice(-6)}`, 120),
          description: safeText(rest.description, 'Transaction bancaire TND', 300),
          bankAccount: rest.bankAccount ? safeText(rest.bankAccount, '', 100) || null : null,
          transactionDate: safeText(rest.transactionDate, new Date().toISOString().slice(0, 10), 20),
          amount: Math.max(0, Number(rest.amount) || 0),
          organizationId: orgId,
          createdAt: serverTimestamp(),
        });
      }
      if (start === 0) {
        const { id: auditId, createdAt: _ac, ...auditClean } = auditRecord;
        batch.set(doc(db, 'organizations', orgId, 'auditLogs', auditId), {
          ...auditClean,
          details: auditClean.details ? safeText(auditClean.details, '', 480) || null : null,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistAgentTask(orgId: string, taskRecord: AgentTask) {
  const path = `organizations/${orgId}/agentTasks/${taskRecord.id}`;
  try {
    const { id: taskId, createdAt: _tc, executionMs, summary, agentName, ...taskClean } = taskRecord;
    await setDoc(doc(db, 'organizations', orgId, 'agentTasks', taskId), {
      ...taskClean,
      documentId: safeOptionalId(taskClean.documentId),
      agentName: safeText(agentName, 'Accounting AI Agent', 95),
      ...(summary ? { summary: safeText(summary, '', 560) } : {}),
      ...(typeof executionMs === 'number' ? { executionMs: Math.max(0, Math.round(executionMs)) } : {}),
      organizationId: orgId,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistReconciliationsBatch(
  orgId: string,
  items: ReconciliationResult[],
  taskRecord: AgentTask
) {
  const path = `organizations/${orgId}/reconciliations`;
  try {
    const batch = writeBatch(db);
    for (const rec of items) {
      const { id, createdAt: _c, ...rest } = rec;
      const expectedAmount = Math.max(0, Number(rest.expectedAmount) || 0);
      const actualAmount = Math.max(0, Number(rest.actualAmount) || 0);
      const differenceAmount = Number.isFinite(Number(rest.differenceAmount))
        ? Number(rest.differenceAmount)
        : Math.round((expectedAmount - actualAmount) * 1000) / 1000;
      const confidenceScore = Math.min(100, Math.max(0, Number(rest.confidenceScore) || 50));

      batch.set(doc(db, 'organizations', orgId, 'reconciliations', id), {
        ...rest,
        invoiceId: safeOptionalId(rest.invoiceId),
        transactionId: safeOptionalId(rest.transactionId),
        reviewedBy: safeOptionalId(rest.reviewedBy),
        sourceDocLabel: safeText(rest.sourceDocLabel, 'Facture', 190),
        matchingDocLabel: safeText(rest.matchingDocLabel, 'Transaction bancaire', 190),
        expectedAmount,
        actualAmount,
        differenceAmount,
        confidenceScore,
        explanation: safeText(rest.explanation, 'Rapprochement IA', 950),
        organizationId: orgId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const { id: taskId, createdAt: _tc, executionMs, summary, agentName, ...taskClean } = taskRecord;
    batch.set(doc(db, 'organizations', orgId, 'agentTasks', taskId), {
      ...taskClean,
      documentId: safeOptionalId(taskClean.documentId),
      agentName: safeText(agentName, 'Document Matching Agent', 95),
      ...(summary ? { summary: safeText(summary, '', 560) } : {}),
      ...(typeof executionMs === 'number' ? { executionMs: Math.max(0, Math.round(executionMs)) } : {}),
      organizationId: orgId,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistAnomaliesBatch(
  orgId: string,
  items: Anomaly[],
  taskRecord: AgentTask
) {
  const path = `organizations/${orgId}/anomalies`;
  try {
    const batch = writeBatch(db);
    for (const an of items) {
      const { id, createdAt: _c, ...rest } = an;
      batch.set(doc(db, 'organizations', orgId, 'anomalies', id), {
        ...rest,
        invoiceId: safeOptionalId(rest.invoiceId),
        resolvedBy: safeOptionalId(rest.resolvedBy),
        anomalyType: safeText(rest.anomalyType, 'data_inconsistency', 95),
        explanation: safeText(rest.explanation, 'Point de vigilance comptable', 950),
        referenceLabel: rest.referenceLabel ? safeText(rest.referenceLabel, '', 190) || null : null,
        organizationId: orgId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const { id: taskId, createdAt: _tc, executionMs, summary, agentName, ...taskClean } = taskRecord;
    batch.set(doc(db, 'organizations', orgId, 'agentTasks', taskId), {
      ...taskClean,
      documentId: safeOptionalId(taskClean.documentId),
      agentName: safeText(agentName, 'Financial Anomaly Detection Agent', 95),
      ...(summary ? { summary: safeText(summary, '', 560) } : {}),
      ...(typeof executionMs === 'number' ? { executionMs: Math.max(0, Math.round(executionMs)) } : {}),
      organizationId: orgId,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistInvoicePaymentStatus(
  orgId: string,
  invoiceId: string,
  updates: {
    paymentStatus?: Invoice['paymentStatus'];
    paymentMethod?: PaymentMethod;
  },
  auditRecord: AuditLog
) {
  const path = `organizations/${orgId}/invoices/${invoiceId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'organizations', orgId, 'invoices', invoiceId), {
      ...(updates.paymentStatus !== undefined
        ? { paymentStatus: updates.paymentStatus }
        : {}),
      ...(updates.paymentMethod !== undefined
        ? { paymentMethod: updates.paymentMethod }
        : {}),
      updatedAt: serverTimestamp(),
    });
    const { id: auditId, createdAt: _ac, ...auditClean } = auditRecord;
    batch.set(doc(db, 'organizations', orgId, 'auditLogs', auditId), {
      ...auditClean,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistInvoicePaymentAndTransaction(
  orgId: string,
  invoiceId: string,
  updates: {
    paymentStatus: Invoice['paymentStatus'];
    paymentMethod: PaymentMethod;
  },
  tx: Transaction,
  auditRecord: AuditLog
) {
  const path = `organizations/${orgId}/invoices/${invoiceId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'organizations', orgId, 'invoices', invoiceId), {
      paymentStatus: updates.paymentStatus,
      paymentMethod: updates.paymentMethod,
      updatedAt: serverTimestamp(),
    });
    const { id: txId, createdAt: _tc, ...txRest } = tx;
    batch.set(doc(db, 'organizations', orgId, 'transactions', txId), {
      ...txRest,
      organizationId: orgId,
      createdAt: serverTimestamp(),
    });
    const { id: auditId, createdAt: _ac, ...auditClean } = auditRecord;
    batch.set(doc(db, 'organizations', orgId, 'auditLogs', auditId), {
      ...auditClean,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistMemberUpdate(
  orgId: string,
  memberUid: string,
  updates: Pick<OrgMember, 'role' | 'isActive' | 'fullName'>,
  auditRecord: AuditLog
) {
  const path = `organizations/${orgId}/members/${memberUid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'organizations', orgId, 'members', memberUid), updates);
    const { id: auditId, createdAt: _ac, ...auditClean } = auditRecord;
    batch.set(doc(db, 'organizations', orgId, 'auditLogs', auditId), {
      ...auditClean,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

