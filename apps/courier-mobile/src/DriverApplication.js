import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import client from './session';

export default function DriverApplication({ onClose }) {
  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState({ vehicle_plate: '', vehicle_details: '', owner_name: '' });
  const [routes, setRoutes] = useState([{ origin: '', destination: '' }]);
  const [optIn, setOptIn] = useState(false);
  const setField = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const setRoute = (index, key, value) => setRoutes((current) => current.map((route, i) => i === index ? { ...route, [key]: value } : route));

  async function load() {
    setLoading(true);
    setLoadError('');
    try { setApplication(await client.authed('GET', '/courier/application')); }
    catch (err) { setLoadError(err.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await client.authed('POST', '/courier/application', { ...form, routes, opt_in: optIn });
      await load();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <TouchableOpacity onPress={onClose} accessibilityRole="button"><Text style={styles.link}>← Back</Text></TouchableOpacity>
      <Text style={styles.title}>Drive with Bakie</Text>
      <Text style={styles.body}>Tell us about your vehicle and the routes you serve. Before approval, the vehicle must be registered with AllRoads and Bakie staff must verify its owner’s consent.</Text>
      {loading ? <ActivityIndicator style={styles.loading} color="#193b35" /> : loadError ? (
        <><Text style={styles.error} accessibilityRole="alert">{loadError}</Text><TouchableOpacity onPress={load}><Text style={styles.link}>Try again</Text></TouchableOpacity></>
      ) : application && application.status !== 'rejected' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Application {application.status}</Text>
          <Text style={styles.body}>{application.vehicle_details} · {application.vehicle_plate}</Text>
          {application.routes.map((route) => <Text style={styles.body} key={`${route.origin}-${route.destination}`}>{route.origin} → {route.destination}</Text>)}
          <Text style={styles.body}>{application.status === 'pending' ? 'Bakie staff will review your details.' : 'Your application has been approved. Courier jobs are not available yet.'}</Text>
        </View>
      ) : (
        <>
          {application?.status === 'rejected' && <Text style={styles.body}>Your previous application was not approved. You can submit updated details.</Text>}
          <Text style={styles.label}>Vehicle registration plate</Text>
          <TextInput style={styles.input} value={form.vehicle_plate} onChangeText={setField('vehicle_plate')} autoCapitalize="characters" maxLength={32} />
          <Text style={styles.label}>Vehicle make and model</Text>
          <TextInput style={styles.input} value={form.vehicle_details} onChangeText={setField('vehicle_details')} maxLength={120} />
          <Text style={styles.label}>Vehicle owner’s full name</Text>
          <TextInput style={styles.input} value={form.owner_name} onChangeText={setField('owner_name')} maxLength={120} />
          <Text style={styles.cardTitle}>Your routes</Text>
          {routes.map((route, index) => (
            <View style={styles.route} key={index}>
              <Text style={styles.label}>Route {index + 1}: from</Text>
              <TextInput style={styles.input} value={route.origin} onChangeText={(value) => setRoute(index, 'origin', value)} maxLength={120} placeholder="e.g. Mahikeng" />
              <Text style={styles.label}>To</Text>
              <TextInput style={styles.input} value={route.destination} onChangeText={(value) => setRoute(index, 'destination', value)} maxLength={120} placeholder="e.g. Zeerust" />
              {routes.length > 1 && <TouchableOpacity onPress={() => setRoutes((current) => current.filter((_, i) => i !== index))}><Text style={styles.link}>Remove route</Text></TouchableOpacity>}
            </View>
          ))}
          {routes.length < 20 && <TouchableOpacity onPress={() => setRoutes((current) => [...current, { origin: '', destination: '' }])}><Text style={styles.link}>+ Add another route</Text></TouchableOpacity>}
          <View style={styles.optIn}><Switch value={optIn} onValueChange={setOptIn} accessibilityLabel="Agree to be considered for courier work" /><Text style={styles.optInText}>I agree to be considered for courier work by Bakie Courier.</Text></View>
          {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
          <TouchableOpacity style={styles.button} onPress={submit} disabled={busy} accessibilityRole="button">
            {busy ? <ActivityIndicator color="#193b35" /> : <Text style={styles.buttonText}>Submit application</Text>}
          </TouchableOpacity>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 24, paddingBottom: 48 }, link: { color: '#315b49', fontWeight: '700', marginVertical: 8 },
  title: { color: '#193b35', fontSize: 30, fontWeight: '700', marginTop: 16 },
  body: { color: '#657c6e', fontSize: 14, lineHeight: 22, marginTop: 10 },
  loading: { marginTop: 30 }, card: { backgroundColor: '#e1e9d8', borderRadius: 8, padding: 18, marginTop: 24 },
  cardTitle: { color: '#193b35', fontSize: 18, fontWeight: '700', marginTop: 20 },
  label: { color: '#193b35', fontSize: 13, fontWeight: '700', marginTop: 16, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#bdcbbf', borderRadius: 5, padding: 12, color: '#193b35', backgroundColor: '#fff' },
  route: { borderBottomWidth: 1, borderBottomColor: '#d8e1d7', paddingBottom: 12 },
  optIn: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 20 }, optInText: { flex: 1, color: '#193b35', lineHeight: 20 },
  button: { backgroundColor: '#d3ed8f', borderRadius: 5, padding: 16, alignItems: 'center' }, buttonText: { color: '#193b35', fontWeight: '800' },
  error: { color: '#a02f26', marginVertical: 12 },
});
