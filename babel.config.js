module.exports = function(api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      'nativewind/babel', // DEVE vir ANTES de reanimated
      ['react-native-reanimated/plugin', { globals: ['__DEV__'] }],
    ],
  };
};
