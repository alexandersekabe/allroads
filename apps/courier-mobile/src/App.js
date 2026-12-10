import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import client from './session';
import DriverApplication from './DriverApplication';
import HomeContent from './HomeContent';
import { Drivers, MyParcels, Send, Track } from './Parcels';

function Auth({ onClose }) {
  const [registering, setRegistering] = useState(false);
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const update = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));

  async function submit() {
    setBusy(true);
    setError('');
    try {
      if (registering) await client.register({ ...form, full_name: form.full_name.trim(), email: form.email.trim(), phone: form.phone.trim(), country_iso2: 'ZA' });
      else await client.login(form.email.trim(), form.password);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.auth} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={onClose} accessibilityRole="button"><Text style={styles.link}>← Back</Text></TouchableOpacity>
        <Text style={styles.eyebrow}>YOUR ACCOUNT</Text>
        <Text style={styles.heading}>{registering ? 'Join Bakie Courier' : 'Welcome back'}</Text>
        <Text style={styles.body}>Use your existing MyRoad account or create one here.</Text>
        {registering && <><Text style={styles.label}>Full name</Text><TextInput style={styles.input} value={form.full_name} onChangeText={update('full_name')} autoComplete="name" /></>}
        <Text style={styles.label}>Email</Text><TextInput style={styles.input} value={form.email} onChangeText={update('email')} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" />
        {registering && <><Text style={styles.label}>Phone (international format)</Text><TextInput style={styles.input} value={form.phone} onChangeText={update('phone')} keyboardType="phone-pad" placeholder="+27821234567" autoComplete="tel" /></>}
        <Text style={styles.label}>Password{registering ? ' (8+ characters)' : ''}</Text><TextInput style={styles.input} value={form.password} onChangeText={update('password')} secureTextEntry autoCapitalize="none" autoComplete={registering ? 'new-password' : 'current-password'} />
        {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
        <TouchableOpacity style={styles.button} onPress={submit} disabled={busy} accessibilityRole="button">
          {busy ? <ActivityIndicator color="#193b35" /> : <Text style={styles.buttonText}>{registering ? 'Create account' : 'Sign in'}</Text>}
        </TouchableOpacity>
        <TouchableOpacity onPress={() => { setRegistering(!registering); setError(''); }} accessibilityRole="button"><Text style={styles.switch}>{registering ? 'Already have an account? Sign in' : 'Need an account? Create one'}</Text></TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);
  const [loadingError, setLoadingError] = useState('');
  const [showAuth, setShowAuth] = useState(false);
  const [showDriver, setShowDriver] = useState(false);
  const [view, setView] = useState({ name: 'home' });
  const home = () => setView({ name: 'home' });

  async function loadSession() {
    setLoadingError('');
    try { await client.load(); setReady(true); } catch (err) { setLoadingError(err.message); }
  }

  useEffect(() => {
    const unsubscribe = client.subscribe(setSession);
    loadSession();
    return unsubscribe;
  }, []);

  async function logout() {
    try { await client.logout(); } catch (err) { setLoadingError(err.message); }
  }

  return (
    <SafeAreaProvider><SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#f8f6ef" />
      <View style={styles.header}><View style={styles.brandMark}><Text style={styles.brandLetter}>B</Text></View><Text style={styles.brand}>BAKIE <Text style={styles.brandLight}>COURIER</Text></Text></View>
      {!ready ? <View style={styles.loading}>{loadingError ? <><Text style={styles.error}>{loadingError}</Text><TouchableOpacity onPress={loadSession}><Text style={styles.link}>Try again</Text></TouchableOpacity></> : <ActivityIndicator color="#193b35" />}</View> : showAuth ? <Auth onClose={() => setShowAuth(false)} /> : showDriver && session ? <DriverApplication onClose={() => setShowDriver(false)} /> : view.name === 'send' ? <Send session={session} onBack={home} onAuth={() => setShowAuth(true)} onTrack={(w) => setView({ name: 'track', waybill: w })} /> : view.name === 'track' ? <Track key={view.waybill || 'blank'} initial={view.waybill} onBack={home} /> : view.name === 'drivers' ? <Drivers onBack={home} onSend={() => setView({ name: 'send' })} /> : view.name === 'parcels' ? <MyParcels session={session} onBack={home} onAuth={() => setShowAuth(true)} onSend={() => setView({ name: 'send' })} onTrack={(w) => setView({ name: 'track', waybill: w })} /> : (
        <ScrollView contentContainerStyle={styles.content}>
          <HomeContent session={session} onStart={() => setShowAuth(true)} onSend={() => setView({ name: 'send' })} onTrack={(w) => setView({ name: 'track', waybill: w })} onParcels={() => setView({ name: 'parcels' })} onDrivers={() => setView({ name: 'drivers' })} />
          {session && <TouchableOpacity style={styles.driverButton} onPress={() => setShowDriver(true)} accessibilityRole="button"><Text style={styles.buttonText}>Apply to drive with Bakie →</Text></TouchableOpacity>}
          {session && <TouchableOpacity onPress={logout} accessibilityRole="button"><Text style={styles.switch}>Sign out</Text></TouchableOpacity>}
          {!!loadingError && <Text style={styles.error} accessibilityRole="alert">{loadingError}</Text>}
        </ScrollView>
      )}
    </SafeAreaView></SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 }, container: { flex: 1, backgroundColor: '#f8f6ef' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 22, paddingVertical: 13, gap: 10 },
  brandMark: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#d3ed8f', alignItems: 'center', justifyContent: 'center' },
  brandLetter: { fontSize: 24, fontWeight: '800', color: '#193b35' }, brand: { color: '#193b35', fontWeight: '800', letterSpacing: 1.5, fontSize: 13 }, brandLight: { fontWeight: '400' },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 14 }, content: { paddingBottom: 40 }, hero: { backgroundColor: '#193f38', paddingHorizontal: 24, paddingVertical: 42 },
  heroEyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 1.5, color: '#c3df98' }, heroTitle: { fontSize: 42, lineHeight: 47, color: '#fff', fontWeight: '700', marginTop: 20 },
  heroBody: { color: '#d9e7dd', fontSize: 16, lineHeight: 25, marginVertical: 22 }, heroWelcome: { color: '#d3ed8f', fontWeight: '700' }, heroNotice: { color: '#cadbd0', fontSize: 12, lineHeight: 18, marginTop: 22 },
  button: { backgroundColor: '#d3ed8f', borderRadius: 5, padding: 16, alignItems: 'center' }, buttonText: { color: '#193b35', fontWeight: '800' },
  eyebrow: { color: '#6b8273', fontSize: 11, letterSpacing: 1.5, fontWeight: '700', marginHorizontal: 24, marginTop: 35 }, heading: { color: '#193b35', fontSize: 29, fontWeight: '700', marginHorizontal: 24, marginTop: 10 },
  body: { color: '#657c6e', fontSize: 14, lineHeight: 22, marginHorizontal: 24, marginTop: 10 }, card: { backgroundColor: '#e1e9d8', marginHorizontal: 24, marginTop: 28, paddingBottom: 24, borderRadius: 6 },
  cardTitle: { color: '#193b35', fontSize: 22, fontWeight: '700', marginHorizontal: 24, marginTop: 10 }, auth: { paddingHorizontal: 24, paddingBottom: 40 }, link: { color: '#315b49', fontWeight: '700', marginTop: 20 },
  driverButton: { backgroundColor: '#d3ed8f', borderRadius: 5, padding: 16, alignItems: 'center', marginHorizontal: 24, marginTop: 24 },
  label: { color: '#193b35', fontSize: 13, fontWeight: '700', marginTop: 16, marginBottom: 6 }, input: { borderWidth: 1, borderColor: '#bdcbbf', borderRadius: 5, padding: 12, color: '#193b35', backgroundColor: '#fff' },
  switch: { color: '#315b49', fontWeight: '700', textAlign: 'center', marginTop: 22 }, error: { color: '#a02f26', marginVertical: 12 },
});
