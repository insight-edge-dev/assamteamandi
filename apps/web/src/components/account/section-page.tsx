'use client';

import { AccountHub, type SectionKey } from './account-hub';
import {
  ContactActivity,
  Notifications,
  SavedSuppliers,
  SavedTeas,
} from './lists';
import {
  PreferenceSettings,
  PrivacySettings,
  ProfileSettings,
  SecuritySettings,
} from './settings';

/*
 * Client entry for the account section pages: server pages pass only the
 * section key and text, and the matching content is chosen here.
 */
export function SectionPage({
  section,
  title,
  lede,
}: {
  section: Exclude<SectionKey, 'overview'>;
  title: string;
  lede: string;
}) {
  return (
    <AccountHub section={section} title={title} lede={lede}>
      {({ me, setMe }) => {
        switch (section) {
          case 'saved-suppliers':
            return <SavedSuppliers />;
          case 'saved-teas':
            return <SavedTeas />;
          case 'activity':
            return <ContactActivity />;
          case 'notifications':
            return <Notifications />;
          case 'profile':
            return <ProfileSettings me={me} setMe={setMe} />;
          case 'security':
            return <SecuritySettings me={me} />;
          case 'preferences':
            return <PreferenceSettings />;
          case 'privacy':
            return <PrivacySettings />;
        }
      }}
    </AccountHub>
  );
}
