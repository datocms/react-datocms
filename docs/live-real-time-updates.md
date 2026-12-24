# Live real-time updates

`useQuerySubscription` is a React hook that you can use to implement client-side updates of the page as soon as the content changes. It uses DatoCMS's [Real-time Updates API](https://www.datocms.com/docs/real-time-updates-api/api-reference) to receive the updated query results in real-time, and is able to reconnect in case of network failures.

Live updates are great both to get instant previews of your content while editing it inside DatoCMS, or to offer real-time updates of content to your visitors (ie. news site).

- TypeScript ready;
- Compatible with vanilla React, Next.js and pretty much any other React-based solution;

## Table of Contents

<!-- START doctoc generated TOC please keep comment here to allow auto update -->
<!-- DON'T EDIT THIS SECTION, INSTEAD RE-RUN doctoc TO UPDATE -->

- [Installation](#installation)
- [Reference](#reference)
- [Keep the API token on your server](#keep-the-api-token-on-your-server)
- [Initialization options](#initialization-options)
- [Connection status](#connection-status)
- [Error object](#error-object)
- [Example](#example)
- [Reading a public project without a token](#reading-a-public-project-without-a-token)
- [The `fetcher` option](#the-fetcher-option)

<!-- END doctoc generated TOC please keep comment here to allow auto update -->

## Installation

```
npm install --save react-datocms
```

## Reference

Import `useQuerySubscription` from `react-datocms` and use it inside your components like this:

```js
const {
  data: QueryResult | undefined,
  error: ChannelErrorData | null,
  status: ConnectionStatus,
} = useQuerySubscription(options: Options);
```

## Keep the API token on your server

On a website, the API token stays on the server, for visitors and for editors in Draft Mode. The hook asks a route of your site for a channel, and the route calls the `createChannel()` function of [`datocms-listen`](https://github.com/datocms/datocms-listen#keep-the-api-token-on-your-server) with the token.

```
npm install --save datocms-listen
```

For example, in a Next.js route handler:

```js
// app/api/realtime-subscriptions/route.js
import { draftMode } from "next/headers";
import {
  createChannel,
  RequestRefusedError,
  TooManyRequestsError,
} from "datocms-listen";

export async function POST(request) {
  const body = await request.json().catch(() => null);

  if (typeof body?.query !== "string") {
    return new Response("Invalid request body", { status: 400 });
  }

  // The session of the visitor decides, and not the body of the request
  const { isEnabled } = await draftMode();

  try {
    const { url } = await createChannel(body.query, {
      variables: body.variables,
      token: process.env.DATOCMS_READONLY_API_TOKEN,
      includeDrafts: isEnabled,
    });

    return Response.json({ url });
  } catch (error) {
    if (
      error instanceof RequestRefusedError ||
      error instanceof TooManyRequestsError
    ) {
      // The browser tries again after a 429, and stops after another 4xx status
      const retryAfter = error.response.headers.get("Retry-After");

      return new Response(null, {
        status: error.response.status,
        headers: retryAfter ? { "Retry-After": retryAfter } : {},
      });
    }

    throw error;
  }
}
```

In your component, set `channelCreationUrl` to this route:

```js
const { status, error, data } = useQuerySubscription({
  query: "{ allBlogPosts { slug title } }",
  channelCreationUrl: "/api/realtime-subscriptions",
});
```

Some points to know about the route:

- **The route sets the options.** The browser sends only the query and its variables. Give `createChannel()` the same options that your pages use, such as `environment`, `excludeInvalid` and `contentLink`. Make the same access checks too, such as a login: without them, the route gives the content to everyone.
- **Make a new channel for each request.** The browser must open the URL within 15 seconds, and it calls the route again each time it reconnects. Do not cache the response.
- **On another origin**, the CORS policy of the route must allow the `Content-Type` request header, and expose the `Retry-After` response header.

## Initialization options

| prop               | type                                                                                       | required                                          | description                                                                                        | default                              |
| ------------------ | ------------------------------------------------------------------------------------------ | ------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------ |
| enabled            | boolean                                                                                    | :x:                                               | Whether the subscription has to be performed or not                                                | true                                 |
| query              | string \| [`TypedDocumentNode`](https://github.com/dotansimha/graphql-typed-document-node) | :white_check_mark:                                | The GraphQL query to subscribe                                                                     |                                      |
| channelCreationUrl | string                                                                                     | unless `token` or `projectId` is set              | The URL of the [route of your server](#keep-the-api-token-on-your-server) that creates the channel |                                      |
| token              | string                                                                                     | unless `channelCreationUrl` or `projectId` is set | DatoCMS API token to use, in place of `channelCreationUrl` (see below)                             |                                      |
| projectId          | string                                                                                     | unless `channelCreationUrl` or `token` is set     | ID of a public project, to [read it without a token](#reading-a-public-project-without-a-token)    |                                      |
| variables          | Object                                                                                     | :x:                                               | GraphQL variables for the query                                                                    |                                      |
| includeDrafts      | boolean                                                                                    | :x:                                               | If true, draft records will be returned                                                            |                                      |
| excludeInvalid     | boolean                                                                                    | :x:                                               | If true, invalid records will be filtered out                                                      |                                      |
| environment        | string                                                                                     | :x:                                               | The name of the DatoCMS environment where to perform the query (defaults to primary environment)   |                                      |
| contentLink        | `'v1'`, `'vercel-v1'` or `undefined`                                                       | :x:                                               | If true, embed metadata that enable Content Link                                                   |                                      |
| baseEditingUrl     | string                                                                                     | :x:                                               | The base URL of the DatoCMS project                                                                |                                      |
| returnCacheTags    | boolean                                                                                    | :x:                                               | If true, receive the Cache Tags associated with the query                                          |                                      |
| initialData        | Object                                                                                     | :x:                                               | The initial data to use on the first render                                                        |                                      |
| reconnectionPeriod | number                                                                                     | :x:                                               | In case of network errors, the period (in ms) to wait to reconnect                                 | 1000                                 |
| fetcher            | a [fetch-like function](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API)        | :x:                                               | The fetch function to use to perform the registration query                                        | window.fetch                         |
| eventSourceClass   | an [EventSource-like](https://developer.mozilla.org/en-US/docs/Web/API/EventSource) class  | :x:                                               | The EventSource class to use to open up the SSE connection                                         | window.EventSource                   |
| baseUrl            | string                                                                                     | :x:                                               | The base URL to use to perform the query                                                           | `https://graphql-listen.datocms.com` |

With `channelCreationUrl`, the hook does not accept `projectId`, `baseUrl`, or the options that the route sets, such as `includeDrafts`, `environment` and `contentLink`.

`token` is for tests and for client-only apps: with no server, an app cannot keep a token secret.

## Connection status

The `status` property represents the state of the server-sent events connection. It can be one of the following:

- `connecting`: the subscription channel is trying to connect
- `connected`: the channel is open, we're receiving live updates
- `closed`: the channel is closed, until the next attempt to connect or, after a fatal error (ie. an invalid query), permanently

## Error object

| prop     | type   | description                                             |
| -------- | ------ | ------------------------------------------------------- |
| code     | string | The code of the error (ie. `INVALID_QUERY`)             |
| message  | string | An human friendly message explaining the error          |
| response | Object | The raw response returned by the endpoint, if available |

The hook itself gives two codes. With both, the `status` is `closed`:

- `SUBSCRIPTION_NOT_STARTED`: the server refused the request that starts the subscription (a 3xx or 4xx status, but not 429), its response had no channel URL, or the options have no `channelCreationUrl`, no `token` and no `projectId`.
- `SUBSCRIPTION_STOPPED`: the connection dropped, and the server refused the request to reconnect (a 3xx or 4xx status, but not 429). `data` keeps the last content received.

A token or a query that is not valid does not refuse the request: the channel opens, and `error` contains the error that the channel sends, with the `code` `INVALID_QUERY`.

After a network error, a 429 or a 5xx status, the hook tries to connect again, and `error` does not change.

## Example

```js
import React from 'react';
import { useQuerySubscription } from 'react-datocms';

const App: React.FC = () => {
  const { status, error, data } = useQuerySubscription({
    enabled: true,
    query: `
      query AppQuery($first: IntType) {
        allBlogPosts(first: $first) {
          slug
          title
        }
      }`,
    variables: { first: 10 },
    channelCreationUrl: '/api/realtime-subscriptions',
  });

  const statusMessage = {
    connecting: 'Connecting to DatoCMS...',
    connected: 'Connected to DatoCMS, receiving live updates!',
    closed: 'Connection closed',
  };

  return (
    <div>
      <p>Connection status: {statusMessage[status]}</p>
      {error && (
        <div>
          <h1>Error: {error.code}</h1>
          <div>{error.message}</div>
          {error.response && (
            <pre>{JSON.stringify(error.response, null, 2)}</pre>
          )}
        </div>
      )}
      {data && (
        <ul>
          {data.allBlogPosts.map((blogPost) => (
            <li key={blogPost.slug}>{blogPost.title}</li>
          ))}
        </ul>
      )}
    </div>
  );
};
```

## Reading a public project without a token

A public project lets anyone read its published content. Give the ID of the project in `projectId`, with no `token` and no route:

```js
const { status, error, data } = useQuerySubscription({
  query: "{ allBlogPosts { slug title } }",
  projectId: "12345",
});
```

Without a token, the subscription receives only published content, and `includeDrafts` and `contentLink` are not available. For drafts, [use a route of your server](#keep-the-api-token-on-your-server).

## The `fetcher` option

Be careful with how you define the `fetcher` option: use a function that is
defined as a `const` outside of the lexical scope where you're using
`useQuerySubscription`.

If you don't, you could have an infinite render loop, because the function looks
like new at every render of the component. For more info, see
[use-deep-compare-effect](https://github.com/kentcdodds/use-deep-compare-effect?tab=readme-ov-file#usage)
documentation.

The following example is ok:

```js
const fetcher = (baseUrl, { headers, method, body }) => {
  return fetch(baseUrl, {
    headers: {
      ...headers,
      'X-Custom-Header': "that's needed for some reason",
    },
    method,
    body,
  });
};

export default function Home() {
  const { status, error, data } = useQuerySubscription({
    fetcher,
    // Other options here
  });

  return ...
}
```

**This one is not**, because the new function that is generated every time the component is rendered triggers another render:

```js
export default function Home() {
  const { status, error, data } = useQuerySubscription({
    fetcher: (baseUrl, { headers, method, body }) => {
      return fetch(baseUrl, {
        headers: {
          ...headers,
          'X-Custom-Header': "that's needed for some reason",
        },
        method,
        body,
      });
    },
    // Other options here
  });

  return ...
}
```
