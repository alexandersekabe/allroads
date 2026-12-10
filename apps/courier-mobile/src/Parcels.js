import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import client, { baseUrl } from './session';

async function call(method, path, body) {
  const token = client.getSession()?.accessToken;
  const res = await fetch(`${baseUrl}/courier${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const money = (n) => `R ${Number(n).toLocaleString('en-ZA')}`;
const when = (s) => new Date(s).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Chips({ options, value, onChange }) {
  return (
    <View style={styles.chips}>
      {options.map(([v, l]) => (
        <TouchableOpacity key={v} style={[styles.chip, value === v && styles.chipOn]} onPress={() => onChange(v)} accessibilityRole="button">
          <Text style={[styles.chipText, value === v && { color: '#193b35' }]}>{l}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function Field({ label, ...props }) {
  return (<><Text style={styles.label}>{label}</Text><TextInput style={styles.input} {...props} /></>);
}

export function Send({ session, onBack, onTrack, onAuth }) {
  const user = session?.user;
  const [options, setOptions] = useState({ towns: [], services: [] });
  const [f, setF] = useState({
    origin_town: '', destination_town: '', service: 'next_day', weight_kg: '1', pickup_address: '', delivery_address: '', description: '',
    sender_name: user?.full_name || '', sender_phone: user?.phone_number || '', recipient_name: '', recipient_phone: '',
  });
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [booked, setBooked] = useState(null);
  const set = (k) => (v) => setF((cur) => ({ ...cur, [k]: v }));

  useEffect(() => { call('GET', '/options').then(setOptions).catch(() => {}); }, []);

  useEffect(() => {
    if (!f.origin_town || !f.destination_town || !(Number(f.weight_kg) > 0)) { setQuote(null); setQuoteError(''); return undefined; }
    const p = `from=${encodeURIComponent(f.origin_town)}&to=${encodeURIComponent(f.destination_town)}&service=${f.service}&weight=${encodeURIComponent(f.weight_kg)}`;
    const t = setTimeout(() => {
      call('GET', `/quote?${p}`).then((q) => { setQuote(q); setQuoteError(''); }).catch((e) => { setQuote(null); setQuoteError(e.message); });
    }, 250);
    return () => clearTimeout(t);
  }, [f.origin_town, f.destination_town, f.service, f.weight_kg]);

  async function submit() {
    setBusy(true);
    setError('');
    try { setBooked(await call('POST', '/parcels', { ...f, weight_kg: Number(f.weight_kg) })); } catch (e) { setError(e.message); }
    setBusy(false);
  }

  if (booked) {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <Text style={styles.eyebrow}>PARCEL BOOKED</Text>
        <Text style={styles.heading}>Your waybill number</Text>
        <Text style={styles.waybill}>{booked.waybill}</Text>
        <Text style={styles.body}>{f.origin_town} → {f.destination_town} · {booked.service_label} · {money(booked.price)}</Text>
        <Text style={styles.body}>Keep this number. A Bakie team member will arrange your collection and assign a driver.</Text>
        <TouchableOpacity style={styles.button} onPress={() => onTrack(booked.waybill)} accessibilityRole="button"><Text style={styles.buttonText}>Track this parcel</Text></TouchableOpacity>
        <TouchableOpacity onPress={onBack}><Text style={styles.link}>Back to home</Text></TouchableOpacity>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={onBack}><Text style={styles.link}>← Back</Text></TouchableOpacity>
        <Text style={styles.eyebrow}>SEND A PARCEL</Text>
        <Text style={styles.heading}>Get a quote and book</Text>
        {!session && <TouchableOpacity onPress={onAuth}><Text style={styles.body}>Booking as a guest. <Text style={styles.linkInline}>Sign in</Text> to keep all your parcels in one place.</Text></TouchableOpacity>}

        <Text style={styles.label}>Collect from</Text>
        <Chips options={options.towns.map((t) => [t, t])} value={f.origin_town} onChange={set('origin_town')} />
        <Text style={styles.label}>Deliver to</Text>
        <Chips options={options.towns.map((t) => [t, t])} value={f.destination_town} onChange={set('destination_town')} />
        <Text style={styles.label}>Delivery speed</Text>
        <Chips options={options.services.map((s) => [s.id, s.label])} value={f.service} onChange={set('service')} />
        <Field label="Weight (kg)" value={f.weight_kg} onChangeText={set('weight_kg')} keyboardType="decimal-pad" />
        <Field label="What are you sending? (optional)" value={f.description} onChangeText={set('description')} maxLength={200} />

        <View style={[styles.quote, quote && styles.quoteReady]}>
          {quote ? (<><Text style={styles.quoteLabel}>Estimated price</Text><Text style={styles.quotePrice}>{money(quote.price)}</Text><Text style={styles.quoteSmall}>{quote.service_label} · about {quote.km} km · {quote.eta}</Text></>)
            : <Text style={styles.quoteLabel}>{quoteError || 'Choose your towns and weight to see the price.'}</Text>}
        </View>

        <Field label="Collection address" value={f.pickup_address} onChangeText={set('pickup_address')} maxLength={200} />
        <Field label="Delivery address" value={f.delivery_address} onChangeText={set('delivery_address')} maxLength={200} />
        <Field label="Your name" value={f.sender_name} onChangeText={set('sender_name')} />
        <Field label="Your phone" value={f.sender_phone} onChangeText={set('sender_phone')} keyboardType="phone-pad" placeholder="+27821234567" />
        <Field label="Recipient name" value={f.recipient_name} onChangeText={set('recipient_name')} />
        <Field label="Recipient phone" value={f.recipient_phone} onChangeText={set('recipient_phone')} keyboardType="phone-pad" />

        {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
        <TouchableOpacity style={[styles.button, !quote && { opacity: 0.5 }]} onPress={submit} disabled={busy || !quote} accessibilityRole="button">
          {busy ? <ActivityIndicator color="#193b35" /> : <Text style={styles.buttonText}>{quote ? `Book parcel · ${money(quote.price)}` : 'Book parcel'}</Text>}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Track({ initial, onBack }) {
  const [waybill, setWaybill] = useState(initial || '');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function lookup(value) {
    const w = (value || '').trim();
    if (!w) return;
    setBusy(true);
    setError('');
    setResult(null);
    try { setResult(await call('GET', `/track/${encodeURIComponent(w)}`)); } catch (e) { setError(e.message); }
    setBusy(false);
  }

  useEffect(() => { if (initial) lookup(initial); }, [initial]);

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <TouchableOpacity onPress={onBack}><Text style={styles.link}>← Back</Text></TouchableOpacity>
      <Text style={styles.eyebrow}>TRACK A PARCEL</Text>
      <Text style={styles.heading}>Want to track your parcel?</Text>
      <Field label="Waybill number" value={waybill} onChangeText={setWaybill} placeholder="e.g. BK123456" autoCapitalize="characters" />
      <TouchableOpacity style={styles.button} onPress={() => lookup(waybill)} disabled={busy} accessibilityRole="button">
        {busy ? <ActivityIndicator color="#193b35" /> : <Text style={styles.buttonText}>Go</Text>}
      </TouchableOpacity>
      {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
      {result && (
        <View style={styles.card}>
          <Text style={styles.eyebrowDark}>{result.waybill}</Text>
          <Text style={styles.cardTitle}>{result.origin_town} → {result.destination_town}</Text>
          <Text style={styles.body}>{result.service_label} · <Text style={{ fontWeight: '800', color: '#193b35' }}>{result.status_label}</Text></Text>
          <View style={styles.timeline}>
            {result.events.map((e, i) => (
              <View key={i} style={styles.event}>
                <View style={styles.dot} />
                <View style={{ flex: 1 }}><Text style={styles.eventTitle}>{e.label}</Text><Text style={styles.eventNote}>{e.note} · {when(e.created_at)}</Text></View>
              </View>
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

export function MyParcels({ session, onBack, onTrack, onSend, onAuth }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { if (session) client.authed('GET', '/courier/my/parcels').then(setRows).catch((e) => setError(e.message)); }, [session]);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <TouchableOpacity onPress={onBack}><Text style={styles.link}>← Back</Text></TouchableOpacity>
      <Text style={styles.eyebrow}>MY PARCELS</Text>
      <Text style={styles.heading}>Parcels you have sent</Text>
      {!session && <TouchableOpacity onPress={onAuth}><Text style={styles.body}><Text style={styles.linkInline}>Sign in</Text> to see your parcels.</Text></TouchableOpacity>}
      {!!error && <Text style={styles.error}>{error}</Text>}
      {rows && rows.length === 0 && <TouchableOpacity onPress={onSend}><Text style={styles.body}>No parcels yet. <Text style={styles.linkInline}>Send your first parcel</Text>.</Text></TouchableOpacity>}
      {rows?.map((r) => (
        <TouchableOpacity key={r.waybill} style={styles.card} onPress={() => onTrack(r.waybill)} accessibilityRole="button">
          <View style={styles.rowBetween}><Text style={styles.cardTitle}>{r.waybill}</Text><Text style={styles.status}>{r.status_label}</Text></View>
          <Text style={styles.body}>{r.origin_town} → {r.destination_town} · {r.service_label}</Text>
          <Text style={styles.eventNote}>To {r.recipient_name} · {when(r.created_at)} · {money(r.price)}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 24, paddingBottom: 48 },
  eyebrow: { color: '#6b8273', fontSize: 11, letterSpacing: 1.5, fontWeight: '700', marginTop: 24 },
  eyebrowDark: { color: '#6b8273', fontSize: 11, letterSpacing: 1.5, fontWeight: '700' },
  heading: { color: '#193b35', fontSize: 28, fontWeight: '700', marginTop: 8 },
  body: { color: '#657c6e', fontSize: 14, lineHeight: 22, marginTop: 10 },
  link: { color: '#315b49', fontWeight: '700', marginTop: 20 },
  linkInline: { color: '#315b49', fontWeight: '800' },
  label: { color: '#193b35', fontSize: 13, fontWeight: '700', marginTop: 16, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#bdcbbf', borderRadius: 5, padding: 12, color: '#193b35', backgroundColor: '#fff' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: '#bdcbbf', backgroundColor: '#fff' },
  chipOn: { backgroundColor: '#d3ed8f', borderColor: '#193b35' },
  chipText: { color: '#4d6b5c', fontWeight: '600', fontSize: 13 },
  quote: { backgroundColor: '#f1f3ea', borderRadius: 6, padding: 16, marginTop: 20 },
  quoteReady: { backgroundColor: '#e1e9d8' },
  quoteLabel: { color: '#657c6e', fontSize: 13 },
  quotePrice: { color: '#193b35', fontSize: 34, fontWeight: '800', marginTop: 4 },
  quoteSmall: { color: '#4d6b5c', fontSize: 12, marginTop: 2 },
  button: { backgroundColor: '#d3ed8f', borderRadius: 5, padding: 16, alignItems: 'center', marginTop: 22 },
  buttonText: { color: '#193b35', fontWeight: '800' },
  error: { color: '#a02f26', marginVertical: 12 },
  waybill: { color: '#193b35', fontSize: 40, fontWeight: '800', letterSpacing: 3, marginTop: 10 },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#d7e0d3', borderRadius: 8, padding: 18, marginTop: 16 },
  cardTitle: { color: '#193b35', fontSize: 18, fontWeight: '700', marginTop: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  status: { backgroundColor: '#e1e9d8', color: '#193b35', fontWeight: '700', fontSize: 12, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 14, overflow: 'hidden' },
  timeline: { marginTop: 18, borderLeftWidth: 2, borderLeftColor: '#bdcabd', paddingLeft: 16, gap: 16 },
  event: { flexDirection: 'row' },
  dot: { position: 'absolute', left: -23, top: 4, width: 12, height: 12, borderRadius: 6, backgroundColor: '#193b35' },
  eventTitle: { color: '#193b35', fontWeight: '700' },
  eventNote: { color: '#657c6e', fontSize: 12, marginTop: 2 },
});

const TYPE_LABEL = { taxi: 'Taxi', bakkie: 'Bakkie', minibus: 'Minibus taxi', maxi_taxi: 'Maxi taxi', bus: 'Bus' };

export function Drivers({ onBack, onSend }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  useEffect(() => { call('GET', '/drivers').then(setRows).catch((e) => setError(e.message)); }, []);
  const types = [...new Set((rows || []).map((r) => r.type))];
  const shown = (rows || []).filter((r) => filter === 'all' || r.type === filter);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <TouchableOpacity onPress={onBack} accessibilityRole="button"><Text style={styles.link}>{'< Back'}</Text></TouchableOpacity>
      <Text style={styles.eyebrowDark}>OUR DRIVERS</Text>
      <Text style={styles.heading}>Drivers and vehicles</Text>
      <Text style={styles.body}>Every driver and vehicle registered on the MyRoad network.</Text>
      {!rows && !error && <ActivityIndicator color="#193b35" style={{ marginTop: 20 }} />}
      {!!error && <Text style={{ color: '#a33', marginTop: 12 }}>{error}</Text>}
      {rows && types.length > 1 && (
        <View style={{ marginTop: 16 }}>
          <Chips options={[['all', 'All'], ...types.map((t) => [t, TYPE_LABEL[t] || t])]} value={filter} onChange={setFilter} />
        </View>
      )}
      {rows && rows.length === 0 && <Text style={styles.body}>No drivers registered yet.</Text>}
      {shown.map((r) => (
        <View key={r.id} style={{ backgroundColor: '#fff', borderRadius: 8, borderWidth: 1, borderColor: '#d9e2db', padding: 14, marginTop: 12 }}>
          <Text style={{ color: '#193b35', fontWeight: '800', fontSize: 16 }}>{r.driver}</Text>
          <Text style={styles.body}>{TYPE_LABEL[r.type] || r.type} · {r.vehicle}{r.capacity ? ` · ${r.capacity} seats` : ''}</Text>
          <Text style={{ color: '#6b8273', fontSize: 12, marginTop: 4 }}>Plate {r.plate}{r.areas.length ? ` · ${r.areas.join(', ')}` : ''}</Text>
          {r.routes.length > 0 && <Text style={{ color: '#6b8273', fontSize: 12, marginTop: 4 }}>Courier routes: {r.routes.map((x) => `${x.origin} to ${x.destination}`).join(', ')}</Text>}
          {r.courier_approved && <Text style={{ color: '#315b49', fontWeight: '800', fontSize: 12, marginTop: 6 }}>Courier approved</Text>}
        </View>
      ))}
      <TouchableOpacity onPress={onSend} accessibilityRole="button"><Text style={styles.link}>Send a parcel</Text></TouchableOpacity>
    </ScrollView>
  );
}
