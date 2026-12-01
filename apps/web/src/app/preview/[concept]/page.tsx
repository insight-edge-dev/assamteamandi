import { notFound } from 'next/navigation';
import {
  previewConcept,
  previewEnabled,
  sourcePreviewPaths,
} from '../../../lib/preview-concepts';
import type { SearchParams } from '../../../lib/api';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

export default async function ConceptPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ concept: string }>;
  searchParams: Promise<SearchParams>;
}) {
  if (!previewEnabled()) notFound();
  const pathname = `/preview/${(await params).concept}`;
  if (pathname === sourcePreviewPaths.marketplace) {
    const { SourceMarketplace } =
      await import('../../../components/source-exploration/source-exploration');
    return <SourceMarketplace />;
  }
  if (
    pathname === sourcePreviewPaths.discovery ||
    pathname === sourcePreviewPaths.catalog
  ) {
    const { SourceListings } =
      await import('../../../components/source-exploration/source-listings');
    return (
      <SourceListings
        kind={pathname === sourcePreviewPaths.catalog ? 'catalog' : 'discovery'}
        params={await searchParams}
      />
    );
  }
  const concept = previewConcept(pathname);
  if (!concept) notFound();

  if (concept === 'assam-marketplace' || concept === 'tea-trade-workspace') {
    const { EditorialMarketplace, TradeWorkspace } =
      await import('../../../components/design-reset/design-reset');
    return concept === 'assam-marketplace' ? (
      <EditorialMarketplace />
    ) : (
      <TradeWorkspace />
    );
  }

  if (concept === 'modern-trade') {
    const { ModernTradePage } =
      await import('../../../components/modern-trade/modern-trade');
    return <ModernTradePage />;
  }

  const { ConceptPreview } =
    await import('../../../components/concept-preview/concept-preview');
  return <ConceptPreview concept={concept} />;
}
