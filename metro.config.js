const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// Necessário para 'expo export -p web' gerar pasta 'dist' estática (SDK 51+)
config.web = { output: 'static' };

module.exports = withNativeWind(config, { input: './app/global.css' });
