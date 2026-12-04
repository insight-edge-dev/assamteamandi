import ds from '../components/ds/ds.module.css';
import { PilotHome } from '../components/marketplace/pilot-home';

export const dynamic = 'force-dynamic';

/*
 * S77 homepage pilot. Rendered in one pass without a streaming boundary, so
 * the page is complete HTML on arrival and reads without JavaScript. The
 * previous exchange homepage components remain in components/exchange for
 * the design lab and before/after comparison.
 */
export default function HomePage() {
  return (
    <div className={ds.root}>
      <PilotHome />
    </div>
  );
}
