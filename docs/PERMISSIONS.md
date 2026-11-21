# Permissions and privacy

## Roles on a shared memory
| Action | Owner | Contributor | Viewer |
|---|---|---|---|
| View memory and everyone's additions | Yes | Yes | Yes |
| Add own photo, note, voice | Yes | Yes | No |
| Edit or delete own additions | Yes | Yes | No |
| Edit or delete others' additions | No | No | No |
| Invite or remove people | Yes | No | No |
| Change roles | Yes | No | No |
| Delete the memory | Yes | No | No |
| Leave and keep own additions | n/a | Yes | Yes |

## Invitation rules
- Nothing about the memory is visible until the invitee accepts.
- Declining is silent: the owner is not notified.
- Statuses: pending -> accepted | declined; accepted -> left | removed.
- Invite by tagging an existing contact, by link, or by QR code. Links are single-memory, revocable and expire.

## Exit rule
Anyone can leave a shared memory and take their own additions with them. Implementation (V2): `leave-shared-memory` Edge Function copies the leaver's items into a memory they own for that date (creating it if needed, visibility only_me), removes the leaver's items from the shared memory, then sets status to `left`. The owner keeps everything the owner added.

When an owner removes a member, the member's additions stay with the removed member's copy under the same rule (copy then remove); the owner is told only that the person was removed.

## Privacy levels (per memory)
| Level | Who can see |
|---|---|
| Only me | Owner only (default) |
| Selected people | Owner + accepted members of that memory |
| Private group | Owner + accepted members of a chosen circle |

App lock (PIN or biometric) is a device-level control, shown in Privacy controls but always on after onboarding.

## Hard rules
- No public profiles, feeds, likes, public comments or follower counts, ever.
- Media is reachable only through signed URLs issued to allowed users.
- Every rule above is enforced in RLS and storage policies, not only in the UI.
