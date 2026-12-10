import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { colors, shared } from '../theme';
import { useSession } from '../session';
import Avatar from '../components/Avatar';

const fmt = (s) => new Date(s).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const errMsg = (e) => e?.message || 'Something went wrong.';
const TYPE = { taxi: 'Minibus taxi', maxi_taxi: 'Maxi taxi', bus: 'Bus' };
const STATUS = { pending: 'Waiting for driver', confirmed: 'Confirmed', declined: 'Declined', cancelled: 'Cancelled', open: 'Waiting for replies', responded: 'Driver replied', closed: 'Closed' };
const TONE = { confirmed: ['#DCFCE7', '#166534'], responded: ['#DCFCE7', '#166534'], pending: ['#FEF3C7', colors.accentDark], open: ['#FEF3C7', colors.accentDark], declined: ['#FEE2E2', '#991B1B'], cancelled: ['#FEE2E2', '#991B1B'] };

function Status({ value }) {
  const [bg, fg] = TONE[value] || ['#EEF2F7', '#475569'];
  return <View style={[styles.pill, { backgroundColor: bg }]}><Text style={[styles.pillText, { color: fg }]}>{STATUS[value] || value}</Text></View>;
}

// The user's dashboard: photo, their rides and requests, and (drivers/owners) the bookings and requests to answer.
export default function InboxScreen({ navigate }) {
  const { session, authed } = useSession();
  const user = session?.user || {};
  const roles = user.roles || [];
  const provider = roles.includes('driver') || roles.includes('owner');
  const [notes, setNotes] = useState([]);
  const [rides, setRides] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null);
  const [price, setPrice] = useState('');

  const load = useCallback(async () => {
    try {
      const [n, r, q] = await Promise.all([authed('GET', '/notifications'), authed('GET', '/my/bookings'), authed('GET', '/my/requests')]);
      setNotes(n); setRides(r); setMyRequests(q);
      if (provider) {
        setBookings(await authed('GET', '/bookings/incoming'));
        // Open requests are for drivers; owners who do not drive get 403 and see none.
        setRequests(await authed('GET', '/ride-requests/open').catch(() => []));
      }
      setError('');
      authed('POST', '/notifications/read').catch(() => {});
    } catch (e) { setError(errMsg(e)); }
  }, [authed, provider]);

  useEffect(() => { load(); }, [load]);

  const answer = async (id, status) => {
    try { await authed('PATCH', `/bookings/${id}`, { status }); load(); } catch (e) { setError(errMsg(e)); }
  };

  const respond = async (r) => {
    try { await authed('POST', `/ride-requests/${r.id}/respond`, { price: price.trim() }); setOpenId(null); setPrice(''); load(); } catch (e) { setError(errMsg(e)); }
  };

  const now = new Date();
  const upcoming = rides.filter((b) => new Date(b.departure_time) >= now && b.status !== 'declined' && b.status !== 'cancelled');
  const past = rides.filter((b) => !upcoming.includes(b));
  const replies = myRequests.reduce((n, r) => n + r.responses.length, 0);
  const pending = bookings.filter((b) => b.status === 'pending');

  const Ride = ({ b }) => (
    <View style={shared.card}>
      <View style={styles.between}>
        <Text style={[shared.boldText, { flex: 1 }]}>{b.origin_name} → {b.destination_name}</Text>
        <Status value={b.status} />
      </View>
      <Text style={shared.subText}>{fmt(b.departure_time)} · {b.seats} seat{b.seats > 1 ? 's' : ''}{b.vehicle_type ? ` · ${TYPE[b.vehicle_type] || b.vehicle_type}` : ''}</Text>
      <Text style={shared.subText}>Driver {b.driver_name}{b.status === 'confirmed' && b.driver_phone ? ` · ${b.driver_phone}` : ''} · R{Number(b.price) * b.seats}</Text>
    </View>
  );

  const Stat = ({ label, value, hl }) => (
    <View style={[styles.stat, hl && { borderColor: colors.accent, backgroundColor: '#FFF8EB' }]}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );

  return (
    <ScrollView contentContainerStyle={shared.content}>
      <View style={styles.head}>
        <Avatar user={user} size={84} editable />
        <Text style={styles.name}>{user.full_name}</Text>
        <Text style={shared.subText}>{user.email}</Text>
        <View style={styles.roles}>
          {(roles.length ? roles : ['passenger']).map((r) => <Text key={r} style={styles.role}>{r}</Text>)}
        </View>
        <TouchableOpacity style={styles.cta} onPress={() => navigate('ride')}><Text style={styles.ctaText}>Choose a ride</Text></TouchableOpacity>
      </View>

      {!!error && <Text style={shared.errorText}>{error}</Text>}

      <View style={styles.stats}>
        <Stat label="Upcoming" value={upcoming.length} />
        <Stat label="Rides taken" value={past.filter((b) => b.status === 'confirmed').length} />
        <Stat label="Requests" value={myRequests.length} />
        <Stat label="Replies" value={replies} hl />
      </View>

      <Text style={styles.section}>My rides</Text>
      {upcoming.map((b) => <Ride key={b.id} b={b} />)}
      {upcoming.length === 0 && <Text style={shared.subText}>No upcoming rides. Tap “Choose a ride” to book a seat.</Text>}
      {past.length > 0 && <Text style={styles.section}>Past rides</Text>}
      {past.map((b) => <Ride key={b.id} b={b} />)}

      <Text style={styles.section}>My ride requests</Text>
      {myRequests.map((r) => (
        <View key={r.id} style={shared.card}>
          <View style={styles.between}>
            <Text style={[shared.boldText, { flex: 1 }]}>{r.origin_name} → {r.destination_name}</Text>
            <Status value={r.status} />
          </View>
          <Text style={shared.subText}>{TYPE[r.vehicle_type]} · {r.seats} seat{r.seats > 1 ? 's' : ''}{r.travel_date ? ` · ${r.travel_date}` : ''}</Text>
          {r.responses.map((x, i) => (
            <View key={i} style={styles.reply}>
              <Avatar user={{ full_name: x.driver_name, photo_url: x.driver_photo }} size={36} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={shared.boldText}>{x.driver_name}{x.price !== null ? ` · R${Number(x.price)}` : ''}</Text>
                {!!x.message && <Text style={shared.subText}>“{x.message}”</Text>}
                {!!x.driver_phone && <Text style={shared.subText}>{x.driver_phone}</Text>}
              </View>
            </View>
          ))}
        </View>
      ))}
      {myRequests.length === 0 && <Text style={shared.subText}>No requests yet. If no trip is listed, you can ask drivers for one.</Text>}

      {provider && (
        <>
          <Text style={styles.section}>Booking requests for your trips</Text>
          {pending.map((b) => (
            <View key={b.id} style={shared.card}>
              <Text style={shared.boldText}>{b.origin_name} → {b.destination_name}</Text>
              <Text style={shared.subText}>{fmt(b.departure_time)} · {b.seats} seat{b.seats > 1 ? 's' : ''}</Text>
              <Text style={shared.subText}>{b.passenger_name} · {b.passenger_phone}</Text>
              {!!b.message && <Text style={shared.subText}>“{b.message}”</Text>}
              <View style={styles.row}>
                <TouchableOpacity style={styles.confirm} onPress={() => answer(b.id, 'confirmed')}><Text style={styles.confirmText}>Confirm</Text></TouchableOpacity>
                <TouchableOpacity style={styles.decline} onPress={() => answer(b.id, 'declined')}><Text style={styles.declineText}>Decline</Text></TouchableOpacity>
              </View>
            </View>
          ))}
          {pending.length === 0 && <Text style={shared.subText}>No pending booking requests.</Text>}

          <Text style={styles.section}>Open ride requests</Text>
          {requests.map((r) => (
            <View key={r.id} style={shared.card}>
              <Text style={shared.boldText}>{r.origin_name} → {r.destination_name}</Text>
              <Text style={shared.subText}>{r.vehicle_type.replace('_', ' ')} · {r.seats} seat{r.seats > 1 ? 's' : ''}{r.travel_date ? ` · ${r.travel_date}` : ''}</Text>
              <Text style={shared.subText}>{r.passenger_name}{r.notes ? ` · “${r.notes}”` : ''}</Text>
              {r.responded
                ? <Text style={[shared.subText, { color: colors.success, fontWeight: '700' }]}>Responded</Text>
                : openId === r.id
                  ? (
                    <View style={{ marginTop: 10 }}>
                      <TextInput style={shared.input} value={price} onChangeText={setPrice} keyboardType="numeric" placeholder="Your price in R (blank = agree later)" />
                      <TouchableOpacity style={[styles.confirm, { alignSelf: 'flex-start' }]} onPress={() => respond(r)}><Text style={styles.confirmText}>Send response</Text></TouchableOpacity>
                    </View>
                  )
                  : <TouchableOpacity style={[styles.confirm, { marginTop: 10, alignSelf: 'flex-start' }]} onPress={() => { setOpenId(r.id); setPrice(''); }}><Text style={styles.confirmText}>Respond</Text></TouchableOpacity>}
            </View>
          ))}
          {requests.length === 0 && <Text style={shared.subText}>No open ride requests for your areas.</Text>}
        </>
      )}

      <Text style={styles.section}>Notifications</Text>
      {notes.map((n) => (
        <View key={n.id} style={shared.card}>
          <Text style={shared.boldText}>{n.title}{!n.read_at ? '  • New' : ''}</Text>
          <Text style={shared.subText}>{n.body}</Text>
          <Text style={shared.subText}>{fmt(n.created_at)}</Text>
        </View>
      ))}
      {notes.length === 0 && <Text style={shared.subText}>No notifications yet.</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', backgroundColor: colors.card, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: colors.border, marginBottom: 16 },
  name: { fontSize: 20, fontWeight: '800', color: colors.text, marginTop: 10 },
  roles: { flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap', justifyContent: 'center' },
  role: { backgroundColor: '#EAF2FF', color: colors.primary, fontWeight: '700', fontSize: 12, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: 'hidden', textTransform: 'capitalize' },
  cta: { backgroundColor: colors.accent, paddingHorizontal: 22, paddingVertical: 10, borderRadius: 10, marginTop: 14 },
  ctaText: { color: '#1F1300', fontWeight: '800' },
  stats: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 10, alignItems: 'center' },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 11, color: colors.muted, marginTop: 2 },
  section: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 20, marginBottom: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  pillText: { fontSize: 11, fontWeight: '700' },
  reply: { flexDirection: 'row', alignItems: 'center', marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: '#FFF8EB', borderWidth: 1, borderColor: '#FDE4B0' },
  row: { flexDirection: 'row', gap: 10, marginTop: 10 },
  confirm: { backgroundColor: colors.success, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  confirmText: { color: '#FFF', fontWeight: '700' },
  decline: { borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  declineText: { color: colors.muted, fontWeight: '700' },
});
