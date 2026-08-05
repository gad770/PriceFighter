const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Disable Hermes for web platform
config.resolver.platforms = ['web', 'ios', 'android'];

module.exports = config;
