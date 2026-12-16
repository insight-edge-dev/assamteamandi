'use server';
import { redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import {
  adminApplicationRequest,
  requireAdminActionOrigin,
} from '../../../lib/admin-session';

type ImportResult = components['schemas']['ReferenceImportResultDto'];
export type ImportState = {
  csv: string;
  result: ImportResult | null;
  error: string | null;
};

const root = '/reference-rates';
const uuid = /^[0-9a-f-]{36}$/i;
// Same limit as the API (characters). A file is read only if its byte size
// could fit: UTF-8 uses at most 4 bytes per character.
const MAX_CSV = 300_000;
const MAX_CSV_BYTES = MAX_CSV * 4;
const value = (form: FormData, key: string) =>
  String(form.get(key) ?? '').trim();
const optional = (form: FormData, key: string) => value(form, key) || null;

async function problem(response: Response) {
  const body = (await response.json().catch(() => null)) as {
    error_code?: string;
    message?: string;
  } | null;
  if (response.status === 403) redirect('/unauthorized');
  return body?.error_code ?? 'REFERENCE_RATE_UNAVAILABLE';
}

function fields(form: FormData) {
  return {
    sourceName: value(form, 'sourceName'),
    sourceUrl: value(form, 'sourceUrl'),
    lotCode: optional(form, 'lotCode'),
    teaType: optional(form, 'teaType'),
    gradeCode: value(form, 'gradeCode'),
    gradeName: optional(form, 'gradeName'),
    priceInrPerKg: value(form, 'priceInrPerKg'),
    quantityKg: optional(form, 'quantityKg'),
    qualityNote: optional(form, 'qualityNote'),
    observedOn: value(form, 'observedOn'),
    validFrom: value(form, 'validFrom'),
    validUntil: value(form, 'validUntil'),
    editorialNote: optional(form, 'editorialNote'),
  };
}

export async function saveRate(id: string | null, form: FormData) {
  await requireAdminActionOrigin();
  if (id && !uuid.test(id)) redirect(root);
  const back = id ? `${root}/${id}` : `${root}/new`;
  const response = await adminApplicationRequest(
    id ? `reference-rates/${id}/edit` : 'reference-rates',
    id
      ? { ...fields(form), lockVersion: Number(value(form, 'lockVersion')) }
      : fields(form),
  );
  if (!response.ok)
    redirect(
      `${back}?${new URLSearchParams({ error: await problem(response) })}`,
    );
  const { id: saved } = (await response.json()) as { id: string };
  redirect(`${root}/${saved}?saved=1`);
}

export async function moveRate(
  id: string,
  action: 'publish' | 'unpublish' | 'archive' | 'restore',
  form: FormData,
) {
  await requireAdminActionOrigin();
  if (!uuid.test(id)) redirect(root);
  const back = `${root}/${id}`;
  if (action !== 'restore' && value(form, 'confirm') !== 'yes')
    redirect(`${back}?error=CONFIRMATION_REQUIRED`);
  const response = await adminApplicationRequest(
    `reference-rates/${id}/${action}`,
    { lockVersion: Number(value(form, 'lockVersion')) },
  );
  if (!response.ok)
    redirect(
      `${back}?${new URLSearchParams({ error: await problem(response) })}`,
    );
  redirect(`${back}?done=${action}`);
}

/** Validate (dry run) or commit a CSV import; used with useActionState. */
export async function runImport(
  _previous: ImportState,
  form: FormData,
): Promise<ImportState> {
  await requireAdminActionOrigin();
  let csv = String(form.get('csv') ?? '');
  const file = form.get('file');
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_CSV_BYTES)
      return { csv: '', result: null, error: 'REFERENCE_IMPORT_TOO_LARGE' };
    csv = await file.text();
  }
  csv = csv.trim();
  if (!csv) return { csv, result: null, error: 'REFERENCE_IMPORT_EMPTY' };
  if (csv.length > MAX_CSV)
    return { csv: '', result: null, error: 'REFERENCE_IMPORT_TOO_LARGE' };
  const dryRun = value(form, 'mode') !== 'commit';
  const response = await adminApplicationRequest('reference-rates/imports', {
    csv,
    dryRun,
  });
  if (!response.ok)
    return { csv, result: null, error: await problem(response) };
  return { csv, result: (await response.json()) as ImportResult, error: null };
}

export async function publishImport(importId: string, form: FormData) {
  await requireAdminActionOrigin();
  if (!uuid.test(importId)) redirect(root);
  const back = `${root}?importId=${importId}`;
  if (value(form, 'confirm') !== 'yes')
    redirect(`${back}&error=CONFIRMATION_REQUIRED`);
  const response = await adminApplicationRequest(
    `reference-rates/imports/${importId}/publish`,
    { confirm: true },
  );
  if (!response.ok)
    redirect(
      `${back}&${new URLSearchParams({ error: await problem(response) })}`,
    );
  const { published, skippedExpired } = (await response.json()) as {
    published: number;
    skippedExpired: number;
  };
  redirect(
    `${back}&${new URLSearchParams({ published: String(published), skipped: String(skippedExpired) })}`,
  );
}
