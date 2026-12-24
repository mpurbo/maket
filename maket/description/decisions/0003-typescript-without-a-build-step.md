---
title: TypeScript without a build step
---

- **Decision:** Node 22.18 or later runs the `.ts` files directly. `tsc` only checks the types.
- **Reason:** There is no compiled copy that can differ from the source, and a change can be tried at once.
- **Cost:** Only syntax that Node can remove is allowed: no `enum`, no `namespace`, no parameter properties. Relative imports end in `.ts`.
