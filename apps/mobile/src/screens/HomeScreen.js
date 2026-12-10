import React from 'react';
import { Text, TouchableOpacity, View, StyleSheet, ScrollView } from 'react-native';
import { colors, shared } from '../theme';
import { useSession } from '../session';

const MODES = [
  { screen: 'ride', icon: '🚐', name: 'Choose a ride', desc: 'Minibus taxi, maxi taxi or bus: find a trip and book your seat' },
  { screen: 'bakkie_board', icon: '🛻', name: 'Bakkie / Haulage', desc: 'Find a bakkie from where to where, or request one' },
  { screen: 'areas', icon: '📍', name: 'Areas', desc: 'Browse countries, cities, suburbs and townships' },
];

export default function HomeScreen({ navigate }) {
  const { session } = useSession();
  const first = session?.user?.full_name?.split(' ')[0];
  const visible = MODES;
  return (
    <ScrollView contentContainerStyle={shared.content}>
      <View style={styles.hero}>
        <Text style={styles.heroLabel}>YOUR JOURNEY STARTS HERE</Text>
        <Text style={styles.greeting}>Hi {first || 'there'} 👋</Text>
        <Text style={styles.heroTitle}>Where are we moving today?</Text>
        <Text style={styles.heroText}>Load and Ride with MyRoad.</Text>
      </View>
      <Text style={styles.sectionTitle}>Explore MyRoad</Text>
      {visible.map((m) => {
        const disabled = !m.screen;
        return (
          <TouchableOpacity
            key={m.name}
            disabled={disabled}
            style={[styles.modeCard, disabled && styles.disabled]}
            onPress={() => navigate(m.screen)}
          >
            <Text style={styles.icon}>{m.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{m.name}</Text>
              <Text style={shared.subText}>{m.desc}</Text>
            </View>
            {!disabled && <Text style={styles.arrow}>›</Text>}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: '#153A68', padding: 22, borderRadius: 16, marginBottom: 26 },
  heroLabel: { color: '#B9D7FF', fontSize: 10, fontWeight: '700', letterSpacing: 1.4 },
  greeting: { fontSize: 15, fontWeight: '700', color: '#DCEAFF', marginTop: 16 },
  heroTitle: { fontSize: 28, lineHeight: 34, fontWeight: '800', color: '#FFF', marginTop: 8 },
  heroText: { color: '#DCEAFF', fontSize: 13, marginTop: 10 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.text, marginBottom: 16 },
  modeCard: {
    backgroundColor: colors.card, flexDirection: 'row', padding: 16, borderRadius: 12,
    marginBottom: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.border,
  },
  disabled: { opacity: 0.4 },
  icon: { fontSize: 28, marginRight: 14 },
  name: { fontSize: 15, fontWeight: '700', color: colors.text },
  arrow: { fontSize: 26, color: colors.primary, marginLeft: 8 },
});
