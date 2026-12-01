import type { SearchParams } from '../lib/api';
import { SupplierDiscovery, TeaDiscovery } from './ds/supplier-discovery';

/** Company directory and tea catalog on the approved S65 design system. */
export function Directory({
  kind,
  params,
}: {
  kind: 'companies' | 'teas';
  params: SearchParams;
}) {
  return kind === 'companies' ? (
    <SupplierDiscovery params={params} />
  ) : (
    <TeaDiscovery params={params} />
  );
}
