---
'react-datocms': patch
---

Start and stop the subscription when only `enabled` changes

A change of `enabled` had no effect until another option of
`useQuerySubscription` changed too.
