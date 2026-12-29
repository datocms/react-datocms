---
'react-datocms': patch
---

Report a subscription that the server refuses

When the server refused the request that starts a subscription, the status
stayed `connecting` and `error` stayed empty. The status is now `closed`, and
`error` has the code `SUBSCRIPTION_NOT_STARTED`. When the server refuses a
reconnection, `error` has the code `SUBSCRIPTION_STOPPED`.
