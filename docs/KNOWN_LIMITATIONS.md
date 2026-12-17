# Known limitations

- AWS cloud entitlement remains unverified. No deployed backend, real inbox, hosted scheduler, hosted IAM, production headers or restore drill was tested.
- The event link UUID is shareable. Anyone with it can view a published unlisted event. Previously shared links stay usable until cancellation. Invitation acceptance requires a matching verified email and never overwrites an existing role.
- Covers use compact cropped JPEG thumbnails in PostgreSQL. The original is discarded. The browser decodes the file and strips metadata by re-encoding. The database checks encoded size and JPEG boundary signatures, not a complete server-side image decode. Assess quotas and moderation before public uploads.
- Local Mailpit captures messages. Jobs recheck applicability at claim. A status change during dispatch or a crash after provider acceptance can still cause a late or duplicate message. The database remains authoritative for acceptance.
- Optional reminders apply to confirmed bookings made at least 24 hours ahead. Test clock boundaries, rescheduling, retries and opt-out during delivery before enabling external delivery. Expired invitations are excluded from listing and acceptance. Retention and automatic purging need a production policy.
- Session storage survives a refresh. Separate tabs can have distinct sessions. Device revocation does not demonstrate immediate invalidation of every previously issued access token.
- Browser automation uses Chromium and Pixel 7 emulation. Real cameras, iOS Safari, screen readers, full visual review at every route-width combination and production load remain outstanding.
- Local authentication emails and Playwright traces can contain sensitive links. Keep them private. Test cleanup targets only fixture accounts and organizations. Captured mail may remain in Mailpit.
