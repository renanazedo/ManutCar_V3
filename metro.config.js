const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');
const nodeLibs = require('node-libs-browser');

const config = getDefaultConfig(__dirname);

config.resolver.extraNodeModules = {
  ...nodeLibs,
  ...config.resolver.extraNodeModules,
  tty: require.resolve('tty-browserify'),
  os: require.resolve('os-browserify/browser'),
};

module.exports = withNativeWind(config, { input: './app/global.css' });
