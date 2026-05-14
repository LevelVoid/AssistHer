module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    // WatermelonDB uses @field/@relation decorator syntax (like CoreData @NSManaged)
    // Must come BEFORE reanimated plugin
    ['@babel/plugin-proposal-decorators', {legacy: true}],
    // Must be last — transforms worklet functions for animations & bottom sheets
    'react-native-reanimated/plugin',
  ],
};
