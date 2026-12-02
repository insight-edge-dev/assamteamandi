import type { Metadata } from 'next';
import { StudioOverview } from '../../../../components/studio/studio-overview';

export const metadata: Metadata = {
  title: 'Overview | Manufacturer Studio',
  robots: { index: false, follow: false },
};

/** The company itself is the page heading; StudioOverview renders the h1. */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <StudioOverview id={id} />;
}
