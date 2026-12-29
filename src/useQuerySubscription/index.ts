'use client';

import {
  type ChannelErrorData,
  type ConnectionStatus,
  type DistributiveOmit,
  type Options,
  RequestRefusedError,
  type UnsubscribeFn,
  subscribeToQuery,
} from 'datocms-listen';
import { useState } from 'react';
import { useDeepCompareEffectNoCheck as useDeepCompareEffect } from 'use-deep-compare-effect';

export type SubscribeToQueryOptions<QueryResult, QueryVariables> =
  DistributiveOmit<
    Options<QueryResult, QueryVariables>,
    'onStatusChange' | 'onUpdate' | 'onChannelError'
  >;

export type EnabledQueryListenerOptions<QueryResult, QueryVariables> = {
  /** Whether the subscription has to be performed or not */
  enabled?: true;
  /** The initial data to use while the initial request is being performed */
  initialData?: QueryResult;
} & SubscribeToQueryOptions<QueryResult, QueryVariables>;

export type DisabledQueryListenerOptions<QueryResult, QueryVariables> = {
  /** Whether the subscription has to be performed or not */
  enabled: false;
  /** The initial data to use while the initial request is being performed */
  initialData?: QueryResult;
} & Partial<SubscribeToQueryOptions<QueryResult, QueryVariables>>;

export type QueryListenerOptions<QueryResult, QueryVariables> =
  | EnabledQueryListenerOptions<QueryResult, QueryVariables>
  | DisabledQueryListenerOptions<QueryResult, QueryVariables>;

/**
 * Makes the error that the hook returns when the server refuses a request, when
 * the first response has no channel URL, or when the options are not valid.
 *
 * The code is `SUBSCRIPTION_NOT_STARTED` when no channel opened before the
 * error, and `SUBSCRIPTION_STOPPED` when the hook tried to reconnect.
 */
function subscriptionError(
  code: 'SUBSCRIPTION_NOT_STARTED' | 'SUBSCRIPTION_STOPPED',
  error: unknown,
): ChannelErrorData {
  return {
    code,
    message: error instanceof Error ? error.message : String(error),
    fatal: true,
    ...(error && typeof error === 'object' && 'response' in error
      ? { response: error.response }
      : {}),
  };
}

export function useQuerySubscription<
  // biome-ignore lint/suspicious/noExplicitAny: <explanation>
  QueryResult = any,
  // biome-ignore lint/suspicious/noExplicitAny: <explanation>
  QueryVariables = Record<string, any>,
>(options: QueryListenerOptions<QueryResult, QueryVariables>) {
  const { enabled, initialData, ...other } = options;

  const [error, setError] = useState<ChannelErrorData | null>(null);
  const [data, setData] = useState<QueryResult | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>(
    enabled ? 'connecting' : 'closed',
  );

  const subscribeToQueryOptions = other as EnabledQueryListenerOptions<
    QueryResult,
    QueryVariables
  >;

  useDeepCompareEffect(() => {
    if (enabled === false) {
      setStatus('closed');

      return () => {
        // we don't have to perform any uninstall
      };
    }

    let unsubscribe: UnsubscribeFn | null = null;
    // The callbacks can run after the effect stops, until `unsubscribe` is
    // available. They must not change the state then, because a different
    // subscription can own it.
    let active = true;
    let opened = false;

    async function subscribe() {
      try {
        unsubscribe = await subscribeToQuery<QueryResult, QueryVariables>({
          ...subscribeToQueryOptions,
          onStatusChange: (status) => {
            if (!active) {
              return;
            }

            if (status === 'connected') {
              opened = true;
            }

            setStatus(status);
          },
          onUpdate: (updateData) => {
            if (!active) {
              return;
            }

            setError(null);
            setData(updateData.response.data);
          },
          onChannelError: (errorData) => {
            if (!active) {
              return;
            }

            setData(null);
            setError(errorData);
          },
          onError: (event) => {
            if (!active) {
              return;
            }

            // Before a channel opens, `subscribeToQuery` rejects with this
            // error, and the `catch` below reports it.
            if (opened && event.data instanceof RequestRefusedError) {
              setError(subscriptionError('SUBSCRIPTION_STOPPED', event.data));
            }

            subscribeToQueryOptions.onError?.(event);
          },
        });

        // The effect can stop before the channel opens.
        if (!active) {
          unsubscribe();
        }
      } catch (e) {
        if (!active) {
          return;
        }

        setData(null);
        setError(subscriptionError('SUBSCRIPTION_NOT_STARTED', e));
        setStatus('closed');
      }
    }

    subscribe();

    return () => {
      active = false;

      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [enabled !== false, subscribeToQueryOptions]);

  return { error, status, data: data || initialData };
}
