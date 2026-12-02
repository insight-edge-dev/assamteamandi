'use client';
import { ImageSquare } from '@phosphor-icons/react/ssr';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import { button, focus, input, secondaryButton } from './ui';

type Company = components['schemas']['OrganizationDraftDto'];
type Tea = components['schemas']['StudioTeaDto'];
type Media = components['schemas']['StudioMediaDto'];
type Csrf = components['schemas']['CsrfDto'];
const categories = ['LOGO', 'COVER', 'GALLERY', 'PRODUCT', 'BROCHURE'] as const;
type Category = (typeof categories)[number];
const names: Record<Category, string> = {
  LOGO: 'Company logo',
  COVER: 'Cover image',
  GALLERY: 'Company gallery',
  PRODUCT: 'Tea product photographs',
  BROCHURE: 'Brochures and catalogs',
};

function uploadFile(
  url: string,
  body: FormData,
  csrf: string,
  progress: (value: number) => void,
): Promise<Media> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.withCredentials = true;
    request.setRequestHeader('x-csrf-token', csrf);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable)
        progress(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () =>
      reject(new AccountError('AUTH_PROVIDER_UNAVAILABLE', 503));
    request.onload = () => {
      let data: { error_code?: string } & Partial<Media>;
      try {
        data = JSON.parse(request.responseText);
      } catch {
        reject(new AccountError('AUTH_PROVIDER_UNAVAILABLE', 502));
        return;
      }
      if (request.status < 200 || request.status >= 300)
        reject(new AccountError(data.error_code ?? 'UNKNOWN', request.status));
      else resolve(data as Media);
    };
    request.send(body);
  });
}

