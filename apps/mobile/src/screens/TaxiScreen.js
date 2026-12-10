import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, StyleSheet, View } from 'react-native';
import { allRoadsAPI } from '../api';
import { colors, shared } from '../theme';
import TownPicker from '../components/TownPicker';
import WhenPicker from '../components/WhenPicker';

// Step 1: inquiry form -> Step 2: bids (still sample data until bidding API exists) -> Step 3: locked.
export default function TaxiScreen({ goHome }) {
  const [step, setStep] = useState('form');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [when, setWhen] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [accepted, setAccepted] = useState(null);

  const bids = [{ id: '1', driverName: 'Thabo K.', vehicle: 'Nissan Livina', price: 'R420' }];

  const publish = async () => {
    if (!origin.trim() || !destination.trim()) {
      setError('Please enter both origin and destination.');
      return;
    }
    if (!when) {
      setError('Please pick a day and time.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await allRoadsAPI.publishTrip({
        origin: origin.trim(),
        destination: destination.trim(),
        scheduled_time: when.toISOString(),
        vehicle_class: 'taxi',
      });
      setStep('bids');
    } catch (e) {
      setError(e.response?.data?.error || 'Could not reach the MyRoad server.');
    } finally {
      setLoading(false);
    }
  };

  if (step === 'bids') {
    return (
      <View style={shared.content}>
        <Text style={shared.screenHeader}>Bids Received</Text>
        <Text style={styles.route}>{origin} ➔ {destination}</Text>
        {bids.map((b) => (
          <View key={b.id} style={[shared.card, styles.bidRow]}>
            <View>
              <Text style={shared.boldText}>{b.driverName}</Text>
              <Text style={shared.subText}>{b.vehicle}</Text>
            </View>
            <TouchableOpacity style={styles.accept} onPress={() => { setAccepted(b); setStep('booked'); }}>
              <Text style={styles.acceptText}>Accept {b.price}</Text>
            </TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity style={shared.link} onPress={goHome}>
          <Text style={{ color: colors.danger, fontWeight: '600' }}>Cancel & Close</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (step === 'booked') {
    return (
      <View style={[shared.content, shared.center]}>
        <Text style={{ fontSize: 44, marginBottom: 10 }}>🔒</Text>
        <Text style={shared.screenHeader}>Agreement Locked!</Text>
        <Text style={styles.info}>
          This request is closed to other drivers. Your deal with {accepted?.driverName} is locked.
        </Text>
        <TouchableOpacity style={shared.primaryButton} onPress={goHome}>
          <Text style={shared.buttonText}>Return Home</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={shared.content} keyboardShouldPersistTaps="handled">
      <Text style={shared.screenHeader}>New Taxi Inquiry</Text>
      <Text style={shared.label}>Origin (Where are you now?)</Text>
      <TownPicker placeholder="e.g. Mahikeng" value={origin} onChangeText={setOrigin} onSelect={(a) => setOrigin(a.name)} />
      <Text style={shared.label}>Destination (Where are you going?)</Text>
      <TownPicker placeholder="e.g. Johannesburg" value={destination} onChangeText={setDestination} onSelect={(a) => setDestination(a.name)} />
      <Text style={shared.label}>Date & Time</Text>
      <WhenPicker onChange={setWhen} />
      {!!error && <Text style={shared.errorText}>{error}</Text>}
      <TouchableOpacity style={shared.primaryButton} onPress={publish} disabled={loading}>
        {loading ? <ActivityIndicator color="#FFF" /> : <Text style={shared.buttonText}>Publish Trip Inquiry</Text>}
      </TouchableOpacity>
      <TouchableOpacity style={shared.link} onPress={goHome}>
        <Text style={shared.linkText}>Back to Home</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  route: { fontSize: 16, fontWeight: '700', color: colors.primary, marginBottom: 12 },
  bidRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  accept: { backgroundColor: colors.success, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
  acceptText: { color: '#FFF', fontWeight: '700', fontSize: 12 },
  info: { textAlign: 'center', color: '#4A5568', fontSize: 13, marginBottom: 20 },
});
