import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, TextInput, TouchableOpacity, View, StyleSheet } from 'react-native';
import { VEHICLES } from '@allroads/shared';
import { colors, shared } from '../theme';
import { useSession } from '../session';
import TownPicker from '../components/TownPicker';
import WhenPicker from '../components/WhenPicker';
import RegisterVehicle from '../components/RegisterVehicle';

export { VEHICLES };
const errMsg = (e) => e.message || 'Something went wrong.';
const fmt = (s) => new Date(s).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function Segmented({ options, value, onChange }) {
  return (
    <View style={styles.row}>
      {options.map(([v, l]) => (
        <TouchableOpacity key={v} style={[styles.seg, value === v && styles.segOn]} onPress={() => onChange(v)}>
          <Text style={[styles.segText, value === v && { color: colors.primary }]}>{l}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function PublishForm({ vehicle, onPublished }) {
  const { authed } = useSession();
  const [origin, setOrigin] = useState({ text: '', area: null });
  const [dest, setDest] = useState({ text: '', area: null });
  const [when, setWhen] = useState(null);
  const [price, setPrice] = useState('');
  const [seats, setSeats] = useState(vehicle?.capacity ? String(vehicle.capacity) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState(false);
  const [resetKey, setResetKey] = useState(0);

  const submit = async () => {
    setError('');
    setOk(false);
    if (!origin.area || !dest.area) return setError('Pick both towns from the list.');
    if (!when) return setError('Pick a day and time.');
    if (!(Number(price) >= 0) || price === '') return setError('Enter a price.');
    setBusy(true);
    try {
      await authed('POST', '/published-trips', {
        vehicle_type: vehicle?.type || 'taxi',
        origin_area_id: origin.area.id,
        destination_area_id: dest.area.id,
        departure_time: when.toISOString(),
        price: Number(price),
        seats_available: seats ? Number(seats) : null,
      });
      setOk(true);
      setPrice('');
      setWhen(null);
      setResetKey((k) => k + 1);
      onPublished();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Text style={shared.label}>From</Text>
      <TownPicker placeholder="Pick a town" value={origin.text} onChangeText={(text) => setOrigin({ text, area: null })} onSelect={(a) => setOrigin({ text: a.name, area: a })} />
      <Text style={shared.label}>To</Text>
      <TownPicker placeholder="Pick a town" value={dest.text} onChangeText={(text) => setDest({ text, area: null })} onSelect={(a) => setDest({ text: a.name, area: a })} />
      <Text style={shared.label}>Date & time</Text>
      <WhenPicker key={resetKey} onChange={setWhen} />
      <Text style={shared.label}>Price (R)</Text>
      <TextInput style={shared.input} value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
      <Text style={shared.label}>Seats available</Text>
      <TextInput style={shared.input} value={seats} onChangeText={setSeats} keyboardType="number-pad" />
      {!!error && <Text style={shared.errorText}>{error}</Text>}
      {ok && <Text style={{ color: colors.success, marginBottom: 10 }}>Trip published.</Text>}
      <TouchableOpacity style={shared.primaryButton} onPress={submit} disabled={busy}>
        {busy ? <ActivityIndicator color="#FFF" /> : <Text style={shared.buttonText}>Publish trip</Text>}
      </TouchableOpacity>
    </>
  );
}

export default function DriverScreen({ goHome }) {
  const { authed } = useSession();
  const [state, setState] = useState('loading');
  const [profile, setProfile] = useState(null);
  const [trips, setTrips] = useState([]);
  const [error, setError] = useState('');
  const [passengersFor, setPassengersFor] = useState(null);
  const [pax, setPax] = useState('');

  const loadTrips = useCallback(() => authed('GET', '/published-trips/mine').then(setTrips).catch((e) => setError(errMsg(e))), [authed]);

  const load = useCallback(async () => {
    setState('loading');
    try {
      setProfile(await authed('GET', '/drivers/me'));
      setState('ready');
      loadTrips();
    } catch (e) {
      if (e.status === 403) setState('enroll');
      else { setError(errMsg(e)); setState('error'); }
    }
  }, [authed, loadTrips]);

  useEffect(() => { load(); }, [load]);

  const cancel = (id) => Alert.alert('Cancel this trip?', '', [
    { text: 'Keep', style: 'cancel' },
    { text: 'Cancel trip', style: 'destructive', onPress: () => authed('DELETE', `/published-trips/${id}`).then(loadTrips).catch((e) => setError(errMsg(e))) },
  ]);

  const complete = async () => {
    try {
      await authed('POST', `/published-trips/${passengersFor}/complete`, { passengers: Number(pax) });
      setPassengersFor(null);
      setPax('');
      loadTrips();
    } catch (e) { setError(errMsg(e)); }
  };

  if (state === 'loading') return <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />;

  const sub = profile?.subscription;

  return (
    <ScrollView contentContainerStyle={shared.content} keyboardShouldPersistTaps="handled">
      <Text style={shared.screenHeader}>Driver dashboard</Text>
      {state === 'error' && <Text style={shared.errorText}>{error}</Text>}
      {state === 'enroll' && <RegisterVehicle kind="driver" onDone={load} />}
      {state === 'ready' && (
        <>
          <View style={shared.card}>
            <Text style={shared.boldText}>{sub?.active ? '✅ Membership active' : '⚠️ Membership inactive'}</Text>
            {sub && <Text style={shared.subText}>{sub.payment_interval} · until {new Date(sub.end_date).toLocaleDateString()}</Text>}
            {profile.vehicle && <Text style={shared.subText}>{profile.vehicle.make} · {profile.vehicle.license_plate}</Text>}
          </View>

          {sub?.active
            ? <><Text style={styles.h2}>Publish a trip</Text><PublishForm vehicle={profile.vehicle} onPublished={loadTrips} /></>
            : <Text style={shared.errorText}>Your membership has expired, so you can't publish trips until it is renewed.</Text>}

          <Text style={styles.h2}>My trips</Text>
          {!!error && <Text style={shared.errorText}>{error}</Text>}
          {trips.length === 0 && <Text style={shared.subText}>You haven't published any trips yet.</Text>}
          {trips.map((t) => {
            const past = new Date(t.departure_time) <= new Date();
            return (
              <View key={t.id} style={shared.card}>
                <Text style={shared.boldText}>{t.origin_name} → {t.destination_name}</Text>
                <Text style={shared.subText}>{fmt(t.departure_time)} · {t.status} · {t.currency_symbol} {t.price}</Text>
                {t.status === 'scheduled' && !past && (
                  <TouchableOpacity onPress={() => cancel(t.id)}><Text style={styles.danger}>Cancel trip</Text></TouchableOpacity>
                )}
                {t.status === 'scheduled' && past && passengersFor !== t.id && (
                  <TouchableOpacity onPress={() => setPassengersFor(t.id)}><Text style={styles.action}>Mark completed</Text></TouchableOpacity>
                )}
                {passengersFor === t.id && (
                  <View style={{ marginTop: 8 }}>
                    <Text style={shared.label}>Passengers carried</Text>
                    <TextInput style={shared.input} value={pax} onChangeText={setPax} keyboardType="number-pad" autoFocus />
                    <TouchableOpacity style={shared.primaryButton} onPress={complete}><Text style={shared.buttonText}>Save</Text></TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })}
        </>
      )}
      <TouchableOpacity style={shared.link} onPress={goHome}><Text style={shared.linkText}>Back to Home</Text></TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  h2: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 22, marginBottom: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 14, gap: 8 },
  seg: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  segOn: { borderColor: colors.primary, backgroundColor: '#FFF5E0' },
  segText: { fontWeight: '600', color: '#4A5568', fontSize: 13 },
  danger: { color: colors.danger, fontWeight: '600', marginTop: 8 },
  action: { color: colors.primary, fontWeight: '700', marginTop: 8 },
});
