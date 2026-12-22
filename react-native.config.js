/**
 * React Native CLI / autolinking exclusions for v1 binary size optimization.
 * Excludes native `llama.rn` runtime C++ binaries when `FEATURES.localSlm.enabled` is false.
 */
module.exports = {
  dependencies: {
    'llama.rn': {
      platforms: {
        android: null,
        ios: null,
      },
    },
  },
};
