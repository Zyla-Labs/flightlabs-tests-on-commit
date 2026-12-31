// Uso: node scripts/check-report.js <carpeta>
// Corta el CI si lo que se va a publicar tiene una credencial. No imprime el valor.
require('dotenv').config({ quiet: true });
const fs = require('fs');
const { createRedactor } = require('./redact');
const { listFiles, isMedia } = require('./report-files');

const key = process.env.FLIGHTLABS_API_KEY;
if (!key) {
  console.error('::error::Falta FLIGHTLABS_API_KEY: sin la key no se puede comprobar el reporte.');
  process.exit(1);
}

const { find } = createRedactor(key);
const files = listFiles(process.argv.slice(2));
if (!files.length) {
  console.error('::error::No hay archivos para revisar.');
  process.exit(1);
}

let failed = false;
files.forEach((file) => {
  const problems = isMedia(file)
    ? ['captura o video, no se puede revisar']
    : find(fs.readFileSync(file, 'utf8'));
  if (!problems.length) return;
  failed = true;
  console.error(`::error::${file}: ${problems.join(', ')}`);
});

if (failed) process.exit(1);
console.log(`Sin credenciales en ${files.length} archivos.`);
