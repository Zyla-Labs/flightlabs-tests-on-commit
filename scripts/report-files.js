const fs = require('fs');
const path = require('path');

const MEDIA = /\.(png|jpe?g|gif|webp|mp4|webm)$/i;

const walk = (target) => {
  if (!fs.existsSync(target)) return [];
  if (fs.statSync(target).isFile()) return [target];
  return fs.readdirSync(target).flatMap((name) => walk(path.join(target, name)));
};

module.exports = {
  listFiles: (targets) => targets.flatMap(walk),
  isMedia: (file) => MEDIA.test(file)
};
