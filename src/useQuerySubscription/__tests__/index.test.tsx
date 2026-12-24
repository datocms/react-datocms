import React from 'react';
import { render, unmountComponentAtNode } from 'react-dom';
import { act } from 'react-dom/test-utils';
import { type QueryListenerOptions, useQuerySubscription } from '..';

const query = '{ allBlogPosts(first: 1) { title } }';
const baseUrl = 'https://listen.example.com';
const channelCreationUrl = '/api/realtime-subscriptions';
const projectId = '12345';
const channelUrl = 'https://graphql-listen.datocms.com/channels/foo';

class MockEventSource {
  static readonly CLOSED = 2;
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;

  static instances: MockEventSource[] = [];

  readyState = MockEventSource.OPEN;
  listeners: Record<string, (event: unknown) => void> = {};
  close = jest.fn(() => {
    this.readyState = MockEventSource.CLOSED;
  });

  constructor(public url: string) {
    MockEventSource.instances.push(this);
  }

  addEventListener(name: string, listener: (event: unknown) => void) {
    this.listeners[name] = listener;
  }

  emit(name: string, data?: unknown) {
    this.listeners[name]({ data: JSON.stringify(data) });
  }
}

// Gives one status to each request. The last status is for all the next requests.
const makeFetcher = (...statuses: number[]) =>
  jest.fn(
    async (_input: RequestInfo, _init?: RequestInit) =>
      ({
        status: (statuses.length > 1 ? statuses.shift() : statuses[0]) ?? 200,
        statusText: '',
        headers: new Headers({ 'Content-Type': 'application/json' }),
        json: async () => ({ url: channelUrl }),
      }) as Response,
  );

type Credentials =
  | { token: string; projectId?: string; baseUrl?: string }
  | { projectId: string }
  | { channelCreationUrl: string };

