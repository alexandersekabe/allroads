import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@allroads/shared';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { API_BASE_URL } from './config';

// Same auth client as the web app; only the storage differs.
export const client = createClient({
  baseUrl: API_BASE_URL,
  device: 'mobile',
  storage: {
    get: (k) => AsyncStorage.getItem(k),
    set: (k, v) => AsyncStorage.setItem(k, v),
    remove: (k) => AsyncStorage.removeItem(k),
  },
});

const SessionContext = createContext(null);

export const useSession = () => useContext(SessionContext);

export function SessionProvider({ children }) {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const unsubscribe = client.subscribe(setSession);
    client.load()
      .then((s) => {
        // Drop a stored session the server no longer accepts; the client clears it if refresh fails.
        if (s) client.authed('GET', '/auth/me').catch(() => {});
      })
      .finally(() => setReady(true));
    return unsubscribe;
  }, []);

  const value = useMemo(() => ({
    session,
    ready,
    authed: client.authed,
    updateUser: client.updateUser,
    request: client.request,
    login: client.login,
    register: client.register,
    logout: client.logout,
  }), [session, ready]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
