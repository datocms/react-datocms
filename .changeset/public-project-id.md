---
'react-datocms': minor
---

Subscribe to a public project with no API token, with the `projectId` option of `useQuerySubscription`

Give a `projectId` and no `token` to receive the published content of a public
project. Every other use needs a `token`, as before: TypeScript refuses
options with no `token` and no `projectId`.

`includeDrafts` and `contentLink` need a `token`: the server refuses them
without one, and TypeScript does too.

When the subscription does not start, the hook returns the `closed` status and
an error with the code `SUBSCRIPTION_NOT_STARTED`, in place of an unhandled
promise rejection.
