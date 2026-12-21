import { getEditionConfig } from "@/config/editions";

export interface SessionizeFetchOptions {
  strict?: boolean;
  cache?: RequestCache;
  signal?: AbortSignal;
}

export async function fetchSessionizeEndpoint<T>(
  year: string | number,
  endpoint: string,
  resourceLabel: string,
  options?: SessionizeFetchOptions
): Promise<T | null> {
  const config = getEditionConfig(year);
  if (!config.sessionizeUrl) {
    return null;
  }

  try {
    const url = `${config.sessionizeUrl}${endpoint}`;
    const response = options?.cache || options?.signal ? await fetch(url, { cache: options.cache, signal: options.signal }) : await fetch(url);
    if (!response.ok) {
      const errorMessage = `Failed to fetch ${resourceLabel} for year ${year}: ${response.statusText}`;
      console.error(errorMessage);
      if (options?.strict) {
        throw new Error(errorMessage);
      }
      return null;
    }

    return (await response.json()) as T;
  } catch (error) {
    console.error(`Error fetching ${resourceLabel} for year ${year}:`, error);
    if (options?.strict) {
      throw error;
    }
    return null;
  }
}
