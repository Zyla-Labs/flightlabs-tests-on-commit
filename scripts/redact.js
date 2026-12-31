// Oculta credenciales en todo lo que sale del CI: JSON y HTML del reporte y consola.
const PLACEHOLDER = '[REDACTED]';
const CHUNK = 20;

// Partes de la key: detectan una key cortada, por ejemplo por un mensaje truncado.
const chunksOf = (key) => {
  const chunks = [];
  for (let i = 0; i + CHUNK <= key.length; i += CHUNK) chunks.push(key.slice(i, i + CHUNK));
  return chunks;
};

const PATTERNS = [
  // access_key=valor en una URL (también con "=" codificado). No toca `access_key=${...}` del código.
  /((?:access_key|api_key)(?:=|%3D))(?!\[REDACTED\])[^\s&"'`<>\\$[\](){}]+/gi,
  // "access_key": "valor" en JSON, con comillas escapadas para JSON o HTML.
  /((?:access_key|api_key)(?:\\*["']|&quot;|&#39;)?\s*:\s*(?:\\*["']|&quot;|&#39;))(?!\[REDACTED\])[^"'&\\]+/gi
];

// Las keys de FlightLabs son JWT: encabezado conocido o dos segmentos seguidos.
const JWT = /eyJ(?:0eXAi|hbGci)[\w-]*(?:\.[\w-]*)*|eyJ[\w-]{10,}\.eyJ[\w-]*(?:\.[\w-]*)*/g;

const createRedactor = (key = '') => {
  const chunks = chunksOf(key);

  const redact = (text) => {
    let out = String(text);
    if (key) {
      out = out.split(key).join(PLACEHOLDER).split(encodeURIComponent(key)).join(PLACEHOLDER);
    }
    out = out.replace(JWT, PLACEHOLDER);
    PATTERNS.forEach((pattern) => {
      out = out.replace(pattern, `$1${PLACEHOLDER}`);
    });
    if (chunks.some((chunk) => out.includes(chunk))) {
      out = out.replace(/[\w.%-]{20,}/g, (token) =>
        chunks.some((chunk) => token.includes(chunk)) ? PLACEHOLDER : token
      );
    }
    return out;
  };

  // Devuelve qué tipo de credencial encontró, nunca el valor.
  const find = (text) => {
    const found = [];
    if (key && (text.includes(key) || text.includes(encodeURIComponent(key)))) found.push('key completa');
    else if (chunks.some((chunk) => text.includes(chunk))) found.push('parte de la key');
    if (text.search(JWT) !== -1) found.push('token JWT');
    if (PATTERNS.some((pattern) => text.search(pattern) !== -1)) found.push('access_key con valor');
    return found;
  };

  return { redact, find };
};

module.exports = { createRedactor, PLACEHOLDER };
