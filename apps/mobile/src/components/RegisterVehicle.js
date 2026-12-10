import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View, StyleSheet } from 'react-native';
import { VEHICLES } from '@allroads/shared';
import { colors, shared } from '../theme';
import { useSession } from '../session';
import { API_BASE_URL } from '../config';

function Choice({ options, value, onChange }) {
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

// Registering a vehicle is what makes a user a driver or owner: step 1 is the vehicle, step 2 the registration payment.
export default function RegisterVehicle({ kind, onDone }) {
  const owner = kind === 'owner';
  const { authed, updateUser } = useSession();
  const [step, setStep] = useState(1);
  const [fee, setFee] = useState({ amount: 0, symbol: 'R' });
  const [f, setF] = useState({ vehicle_type: 'taxi', vehicle_details: '', license_plate: '', capacity: owner ? '15' : '4', payment_interval: 'monthly' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (v) => setF({ ...f, [k]: v });

  useEffect(() => {
    fetch(`${API_BASE_URL}/registration-fee`).then((r) => r.json()).then(setFee).catch(() => {});
  }, []);

  const price = `${fee.symbol} ${Number(fee.amount).toFixed(2)}`;

  const next = () => {
    if (!f.vehicle_details.trim() || !f.license_plate.trim()) return setError('Vehicle make / model and licence plate are required.');
    setError('');
    setStep(2);
  };

  const pay = async () => {
    setBusy(true);
    setError('');
    try {
      if (owner) {
        await authed('POST', '/owner/enroll', { vehicle_type: f.vehicle_type, make: f.vehicle_details, license_plate: f.license_plate, capacity: f.capacity, payment_accepted: true });
      } else {
        await authed('POST', '/drivers/register-subscription', { ...f, capacity: Number(f.capacity) || 4, payment_accepted: true });
      }
      // The role was just added on the server; refresh it so the Account tab and dashboards update.
      const me = await authed('GET', '/auth/me');
      await updateUser({ roles: me.roles });
      onDone();
    } catch (e) {
      setError(e.message || 'Something went wrong.');
      setBusy(false);
      if (e.status === 409 || e.status === 400) setStep(1);
    }
  };

  if (step === 2) {
    return (
      <>
        <Text style={shared.label}>STEP 2 OF 2 · PAYMENT</Text>
        <View style={[shared.card, { alignItems: 'center' }]}>
          <Text style={shared.boldText}>{owner ? 'Fleet owner' : 'Driver'} registration</Text>
          <Text style={shared.subText}>{f.vehicle_details} · {f.license_plate.toUpperCase()}</Text>
          <Text style={styles.total}>{price}</Text>
        </View>
        <Text style={shared.subText}>After payment your account becomes a {owner ? 'fleet owner' : 'driver'} account and your dashboard opens.</Text>
        {!!error && <Text style={shared.errorText}>{error}</Text>}
        <TouchableOpacity style={shared.primaryButton} onPress={pay} disabled={busy}>
          {busy ? <ActivityIndicator color="#FFF" /> : <Text style={shared.buttonText}>Pay {price} and continue</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={shared.link} onPress={() => setStep(1)} disabled={busy}><Text style={shared.linkText}>Back</Text></TouchableOpacity>
      </>
    );
  }

  return (
    <>
      <Text style={shared.label}>STEP 1 OF 2 · YOUR VEHICLE</Text>
      <Text style={shared.subText}>
        {owner
          ? 'Register your first vehicle to become a fleet owner. You can add more once you are in.'
          : 'Register your vehicle to become a driver and publish trips. A vehicle is required.'}
      </Text>
      <Text style={[shared.label, { marginTop: 14 }]}>Vehicle type</Text>
      <Choice options={VEHICLES} value={f.vehicle_type} onChange={set('vehicle_type')} />
      <Text style={shared.label}>Make / model</Text>
      <TextInput style={shared.input} value={f.vehicle_details} onChangeText={set('vehicle_details')} placeholder="e.g. Toyota Quantum" />
      <Text style={shared.label}>License plate</Text>
      <TextInput style={shared.input} value={f.license_plate} onChangeText={set('license_plate')} autoCapitalize="characters" />
      <Text style={shared.label}>Seats</Text>
      <TextInput style={shared.input} value={f.capacity} onChangeText={set('capacity')} keyboardType="number-pad" />
      {!owner && (
        <>
          <Text style={shared.label}>Membership</Text>
          <Choice options={[['monthly', 'Monthly'], ['yearly', 'Yearly']]} value={f.payment_interval} onChange={set('payment_interval')} />
        </>
      )}
      {!!error && <Text style={shared.errorText}>{error}</Text>}
      <TouchableOpacity style={shared.primaryButton} onPress={next}><Text style={shared.buttonText}>Continue to payment</Text></TouchableOpacity>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 14, gap: 8 },
  seg: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  segOn: { borderColor: colors.primary, backgroundColor: '#FFF5E0' },
  segText: { fontWeight: '600', color: '#4A5568', fontSize: 13 },
  total: { fontSize: 32, fontWeight: '800', color: colors.primary, marginTop: 8 },
});
