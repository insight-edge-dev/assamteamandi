/**
 * The verified identity attached to an authenticated request. Field names
 * keep their historical snake_case shape because identity policy, contact
 * eligibility and account views read them; Better Auth is the only source.
 */
export type ProviderUser = {
  id: string;
  email?: string;
  phone?: string;
  email_confirmed_at?: string;
  phone_confirmed_at?: string;
  new_phone?: string;
  is_anonymous?: boolean;
  user_metadata?: Record<string, unknown>;
};
