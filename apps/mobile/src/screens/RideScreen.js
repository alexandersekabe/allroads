import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { allRoadsAPI } from '../api';
import { colors, shared } from '../theme';
import TownPicker from '../components/TownPicker';
import WhenPicker from '../components/WhenPicker';
import { useSession } from '../session';

const OPTIONS = [
  { type: 'taxi', icon: '🚐', name: 'Minibus taxi', desc: 'Shared minibus trips between towns and townships' },
  { type: 'maxi_taxi', icon: '🚌', name: 'Maxi taxi', desc: 'Larger taxis on longer routes with set departures' },
  { type: 'bus', icon: '🚍', name: 'Bus', desc: 'Scheduled buses with fixed timetables' },
];

const BAKKIE = { type: 'bakkie', icon: '🛻', name: 'Bakkie / Haulage', desc: 'Bakkies for hire and loads' };

const fmtTime = (s) =>
  new Date(s).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const localDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const errMsg = (e) => e.response?.data?.error || 'Could not reach the MyRoad server.';

function Contact({ contact, setContact }) {
  return (
    <>
      <Text style={shared.label}>Your name</Text>
      <TextInput style={shared.input} value={contact.name} onChangeText={(name) => setContact({ ...contact, name })} />
      <Text style={shared.label}>Phone / WhatsApp number</Text>
      <TextInput style={shared.input} value={contact.phone} keyboardType="phone-pad" placeholder="082 123 4567"
        onChangeText={(phone) => setContact({ ...contact, phone })} />
    </>
  );
}

function Done({ title, text, onReset, button }) {
  return (
    <View style={[shared.card, styles.done]}>
      <Text style={styles.doneTitle}>{title}</Text>
      <Text style={shared.subText}>{text}</Text>
      <TouchableOpacity style={shared.primaryButton} onPress={onReset}><Text style={shared.buttonText}>{button}</Text></TouchableOpacity>
    </View>
  );
}

