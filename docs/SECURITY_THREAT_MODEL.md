# Security threat model

| Threat | Mitigation | Where | Test |
|---|---|---|---|
| SSRF through URL scan | Only http/https. Credentials, non-standard ports, IP literals (including decimal and hex forms), localhost, `.internal` and `.local` are rejected. DNS is resolved and every address must be public. Re-validate on every redirect hop. Pages are never fetched for unsupported retailers. | `domain/url_safety.py`, `engine/core.ts#checkUrl` | `test_security.py::test_ssrf_blocked`, DNS-rebinding test, `engine.test.ts` |
| Open or deceptive redirect | Buy Now URLs must match the retailer domain allowlist. A confirmation sheet shows the destination. Click IDs are logged with no personal data. | `main.py /v1/redirect`, `demoApi.redirect` | `test_redirect_logs_click` |
| Malicious uploads | Magic-byte sniffing (JPEG/PNG/WebP only), 8 MB cap, 64 to 8000 px. EXIF is stripped on the device by re-encoding. Images are never stored. | `domain/image_validation.py`, `ScanScreens.tsx` | `test_image_validation`, `test_jpeg_dimensions` |
| Auth bypass / forged JWT | HS256 verification with audience `authenticated`. Expired tokens are rejected. The user ID comes only from the token. | `auth.py` | `test_alerts_auth_idor_and_duplicates` |
| IDOR on user data | API lookups are scoped by user. Postgres RLS uses `auth.uid() = user_id` on every user-owned table. Ops tables have no client policy. | `main.py`, `0001_init.sql` | API IDOR test, `database/tests/run.sh` |
| Secret leakage | The app bundle holds only the `EXPO_PUBLIC_*` public values. Service-role and provider keys stay server-side. `.env` is git-ignored. | `.env.example`, `.gitignore` | Review: search the bundle for secrets |
| Abuse / scraping of the API | Per-IP rate limit (429 with Retry-After), request IDs, idempotency keys on alert creation | `main.py` middleware | `test_rate_limit` |
| Information disclosure | Consistent error envelope, no stack traces | `main.py` | `test_search_and_error_format` |
| Token theft on device | Supabase session in SecureStore on native, PKCE flow, auto-refresh | `state/auth.tsx` | Manual |
| Misleading data (integrity) | DEMO isolation, provenance badges, stale flags, no interpolation, "cannot reliably estimate" | Throughout | Domain tests |

## Open items before release

- Malware scanning for uploads, once uploads leave the device.
- Dependency scanning and secret scanning in CI (Dependabot or GitHub secret scanning: owner to enable).
- Move the in-memory rate limit and alert store to Redis and Postgres for multi-instance deploys.
- A penetration test before public launch.
