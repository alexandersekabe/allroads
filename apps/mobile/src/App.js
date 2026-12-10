import React, { useState } from 'react';
import { ActivityIndicator, Image, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import HomeScreen from './screens/HomeScreen';
import RideScreen from './screens/RideScreen';
import InboxScreen from './screens/InboxScreen';
import BakkieScreen from './screens/BakkieScreen';
import AreasScreen from './screens/AreasScreen';
import AuthScreen from './screens/AuthScreen';
import AccountScreen from './screens/AccountScreen';
import DriverScreen from './screens/DriverScreen';
import OwnerScreen from './screens/OwnerScreen';
import { SessionProvider, useSession } from './session';
import { colors } from './theme';

const SCREENS = {
  areas: AreasScreen,
  home: HomeScreen,
  ride: RideScreen,
  inbox: InboxScreen,
  bakkie_board: (props) => <RideScreen {...props} fixedType="bakkie" />,
  bakkie_directory: BakkieScreen,
  account: AccountScreen,
  driver: DriverScreen,
  owner: OwnerScreen,
};

const TABS = [
  { screen: 'home', icon: '🏠', label: 'Home' },
  { screen: 'ride', icon: '🚐', label: 'Ride' },
  { screen: 'bakkie_board', icon: '🛻', label: 'Bakkie' },
  { screen: 'account', icon: '👤', label: 'Account' },
];

function Root() {
  const { session, ready } = useSession();
  const [screen, setScreen] = useState('home');
  const Screen = SCREENS[screen];

  if (!ready) return <ActivityIndicator style={{ flex: 1 }} color={colors.primary} />;
  // Login is always the first screen; tabs only exist once signed in.
  if (!session) return (
    <>
      <View style={styles.header}>
        <Image source={require('../assets/logo.png')} style={styles.logo} resizeMode="contain" accessibilityLabel="MyRoad - Load and Ride" />
      </View>
      <AuthScreen />
    </>
  );
  const name = session.user?.full_name || ''
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?'
  return (
    <>
      <View style={styles.header}>
        <Image source={require('../assets/logo.png')} style={styles.logo} resizeMode="contain" accessibilityLabel="MyRoad - Load and Ride" />
        <TouchableOpacity style={styles.initials} onPress={() => setScreen('account')} accessibilityRole="button" accessibilityLabel="Account">
          <Text style={styles.initialsText}>{initials}</Text>
        </TouchableOpacity>
      </View>
      <View style={{ flex: 1 }}>
        <Screen navigate={setScreen} goHome={() => setScreen('home')} />
      </View>
      <View style={styles.tabBar}>
        {TABS.map((t) => {
          const active = screen === t.screen;
          return (
            <TouchableOpacity
              key={t.screen}
              style={styles.tab}
              onPress={() => setScreen(t.screen)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.tabIcon, !active && styles.tabInactive]}>{t.icon}</Text>
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{t.label}</Text>
              {active && <View style={styles.tabDot} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.bg} />
        <SessionProvider>
          <Root />
        </SessionProvider>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingVertical: 14, alignItems: 'center', backgroundColor: colors.card,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  logo: { width: 150, height: 55 },
  initials: {
    position: 'absolute', right: 14, top: 22, width: 38, height: 38, borderRadius: 19,
    borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center',
  },
  initialsText: { color: colors.primary, fontWeight: '800', fontSize: 14 },
  tabBar: {
    flexDirection: 'row', backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border,
    paddingTop: 8, paddingBottom: 6,
  },
  tab: { flex: 1, alignItems: 'center' },
  tabIcon: { fontSize: 22 },
  tabInactive: { opacity: 0.45 },
  tabLabel: { fontSize: 11, color: '#777', marginTop: 2 },
  tabLabelActive: { color: colors.primary, fontWeight: '700' },
  tabDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.accent, marginTop: 2 },
});
