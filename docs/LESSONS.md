# Lessons learned

Add an entry whenever a bug, wrong assumption or repeated mistake costs time. Read this before debugging.

Format:
- Date | Area | What went wrong | Root cause | Fix / rule to follow next time

- 2026-11-22 | Testing (RNTL v14 + React 19) | `render(<Component />)` threw `getByText is not a function` when called synchronously | In RNTL v14 with React 19, `render` is asynchronous and returns a Promise | Always `await render(...)` in component tests.
- 2026-11-22 | Supabase / Jest (Node 20) | Supabase client initialization threw `Node.js 20 detected without native WebSocket support` during Jest tests | Node.js 20 does not expose native WebSocket in Jest's environment | Add `global.WebSocket = require('ws')` in `jest.setup.js`.
