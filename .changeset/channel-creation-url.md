---
'react-datocms': minor
---

Keep the API token on your server, with the `channelCreationUrl` option of `useQuerySubscription`

Set `channelCreationUrl` to a route of your server that calls `createChannel()`
of `datocms-listen` with the API token, and give no `token`. See
[Keep the API token on your server](https://github.com/datocms/react-datocms/blob/master/docs/live-real-time-updates.md#keep-the-api-token-on-your-server).

Subscriptions that use a `token` work as before.
