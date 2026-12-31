// Uso: node scripts/redact-report.js <carpeta>...
// Oculta las credenciales en los archivos de texto y borra capturas y videos, que no se pueden limpiar.
require('dotenv').config({ quiet: true });
const fs = require('fs');
const { createRedactor } = require('./redact');
const { listFiles, isMedia } = require('./report-files');

const { redact } = createRedactor(process.env.FLIGHTLABS_API_KEY);
let changed = 0;
let removed = 0;

listFiles(process.argv.slice(2)).forEach((file) => {
  if (isMedia(file)) {
    fs.unlinkSync(file);
    removed += 1;
    return;
  }

  const before = fs.readFileSync(file, 'utf8');
  const after = redact(before);
  if (after === before) return;
  if (file.endsWith('.json')) JSON.parse(after);
  fs.writeFileSync(file, after);
  changed += 1;
});

console.log(`Archivos limpiados: ${changed}. Capturas y videos borrados: ${removed}.`);
