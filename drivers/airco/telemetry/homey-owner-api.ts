import {request as requestHttp} from 'node:http';
import {request as requestHttps} from 'node:https';

type OwnerManager = {
  getLocalUrl(): Promise<string>;
  getOwnerApiToken(): Promise<string>;
};

type OwnerSession = {url: URL; token: string};
type Response = {status: number; body: string};

/** Authenticated Homey Web API, local only. Keep the owner token in memory. */
class OwnerApi {
  private session?: Promise<OwnerSession>;

  constructor(private readonly manager: OwnerManager) {}

  private getSession(): Promise<OwnerSession> {
    if (!this.session) {
      const session = Promise.all([
        this.manager.getLocalUrl(),
        this.manager.getOwnerApiToken(),
      ]).then(([url, token]) => {
        const base = new URL(url);
        if (!['http:', 'https:'].includes(base.protocol) || !token)
          throw new Error('Homey local API session unavailable');
        return {url: base, token};
      });
      this.session = session;
      session.catch((): void => {
        if (this.session === session) this.session = undefined;
      });
    }
    return this.session;
  }

  private send(
    session: OwnerSession,
    method: 'GET' | 'PUT',
    path: string,
    data?: unknown,
  ): Promise<Response> {
    const url = new URL('/api' + path, session.url);
    const request = url.protocol === 'https:' ? requestHttps : requestHttp;
    const body = data === undefined ? undefined : JSON.stringify(data);
    return new Promise((resolve, reject) => {
      const req = request(
        url,
        {
          method,
          headers: {
            Authorization: 'Bearer ' + session.token,
            Accept: 'application/json',
            ...(body === undefined
              ? {}
              : {
                  'Content-Type': 'application/json',
                  'Content-Length': Buffer.byteLength(body),
                }),
          },
        },
        response => {
          let text = '';
          response.setEncoding('utf8');
          response.on('data', chunk => {
            text += chunk;
          });
          response.on('error', reject);
          response.on('end', () =>
            resolve({status: response.statusCode || 0, body: text}),
          );
        },
      );
      const timeout = setTimeout(
        () => req.destroy(new Error('Homey Web API request timed out')),
        10000,
      );
      req.on('close', () => clearTimeout(timeout));
      req.on('error', reject);
      req.end(body);
    });
  }

  private async request(
    method: 'GET' | 'PUT',
    path: string,
    body?: unknown,
    retry = true,
  ): Promise<any> {
    const pending = this.getSession();
    const response = await this.send(await pending, method, path, body);
    if (response.status === 401 && retry) {
      // Only retry an explicitly rejected session, never an ambiguous write.
      if (this.session === pending) this.session = undefined;
      return this.request(method, path, body, false);
    }
    if (response.status < 200 || response.status >= 300)
      throw new Error('Homey Web API HTTP ' + response.status);
    return response.body ? JSON.parse(response.body) : undefined;
  }

  get(path: string): Promise<any> {
    return this.request('GET', path);
  }

  put(path: string, body: unknown): Promise<any> {
    return this.request('PUT', path, body);
  }
}

// Reuse the session across indoor units; no owner tokens are persisted.
const ownerApis = new WeakMap<OwnerManager, OwnerApi>();

export function ownerApi(manager: OwnerManager): OwnerApi {
  let api = ownerApis.get(manager);
  if (!api) {
    api = new OwnerApi(manager);
    ownerApis.set(manager, api);
  }
  return api;
}
