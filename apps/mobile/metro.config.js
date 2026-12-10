const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// packages/shared is outside this app, so Metro has to watch and resolve it explicitly.
const shared = path.resolve(__dirname, '../../packages/shared');
config.watchFolders = [...(config.watchFolders || []), shared];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];

module.exports = config;
