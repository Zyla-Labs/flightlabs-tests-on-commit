// Filtra la consola línea por línea: comando 2>&1 | node scripts/redact-stream.js
const readline = require('readline');
const { createRedactor } = require('./redact');

const { redact } = createRedactor(process.env.FLIGHTLABS_API_KEY);
readline
  .createInterface({ input: process.stdin, crlfDelay: Infinity })
  .on('line', (line) => process.stdout.write(`${redact(line)}\n`));
