import { notFound } from 'next/navigation';

// Any unknown Studio sub-path renders the Studio 404 inside the Studio shell
// instead of the Marketplace 404 without navigation.
export default function MissingStudioPage() {
  notFound();
}
