const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const {join} = require('node:path');
require('./scripts/write-runtime.cjs')();

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const defaults = getDefaultConfig(__dirname);
const config = {
  maxWorkers: 4,
  resolver: {
    resolveRequest(context, moduleName, platform) {
      const icon = /^@frc-icons\/([a-z0-9-]+)$/.exec(moduleName);
      if (icon) {
        // Resolve individual Lucide files so Metro does not load the whole icon catalog.
        return {type: 'sourceFile', filePath: join(__dirname, 'node_modules', 'lucide-react-native', 'dist', 'esm', 'icons', icon[1] + '.js')};
      }
      return context.resolveRequest(context, moduleName, platform);
    },
    blockList: [
      ...[].concat(defaults.resolver.blockList),
      /(?:^|[/\\])(?:\.npm-cache|coverage|\.git)(?:[/\\]|$)/,
      /(?:^|[/\\])(?:android|ios)[/\\](?:app[/\\])?(?:build|\.cxx|\.gradle|Pods)(?:[/\\]|$)/,
    ],
  },
};

module.exports = mergeConfig(defaults, config);
