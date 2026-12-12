# Courier API setup (Pathao + Carrybee)

The Android Manager now includes the courier credential form and calls the `courier-api` Supabase Edge Function. Do not paste API secrets into GitHub, chat, or the APK.

## 1. Apply the database migration
In Supabase Dashboard → SQL Editor, run the contents of:
`supabase/migrations/20261212_courier_api_credentials.sql`

The table has RLS enabled and no client policies. The Edge Function uses the service role key server-side.

## 2. Deploy the Edge Function
Deploy `supabase/functions/courier-api/index.ts` as a Supabase Edge Function named `courier-api` (Supabase Dashboard → Edge Functions, or Supabase CLI).

Keep JWT verification enabled.

## 3. Set function secrets
Set these Edge Function secrets:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `COURIER_CREDENTIALS_ENCRYPTION_KEY`

Generate the encryption key locally as base64 for 32 random bytes (example command: `openssl rand -base64 32`). Store it only as an Edge Function secret. Never put it in the Android app or repository.

## 4. Connect from the app
Sign in → Courier Management → choose Pathao or Carrybee → enter credentials → Save & Connect → Test Connection.

Pathao needs Client ID, Client Secret, merchant login username/email, merchant password, environment and pickup Store ID. Carrybee needs Client ID, Client Secret, Client Context, environment and pickup Store ID. Your merchant account must have API access enabled by the courier.

The function encrypts the submitted credentials with AES-GCM before storing them. The test request checks authentication only; it does not create a shipment. Shipment booking and automatic tracking sync are separate integration steps and are not claimed as completed by this release.
