# Sharing flow (V2; schema exists from V1)

```mermaid
sequenceDiagram
  participant O as Owner
  participant App as App/Supabase
  participant I as Invitee
  O->>App: Create memory, tag person, choose role (Can add / Can view)
  App-->>I: Invitation (nothing else visible)
  alt Accepts
    I->>App: Accept
    App-->>I: Access to shared memory per role
    I->>App: Add own photos/notes/voice (Contributor)
    App-->>O: Contributions labeled with name and color
  else Declines
    I->>App: Decline
    App-->>O: Nothing shown (silent)
  end
  I->>App: Leave memory
  App-->>I: Own additions copied to their own memory
  App-->>O: Their additions removed from the shared view
```

```mermaid
stateDiagram-v2
  [*] --> pending: owner invites
  pending --> accepted: invitee accepts
  pending --> declined: invitee declines (silent)
  accepted --> left: member leaves with own additions
  accepted --> removed: owner removes
  declined --> [*]
  left --> [*]
  removed --> [*]
```
