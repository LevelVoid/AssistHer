module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    // Must be last — transforms worklet functions for animations & bottom sheets
    'react-native-reanimated/plugin',
  ],
};