export function StudioMedia({ id }: { id: string }) {
  const [company, setCompany] = useState<Company | null>(null);
  const [products, setProducts] = useState<Tea[]>([]);
  const [assets, setAssets] = useState<Media[]>([]);
  const [category, setCategory] = useState<Category>('LOGO');
  const [replacement, setReplacement] = useState<Media | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    Promise.all([
      accountRequest<Company>(`/studio/organizations/${id}`),
      accountRequest<Tea[]>(`/studio/organizations/${id}/products`),
      accountRequest<Media[]>(`/studio/organizations/${id}/media`),
    ])
      .then(([profile, teas, media]) => {
        if (active) {
          setCompany(profile);
          setProducts(teas);
          setAssets(media);
        }
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof AccountError
              ? reason.message
              : 'Media could not be loaded.',
          );
      });
    return () => {
      active = false;
    };
  }, [id]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    const file = body.get('file');
    if (
      !(file instanceof File) ||
      file.size < 1 ||
      file.size > (category === 'BROCHURE' ? 10 : 8) * 1048576
    ) {
      setError('Choose a supported file within the stated size limit.');
      return;
    }
    body.set('category', category);
    if (replacement) {
      const previous =
        replacement.status === 'APPROVED'
          ? replacement.id
          : replacement.replacesAssetId;
      if (previous) body.set('replaceAssetId', previous);
      if (replacement.productId) body.set('productId', replacement.productId);
    }
    setBusy(true);
    setProgress(0);
    setError('');
    setNotice('');
    try {
      const csrf = await accountRequest<Csrf>('/auth/csrf');
      const saved = await uploadFile(
        `/api/account/studio/organizations/${id}/media`,
        body,
        csrf.csrfToken,
        setProgress,
      );
      setAssets((current) => [saved, ...current]);
      setNotice(
        'File stored privately. Submit it for review when your changes are ready.',
      );
      setReplacement(null);
      form.reset();
    } catch (reason) {
      setError(
        reason instanceof AccountError
          ? reason.message
          : 'The upload could not be completed.',
      );
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function change(
    asset: Media,
    method: 'DELETE' | 'PATCH' | 'POST',
    body?: unknown,
  ) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await accountRequest<Media>(
        `/studio/organizations/${id}/media/${asset.id}${method === 'PATCH' ? '/order' : method === 'POST' ? '/submit' : ''}`,
        method,
        body ?? {},
      );
      setAssets(
        await accountRequest<Media[]>(`/studio/organizations/${id}/media`),
      );
      setNotice(
        method === 'DELETE' && asset.status === 'APPROVED'
          ? 'Removal requested. The approved file remains live until review.'
          : method === 'POST'
            ? 'Media submitted for review.'
            : 'Media updated.',
      );
    } catch (reason) {
      setError(
        reason instanceof AccountError
          ? reason.message
          : 'Media could not be updated.',
      );
    } finally {
      setBusy(false);
    }
  }

  const editable =
    company && ['DRAFT', 'REJECTED', 'APPROVED'].includes(company.status);
  return (
    <div className="grid gap-6">
      {!company && !error && (
        <p role="status" className="mt-6">
          Loading your media…
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mt-6 border-l-4 border-clay bg-sage p-4 text-sm"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="mt-6 border-l-4 border-leaf bg-sage p-4 text-sm"
        >
          {notice}
        </p>
      )}
      {company && (
        <>
          <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)]">
            <section className="min-w-0">
              <h2 className="font-display text-2xl">{company.publicName}</h2>
              <p className="mt-2 text-sm">
                Only files you have rights to use should be uploaded. Pending
                files are private and never appear on your public profile
                automatically.
              </p>
              {(() => {
                // Empty sections collapse into one panel instead of repeated placeholders.
                const empty = categories.filter(
                  (item) =>
                    !assets.some(
                      (asset) =>
                        asset.category === item &&
                        (asset.status !== 'REJECTED' || asset.reviewStatus),
                    ),
                );
                if (!empty.length) return null;
                return (
                  <section
                    className="mt-6 rounded-2xl border border-dashed border-(--ds-line-strong) bg-(--ds-canvas) p-4"
                    aria-labelledby="media-empty-title"
                  >
                    <h3 id="media-empty-title" className="font-display text-lg">
                      Not added yet
                    </h3>
                    <p className="mt-1 text-sm text-(--ds-text-2)">
                      {empty.length === categories.length
                        ? 'No media yet. Choose a section to start your first private upload.'
                        : 'These sections have no files. Choose one to start an upload.'}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {empty.map((item) => (
                        <button
                          key={item}
                          type="button"
                          disabled={!editable}
                          onClick={() => {
                            setCategory(item);
                            document
                              .getElementById('media-upload')
                              ?.scrollIntoView({ block: 'start' });
                          }}
                          className={`inline-flex min-h-11 items-center gap-2 rounded-full border border-(--ds-line-strong) bg-white px-4 text-sm font-semibold transition-colors duration-200 hover:border-(--ds-forest-800) disabled:opacity-60 ${focus}`}
                        >
                          <ImageSquare size={16} aria-hidden="true" />
                          {names[item]}
                        </button>
                      ))}
                    </div>
                  </section>
                );
              })()}
              {categories.map((item) => {
                const shown = assets
                  .filter(
                    (asset) =>
                      asset.category === item &&
                      (asset.status !== 'REJECTED' || asset.reviewStatus),
                  )
                  .sort(
                    (a, b) =>
                      a.sortOrder - b.sortOrder || a.id.localeCompare(b.id),
                  );
                if (shown.length === 0) return null;
                return (
                  <section
                    key={item}
                    className="mt-8 border-t border-forest/25 pt-5"
                  >
                    <h3 className="font-display text-xl">{names[item]}</h3>
                    {shown.length === 0 ? (
                      <p className="mt-3 flex items-center gap-2 rounded-xl border border-dashed border-(--ds-line-strong) bg-(--ds-canvas) px-4 py-3 text-sm text-(--ds-text-2)">
                        <ImageSquare size={18} aria-hidden="true" />
                        No files in this section yet.
                      </p>
                    ) : (
                      <ul className="mt-4 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                        {shown.map((asset) => (
                          <li
                            key={asset.id}
                            className="grid min-w-0 content-start gap-3 rounded-2xl border border-(--ds-line) bg-white p-3 transition-shadow duration-200 hover:shadow-[var(--ds-shadow-2)]"
                          >
                            {asset.mimeType.startsWith('image/') ? (
                              <Image
                                unoptimized
                                src={`/api/account/studio/organizations/${id}/media/${asset.id}/content`}
                                alt={asset.altText}
                                width={asset.width ?? 160}
                                height={asset.height ?? 120}
                                className="aspect-[4/3] h-auto w-full rounded-xl border border-(--ds-line) bg-(--ds-canvas) object-cover"
                              />
                            ) : (
                              <a
                                className={`flex aspect-[4/3] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-(--ds-line-strong) bg-(--ds-canvas) font-semibold underline ${focus}`}
                                href={`/api/account/studio/organizations/${id}/media/${asset.id}/content`}
                              >
                                Download PDF
                              </a>
                            )}
                            <div className="min-w-0 text-sm">
                              <p className="break-words font-semibold">
                                {asset.altText}
                              </p>
                              <p className="mt-1 break-all">
                                {asset.originalFileName}
                              </p>
                              <p className="mt-2 inline-flex rounded-full bg-(--ds-fill) px-2.5 py-0.5 text-xs font-semibold capitalize">
                                {asset.status
                                  .replaceAll('_', ' ')
                                  .toLowerCase()}
                                {asset.removalRequested
                                  ? ' · removal requested'
                                  : ''}
                                {asset.replacesAssetId
                                  ? asset.status === 'APPROVED'
                                    ? ' · approved replacement'
                                    : ' · replacement'
                                  : ''}
                              </p>
                              {asset.reviewReason && (
                                <p className="mt-2 whitespace-pre-wrap break-words">
                                  {asset.reviewAction === 'REMOVE'
                                    ? 'Removal review'
                                    : 'Publication review'}{' '}
                                  ·{' '}
                                  {asset.reviewStatus
                                    ?.replaceAll('_', ' ')
                                    .toLowerCase()}
                                  <span className="block">
                                    {asset.reviewReason}
                                  </span>
                                </p>
                              )}
                              {asset.productId && (
                                <p className="mt-1">
                                  {products.find(
                                    (tea) => tea.id === asset.productId,
                                  )?.title ?? 'Tea product'}
                                  {asset.isPrimary &&
                                  ['APPROVED', 'DRAFT'].includes(asset.status)
                                    ? ' · primary'
                                    : ''}
                                </p>
                              )}
                              {editable && (
                                <div className="mt-3 flex flex-wrap gap-3">
                                  {[
                                    'APPROVED',
                                    'CHANGES_REQUESTED',
                                    'REJECTED',
                                  ].includes(asset.status) &&
                                    !asset.removalRequested && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => {
                                          setReplacement(asset);
                                          setCategory(item);
                                          document
                                            .getElementById('media-upload')
                                            ?.scrollIntoView();
                                        }}
                                        className={`min-h-11 underline ${focus}`}
                                      >
                                        {asset.status === 'APPROVED'
                                          ? 'Replace'
                                          : 'Upload correction'}
                                      </button>
                                    )}
                                  {asset.status === 'DRAFT' && (
                                    <>
                                      {company.status === 'APPROVED' && (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            void change(asset, 'POST')
                                          }
                                          className={`min-h-11 underline ${focus}`}
                                        >
                                          Submit media for review
                                        </button>
                                      )}
                                      {(item === 'GALLERY' ||
                                        item === 'PRODUCT') && (
                                        <>
                                          <button
                                            type="button"
                                            disabled={
                                              busy || asset.sortOrder === 0
                                            }
                                            onClick={() =>
                                              void change(asset, 'PATCH', {
                                                sortOrder: Math.max(
                                                  0,
                                                  asset.sortOrder - 1,
                                                ),
                                                ...(item === 'PRODUCT'
                                                  ? {
                                                      isPrimary:
                                                        asset.isPrimary,
                                                    }
                                                  : {}),
                                              })
                                            }
                                            className={`min-h-11 underline ${focus}`}
                                          >
                                            Move up
                                          </button>
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() =>
                                              void change(asset, 'PATCH', {
                                                sortOrder: asset.sortOrder + 1,
                                                ...(item === 'PRODUCT'
                                                  ? {
                                                      isPrimary:
                                                        asset.isPrimary,
                                                    }
                                                  : {}),
                                              })
                                            }
                                            className={`min-h-11 underline ${focus}`}
                                          >
                                            Move down
                                          </button>
                                        </>
                                      )}
                                      {item === 'PRODUCT' &&
                                        !asset.isPrimary && (
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() =>
                                              void change(asset, 'PATCH', {
                                                sortOrder: asset.sortOrder,
                                                isPrimary: true,
                                              })
                                            }
                                            className={`min-h-11 underline ${focus}`}
                                          >
                                            Set as primary
                                          </button>
                                        )}
                                    </>
                                  )}
                                  {['DRAFT', 'APPROVED'].includes(
                                    asset.status,
                                  ) &&
                                    !asset.removalRequested && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          void change(asset, 'DELETE')
                                        }
                                        className={`min-h-11 underline ${focus}`}
                                      >
                                        {asset.status === 'APPROVED'
                                          ? 'Request removal'
                                          : 'Remove draft'}
                                      </button>
                                    )}
                                </div>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </section>
            <aside
              id="media-upload"
              className="h-fit rounded-2xl border border-(--ds-line) bg-(--ds-canvas) p-5 lg:sticky lg:top-20"
            >
              <h2 className="font-display text-xl">
                {replacement
                  ? replacement.status === 'APPROVED'
                    ? `Replace ${names[category].toLowerCase()}`
                    : 'Upload corrected file'
                  : 'Add media'}
              </h2>
              {editable ? (
                <form
                  onSubmit={(event) => void upload(event)}
                  className="mt-5 space-y-4"
                >
                  {replacement && (
                    <button
                      type="button"
                      className={`text-sm underline ${focus}`}
                      onClick={() => setReplacement(null)}
                    >
                      Cancel replacement
                    </button>
                  )}
                  <label className="block text-sm font-semibold">
                    Media category
                    <select
                      className={`${input} mt-2`}
                      value={category}
                      disabled={Boolean(replacement) || busy}
                      onChange={(event) =>
                        setCategory(event.target.value as Category)
                      }
                    >
                      {categories.map((item) => (
                        <option key={item} value={item}>
                          {names[item]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {category === 'PRODUCT' && (
                    <label className="block text-sm font-semibold">
                      Tea product
                      <select
                        name="productId"
                        className={`${input} mt-2`}
                        required
                        disabled={Boolean(replacement) || busy}
                        defaultValue=""
                      >
                        <option value="" disabled>
                          Choose a tea
                        </option>
                        {products.map((tea) => (
                          <option key={tea.id} value={tea.id}>
                            {tea.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="block text-sm font-semibold">
                    Description for accessibility
                    <input
                      name="altText"
                      className={`${input} mt-2`}
                      maxLength={300}
                      minLength={3}
                      required
                      placeholder="Describe what the file shows"
                    />
                  </label>
                  <label className="block text-sm font-semibold">
                    Usage rights
                    <input
                      name="license"
                      className={`${input} mt-2`}
                      maxLength={200}
                      minLength={3}
                      required
                      placeholder="e.g. Owned by our business"
                    />
                  </label>
                  <label className="block text-sm font-semibold">
                    {category === 'BROCHURE'
                      ? 'PDF brochure · up to 10 MB'
                      : 'JPEG or PNG image · up to 8 MB'}
                    <input
                      name="file"
                      className={`${input} mt-2 py-2`}
                      type="file"
                      required
                      accept={
                        category === 'BROCHURE'
                          ? 'application/pdf'
                          : 'image/jpeg,image/png'
                      }
                    />
                  </label>
                  {progress !== null && (
                    <div role="status" className="text-sm">
                      Uploading {progress}%
                      <progress
                        className="mt-2 w-full accent-forest"
                        value={progress}
                        max={100}
                      />
                    </div>
                  )}
                  <button className={button} disabled={busy}>
                    {busy ? 'Uploading…' : 'Upload privately'}
                  </button>
                </form>
              ) : (
                <p className="mt-4 text-sm">
                  Media changes are locked while the first company review is in
                  progress.
                </p>
              )}
              <Link
                href={`/studio/${id}/evidence`}
                className={`${secondaryButton} mt-6`}
              >
                Publication and evidence
              </Link>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
