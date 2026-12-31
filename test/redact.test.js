const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { createRedactor } = require('../scripts/redact');

const root = path.join(__dirname, '..');
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
// Key inventada, con la forma de las reales.
const KEY = [
  b64({ typ: 'JWT', alg: 'RS256' }),
  b64({ aud: '1', jti: 'f'.repeat(80), sub: '0' }),
  'Fake-Signature_'.repeat(20)
].join('.');
const env = { ...process.env, FLIGHTLABS_API_KEY: KEY };
const { redact, find } = createRedactor(KEY);

const run = (script, args, options = {}) =>
  spawnSync(process.execPath, [path.join(root, 'scripts', script), ...args], {
    env,
    encoding: 'utf8',
    ...options
  });

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'report-'));

const url = `https://www.goflightlabs.com/flight?access_key=${KEY}&flight_number=LH811`;
const report = () => ({
  stats: { suites: 1, tests: 1, passes: 0, pending: 0, failures: 1, start: '2026-01-01T00:00:00Z', end: '2026-01-01T00:00:01Z', duration: 1, testsRegistered: 1, passPercent: 0, pendingPercent: 0, other: 0, hasOther: false, skipped: 0, hasSkipped: false },
  results: [{
    uuid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', title: '', fullFile: 'x.cy.js', file: 'x.cy.js', beforeHooks: [], afterHooks: [], passes: [], failures: ['cccccccc-cccc-4ccc-8ccc-cccccccccccc'], pending: [], skipped: [], duration: 1, root: true, rootEmpty: true, _timeout: 2000, tests: [],
    suites: [{
      uuid: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', title: 'Suite', fullFile: '', file: '', beforeHooks: [], afterHooks: [], suites: [], passes: [], failures: ['cccccccc-cccc-4ccc-8ccc-cccccccccccc'], pending: [], skipped: [], duration: 1, root: false, rootEmpty: false, _timeout: 2000,
      tests: [{
        title: 'falla', fullTitle: 'Suite falla', timedOut: null, duration: 1, state: 'failed', speed: null, pass: false, fail: true, pending: false, isHook: false, skipped: false, uuid: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', parentUUID: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        context: JSON.stringify([{ title: 'request', value: `GET ${url} -> 503` }]),
        code: 'cy.request({ url: `/flight?access_key=${getFlightlabsApiKey()}&flight_number=LH811` })',
        err: { message: `cy.request() failed on: ${url}`, estack: `Error: URL: ${url}\n    at x`, diff: `- "access_key": "${KEY}"` }
      }]
    }]
  }],
  meta: { mocha: { version: '7' }, mochawesome: { options: {}, version: '7' }, marge: { options: {}, version: '6' } }
});

test('oculta la key en URL, JSON, HTML y truncada', () => {
  const samples = [
    url,
    encodeURIComponent(url),
    JSON.stringify({ access_key: KEY }),
    JSON.stringify(JSON.stringify({ access_key: KEY })),
    `{&quot;access_key&quot;:&quot;${KEY}&quot;}`,
    `Authorization: Bearer ${KEY}`,
    `access_key=${KEY.slice(0, 30)}...`,
    `cola: ${KEY.slice(-60)}`
  ];
  samples.forEach((sample) => {
    assert.notDeepStrictEqual(find(sample), []);
    const clean = redact(sample);
    assert.deepStrictEqual(find(clean), []);
    assert.ok(!clean.includes(KEY.slice(-20)));
  });
  assert.match(redact(url), /access_key=\[REDACTED\]&flight_number=LH811$/);
});

test('oculta una key que no es la del CI', () => {
  const other = createRedactor('otra-key-del-ci-sin-relacion-1234567890');
  assert.deepStrictEqual(other.find(other.redact(url)), []);
  assert.notDeepStrictEqual(other.find(url), []);
});

test('no toca el código de los tests', () => {
  const code = 'url: `/flight?access_key=${getFlightlabsApiKey()}&x=1`; new URLSearchParams({ access_key: getFlightlabsApiKey() })';
  assert.strictEqual(redact(code), code);
  assert.deepStrictEqual(find(code), []);
});

test('el reporte HTML sale sin la key y el check frena el que la tiene', () => {
  const dir = tmp();
  const json = path.join(dir, 'mochawesome-final.json');
  const marge = (out) => {
    const result = spawnSync(process.execPath, [require.resolve('mochawesome-report-generator/bin/cli.js'), json, '-f', 'index', '-o', out, '--inline'], { encoding: 'utf8' });
    assert.strictEqual(result.status, 0, 'marge falló');
  };
  fs.writeFileSync(json, JSON.stringify(report()));
  fs.writeFileSync(path.join(dir, 'captura.png'), 'x');

  const dirty = path.join(dir, 'sucio');
  marge(dirty);
  const blocked = run('check-report.js', [dirty]);
  assert.strictEqual(blocked.status, 1);
  assert.ok(!(blocked.stdout + blocked.stderr).includes(KEY.slice(0, 20)), 'el check no imprime la key');
  fs.rmSync(dirty, { recursive: true });

  assert.strictEqual(run('redact-report.js', [dir]).status, 0);
  assert.ok(!fs.existsSync(path.join(dir, 'captura.png')));

  const clean = path.join(dir, 'limpio');
  marge(clean);
  const html = fs.readFileSync(path.join(clean, 'index.html'), 'utf8');
  assert.ok(html.includes('[REDACTED]'));
  assert.ok(!html.includes(KEY.slice(-20)));
  const passed = run('check-report.js', [clean]);
  assert.strictEqual(passed.status, 0, passed.stderr);
  fs.rmSync(dir, { recursive: true });
});

test('el check falla con capturas, sin archivos o sin la key', () => {
  const dir = tmp();
  assert.strictEqual(run('check-report.js', [dir]).status, 1);
  fs.writeFileSync(path.join(dir, 'a.txt'), 'ok');
  assert.strictEqual(run('check-report.js', [dir]).status, 0);
  assert.strictEqual(run('check-report.js', [dir], { env: { ...env, FLIGHTLABS_API_KEY: '' } }).status, 1);
  fs.writeFileSync(path.join(dir, 'a.png'), 'x');
  assert.strictEqual(run('check-report.js', [dir]).status, 1);
  fs.rmSync(dir, { recursive: true });
});

test('la consola sale filtrada', () => {
  const result = run('redact-stream.js', [], { input: `antes\nGET ${url}\ndespues\n` });
  assert.ok(!result.stdout.includes(KEY.slice(-20)));
  assert.match(result.stdout, /^antes\nGET .*\[REDACTED\]&flight_number=LH811\ndespues\n$/);
});
