const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');
const nodeLibs = require('node-libs-browser');
const path = require('path');
const fs = require('fs');

// Garante que a pasta de cache do react-native-css-interop e o arquivo web.css existam
// antes do Metro iniciar, evitando erro de SHA-1 no Linux/Vercel
const cacheDir = path.join(__dirname, 'node_modules', 'react-native-css-interop', '.cache');
const cacheFile = path.join(cacheDir, 'web.css');

if (!fs.existsSync(cacheDir)) {
  fs.mkdirSync(cacheDir, { recursive: true });
}
if (!fs.existsSync(cacheFile)) {
  fs.writeFileSync(cacheFile, '');
}

const config = getDefaultConfig(__dirname);

config.resolver.extraNodeModules = {
  ...nodeLibs,
  ...config.resolver.extraNodeModules,
  tty: require.resolve('tty-browserify'),
  os: require.resolve('os-browserify/browser'),
};

// Garante que o Metro observe a pasta do projeto (incluindo node_modules)
// para calcular SHA-1 de arquivos gerados dinamicamente
config.watchFolders = [__dirname];

module.exports = withNativeWind(config, { input: './app/global.css' });
