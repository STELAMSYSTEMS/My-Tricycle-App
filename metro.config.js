// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Ensure Firebase JS SDK resolves CommonJS modules cleanly under Hermes
// while keeping package.json "exports" enabled (required by React Native 0.88 / Expo SDK 58).
if (config.resolver && Array.isArray(config.resolver.sourceExts)) {
  if (!config.resolver.sourceExts.includes('cjs')) {
    config.resolver.sourceExts.push('cjs');
  }
}

module.exports = config;
