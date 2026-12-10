import React from 'react';
import { ScrollView, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { colors, shared } from '../theme';
import { useSession } from '../session';
import Avatar from '../components/Avatar';

// Inbox is every user's dashboard; driver and owner dashboards only appear for those roles.
const LINKS = [
  { screen: 'inbox', icon: '🔔', name: 'Inbox', desc: 'Your rides, requests and notifications' },
  { screen: 'driver', icon: '🧑‍✈️', name: 'Driver dashboard', desc: 'Publish trips and manage your membership', role: 'driver' },
  { screen: 'owner', icon: '📊', name: 'Owner dashboard', desc: 'Fleet income, expenses, km and tax-year profit', role: 'owner' },
  // Shown until a vehicle is registered; registering one is what makes a user a driver or owner.
  { screen: 'driver', icon: '🚐', name: 'Become a driver', desc: 'Register your vehicle to publish trips', without: 'driver' },
  { screen: 'owner', icon: '🏢', name: 'Register as a fleet owner', desc: 'Register your vehicle(s) and track income and tax', without: 'owner' },
];

export default function AccountScreen({ navigate }) {
  const { session, logout } = useSession();
  const u = session?.user || {};
  const roles = u.roles || [];
  return (
    <ScrollView contentContainerStyle={shared.content}>
      <Text style={shared.screenHeader}>Account</Text>
      <View style={[styles.card, { alignItems: 'center' }]}>
        <Avatar user={u} size={84} editable />
        <Text style={[styles.name, { marginTop: 10 }]}>{u.full_name}</Text>
        <Text style={shared.subText}>{u.email}</Text>
        {!!u.phone_number && <Text style={shared.subText}>{u.phone_number}</Text>}
        {!!roles.length && <Text style={[shared.subText, { marginTop: 8 }]}>Roles: {roles.join(', ')}</Text>}
      </View>
      <View style={{ marginTop: 16 }}>
        {LINKS.filter((l) => (l.role ? roles.includes(l.role) : l.without ? !roles.includes(l.without) : true)).map((l) => (
          <TouchableOpacity key={l.screen + (l.without || '')} style={styles.link} onPress={() => navigate(l.screen)}>
            <Text style={styles.icon}>{l.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.linkName}>{l.name}</Text>
              <Text style={shared.subText}>{l.desc}</Text>
            </View>
            <Text style={styles.arrow}>›</Text>
          </TouchableOpacity>
        ))}
      </View>
      <TouchableOpacity style={shared.link} onPress={logout}>
        <Text style={{ color: colors.danger, fontWeight: '600' }}>Log out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 12, padding: 16, borderWidth: 1, borderColor: colors.border },
  name: { fontSize: 18, fontWeight: '800', color: colors.text },
  link: { backgroundColor: colors.card, flexDirection: 'row', padding: 16, borderRadius: 12, marginBottom: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  icon: { fontSize: 26, marginRight: 14 },
  linkName: { fontSize: 15, fontWeight: '700', color: colors.text },
  arrow: { fontSize: 26, color: colors.primary, marginLeft: 8 },
});
