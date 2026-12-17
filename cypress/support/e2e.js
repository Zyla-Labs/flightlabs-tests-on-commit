// 120 requests por minuto: como mucho una cada 500 ms.
const MIN_REQUEST_INTERVAL_MS = 60000 / 120;
// 502 de gateway: 2 reintentos del request, no del test entero.
const TRANSIENT_STATUS = 502;
const MAX_TRANSIENT_RETRIES = 2;
const TRANSIENT_RETRY_DELAY_MS = 1500;

let nextRequestAt = 0;

const currentTest = () => {
  const runnable = cy.state('runnable');
  if (!runnable) return null;
  if (runnable.type === 'test') return runnable;
  if (runnable.ctx && runnable.ctx.currentTest) return runnable.ctx.currentTest;
  return null;
};

const formatRequest = (args) => {
  let method = 'GET';
  let url = '';

  if (typeof args[0] === 'string' && typeof args[1] === 'string') {
    method = args[0];
    url = args[1];
  } else if (typeof args[0] === 'string') {
    url = args[0];
  } else if (args[0] && typeof args[0] === 'object') {
    method = args[0].method || 'GET';
    url = args[0].url || '';
  }

  if (url.startsWith('/')) {
    const base = String(Cypress.config('baseUrl') || '').replace(/\/$/, '');
    url = `${base}${url}`;
  }

  return `${String(method).toUpperCase()} ${url}`;
};

const rememberRequest = (args) => {
  const test = currentTest();
  const entry = { line: formatRequest(args) };

  if (test) {
    if (!test._requests) test._requests = [];
    test._requests.push(entry);
  }

  return entry;
};

const statusOf = (value) => {
  if (!value) return null;
  if (value.status != null) return value.status;
  if (value.response && value.response.status != null) return value.response.status;
  return null;
};

const trackResponse = (entry, result) =>
  Cypress.Promise.resolve(result).then(
    (response) => {
      const status = statusOf(response);
      if (status != null) entry.line = `${entry.line} -> ${status}`;
      return response;
    },
    (error) => {
      const status = statusOf(error);
      if (status != null) entry.line = `${entry.line} -> ${status}`;
      throw error;
    }
  );

const scheduleSend = (send, extraDelayMs) => {
  const now = Date.now();
  const startAt = Math.max(now, nextRequestAt) + extraDelayMs;
  nextRequestAt = startAt + MIN_REQUEST_INTERVAL_MS;
  const waitMs = startAt - now;

  if (waitMs <= 0) return send();
  return Cypress.Promise.delay(waitMs).then(send);
};

Cypress.Commands.overwrite('request', (originalFn, ...args) => {
  const sendOnce = () => {
    const entry = rememberRequest(args);
    return trackResponse(entry, originalFn(...args));
  };

  const attempt = (tryIndex) => {
    const extraDelayMs = tryIndex === 0 ? 0 : TRANSIENT_RETRY_DELAY_MS;

    return scheduleSend(sendOnce, extraDelayMs).then(
      (response) => {
        if (statusOf(response) !== TRANSIENT_STATUS || tryIndex >= MAX_TRANSIENT_RETRIES) {
          return response;
        }

        Cypress.log({
          name: 'retry',
          message: `502, reintento ${tryIndex + 1}/${MAX_TRANSIENT_RETRIES}`
        });
        return attempt(tryIndex + 1);
      },
      (error) => {
        if (statusOf(error) !== TRANSIENT_STATUS || tryIndex >= MAX_TRANSIENT_RETRIES) {
          throw error;
        }

        Cypress.log({
          name: 'retry',
          message: `502, reintento ${tryIndex + 1}/${MAX_TRANSIENT_RETRIES}`
        });
        return attempt(tryIndex + 1);
      }
    );
  };

  return attempt(0);
});

afterEach(function () {
  const test = this.currentTest;
  if (!test || test.state !== 'failed' || !test._requests || !test._requests.length) return;

  const maxRetries = Cypress.config('retries') || 0;
  const currentRetry = test._currentRetry || 0;
  if (currentRetry < maxRetries) return;

  cy.task(
    'recordFailedRequests',
    {
      spec: Cypress.spec.relative,
      fullTitle: test.fullTitle(),
      requests: test._requests.map((entry) => entry.line)
    },
    { log: false }
  );
});
