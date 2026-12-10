import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { allRoadsAPI } from '../api';
import { shared } from '../theme';

const formatTime = (t) => (t ? String(t).slice(0, 5) : '--:--');

export default function BusScreen({ goHome }) {
  const origin = 'Pretoria';
  const destination = 'Johannesburg';
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setSchedules(await allRoadsAPI.getBusSchedules(origin, destination));
    } catch (e) {
      setError(e.response?.data?.error || 'Could not reach the MyRoad server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <ScrollView contentContainerStyle={shared.content}>
      <Text style={shared.screenHeader}>Bus Timetables</Text>
      <View style={[shared.card, { marginBottom: 12 }]}>
        <Text style={shared.boldText}>Route: {origin} to {destination}</Text>
      </View>

      {loading && <ActivityIndicator />}
      {!!error && (
        <>
          <Text style={shared.errorText}>{error}</Text>
          <TouchableOpacity style={shared.primaryButton} onPress={load}>
            <Text style={shared.buttonText}>Retry</Text>
          </TouchableOpacity>
        </>
      )}
      {!loading && !error && schedules.length === 0 && <Text style={shared.subText}>No buses scheduled for this route.</Text>}
      {schedules.map((s, i) => (
        <View key={i} style={[shared.card, { flexDirection: 'row', justifyContent: 'space-between' }]}>
          <View>
            <Text style={shared.boldText}>{s.route_name}</Text>
            <Text style={shared.subText}>Departs {formatTime(s.departure_time)} · Arrives {formatTime(s.arrival_time_estimated)}</Text>
          </View>
          <Text style={shared.boldText}>R{s.base_fare}</Text>
        </View>
      ))}

      <TouchableOpacity style={shared.link} onPress={goHome}>
        <Text style={shared.linkText}>Back to Home</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}
