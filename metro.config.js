const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');
const nodeLibs = require('node-libs-browser');
const path = require('path');

const config = getDefaultConfig(__dirname);

config.resolver.extraNodeModules = {
  ...nodeLibs,
  ...config.resolver.extraNodeModules,
  tty: require.resolve('tty-browserify'),
  os: require.resolve('os-browserify/browser'),
};

// Garante que o Metro observe a pasta do projeto (incluindo node_modules)
// para calcular SHA-1 de arquivos gerados dinamicamente como
// node_modules/react-native-css-interop/.cache/web.css
config.watchFolders = [__dirname];

// Evita que o resolver bloqueie o acesso à pasta de cache do css-interop
config.resolver.blockList = config.resolver.blockList || [];
config.resolver.blockList = config.resolver.blockList.filter(
  (regex) => !regex.toString().includes('react-native-css-interop')
);

module.exports = withNativeWind(config, { input: './app/global.css' });
