// Номер сборки из GitHub Actions -> android.versionCode, чтобы каждый APK ставился поверх старого.
module.exports = ({ config }) => {
  const code = parseInt(process.env.ANDROID_VERSION_CODE || '1', 10);
  return { ...config, android: { ...config.android, versionCode: code } };
};
