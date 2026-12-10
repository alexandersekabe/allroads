import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { createClient } from '@allroads/shared';

const host = Constants.expoConfig?.hostUri?.split(':')[0];
export const baseUrl = process.env.EXPO_PUBLIC_API_URL || `http://${host || 'localhost'}:5000/api`;

export default createClient({
  baseUrl,
  device: 'bakie-mobile',
  storage: {
    get: (key) => AsyncStorage.getItem(`bakie.${key}`),
    set: (key, value) => AsyncStorage.setItem(`bakie.${key}`, value),
    remove: (key) => AsyncStorage.removeItem(`bakie.${key}`),
  },
});
