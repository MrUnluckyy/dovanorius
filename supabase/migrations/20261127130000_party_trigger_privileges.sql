-- Trigger functions are not an API. Supabase's default privileges grant
-- EXECUTE on new public functions to `authenticated` directly (not via PUBLIC),
-- which the revoke in 20261127120000_party_games missed for these two.
-- Flagged by the security advisor (0029 authenticated_security_definer_function_executable).

revoke execute on function public.party_broadcast(), public.party_bump_version() from authenticated;
