import type { TokenOrProjectIdOptions } from 'datocms-listen';
import React from 'react';
import { render, unmountComponentAtNode } from 'react-dom';
import { act } from 'react-dom/test-utils';
import { type QueryListenerOptions, useQuerySubscription } from '..';

type Credentials = TokenOrProjectIdOptions;

// Renders a component that uses the hook with these credentials, and gives
// the headers of the registration request. The fetcher keeps the request
// open, thus the hook sends no other request.
const registrationHeaders = async (credentials: Credentials) => {
  const fetcher = jest.fn(
    (_input: RequestInfo, _init?: RequestInit) =>
      new Promise<Response>(() => {}),
  );

  const Subscriber = () => {
    useQuerySubscription({
      query: '{ allBlogPosts(first: 1) { title } }',
      fetcher,
      ...credentials,
    });

    return null;
  };

  const container = document.createElement('div');

  await act(async () => {
    render(<Subscriber />, container);
  });

  await act(async () => {
    unmountComponentAtNode(container);
  });

  expect(fetcher).toHaveBeenCalledTimes(1);

  return fetcher.mock.calls[0][1]?.headers;
};

describe('useQuerySubscription', () => {
  describe('the headers of the registration request', () => {
    it('with only a token: sends the Authorization header and no X-Site-Id', async () => {
      expect(await registrationHeaders({ token: 'XXX' })).toStrictEqual({
        Accept: 'application/json',
        Authorization: 'Bearer XXX',
      });
    });

    it('with only a project ID: sends X-Site-Id and no Authorization header', async () => {
      expect(await registrationHeaders({ projectId: '12345' })).toStrictEqual({
        Accept: 'application/json',
        'X-Site-Id': '12345',
      });
    });

    it('with a token and a project ID: sends the two headers', async () => {
      expect(
        await registrationHeaders({ token: 'XXX', projectId: '12345' }),
      ).toStrictEqual({
        Accept: 'application/json',
        Authorization: 'Bearer XXX',
        'X-Site-Id': '12345',
      });
    });
  });

  describe('with no token and no project ID', () => {
    it('returns the closed status and an error, and sends no request', async () => {
      const fetcher = jest.fn(
        (_input: RequestInfo, _init?: RequestInit) =>
          new Promise<Response>(() => {}),
      );
      let result: ReturnType<typeof useQuerySubscription> | undefined;

      const Subscriber = () => {
        // The types refuse options with no token and no project ID.
        result = useQuerySubscription({
          query: '{ allBlogPosts(first: 1) { title } }',
          fetcher,
        } as unknown as QueryListenerOptions<unknown, unknown>);

        return null;
      };

      const container = document.createElement('div');

      await act(async () => {
        render(<Subscriber />, container);
      });

      expect(fetcher).not.toHaveBeenCalled();
      expect(result?.status).toBe('closed');
      expect(result?.data).toBeUndefined();
      expect(result?.error).toStrictEqual({
        code: 'SUBSCRIPTION_NOT_STARTED',
        message: expect.stringContaining('`projectId`'),
        fatal: true,
      });

      await act(async () => {
        unmountComponentAtNode(container);
      });
    });
  });
});

// The compiler checks these values when it runs the tests: a line below
// `@ts-expect-error` must have a type error.
describe('the types of the options', () => {
  const query = '{ allBlogPosts(first: 1) { title } }';

  it('compile', () => {
    const accepted: QueryListenerOptions<unknown, unknown>[] = [
      { query, token: 'XXX' },
      { query, projectId: '12345' },
      { query, token: 'XXX', projectId: '12345' },
      { enabled: false },
      { enabled: false, query },
      { query, token: 'XXX', includeDrafts: true, contentLink: 'v1' },
      { query, projectId: '12345', includeDrafts: false },
    ];

    const refused: QueryListenerOptions<unknown, unknown>[] = [
      // @ts-expect-error no token and no project ID
      { query },
      // @ts-expect-error no token and no project ID
      { query, includeDrafts: true },
      // @ts-expect-error draft records need a token
      { query, projectId: '12345', includeDrafts: true },
      // @ts-expect-error Content Link needs a token
      { query, projectId: '12345', contentLink: 'v1' },
    ];

    expect(accepted).toHaveLength(7);
    expect(refused).toHaveLength(4);
  });
});
