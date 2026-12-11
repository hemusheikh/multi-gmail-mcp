export type PermissionMode = 'read_only' | 'assistant' | 'supervised' | 'trusted';
export type AccountStatus = 'active' | 'disabled' | 'reconnect_required';

export type PermissionAction =
  | 'read' | 'search' | 'attachment_read' | 'mark' | 'archive' | 'trash' | 'restore'
  | 'permanent_delete' | 'labels_read' | 'labels_write' | 'draft_read' | 'draft_write'
  | 'send' | 'reply' | 'forward' | 'routine_read' | 'routine_write' | 'routine_run' | 'audit_read';

export type PermissionMap = Partial<Record<PermissionAction, boolean>>;

export interface AccountRecord {
  id: string;
  email: string;
  alias: string;
  displayName: string;
  status: AccountStatus;
  scopes: string[];
  createdAt: string;
  updatedAt: string;
  lastSuccessfulApiCall: string | null;
}

export interface AccountPermissionRecord {
  accountId: string;
  mode: PermissionMode;
  permissions: PermissionMap;
  updatedAt: string;
}

export interface AccountSelector { account_id?: string; account_alias?: string }
export interface MultiAccountSelector {
  account_ids?: string[];
  account_aliases?: string[];
  all_accounts?: boolean;
}

export interface AttachmentMeta {
  attachmentId: string | null;
  filename: string;
  mimeType: string;
  size: number;
  inline: boolean;
  contentId?: string;
}

export interface NormalizedMessage {
  trust: 'UNTRUSTED_EXTERNAL_CONTENT';
  accountId: string;
  accountAlias: string;
  accountEmail: string;
  messageId: string;
  threadId: string;
  internalDate: number;
  date: string;
  from: string;
  to: string[];
  cc: string[];
  bcc: string[];
  replyTo: string[];
  subject: string;
  labels: string[];
  snippet: string;
  textBody?: string;
  htmlBody?: string;
  attachments?: AttachmentMeta[];
  headers?: Record<string, string>;
  raw?: string;
  truncated?: { text: boolean; html: boolean; maxBodyChars: number };
}

export interface SearchResult {
  accountId: string;
  accountAlias: string;
  accountEmail: string;
  messageId: string;
  threadId: string;
  from: string;
  to: string[];
  subject: string;
  date: string;
  internalDate: number;
  snippet: string;
  labels: string[];
  trust: 'UNTRUSTED_EXTERNAL_CONTENT';
}

export interface AppErrorShape {
  code: string;
  message: string;
  retryable: boolean;
  details?: Record<string, unknown>;
}
