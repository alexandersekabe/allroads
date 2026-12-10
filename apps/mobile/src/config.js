import Constants from 'expo-constants';

// Resolution order: explicit EXPO_PUBLIC_API_URL, then the Metro host IP
// (the dev laptop on the same Wi-Fi), then localhost for web/emulators.
function resolveApiBaseUrl() {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host || 'localhost'}:5000/api`;
}

export const API_BASE_URL = resolveApiBaseUrl();