// fixedType='bakkie' skips the ride-type choice and words everything for moving a load.
export default function RideScreen({ goHome, navigate, fixedType }) {
  const bakkie = fixedType === 'bakkie';
  const { session, authed } = useSession();
  const [type, setType] = useState(bakkie ? BAKKIE : null);
  const [origin, setOrigin] = useState({ text: '', area: null });
  const [destination, setDestination] = useState({ text: '', area: null });
  const [when, setWhen] = useState(null);
  const [seats, setSeats] = useState('1');
  const [contact, setContact] = useState({ name: session?.user?.full_name || '', phone: session?.user?.phone_number || '' });
  const [message, setMessage] = useState('');
  const [results, setResults] = useState(null);
  const [selected, setSelected] = useState(null);
  const [sent, setSent] = useState(null); // 'booking' | 'request'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const reset = () => {
    setType(bakkie ? BAKKIE : null); setResults(null); setSelected(null); setSent(null); setError('');
    setOrigin({ text: '', area: null }); setDestination({ text: '', area: null }); setMessage('');
  };

  const search = async () => {
    if (!origin.area || !destination.area) { setError('Please pick both From and To from the suggestions.'); return; }
    setLoading(true); setError(''); setSelected(null);
    try {
      const params = { origin_area_id: origin.area.id, destination_area_id: destination.area.id, vehicle_type: type.type };
      if (when) params.date = localDate(when);
      const rows = await allRoadsAPI.searchPublishedTrips(params);
      const n = Number(seats) || 1;
      setResults(bakkie ? rows : rows.filter((t) => t.seats_available === null || t.seats_available >= n));
    } catch (e) { setError(errMsg(e)); }
    setLoading(false);
  };

  const send = async (kind) => {
    if (!contact.name.trim() || !contact.phone.trim()) { setError('Please enter your name and phone number.'); return; }
    setLoading(true); setError('');
    try {
      if (kind === 'booking') {
        await authed('POST', '/bookings', { trip_id: selected.id, name: contact.name, phone: contact.phone, seats: bakkie ? 1 : Number(seats) || 1, message });
      } else {
        await authed('POST', '/ride-requests', {
          vehicle_type: type.type, origin_area_id: origin.area.id, destination_area_id: destination.area.id,
          travel_date: when ? localDate(when) : undefined, seats: bakkie ? 1 : Number(seats) || 1, name: contact.name, phone: contact.phone, notes: message,
        });
      }
      setSent(kind);
    } catch (e) { setError(errMsg(e)); }
    setLoading(false);
  };

  if (sent === 'booking') {
    return (
      <ScrollView contentContainerStyle={shared.content}>
        <Done title="Request sent ✅" button="Book another trip" onReset={reset}
          text={`${selected.driver_name} has been notified in the app and on WhatsApp. You will get a WhatsApp message on ${contact.phone} once they confirm your seat.`} />
      </ScrollView>
    );
  }
  if (sent === 'request') {
    return (
      <ScrollView contentContainerStyle={shared.content}>
        <Done title="Request sent ⏳" button="Start a new search" onReset={reset}
          text={`Drivers on ${origin.area.name} to ${destination.area.name} have been notified. Please wait for a response. We will message you on WhatsApp (${contact.phone}) when a driver can take you.`} />
      </ScrollView>
    );
  }

  if (!type) {
    return (
      <ScrollView contentContainerStyle={shared.content}>
        <Text style={shared.screenHeader}>Choose a ride</Text>
        {OPTIONS.map((o) => (
          <TouchableOpacity key={o.type} style={styles.option} onPress={() => setType(o)}>
            <Text style={styles.icon}>{o.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={shared.boldText}>{o.name}</Text>
              <Text style={shared.subText}>{o.desc}</Text>
            </View>
            <Text style={styles.arrow}>›</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={shared.link} onPress={goHome}><Text style={shared.linkText}>Back to Home</Text></TouchableOpacity>
      </ScrollView>
    );
  }

  if (selected) {
    return (
      <ScrollView contentContainerStyle={shared.content} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => setSelected(null)}><Text style={styles.back}>← Back to results</Text></TouchableOpacity>
        <View style={shared.card}>
          <Text style={shared.boldText}>{selected.origin_name} → {selected.destination_name}</Text>
          <Text style={shared.subText}>{fmtTime(selected.departure_time)} · By {selected.driver_name}</Text>
          <Text style={styles.price}>{selected.currency_symbol} {selected.price.toLocaleString()}</Text>
        </View>
        <Contact contact={contact} setContact={setContact} />
        {!bakkie && <><Text style={shared.label}>Seats</Text>
        <TextInput style={shared.input} value={seats} keyboardType="number-pad" onChangeText={setSeats} /></>}
        <Text style={shared.label}>{bakkie ? 'What are you moving? (optional)' : 'Message to the driver (optional)'}</Text>
        <TextInput style={shared.input} value={message} onChangeText={setMessage} maxLength={200} placeholder={bakkie ? 'Furniture, building material…' : 'Pick-up point, luggage…'} />
        {!!error && <Text style={shared.errorText}>{error}</Text>}
        <TouchableOpacity style={shared.primaryButton} onPress={() => send('booking')} disabled={loading}>
          {loading ? <ActivityIndicator color="#FFF" /> : <Text style={shared.buttonText}>Send booking request</Text>}
        </TouchableOpacity>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={shared.content} keyboardShouldPersistTaps="handled">
      <Text style={shared.screenHeader}>{type.icon} {type.name}</Text>
      {!bakkie && <TouchableOpacity onPress={reset}><Text style={styles.back}>← Change ride type</Text></TouchableOpacity>}
      <Text style={shared.label}>From</Text>
      <TownPicker placeholder="e.g. Mahikeng" value={origin.text}
        onChangeText={(text) => setOrigin({ text, area: null })} onSelect={(a) => setOrigin({ text: a.name, area: a })} />
      <Text style={shared.label}>To</Text>
      <TownPicker placeholder="e.g. Johannesburg" value={destination.text}
        onChangeText={(text) => setDestination({ text, area: null })} onSelect={(a) => setDestination({ text: a.name, area: a })} />
      <Text style={shared.label}>Date & time (optional)</Text>
      <WhenPicker onChange={setWhen} />
      {!bakkie && <><Text style={[shared.label, { marginTop: 14 }]}>Seats</Text>
      <TextInput style={shared.input} value={seats} keyboardType="number-pad" onChangeText={setSeats} /></>}
      {!!error && <Text style={shared.errorText}>{error}</Text>}
      <TouchableOpacity style={shared.primaryButton} onPress={search} disabled={loading}>
        {loading ? <ActivityIndicator color="#FFF" /> : <Text style={shared.buttonText}>Search</Text>}
      </TouchableOpacity>

      {bakkie && <TouchableOpacity style={shared.link} onPress={() => navigate('bakkie_directory')}><Text style={shared.linkText}>Or browse the bakkie directory</Text></TouchableOpacity>}

      {results && results.length > 0 && (
        <View style={{ marginTop: 20 }}>
          <Text style={shared.subText}>{results.length} {bakkie ? 'bakkie' : 'trip'}{results.length === 1 ? '' : 's'} found. Choose one to book.</Text>
          {results.map((t) => (
            <TouchableOpacity key={t.id} style={[shared.card, styles.trip]} onPress={() => setSelected(t)}>
              <View style={{ flex: 1 }}>
                <Text style={shared.boldText}>{t.origin_name} → {t.destination_name}</Text>
                <Text style={shared.subText}>{fmtTime(t.departure_time)}{t.vehicle_make ? ` · ${t.vehicle_make}` : ''}</Text>
                <Text style={shared.subText}>By {t.driver_name}{t.seats_available != null ? ` · ${t.seats_available} seats left` : ''}</Text>
              </View>
              <Text style={styles.price}>{t.currency_symbol} {t.price.toLocaleString()}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {results && results.length === 0 && (
        <View style={{ marginTop: 20 }}>
          <View style={styles.tip}>
            <Text style={shared.boldText}>{bakkie ? 'No bakkies listed for this route yet.' : 'No trips found for this route yet.'}</Text>
            <Text style={shared.subText}>Please make a request and {bakkie ? 'bakkie owners' : 'drivers'} will respond to you directly.</Text>
          </View>
          <Contact contact={contact} setContact={setContact} />
          <Text style={shared.label}>{bakkie ? 'What are you moving? (optional)' : 'Anything else? (optional)'}</Text>
          <TextInput style={shared.input} value={message} onChangeText={setMessage} maxLength={200} placeholder={bakkie ? 'Furniture, building material…' : 'Preferred time, luggage…'} />
          <TouchableOpacity style={shared.primaryButton} onPress={() => send('request')} disabled={loading}>
            {loading ? <ActivityIndicator color="#FFF" /> : <Text style={shared.buttonText}>{bakkie ? 'Request a bakkie' : 'Request a ride'}</Text>}
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  option: {
    backgroundColor: colors.card, flexDirection: 'row', padding: 16, borderRadius: 12, marginBottom: 12,
    alignItems: 'center', borderWidth: 1, borderColor: colors.border,
  },
  icon: { fontSize: 28, marginRight: 14 },
  arrow: { fontSize: 26, color: colors.primary, marginLeft: 8 },
  back: { color: colors.primary, fontWeight: '700', marginBottom: 14 },
  trip: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  price: { fontSize: 16, fontWeight: '800', color: colors.primary, marginTop: 4 },
  tip: { backgroundColor: '#FFF8EB', borderWidth: 1, borderColor: colors.accent, borderRadius: 10, padding: 12, marginBottom: 14 },
  done: { borderTopWidth: 4, borderTopColor: colors.accent, padding: 18 },
  doneTitle: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 6 },
});
