const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Ensina o Metro a tratar arquivos .wasm como assets binários, não como JS/HTML
config.resolver.assetExts = config.resolver.assetExts.filter(ext => ext !== 'wasm');
config.resolver.assetExts.push('wasm');

module.exports = config;
