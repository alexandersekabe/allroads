import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

const STATS = [['3', 'launch towns'], ['3', 'delivery speeds'], ['1', 'driver network'], ['24h', 'tracking updates']];
const SERVICES = [
  ['⚡', 'Same Day', 'Handed in the morning, delivered by evening between our launch towns.'],
  ['📦', 'Next Day', 'Collected today, delivered the next working day on local routes.'],
  ['🚚', 'Economy Road', 'The budget option for parcels that are not in a hurry.'],
];
const SOLUTIONS = [
  ['🛍️', 'Shops & retail', 'Keep stock moving between your storeroom, your stall and your customers.'],
  ['🌾', 'Farms & agriculture', 'Get produce, feed and spares to and from the farm without a long trip to town.'],
  ['📄', 'Documents & small parcels', 'Contracts, forms and small packages delivered and signed for.'],
  ['🔧', 'Spares & hardware', 'Urgent parts for workshops and builders, delivered where the job is.'],
];

export default function HomeContent({ session, onStart, onSend, onTrack, onParcels, onDrivers }) {
  const [waybill, setWaybill] = useState('');

  return (
    <>
      <View style={styles.hero}>
        <Text style={styles.heroEyebrow}>LOCAL CONNECTIONS. RELIABLE DELIVERY.</Text>
        <Text style={styles.heroTitle}>Moving your parcels, together.</Text>
        <Text style={styles.heroBody}>A new courier service connecting communities across the North West.</Text>
        {session && <Text style={styles.heroWelcome}>Welcome, {session.user?.full_name || 'back'}.</Text>}
        <View style={styles.actions}>
          <TouchableOpacity style={styles.primary} onPress={onSend} accessibilityRole="button"><Text style={styles.primaryText}>Send a parcel</Text></TouchableOpacity>
          <View style={styles.row}>
            <TouchableOpacity style={styles.ghost} onPress={onDrivers} accessibilityRole="button"><Text style={styles.ghostText}>Our drivers</Text></TouchableOpacity>
            <TouchableOpacity style={styles.ghost} onPress={session ? onParcels : onStart} accessibilityRole="button"><Text style={styles.ghostText}>{session ? 'My parcels' : 'Open an account'}</Text></TouchableOpacity>
            <TouchableOpacity style={styles.ghost} onPress={onSend} accessibilityRole="button"><Text style={styles.ghostText}>Get a quote</Text></TouchableOpacity>
          </View>
        </View>
      </View>

      <View style={styles.track}>
        <Text style={styles.eyebrow}>TRACK A PARCEL</Text>
        <Text style={styles.trackTitle}>Want to track your parcel?</Text>
        <Text style={styles.label}>Waybill number</Text>
        <TextInput style={styles.input} value={waybill} onChangeText={setWaybill} placeholder="e.g. BK123456" autoCapitalize="characters" />
        <TouchableOpacity style={styles.trackBtn} onPress={() => waybill.trim() && onTrack(waybill.trim().toUpperCase())} accessibilityRole="button"><Text style={styles.trackBtnText}>Go</Text></TouchableOpacity>
      </View>

      <View style={styles.band}>
        <Text style={styles.bandTitle}>How we get your package from A to B, seamlessly</Text>
        <View style={styles.stats}>
          {STATS.map(([n, l]) => <View key={l} style={styles.stat}><Text style={styles.statN}>{n}</Text><Text style={styles.statL}>{l}</Text></View>)}
        </View>
      </View>

      <Text style={styles.eyebrow2}>OUR SERVICES</Text>
      <Text style={styles.heading}>From a single parcel to a full delivery route</Text>
      {SERVICES.map(([icon, name, desc]) => (
        <View key={name} style={styles.tile}><Text style={styles.icon}>{icon}</Text><View style={{ flex: 1 }}><Text style={styles.tileName}>{name}</Text><Text style={styles.tileDesc}>{desc}</Text></View></View>
      ))}
      <Text style={styles.small}>Prices are estimates based on towns, weight and speed.</Text>

      <View style={styles.solutions}>
        <Text style={[styles.eyebrow, { color: '#c3df98', marginHorizontal: 0, marginTop: 0 }]}>SOLUTIONS</Text>
        <Text style={styles.solTitle}>Looking for a solution for your industry?</Text>
        <Text style={styles.solLead}>Every sector has different stakes. We can handle it.</Text>
        {SOLUTIONS.map(([icon, name, desc]) => (
          <View key={name} style={[styles.tile, styles.tileDark]}><Text style={styles.icon}>{icon}</Text><View style={{ flex: 1 }}><Text style={[styles.tileName, { color: '#fff' }]}>{name}</Text><Text style={[styles.tileDesc, { color: '#d2e3d8' }]}>{desc}</Text></View></View>
        ))}
      </View>

      <View style={styles.coverage}>
        <Text style={[styles.eyebrow, { marginHorizontal: 0, marginTop: 0 }]}>STARTING CLOSE TO HOME</Text>
        <Text style={styles.coverageTitle}>Rooted in the North West.</Text>
        <View style={styles.towns}>{['Mahikeng', 'Zeerust', 'Lichtenburg'].map((t) => <Text key={t} style={styles.town}>{t}</Text>)}</View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: '#193f38', paddingHorizontal: 24, paddingVertical: 42 },
  heroEyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 1.5, color: '#c3df98' },
  heroTitle: { fontSize: 42, lineHeight: 47, color: '#fff', fontWeight: '700', marginTop: 20 },
  heroBody: { color: '#d9e7dd', fontSize: 16, lineHeight: 25, marginVertical: 22 },
  heroWelcome: { color: '#d3ed8f', fontWeight: '700' },
  heroNotice: { color: '#cadbd0', fontSize: 12, lineHeight: 18, marginTop: 22 },
  actions: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  primary: { backgroundColor: '#d3ed8f', borderRadius: 5, padding: 16, alignItems: 'center' },
  primaryText: { color: '#193b35', fontWeight: '800' },
  ghost: { flex: 1, borderWidth: 1, borderColor: '#6b8f80', borderRadius: 5, padding: 13, alignItems: 'center' },
  ghostText: { color: '#e8efe6', fontWeight: '700', fontSize: 13 },
  track: { backgroundColor: '#fff', marginHorizontal: 24, marginTop: -22, borderRadius: 8, padding: 22, borderWidth: 1, borderColor: '#d7e0d3' },
  eyebrow: { color: '#6b8273', fontSize: 11, letterSpacing: 1.5, fontWeight: '700', marginHorizontal: 24, marginTop: 35 },
  eyebrow2: { color: '#6b8273', fontSize: 11, letterSpacing: 1.5, fontWeight: '700', marginHorizontal: 24, marginTop: 35 },
  trackTitle: { color: '#193b35', fontSize: 22, fontWeight: '700', marginTop: 8 },
  label: { color: '#193b35', fontSize: 13, fontWeight: '700', marginTop: 14, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#bdcbbf', borderRadius: 5, padding: 12, color: '#193b35', backgroundColor: '#fff' },
  trackBtn: { backgroundColor: '#193b35', borderRadius: 5, padding: 14, alignItems: 'center', marginTop: 12 },
  trackBtnText: { color: '#fff', fontWeight: '800' },
  note: { color: '#4d6b5c', fontSize: 13, lineHeight: 19, marginTop: 12 },
  band: { backgroundColor: '#e1e9d8', paddingHorizontal: 24, paddingVertical: 32, marginTop: 30 },
  bandTitle: { color: '#193b35', fontSize: 24, fontWeight: '700', lineHeight: 30 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 20 },
  stat: { width: '50%', paddingVertical: 10, paddingRight: 12 },
  statN: { color: '#193b35', fontSize: 34, fontWeight: '800' },
  statL: { color: '#4d6b5c', fontSize: 13 },
  heading: { color: '#193b35', fontSize: 26, fontWeight: '700', marginHorizontal: 24, marginTop: 10, marginBottom: 6 },
  tile: { flexDirection: 'row', gap: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#d7e0d3', borderRadius: 8, padding: 18, marginHorizontal: 24, marginTop: 12 },
  tileDark: { backgroundColor: '#21504a', borderColor: '#2f6b62', marginHorizontal: 0 },
  icon: { fontSize: 28 },
  tileName: { color: '#193b35', fontSize: 16, fontWeight: '700' },
  tileDesc: { color: '#657c6e', fontSize: 13, lineHeight: 19, marginTop: 4 },
  small: { color: '#657c6e', fontSize: 12, marginHorizontal: 24, marginTop: 14 },
  solutions: { backgroundColor: '#193f38', paddingHorizontal: 24, paddingVertical: 36, marginTop: 30 },
  solTitle: { color: '#fff', fontSize: 26, fontWeight: '700', marginTop: 10 },
  solLead: { color: '#cadbd0', fontSize: 14, marginTop: 8, marginBottom: 6 },
  coverage: { backgroundColor: '#e1e9d8', marginHorizontal: 24, marginTop: 28, padding: 24, borderRadius: 6 },
  coverageTitle: { color: '#193b35', fontSize: 22, fontWeight: '700', marginTop: 10 },
  towns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  town: { borderWidth: 1, borderColor: '#9bb09b', borderRadius: 30, paddingVertical: 8, paddingHorizontal: 14, color: '#193b35', fontSize: 13 },
});
