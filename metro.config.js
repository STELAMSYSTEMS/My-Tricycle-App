// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Ensure Firebase JS SDK resolves React Native builds cleanly under Hermes
if (config.resolver && Array.isArray(config.resolver.sourceExts)) {
  if (!config.resolver.sourceExts.includes('cjs')) {
    config.resolver.sourceExts.push('cjs');
  }
}
config.resolver.unstable_enablePackageExports = false;

module.exports = config;
