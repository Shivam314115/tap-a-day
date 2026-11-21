# Entitlements and plan lapse

```mermaid
flowchart TD
  A[User action: add photo, video, voice, shared memory] --> B[Read plan from subscriptions, default Free]
  B --> C{Within plan limits?}
  C -->|Yes| D[Allow]
  C -->|No| E[Block ONLY the new addition, show gentle upgrade note]
  E --> F[Existing data untouched, export always available]
  G[Subscription lapses] --> H[Plan reverts to Free limits]
  H --> I[No deletion, no read restriction]
  H --> E
```
