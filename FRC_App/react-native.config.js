const {existsSync} = require('node:fs');
const {join} = require('node:path');

const platforms = {};
if (!existsSync(join(__dirname, 'android', 'app', 'google-services.json'))) {
  platforms.android = null;
}
if (!existsSync(join(__dirname, 'ios', 'FRC', 'GoogleService-Info.plist'))) {
  platforms.ios = null;
}

module.exports = {
  dependencies: {
    '@react-native-firebase/app': {platforms},
    '@react-native-firebase/messaging': {platforms},
  },
};
