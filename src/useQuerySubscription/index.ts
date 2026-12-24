'use client';

import {
  type ChannelErrorData,
  type ConnectionStatus,
  type DistributiveOmit,
  type Options,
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
 * Makes the error that the hook returns when `subscribeToQuery` rejects, for
 * example when the options have no `token` and no `projectId`, or when the
 * server refuses the registration request with a 4xx status.
 */
function subscriptionNotStartedError(error: unknown): ChannelErrorData {
  return {
    code: 'SUBSCRIPTION_NOT_STARTED',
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
    let active = true;

    async function subscribe() {
      try {
        unsubscribe = await subscribeToQuery<QueryResult, QueryVariables>({
          ...subscribeToQueryOptions,
          onStatusChange: (status) => {
            setStatus(status);
          },
          onUpdate: (updateData) => {
            setError(null);
            setData(updateData.response.data);
          },
          onChannelError: (errorData) => {
            setData(null);
            setError(errorData);
          },
        });
      } catch (e) {
        // The subscription did not start. Ignore the error if the effect
        // stopped, because a different subscription can own the state.
        if (!active) {
          return;
        }

        setData(null);
        setError(subscriptionNotStartedError(e));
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
  }, [subscribeToQueryOptions]);

  return { error, status, data: data || initialData };
}
