# Trusted ingress and per-client rate limiting

29 November 2026. Prelaunch Safety S2 is implemented and locally verified. Live staging ingress acceptance remains pending.

## Request paths and trust

The marketplace browser uses its Next.js account relay for authentication, Studio and protected contact. Next.js also makes server-side public discovery and cover requests. The Admin browser uses its own Next.js server actions and pages. The Admin server sends its existing bridge key, configured origin and session credential to NestJS. Previously, the API saw the relay socket for these requests and the built-in throttler grouped requests on that address.

The supported deployment topology is a same-host HTTPS reverse proxy in front of both Next.js applications and the public API. Next.js sends server-to-server requests to the API's explicit loopback origin. NestJS continues to bind to `127.0.0.1`. Public browser and mobile API requests, when permitted, enter through the HTTPS proxy. The proxy remains the only external entry point.

| Path                                                      | Identity delivered to NestJS                                                                                       |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Browser → HTTPS edge → Marketplace Next.js → loopback API | Marketplace validates the edge assertion, normalizes the IP and sends a new assertion with the separate relay key. |
| Browser → HTTPS edge → Admin Next.js → loopback API       | Admin validates and reissues the identity while retaining its independent bridge and session authorization.        |
| Browser or native client → HTTPS edge → loopback API      | NestJS accepts the edge assertion from its loopback peer.                                                          |
| Direct local or unproved requests                         | Socket-address rate-limit bucket. Relayed requests missing proof share the relay socket bucket.                    |

## Configuration and security behavior

- `INGRESS_MODE=direct` is the local default. Staging and production require `INGRESS_MODE=trusted` and two different canonical base64 keys that each decode to 32 bytes. The deployment must use separate secrets per environment.
- `INGRESS_EDGE_KEY` is shared by the approved reverse proxy, both Next.js servers and the API. `INGRESS_RELAY_KEY` is shared by the Next.js servers and the API. For proxy-to-app hops, the edge sets exactly one `X-ATM-Client-IP` from a verified HTTPS client connection and one `X-ATM-Ingress-Key` with the configured edge key. The browser never needs either header.
- Both Next.js servers require `INGRESS_INTERNAL_API_URL` in trusted mode. It must be an explicit `http://127.0.0.1:<port>` origin for the local API. Keep the existing public HTTPS base URLs for origins and generated links. Keep internal listener ports and credentials out of external access and logs.
- The edge must discard client-supplied assertion and forwarding headers and overwrite identity after TLS. If a CDN sits in front, use an authenticated or otherwise tightly restricted CDN-to-edge path before using a CDN-provided client IP. Forward the expected host and enforce the configured hostnames. Never forward a client-provided address chain as the asserted identity.
- Next.js builds upstream headers from its existing allowlists and sends relay proof only after authenticating the edge assertion. NestJS strips incoming forwarding and proof headers. From an authenticated loopback request, it reconstructs exactly one forwarded IP and HTTPS protocol for Express. Trusted proxy handling is limited to the immediate loopback peer. Unproved requests never obtain forwarded HTTPS status.
- The existing NestJS throttler still enforces the same route limits and IPv6 /64 grouping. IPv4-mapped IPv6 addresses are unified with their IPv4 form. Invalid addresses, chains and malformed proofs fall back to the socket bucket. Client IP is a rate-limit signal and leaves account, Admin grants, CSRF and OTP protections in place.

## Verification

- The focused NestJS ingress, foundation HTTP and auth-security suites passed 32 tests. These covered invalid deployment configuration, trusted and untrusted peers, IPv4 and IPv6, spoofed forwarding, direct access, fallback buckets and isolation between clients on the same relay. The real route limits were exercised for registration, marketplace and Admin sign-in, email verification, phone OTP request/resend/confirmation, recovery and supplier contact intents. HTTP fixtures isolated provider and session dependencies.
- Two targeted HTTP relay checks passed against the built Next.js apps with loopback fixtures. They checked the Admin bridge, marketplace account relay, server-rendered discovery and the cover route. Neither check used a deployed proxy.
- Scoped lint, formatting, typechecks and production builds passed for the affected API, Admin and marketplace code. The Next.js builds used synthetic trusted ingress configuration.
- No database migration, reset, reseed or database verification suite was required.

## Staging acceptance and next task

Verify that the designated HTTPS proxy is the only externally reachable listener for these apps, strips client assertions, and sends trusted identity after TLS. Confirm secure cookies, Admin bridge authorization, client separation and throttle behavior end to end through both Next.js relays and the public API. Exercise this against the actual CDN or proxy if used. Document and test the trusted ingress configuration before enabling production traffic.

Clients that genuinely share a source IP or IPv6 /64 share a bucket. Missing proofs share the receiving socket's bucket. The in-memory throttler remains process-local. A multi-replica deployment requires a shared or edge enforcement design and its own acceptance.

Remaining blockers include authorized staging, live Better Auth SMTP/SMS acceptance, approved evidence storage and scanning, and operational recovery. Phase 6 remains unstarted. The next local coding task is an audited administrator-grant revocation control using the existing grant model, with immediate denial tested on an already signed-in Admin session.
