# Plans and entitlements

Single source in code: `src/config/plans.ts`. Never hard-code limits elsewhere.

## Plans (example prices from the product doc, to be tested)
| | Free (Rs 0) | Memory Plus (Rs 99/mo or Rs 799/yr) | Family (Rs 199/mo or Rs 1,499/yr) |
|---|---|---|---|
| Text, moods, highlights, tagging | Unlimited | Unlimited | Unlimited |
| Photo storage | 1 GB total | Expanded (TBD) | Shared pool for up to 5 people (TBD) |
| Video clip length | 1 minute | Longer (TBD) | Longer (TBD) |
| Voice note length | 3 minutes | Longer (TBD) + transcripts (V4) | Longer (TBD) |
| Shared memories | Limited (TBD) | Unlimited | Unlimited |
| Book discounts | No | Yes | Yes |
| Family vault | No | No | Yes |
| ZIP/PDF export | Free | Free | Free |
| Account deletion | Free | Free | Free |

Items marked TBD are open decisions: see `docs/DECISIONS.md`. Use named constants so values can be filled in without code changes.

## Config shape (example)
```ts
export const PLANS = {
  free:   { photoBytes: 1 * GB, videoSeconds: 60,  voiceSeconds: 180, sharedMemories: /* TBD */ 0 },
  plus:   { photoBytes: /* TBD */ 0, videoSeconds: /* TBD */ 0, voiceSeconds: /* TBD */ 0, sharedMemories: Infinity },
  family: { photoBytes: /* TBD */ 0, videoSeconds: /* TBD */ 0, voiceSeconds: /* TBD */ 0, sharedMemories: Infinity },
} as const;
```
Helpers: `canAddPhoto(plan, usedBytes, newBytes)`, `canAddVoice(plan, seconds)`, `canAddVideo(plan, seconds)`.

## Enforcement rules
- Check limits before upload and again server-side (Edge Function or storage policy) for storage and plan-gated features. The client check is for UX only.
- When over a limit: block only the NEW addition, show one gentle line with an upgrade link. Never block viewing, editing text, or export.
- If a paid user lapses: plan reverts to Free limits. Nothing is deleted or hidden. Only new additions beyond Free limits are blocked. See `docs/diagrams/06-entitlements.md`.
- Subscription state is written only by a verified server-side function (payment provider webhook or receipt validation), never by the client.
- Payments (V3): see open question about store billing in `docs/DECISIONS.md`.
