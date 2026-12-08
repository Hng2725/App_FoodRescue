const {existsSync, mkdirSync, readFileSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');
const {parseEnv} = require('node:util');

module.exports = function writeRuntime() {
  const root = join(__dirname, '..');
  const source = join(root, '.env');
  const settings = existsSync(source) ? parseEnv(readFileSync(source, 'utf8')) : {};
  const publicKeys = ['API_BASE_URL', 'APP_LINK_ORIGIN', 'GOOGLE_WEB_CLIENT_ID', 'GOOGLE_IOS_CLIENT_ID'];
  const config = Object.fromEntries(publicKeys.map(key => [key, process.env[key] ?? settings[key] ?? '']));
  const directory = join(root, 'src', 'shared', 'config');
  const target = join(directory, 'runtime.generated.json');
  const text = JSON.stringify(config, null, 2) + '\n';
  mkdirSync(directory, {recursive: true});
  if (!existsSync(target) || readFileSync(target, 'utf8') !== text) writeFileSync(target, text);
};

if (require.main === module) module.exports();
