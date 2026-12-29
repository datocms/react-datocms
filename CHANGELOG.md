# react-datocms

## 8.2.0

### Minor Changes

- 7a6a9fd: Keep the API token on your server, with the `channelCreationUrl` option of `useQuerySubscription`
  
  Set `channelCreationUrl` to a route of your server that calls `createChannel()`
  of `datocms-listen` with the API token, and give no `token`. See
  [Keep the API token on your server](https://github.com/datocms/react-datocms/blob/master/docs/live-real-time-updates.md#keep-the-api-token-on-your-server).
  
  Subscriptions that use a `token` work as before.

### Patch Changes

- 7a6a9fd: Start and stop the subscription when only `enabled` changes
  
  A change of `enabled` had no effect until another option of
  `useQuerySubscription` changed too.
- 7a6a9fd: Report a subscription that the server refuses
  
  When the server refused the request that starts a subscription, the status
  stayed `connecting` and `error` stayed empty. The status is now `closed`, and
  `error` has the code `SUBSCRIPTION_NOT_STARTED`. When the server refuses a
  reconnection, `error` has the code `SUBSCRIPTION_STOPPED`.
- 7a6a9fd: Close the subscription of a component that unmounts before the connection opens
- 7a6a9fd: Close the subscription on unmount also after a reconnection

## 8.1.3

### Patch Changes

- 51e6c24: `require("react-datocms")` and every `require` of a subpath (`react-datocms/seo`,
  `react-datocms/image`, …) threw `ReferenceError: exports is not defined in ES
  module scope` on Node. The CommonJS build in `dist/cjs` now carries its own
  `package.json` with `"type": "commonjs"`, so Node loads it as CommonJS. `import`
  and bundled apps are unaffected.

## 8.1.2

### Patch Changes

- abf5207: Move to `datocms-structured-text` 6.x, so you don't end up with two copies of it
  
  If your app already depends on `datocms-structured-text-utils` 6.x, you have been
  getting a second copy of it — a 5.x one — tucked under react-datocms, because we
  asked for `^5`. Two copies mean a bigger bundle and two versions of types that
  should be one. This release asks for `^6` instead, and the duplicate goes away.
  
  Nothing to do on your side, and nothing changes at runtime: 6.0.0 of these
  packages was a version bump and nothing else, so every type and helper
  react-datocms re-exports is exactly the one it re-exported before.

## [7.2.0] - 2025-02-28

### Added

- Support for inline blocks

## [2.0.1] - 2022-01-05

### Added

- `layout` property to Image component
### Changed

- Default layout is now `intrinsic`, so the image the image will scale the dimensions down for smaller viewports, but maintain the original dimensions for larger viewports

## [1.2.2] - 2020-05-07

### Fixed

- Support for IE11

## [1.2.1] - 2020-03-24

### Fixed

- Hide placeholder base64 when actual image is loaded

## [1.1.2] - 2020-03-18

### Added

- `explicitWidth` prop to specify wheter the image wrapper should explicitely declare the width of the image or keep it fluid

## [1.1.0] - 2020-03-06

### Added

- You can now specify `style` and `imgStyle` props;

### Fixed

- Added `max-width` rule to inner `<img>` element;

### Changed

- Changed the default `display` rule of the component to `inline-block` to better replicate the behaviour of the default `<img>` element;
