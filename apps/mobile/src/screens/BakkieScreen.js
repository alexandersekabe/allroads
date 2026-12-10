import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, Text, TextInput, TouchableOpacity } from 'react-native';
import { allRoadsAPI } from '../api';
import { shared } from '../theme';

export default function BakkieScreen({ goHome }) {
  const [location, setLocation] = useState('Mahikeng');
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (loc) => {
    setLoading(true);
    setError('');
    try {
      setListings(await allRoadsAPI.getBakkies(loc));
    } catch (e) {
      setError(e.response?.data?.error || 'Could not reach the MyRoad server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load('Mahikeng'); }, [load]);

  return (
    <ScrollView contentContainerStyle={shared.content} keyboardShouldPersistTaps="handled">
      <Text style={shared.screenHeader}>Bakkie Directory</Text>
      <TextInput
        style={shared.input}
        placeholder="Search by location"
        value={location}
        onChangeText={setLocation}
        onSubmitEditing={() => load(location)}
        returnKeyType="search"
      />

      {loading && <ActivityIndicator />}
      {!!error && <Text style={shared.errorText}>{error}</Text>}
      {!loading && !error && listings.length === 0 && <Text style={shared.subText}>No bakkies listed here yet.</Text>}
      {listings.map((b) => (
        <TouchableOpacity key={b.id} style={shared.card} onPress={() => Linking.openURL(`tel:${b.contact_number}`)}>
          <Text style={shared.boldText}>{b.driver_name}</Text>
          <Text style={shared.subText}>{b.bakkie_type} · {b.load_capacity_kg} kg · {b.base_location}</Text>
          <Text style={[shared.boldText, { marginTop: 8 }]}>📞 Call {b.contact_number}</Text>
        </TouchableOpacity>
      ))}

      <TouchableOpacity style={shared.link} onPress={goHome}>
        <Text style={shared.linkText}>Back to Home</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}
