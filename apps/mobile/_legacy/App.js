import React, { useState } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity, TextInput, ScrollView, ActivityIndicator, StatusBar, Alert, Linking
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import MapView, { Marker } from 'react-native-maps';
import axios from 'axios';

// Ensure this matches your exact laptop IP address on the Wi-Fi network
const API_BASE_URL = 'http://192.168.43';

export default function App() {
  // 🟢 CORE NAVIGATION STATE: 'home' is now the strict landing page
  const [screen, setScreen] = useState('home');
  const [loading, setLoading] = useState(false);

  // Standard Taxi States
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [travelDate, setTravelDate] = useState('');
  const [travelTime, setTravelTime] = useState('');
  const [bids, setBids] = useState([]);
  const [acceptedBid, setAcceptedBid] = useState(null);

  // Bus States
  const [busOrigin, setBusOrigin] = useState('Pretoria');
  const [busDestination, setBusDestination] = useState('Johannesburg');

  // Bakkie States
  const [searchLocation, setSearchLocation] = useState('Mahikeng');

  // Static Mock Data for testing flows before full API population
  const staticBusSchedules = [
    { id: '1', routeName: 'Pretoria to Joburg Express', depTime: '08:30', arrTime: '10:00', fare: 'R90.00', status: 'Next Bus' },
    { id: '2', routeName: 'Pretoria to Joburg Express', depTime: '12:00', arrTime: '13:30', fare: 'R90.00', status: 'Scheduled' },
  ];

  const staticBakkieListings = [
    { id: '1', driverName: 'Kabelo M.', type: 'Nissan NP300 1-Ton Longbed', capacity: '1,200 kg', location: 'Mahikeng', phone: '+27825550192' },
    { id: '2', driverName: 'Jabu N.', type: 'Toyota Hilux Dropside', capacity: '1,000 kg', location: 'Mahikeng Central', phone: '+27715550483' },
  ];

  // Actions
  const handlePublishTripInquiry = async () => {
    if (!origin || !destination) return;
    setLoading(true);
    try {
      const payload = { origin, destination, scheduled_time: new Date(), vehicle_class: 'taxi' };
      const response = await axios.post(`${API_BASE_URL}/trips/new`, payload);
      if (response.data) {
        setScreen('bidding_lobby');
        setBids([{ id: '2', driverName: 'Thabo K.', vehicle: 'Nissan Livina', rating: '4.9★', price: 'R420' }]);
      }
    } catch (error) {
      console.error(error);
      Alert.alert("Connection Failure", "Could not reach the backend. Proceeding with offline preview.");
      setScreen('bidding_lobby');
      setBids([{ id: '2', driverName: 'Thabo K.', vehicle: 'Nissan Livina', rating: '4.9★', price: 'R420' }]);
    } finally {
      setLoading(false);
    }
  };

  const resetAllFlows = () => {
    setOrigin(''); setDestination(''); setTravelDate(''); setTravelTime(''); setAcceptedBid(null);
    setScreen('home');
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F8F9FA" />

        {/* 🏛️ HEADER (Stays persistent or customized per screen) */}
        <View style={styles.globalHeader}>
          <Text style={styles.logoText}>AllRoads</Text>
          <Text style={styles.tagline}>Africa's Fleet & Ride Network</Text>
        </View>

        {/* ---------------- 1. LANDING PAGE (HOME) ---------------- */}
        {screen === 'home' && (
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.sectionTitle}>Where are we moving today?</Text>

            <TouchableOpacity style={styles.modeCard} onPress={() => setScreen('taxi_form')}>
              <Text style={styles.modeIcon}>🚗</Text>
              <View style={styles.modeTextContainer}>
                <Text style={styles.modeName}>Standard Taxi</Text>
                <Text style={styles.modeDesc}>Scheduled trips with secure driver bidding</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity style={styles.modeCard} onPress={() => setScreen('bus_schedule')}>
              <Text style={styles.modeIcon}>🚌</Text>
              <View style={styles.modeTextContainer}>
                <Text style={styles.modeName}>Commercial Bus</Text>
                <Text style={styles.modeDesc}>Fixed timetables & live GPS tracking corridor</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity style={styles.modeCard} onPress={() => setScreen('bakkie_board')}>
              <Text style={styles.modeIcon}>🛻</Text>
              <View style={styles.modeTextContainer}>
                <Text style={styles.modeName}>Bakkie / Haulage</Text>
                <Text style={styles.modeDesc}>Direct verified hauler directory directory</Text>
              </View>
            </TouchableOpacity>

            <View style={[styles.modeCard, styles.disabledCard]}>
              <Text style={styles.modeIcon}> 🚐</Text>
              <View style={styles.modeTextContainer}>
                <Text style={styles.modeName}>Maxi Taxi (Township)</Text>
                <Text style={styles.modeDesc}>Live line broadcast mapping (Pilot Coming Soon)</Text>
              </View>
            </View>
          </ScrollView>
        )}

        {/* ---------------- 2. TAXI FORM SCREEN ---------------- */}
        {screen === 'taxi_form' && (
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.screenHeader}>New Taxi Inquiry</Text>
            <Text style={styles.label}>Origin (Where are you now?)</Text>
            <TextInput style={styles.input} placeholder="e.g. Mahikeng" value={origin} onChangeText={setOrigin} />
            <Text style={styles.label}>Destination (Where are you going?)</Text>
            <TextInput style={styles.input} placeholder="e.g. Johannesburg" value={destination} onChangeText={setDestination} />
            <Text style={styles.label}>Date & Time</Text>
            <TextInput style={styles.input} placeholder="e.g. Tomorrow at 08:00 AM" value={travelTime} onChangeText={setTravelTime} />

            <TouchableOpacity style={styles.primaryButton} onPress={handlePublishTripInquiry}>
              {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.buttonText}>Publish Trip Inquiry</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.backLink} onPress={resetAllFlows}><Text style={styles.backLinkText}>Back to Home</Text></TouchableOpacity>
          </ScrollView>
        )}

        {/* ---------------- 3. TAXI BIDDING LOBBY ---------------- */}
        {screen === 'bidding_lobby' && (
          <View style={styles.content}>
            <Text style={styles.screenHeader}>Bids Received</Text>
            <Text style={styles.routeBadge}>{origin} ➔ {destination}</Text>
            {bids.map((bid) => (
              <View key={bid.id} style={styles.bidCard}>
                <View><Text style={styles.driverName}>{bid.driverName}</Text><Text style={styles.vehicleText}>{bid.vehicle}</Text></View>
                <TouchableOpacity style={styles.acceptButton} onPress={() => { setAcceptedBid(bid); setScreen('booked'); }}>
                  <Text style={styles.acceptButtonText}>Accept {bid.price}</Text>
                </TouchableOpacity>
              </View>
            ))}
            <TouchableOpacity style={styles.cancelLink} onPress={resetAllFlows}><Text style={styles.cancelLinkText}>Cancel & Close</Text></TouchableOpacity>
          </View>
        )}

        {/* ---------------- 4. TAXI LOCKED STATE ---------------- */}
        {screen === 'booked' && (
          <View style={[styles.content, styles.center]}>
            <Text style={styles.successIcon}>🔒</Text>
            <Text style={styles.screenHeader}>Agreement Locked!</Text>
            <Text style={styles.infoText}>This request is closed to other drivers. Your deal with {acceptedBid?.driverName} is locked.</Text>
            <TouchableOpacity style={styles.primaryButton} onPress={resetAllFlows}><Text style={styles.buttonText}>Return Home</Text></TouchableOpacity>
          </View>
        )}

        {/* ---------------- 5. BUS SCHEDULE SCREEN ---------------- */}
        {screen === 'bus_schedule' && (
          <View style={styles.content}>
            <Text style={styles.screenHeader}>Bus Timetables</Text>
            <View style={styles.searchBox}>
              <Text style={styles.boldText}>Route: {busOrigin} to {busDestination}</Text>
            </View>
            <View style={styles.mapContainer}>
              <MapView style={styles.map} region={{ latitude: -25.85, longitude: 28.22, latitudeDelta: 0.35, longitudeDelta: 0.35 }}>
                <Marker coordinate={{ latitude: -25.85, longitude: 28.22 }} title="Express Bus" />
              </MapView>
            </View>
            {staticBusSchedules.map((bus) => (
              <View key={bus.id} style={styles.busRow}>
                <Text style={styles.boldText}>{bus.depTime} ({bus.fare})</Text>
                <Text style={styles.vehicleText}>{bus.status}</Text>
              </View>
            ))}
            <TouchableOpacity style={styles.backLink} onPress={resetAllFlows}><Text style={styles.backLinkText}>Back to Home</Text></TouchableOpacity>
          </View>
        )}

        {/* ---------------- 6. BAKKIE BOARD SCREEN ---------------- */}
        {screen === 'bakkie_board' && (
          <View style={styles.content}>
            <Text style={styles.screenHeader}>Bakkie Directory</Text>
            {staticBakkieListings.map((bakkie) => (
              <View key={bakkie.id} style={styles.bakkieCard}>
                <Text style={styles.driverName}>{bakkie.driverName}</Text>
                <Text style={styles.vehicleText}>{bakkie.type} - {bakkie.location}</Text>
                <TouchableOpacity style={styles.callButton} onPress={() => Linking.openURL(`tel:${bakkie.phone}`)}>
                  <Text style={styles.callButtonText}>Call</Text>
                </TouchableOpacity>
              </View>
            ))}
            <TouchableOpacity style={styles.backLink} onPress={resetAllFlows}><Text style={styles.backLinkText}>Back to Home</Text></TouchableOpacity>
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ container: { flex: 1, backgroundColor: '#F8F9FA' }, globalHeader: { paddingVertical: 14, alignItems: 'center', backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' }, logoText: { fontSize: 26, fontWeight: '900', color: '#111', letterSpacing: 0.5 }, tagline: { fontSize: 11, color: '#666', marginTop: 2 }, content: { padding: 20 }, sectionTitle: { fontSize: 16, fontWeight: '700', color: '#333', marginBottom: 16 }, modeCard: { backgroundColor: '#FFF', flexDirection: 'row', padding: 16, borderRadius: 12, marginBottom: 12, alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0' }, disabledCard: { opacity: 0.4 }, modeIcon: { fontSize: 28, marginRight: 14 }, modeTextContainer: { flex: 1 }, modeName: { fontSize: 15, fontWeight: '700', color: '#222' }, modeDesc: { fontSize: 12, color: '#666', marginTop: 2 }, screenHeader: { fontSize: 20, fontWeight: '800', color: '#111', marginBottom: 14 }, label: { fontSize: 12, fontWeight: '700', color: '#4A5568', marginBottom: 6 }, input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 8, padding: 12, fontSize: 14, marginBottom: 14 }, primaryButton: { backgroundColor: '#FF9900', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 6 }, buttonText: { color: '#FFF', fontSize: 15, fontWeight: '700' }, backLink: { marginTop: 16, alignItems: 'center' }, backLinkText: { color: '#4A5568', fontWeight: '600' }, routeBadge: { fontSize: 16, fontWeight: '700', color: '#FF9900', marginBottom: 12 }, bidCard: { backgroundColor: '#FFF', padding: 14, borderRadius: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, borderWidth: 1, borderColor: '#EDF2F7' }, driverName: { fontSize: 15, fontWeight: '700', color: '#1A202C' }, vehicleText: { fontSize: 12, color: '#718096', marginTop: 2 }, acceptButton: { backgroundColor: '#10B981', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 }, acceptButtonText: { color: '#FFF', fontWeight: '700', fontSize: 12 }, cancelLink: { marginTop: 20, alignItems: 'center' }, cancelLinkText: { color: '#EF4444', fontWeight: '600' }, center: { alignItems: 'center', justifyContent: 'center', pt: 40 }, successIcon: { fontSize: 44, marginBottom: 10 }, infoText: { textAlign: 'center', color: '#4A5568', fontSize: 13, marginBottom: 20 }, searchBox: { backgroundColor: '#FFF', padding: 10, borderRadius: 8, marginBottom: 12 }, boldText: { fontWeight: '700', color: '#2D3748' }, mapContainer: { height: 130, borderRadius: 10, overflow: 'hidden', marginBottom: 14 }, map: { width: '100%', height: '100%' }, busRow: { backgroundColor: '#FFF', padding: 12, borderRadius: 8, flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }, bakkieCard: { backgroundColor: '#FFF', padding: 14, borderRadius: 10, marginBottom: 10, borderWidth: 1, borderColor: '#EDF2F7' }, callButton: { backgroundColor: '#FF9900', padding: 10, borderRadius: 6, alignItems: 'center', marginTop: 10 }, callButtonText: { color: '#FFF', fontWeight: '700', fontSize: 13 } });