import type { APIRequestContext, APIResponse } from '@playwright/test';

export interface CoinSummary {
  id: string;
  country: string;
  denomination: string;
  year: number;
  mintMark: string;
  variety: string;
  name: string;
}

export interface Account {
  email: string;
  password: string;
  accessToken: string;
}

/**
 * Direct API calls for the steps a test is not about (making an account, a set, an owned coin).
 * They go through Playwright's `request`, so they carry the test's X-Forwarded-For address.
 * Every non-2xx answer throws, and a 5xx is also recorded as a problem for the test.
 */
export class Api {
  constructor(
    private readonly request: APIRequestContext,
    private readonly baseUrl: string,
    private readonly problems: string[],
  ) {}

  private async send<T>(
    method: 'GET' | 'POST' | 'PATCH',
    path: string,
    options: { token?: string; data?: unknown } = {},
  ): Promise<T> {
    const response: APIResponse = await this.request.fetch(`${this.baseUrl}${path}`, {
      method,
      headers: options.token ? { Authorization: `Bearer ${options.token}` } : {},
      data: options.data,
    });
    if (response.status() >= 500) {
      this.problems.push(
        `${response.status()} from ${method} ${this.baseUrl}${path} (direct call)`,
      );
    }
    if (!response.ok()) {
      throw new Error(`${method} ${path} answered ${response.status()}: ${await response.text()}`);
    }
    return (response.status() === 204 ? undefined : await response.json()) as T;
  }

  /** The raw answer, for checks on the status itself (rate limits). */
  rawPost(path: string, data: unknown): Promise<APIResponse> {
    return this.request.post(`${this.baseUrl}${path}`, { data });
  }

  /** Creates an account without signing in (one register request). */
  async register(email: string, password: string): Promise<void> {
    await this.send('POST', '/auth/register', { data: { email, password } });
  }

  /** Creates an account and signs in (a register and a login request). */
  async signUp(email: string, password: string): Promise<Account> {
    await this.register(email, password);
    const { accessToken } = await this.send<{ accessToken: string }>('POST', '/auth/login', {
      data: { email, password },
    });
    return { email, password, accessToken };
  }

  async canonicalSetId(name: string): Promise<string> {
    const sets = await this.send<Array<{ id: string; name: string }>>('GET', '/sets/canonical');
    const found = sets.find((set) => set.name === name);
    if (!found) throw new Error(`No curated checklist named "${name}"`);
    return found.id;
  }

  /** Approved catalog coins matching the query, e.g. `country=Ukraine&denomination=10 Hryvnias`. */
  async catalog(query: Record<string, string>): Promise<CoinSummary[]> {
    const params = new URLSearchParams({ ...query, limit: '100', page: '1' });
    const page = await this.send<{ items: CoinSummary[] }>('GET', `/catalog?${params}`);
    return page.items;
  }

  async createSet(
    account: Account,
    name: string,
    cloneFrom?: { type: 'canonical' | 'user'; id: string },
  ): Promise<{ id: string; name: string }> {
    return this.send('POST', '/sets', { token: account.accessToken, data: { name, cloneFrom } });
  }

  async addCoins(account: Account, setId: string, coinIds: string[]): Promise<void> {
    await this.send('PATCH', `/sets/${setId}/coins`, {
      token: account.accessToken,
      data: { add: coinIds },
    });
  }

  async setOwned(account: Account, coinIds: string[], owned: boolean): Promise<void> {
    await this.send('PATCH', '/collection', {
      token: account.accessToken,
      data: { coinIds, owned },
    });
  }

  async ownedCoinIds(account: Account): Promise<string[]> {
    const rows = await this.send<Array<{ coinId: string }>>('GET', '/collection', {
      token: account.accessToken,
    });
    return rows.map((row) => row.coinId);
  }
}
