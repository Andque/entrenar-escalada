/**
 * Utility to catch and broadcast Firestore quota exceeded errors.
 * Because persistent offset cache is active, the app continues to function
 * perfectly locally when this condition is active.
 */
export function checkFirestoreQuotaError(error: any): boolean {
  if (!error) return false;
  
  const errorCode = error.code || '';
  const errorMsg = String(error.message || error || '').toLowerCase();
  
  if (
    errorCode === 'resource-exhausted' || 
    errorMsg.includes('resource-exhausted') || 
    errorMsg.includes('quota') || 
    errorMsg.includes('quota exceeded') ||
    errorMsg.includes('exceeded quota')
  ) {
    // Notify the app of the quota exceeded condition
    window.dispatchEvent(new CustomEvent('firestore-quota-exceeded'));
    return true;
  }
  return false;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  currentUser?: {
    uid?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerData?: Array<{ providerId?: string | null; email?: string | null }>;
  } | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map(provider => ({
          providerId: provider.providerId ?? null,
          email: provider.email ?? null,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  checkFirestoreQuotaError(error);
  return errInfo;
}
