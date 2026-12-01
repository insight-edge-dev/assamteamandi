export const sourcePreviewPaths = {
  marketplace: '/preview/source-marketplace',
  discovery: '/preview/source-manufacturers',
  catalog: '/preview/source-teas',
};

export function previewConcept(path: string) {
  if (path === '/preview/assam-editorial') return 'assam-editorial';
  if (path === '/preview/tea-trade') return 'tea-trade';
  if (path === '/preview/modern-trade') return 'modern-trade';
  if (path === '/preview/assam-marketplace') return 'assam-marketplace';
  if (path === '/preview/tea-trade-workspace') return 'tea-trade-workspace';
  return null;
}

export type PreviewConcept = NonNullable<ReturnType<typeof previewConcept>>;

export function previewEnabled() {
  return (
    process.env.NODE_ENV === 'development' &&
    (process.env.DEPLOYMENT_ENV ?? 'development') === 'development'
  );
}
