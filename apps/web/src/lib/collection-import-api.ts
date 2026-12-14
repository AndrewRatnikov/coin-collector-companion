import type {
  ImportColumnMapping,
  ImportConfirmDetails,
  ImportConfirmGrade,
  ImportConfirmRequest,
  ImportConfirmResponse,
  ImportConfirmSubmission,
  ImportPreviewResponse,
} from '@coin-collector/shared';
import { apiFetch } from './api-client';

// Multipart upload: apiFetch leaves Content-Type unset for FormData so the browser adds the boundary.
export async function previewImport(
  file: File,
  mapping?: ImportColumnMapping,
): Promise<ImportPreviewResponse> {
  const formData = new FormData();
  formData.append('file', file);
  if (mapping !== undefined) {
    formData.append('mapping', JSON.stringify(mapping));
  }
  return apiFetch<ImportPreviewResponse>('/collection/import/preview', {
    method: 'POST',
    body: formData,
  });
}

// Without grades, submissions and details the body stays exactly { coinIds }, as before any of
// them existed; empty lists are left out, never sent as [].
export async function confirmImport(
  coinIds: string[],
  grades: ImportConfirmGrade[] = [],
  submissions: ImportConfirmSubmission[] = [],
  details: ImportConfirmDetails[] = [],
): Promise<ImportConfirmResponse> {
  const body: ImportConfirmRequest = { coinIds };
  if (grades.length > 0) body.grades = grades;
  if (submissions.length > 0) body.submissions = submissions;
  if (details.length > 0) body.details = details;
  return apiFetch<ImportConfirmResponse>('/collection/import/confirm', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}
