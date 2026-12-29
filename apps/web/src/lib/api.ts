import 'server-only';
import { cache } from 'react';
import { headers } from 'next/headers';
import type { components } from '@assam/contracts';
import { readRelayConfig, relayIdentity } from '@assam/config/ingress.cjs';

type Schemas = components['schemas'];
export type Company = Schemas['CompanyCardDto'];
export type CompanyDetail = Schemas['CompanyDetailDto'];
export type Tea = Schemas['TeaCardDto'];
export type TeaDetail = Schemas['TeaDetailDto'];
export type Taxonomy = Schemas['TaxonomyDto'];
export type CompanyPage = Schemas['CompanyListDto'];
export type TeaPage = Schemas['TeaListDto'];
export type PublicMedia = Schemas['PublicMediaDto'];
export type WholesaleRate = Schemas['PublicRateDto'];
export type WholesaleRatePage = Schemas['PublicRatePageDto'];
export type ReferenceRatePage = Schemas['PublicReferenceRatePageDto'];
export type ReferenceRate = ReferenceRatePage['items'][number];

export function isProduction(): boolean {
  return (
    (process.env.DEPLOYMENT_ENV ??
      (process.env.NODE_ENV === 'production'
        ? 'production'
        : 'development')) === 'production'
  );
}

export class ApiError extends Error {
  constructor(public readonly status: number) {
    super('Marketplace data could not be loaded.');
  }
}

async function get<T>(path: string): Promise<T> {
  let response: Response;
  try {
    const ingress = readRelayConfig(process.env);
    response = await fetch(
      `${ingress?.api ?? process.env.API_BASE_URL ?? 'http://localhost:4000'}/v1${path}`,
      {
        headers: ingress ? relayIdentity(await headers(), ingress) : {},
        redirect: ingress ? 'error' : 'follow',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      },
    );
  } catch {
    throw new ApiError(503);
  }
  if (!response.ok) throw new ApiError(response.status);
  return response.json() as Promise<T>;
}

function protectDemo<
  T extends { isDemo?: boolean; supplier?: { isDemo: boolean } },
>(value: T): T {
  if (isProduction() && (value.isDemo || value.supplier?.isDemo))
    throw new ApiError(404);
  return value;
}

export type Access = Schemas['AuthStatusDto'];
/**
 * What an account can do right now, or null when the API cannot say. Callers
 * treat null as "normal" and let the page's own checks report any outage.
 */
export const getAccess = cache(() =>
  get<Access>('/auth/status').catch(() => null),
);
/** Channel kinds only; destinations are never part of this response. */
export const getContactOptions = (companySlug: string) =>
  get<Schemas['ContactOptionsDto']>(
    `/companies/${encodeURIComponent(companySlug)}/contact-options`,
  );

export const getTaxonomy = cache(() => get<Taxonomy>('/taxonomy'));
export const getCompany = cache(async (slug: string) =>
  protectDemo(
    await get<CompanyDetail>(`/companies/${encodeURIComponent(slug)}`),
  ),
);
export const getTea = cache(async (supplier: string, slug: string) =>
  protectDemo(
    await get<TeaDetail>(
      `/companies/${encodeURIComponent(supplier)}/teas/${encodeURIComponent(slug)}`,
    ),
  ),
);
export async function getCompanies(query = ''): Promise<CompanyPage> {
  const page = await get<CompanyPage>(`/companies${query ? `?${query}` : ''}`);
  page.items.forEach(protectDemo);
  return page;
}
export async function getTeas(query = ''): Promise<TeaPage> {
  const page = await get<TeaPage>(`/teas${query ? `?${query}` : ''}`);
  page.items.forEach(protectDemo);
  return page;
}

export function getRates(query: URLSearchParams): Promise<WholesaleRatePage> {
  return get(`/rates?${query}`);
}

/** Published external reference prices (attributed, dated, never supplier quotes). */
export function getReferenceRates(
  query: URLSearchParams,
): Promise<ReferenceRatePage> {
  return get<ReferenceRatePage>(`/reference-rates?${query}`);
}
export const getRate = cache((id: string) =>
  get<WholesaleRate>(`/rates/${encodeURIComponent(id)}`),
);

export type KnowledgeArticle = Schemas['PublicKnowledgeArticleDto'];
export type KnowledgeCard = Schemas['PublicKnowledgePageDto']['items'][number];
export function getKnowledgeArticles(query: URLSearchParams) {
  return get<Schemas['PublicKnowledgePageDto']>(`/knowledge/articles?${query}`);
}
export const getKnowledgeArticle = cache((slug: string) =>
  get<KnowledgeArticle>(`/knowledge/articles/${encodeURIComponent(slug)}`),
);
export function getKnowledgeSitemap() {
  return get<Schemas['KnowledgeSitemapEntryDto'][]>('/knowledge/sitemap');
}
export function knowledgePath(slug: string) {
  return `/learn/${encodeURIComponent(slug)}`;
}

export function teaPath(tea: Pick<Tea, 'slug' | 'supplier'>): string {
  return `/companies/${encodeURIComponent(tea.supplier.slug)}/teas/${encodeURIComponent(tea.slug)}`;
}

export type SearchParams = Record<string, string | string[] | undefined>;
const allowedFilters = [
  'q',
  'role',
  'location',
  'region',
  'specialization',
  'type',
  'processing',
  'grade',
  'origin',
  'company',
  'verified',
  'sort',
  'page',
  'limit',
];
export function queryString(params: SearchParams): URLSearchParams {
  const query = new URLSearchParams();
  for (const key of allowedFilters) {
    const value = params[key];
    if (typeof value === 'string' && value.trim()) query.set(key, value.trim());
  }
  return query;
}