describe('useQuerySubscription', () => {
  const container = document.createElement('div');

  let result: ReturnType<typeof useQuerySubscription>;

  const Subscriber = (props: {
    options: QueryListenerOptions<unknown, unknown>;
  }) => {
    result = useQuerySubscription(props.options);

    return null;
  };

  const renderHook = async (
    options: QueryListenerOptions<unknown, unknown>,
  ) => {
    await act(async () => {
      render(<Subscriber options={options} />, container);
    });
  };

  const subscribe = async (
    credentials: Credentials,
    fetcher = makeFetcher(),
  ) => {
    await renderHook({
      query,
      variables: { first: 1 },
      fetcher,
      eventSourceClass: MockEventSource as unknown as typeof window.EventSource,
      ...credentials,
    });

    return fetcher;
  };

  beforeEach(() => {
    MockEventSource.instances = [];
  });

  afterEach(async () => {
    await act(async () => {
      unmountComponentAtNode(container);
    });
  });

  it('with only a token: sends the token to DatoCMS', async () => {
    const fetcher = await subscribe({ token: 'XXX' });

    expect(fetcher).toHaveBeenCalledTimes(1);

    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe('https://graphql-listen.datocms.com');
    expect(init?.headers).toStrictEqual({
      Accept: 'application/json',
      Authorization: 'Bearer XXX',
    });
  });

  it('with a token and a base URL: sends the token to the base URL', async () => {
    const fetcher = await subscribe({ token: 'XXX', baseUrl });

    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe(baseUrl);
    expect(init?.headers).toHaveProperty('Authorization', 'Bearer XXX');
  });

  it('with only a project ID: sends X-Site-Id and no Authorization header', async () => {
    const fetcher = await subscribe({ projectId });

    expect(fetcher).toHaveBeenCalledTimes(1);

    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe('https://graphql-listen.datocms.com');
    expect(init?.headers).toStrictEqual({
      Accept: 'application/json',
      'X-Site-Id': projectId,
    });
  });

  it('with a token and a project ID: sends the two headers', async () => {
    const fetcher = await subscribe({ token: 'XXX', projectId });

    expect(fetcher.mock.calls[0][1]?.headers).toStrictEqual({
      Accept: 'application/json',
      Authorization: 'Bearer XXX',
      'X-Site-Id': projectId,
    });
  });

  it('with a channel creation URL: sends only the query and the variables', async () => {
    const fetcher = await subscribe({ channelCreationUrl });

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(channelCreationUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { first: 1 } }),
    });
  });

  it('with a channel creation URL: receives the updates of the channel', async () => {
    await subscribe({ channelCreationUrl });

    expect(MockEventSource.instances).toHaveLength(1);

    const [eventSource] = MockEventSource.instances;
    expect(eventSource.url).toBe(channelUrl);

    const data = { allBlogPosts: [{ title: 'Hello' }] };

    await act(async () => {
      eventSource.emit('open');
      eventSource.emit('update', { response: { data } });
    });

    expect(result).toEqual({ status: 'connected', error: null, data });

    await act(async () => {
      unmountComponentAtNode(container);
    });

    expect(eventSource.close).toHaveBeenCalled();
  });

  it('with a 401 from the route: returns the closed status and an error', async () => {
    const fetcher = await subscribe({ channelCreationUrl }, makeFetcher(401));

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(MockEventSource.instances).toHaveLength(0);
    expect(result).toEqual({
      status: 'closed',
      data: undefined,
      error: {
        code: 'SUBSCRIPTION_NOT_STARTED',
        message: expect.stringContaining('401'),
        fatal: true,
        response: expect.objectContaining({ status: 401 }),
      },
    });
  });

  // The library checks the state of the channel every 300 ms.
  const dropConnection = async (eventSource: MockEventSource) => {
    await act(async () => {
      eventSource.readyState = MockEventSource.CLOSED;
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
  };

  const eventSourceClass =
    MockEventSource as unknown as typeof window.EventSource;

  describe('after the connection drops', () => {
    const data = { allBlogPosts: [{ title: 'Hello' }] };

    const connectAndDrop = async (
      fetcher: ReturnType<typeof makeFetcher>,
      onError?: (event: MessageEvent) => void,
    ) => {
      await renderHook({
        query,
        channelCreationUrl,
        fetcher,
        reconnectionPeriod: 10,
        eventSourceClass,
        onError,
      });

      const [eventSource] = MockEventSource.instances;

      await act(async () => {
        eventSource.emit('open');
        eventSource.emit('update', { response: { data } });
      });

      expect(result.status).toBe('connected');

      await dropConnection(eventSource);
    };

    it('with a refused request: returns the closed status and an error, and keeps the data', async () => {
      const fetcher = makeFetcher(200, 401);
      const onError = jest.fn();

      await connectAndDrop(fetcher, onError);

      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(MockEventSource.instances).toHaveLength(1);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(result).toEqual({
        status: 'closed',
        data,
        error: {
          code: 'SUBSCRIPTION_STOPPED',
          message: expect.stringContaining('401'),
          fatal: true,
          response: expect.objectContaining({ status: 401 }),
        },
      });
    });

    it.each([429, 500])(
      'with a %d status: connects again, and returns no error',
      async (status) => {
        const fetcher = makeFetcher(200, status, 200);
        const onError = jest.fn();

        await connectAndDrop(fetcher, onError);

        expect(fetcher).toHaveBeenCalledTimes(3);
        expect(onError).toHaveBeenCalledTimes(1);
        expect(MockEventSource.instances).toHaveLength(2);
        expect(result.error).toBeNull();
      },
    );

    it('closes the new channel on unmount', async () => {
      await connectAndDrop(makeFetcher());

      const [, newEventSource] = MockEventSource.instances;

      await act(async () => {
        newEventSource.emit('open');
      });

      expect(result.status).toBe('connected');

      await act(async () => {
        unmountComponentAtNode(container);
      });

      expect(newEventSource.close).toHaveBeenCalled();
    });
  });

  describe('when the effect stops before the channel opens', () => {
    const options = { query, channelCreationUrl, eventSourceClass };

    // React logs an error when a component that is not mounted sets its state.
    let consoleError: jest.SpyInstance;

    beforeEach(() => {
      consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
      expect(consoleError).not.toHaveBeenCalled();
      consoleError.mockRestore();
    });

    it('on unmount: closes the channel when it opens', async () => {
      await renderHook({ ...options, fetcher: makeFetcher() });

      const [eventSource] = MockEventSource.instances;

      await act(async () => {
        unmountComponentAtNode(container);
      });

      await act(async () => {
        eventSource.emit('open');
      });

      expect(eventSource.close).toHaveBeenCalled();
    });

    it('on unmount: ignores a request that the server refuses later', async () => {
      let respond: (response: Response) => void = () => {};
      const response = await makeFetcher(401)('');

      await renderHook({
        ...options,
        fetcher: () =>
          new Promise<Response>((resolve) => {
            respond = resolve;
          }),
      });

      await act(async () => {
        unmountComponentAtNode(container);
      });

      await act(async () => {
        respond(response);
      });

      expect(MockEventSource.instances).toHaveLength(0);
    });

    it('on a change of the options: uses only the new subscription', async () => {
      const fetcher = makeFetcher();

      await renderHook({ ...options, fetcher });
      await renderHook({
        ...options,
        fetcher,
        query: '{ allPages { title } }',
      });

      const [oldEventSource, newEventSource] = MockEventSource.instances;

      await act(async () => {
        oldEventSource.emit('update', { response: { data: 'old' } });
        oldEventSource.emit('open');
      });

      expect(oldEventSource.close).toHaveBeenCalled();
      expect(newEventSource.close).not.toHaveBeenCalled();
      expect(result).toEqual({
        status: 'connecting',
        error: null,
        data: undefined,
      });

      await act(async () => {
        newEventSource.emit('open');
        newEventSource.emit('update', { response: { data: 'new' } });
      });

      expect(result).toEqual({ status: 'connected', error: null, data: 'new' });
    });

    it('on `enabled: false`: closes the channel when it opens', async () => {
      const fetcher = makeFetcher();

      await renderHook({ ...options, fetcher });
      await renderHook({ ...options, fetcher, enabled: false });

      const [eventSource] = MockEventSource.instances;

      expect(result.status).toBe('closed');

      await act(async () => {
        eventSource.emit('open');
      });

      expect(eventSource.close).toHaveBeenCalled();
      expect(result.status).toBe('closed');
    });
  });

  it('subscribes when `enabled` changes from false to true', async () => {
    const fetcher = makeFetcher();
    const options = { query, channelCreationUrl, fetcher, eventSourceClass };

    await renderHook({ ...options, enabled: false });
    expect(fetcher).not.toHaveBeenCalled();

    await renderHook({ ...options, enabled: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.status).toBe('connecting');
  });

  it('with a first response that has no channel URL: returns the closed status and an error', async () => {
    const response = {
      ...(await makeFetcher()('')),
      json: async () => ({}),
    } as Response;
    const fetcher = makeFetcher();
    fetcher.mockResolvedValue(response);

    await subscribe({ channelCreationUrl }, fetcher);

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(MockEventSource.instances).toHaveLength(0);
    expect(result).toEqual({
      status: 'closed',
      data: undefined,
      error: {
        code: 'SUBSCRIPTION_NOT_STARTED',
        message: expect.any(String),
        fatal: true,
        response,
      },
    });
  });

  it('with a 429 on the first request: tries again, and returns no error', async () => {
    const fetcher = makeFetcher(429, 200);

    await renderHook({
      query,
      channelCreationUrl,
      fetcher,
      reconnectionPeriod: 10,
      eventSourceClass,
    });

    expect(result).toEqual({ status: 'closed', error: null, data: undefined });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(result.status).toBe('connecting');

    await act(async () => {
      MockEventSource.instances[0].emit('open');
    });

    expect(result).toEqual({
      status: 'connected',
      error: null,
      data: undefined,
    });
  });

  it('with no token, no project ID and no channel creation URL: returns an error, and sends no request', async () => {
    const fetcher = makeFetcher();

    // The types refuse these options.
    await renderHook({ query, fetcher } as unknown as QueryListenerOptions<
      unknown,
      unknown
    >);

    expect(fetcher).not.toHaveBeenCalled();
    expect(result.status).toBe('closed');
    expect(result.error).toStrictEqual({
      code: 'SUBSCRIPTION_NOT_STARTED',
      message: expect.stringContaining('`channelCreationUrl`'),
      fatal: true,
    });
  });

  it('with `enabled: false`: sends no request', async () => {
    const fetcher = makeFetcher();

    await renderHook({ enabled: false, query, channelCreationUrl, fetcher });

    expect(fetcher).not.toHaveBeenCalled();
    expect(result.status).toBe('closed');
  });
});

// The compiler checks this code when it runs the tests: a line below
// `@ts-expect-error` must have a type error.
describe('the types of the options', () => {
  const maybeToken = undefined as string | undefined;

  it('require a token, a project ID or a channel creation URL', () => {
    const accepted: QueryListenerOptions<unknown, unknown>[] = [
      { query, token: 'XXX' },
      { query, token: 'XXX', baseUrl, includeDrafts: true },
      { query, channelCreationUrl },
      { query, projectId },
      { query, projectId, baseUrl, includeDrafts: false },
      { query, token: 'XXX', projectId, includeDrafts: true },
      { query, token: maybeToken, projectId },
      { enabled: false },
      { enabled: false, query },
      { enabled: false, query, token: maybeToken },
    ];

    const refused: QueryListenerOptions<unknown, unknown>[] = [
      // @ts-expect-error no token, no project ID and no channel creation URL
      { query },
      // @ts-expect-error the token is possibly undefined
      { query, token: maybeToken },
      // @ts-expect-error a base URL needs a token
      { query, baseUrl },
      // @ts-expect-error the two modes exclude each other
      { query, token: 'XXX', channelCreationUrl },
      // @ts-expect-error the two modes exclude each other
      { query, projectId, channelCreationUrl },
      // @ts-expect-error draft records need a token
      { query, projectId, includeDrafts: true },
      // @ts-expect-error Content Link needs a token
      { query, projectId, contentLink: 'v1' },
      // @ts-expect-error the route sets the base URL
      { query, channelCreationUrl, baseUrl },
      // @ts-expect-error the route sets the header options
      { query, channelCreationUrl, includeDrafts: true },
    ];

    expect(accepted).toHaveLength(10);
    expect(refused).toHaveLength(9);
  });
});
