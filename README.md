# FABZORA Manager

Mobile-first administration app and storefront starter.

## Current status
- Android Manager starter source.
- Supabase schema for products and COD orders.
- GitHub Actions workflow to build a debug APK.
- Supabase URL and anon key are placeholders; no secret credentials are committed.
- Storefront and admin backend still need final integration before live orders.

## Build APK
Open Actions → Build FABZORA Manager APK → Run workflow. When the run completes, download the FABZORA-Manager-debug-apk artifact.

## Supabase setup
1. Run supabase/schema.sql in Supabase SQL Editor.
2. Create your admin user in Supabase Authentication.
3. Add Project URL and anon/publishable key to app/src/main/assets/config.js.
4. Never place the service_role secret in this repository or APK.
