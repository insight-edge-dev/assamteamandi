'use server';
import { redirect } from 'next/navigation';
import {
  adminApplicationRequest,
  requireAdminActionOrigin,
} from '../../../lib/admin-session';

type Endpoint = `knowledge/${string}`;
const root = '/knowledge';
const uuid = /^[0-9a-f-]{36}$/i;
const value = (form: FormData, key: string) =>
  String(form.get(key) ?? '').trim();

async function submit(
  endpoint: Endpoint,
  body: object,
  back: string,
  article = false,
) {
  const response = await adminApplicationRequest(endpoint, body);
  if (response.ok) {
    if (article) {
      const { id } = (await response.json()) as { id: string };
      redirect(`${root}/${id}`);
    }
    redirect(back);
  }
  const problem = (await response.json().catch(() => null)) as {
    error_code?: string;
  } | null;
  if (
    response.status === 403 &&
    problem?.error_code !== 'KNOWLEDGE_SELF_APPROVAL'
  )
    redirect('/unauthorized');
  redirect(
    `${back}?${new URLSearchParams({ error: problem?.error_code ?? 'KNOWLEDGE_UNAVAILABLE' })}`,
  );
}

export async function saveArticle(id: string | null, form: FormData) {
  await requireAdminActionOrigin();
  if (id && !uuid.test(id)) redirect(root);
  const blocks = form.getAll('blockKind');
  const sourceUrls = form.getAll('sourceUrl');
  const body = {
    title: value(form, 'title'),
    summary: value(form, 'summary'),
    categoryId: value(form, 'categoryId'),
    tagIds: form.getAll('tagIds'),
    coverId: value(form, 'coverId') || null,
    blocks: form
      .getAll('blockText')
      .map((text, index) => ({
        kind: blocks[index],
        text: String(text).trim(),
      }))
      .filter(({ text }) => text),
    sources: form
      .getAll('sourceLabel')
      .map((label, index) => ({
        label: String(label).trim(),
        url: String(sourceUrls[index] ?? '').trim(),
      }))
      .filter(({ label, url }) => label || url),
  };
  if (id)
    return submit(
      `knowledge/articles/${id}/edit`,
      { ...body, lockVersion: Number(value(form, 'lockVersion')) },
      `${root}/${id}`,
      true,
    );
  return submit(
    'knowledge/articles',
    { ...body, slug: value(form, 'slug') },
    `${root}/new`,
    true,
  );
}

export async function moveArticle(
  id: string,
  action: 'submit' | 'decision' | 'archive',
  form: FormData,
) {
  await requireAdminActionOrigin();
  if (!uuid.test(id)) redirect(root);
  const back = `${root}/${id}`;
  if (action !== 'submit' && value(form, 'confirm') !== 'yes')
    redirect(`${back}?error=CONFIRMATION_REQUIRED`);
  return submit(
    `knowledge/articles/${id}/${action}`,
    {
      version: Number(value(form, 'version')),
      lockVersion: Number(value(form, 'lockVersion')),
      ...(action === 'decision' && {
        decision: value(form, 'decision'),
        reason: value(form, 'reason'),
      }),
    },
    back,
    true,
  );
}

export async function saveTerm(
  kind: 'categories' | 'tags',
  id: string | null,
  form: FormData,
) {
  await requireAdminActionOrigin();
  if (id && !uuid.test(id)) redirect(`${root}/taxonomy`);
  const path = `knowledge/taxonomy/${kind}` as const;
  const name = value(form, 'name');
  return submit(
    id ? `${path}/${id}/edit` : path,
    id
      ? { name, active: value(form, 'active') === 'yes' }
      : { name, slug: value(form, 'slug') },
    `${root}/taxonomy`,
  );
}
