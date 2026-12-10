import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity, TextInput, ScrollView, ActivityIndicator, StatusBar, Alert 
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import axios from 'axios';

// 🛑 SET BACKEND ADDRESS: Replace this with your computer's actual local IPv4 address
const API_BASE_URL = 'http://192.168.43.187:5000';


export default function App() {
  const [screen, setScreen] = useState('taxi_form');
  const [loading, setLoading] = useState(false);
  
  // Input fields
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [travelDate, setTravelDate] = useState('');
  const [travelTime, setTravelTime] = useState('');

  // Active transaction track parameters
  const [currentTripId, setCurrentTripId] = useState(null);
  const [bids, setBids] = useState([]);

  // Handles submitting the form straight to PostgreSQL
  const handlePublishTripInquiry = async () => {
    if (!origin || !destination) return;
    setLoading(true);

    try {
      // Merge date and time string inputs cleanly for the timestamp block
      const combinedDateTime = `${travelDate || 'Today'} ${travelTime || 'Immediate'}`;
      
      const payload = {
        origin: origin,
        destination: destination,
        scheduled_time: new Date(combinedDateTime), // Standard ISO timestamp
        vehicle_class: 'taxi'
      };

      const response = await axios.post(`${API_BASE_URL}/trips/new`, payload);
      
      if (response.data && response.data.id) {
        setCurrentTripId(response.data.id);
        setScreen('bidding_lobby');
        simulateDriverBids(); // Keeps UI visual testing flow intact
      }
    } catch (error) {
      console.error(error);
      Alert.alert("Connection Failure", "Could not reach the allroads-api backend. Check your local IP address configuration.");
    } finally {
      setLoading(false);
    }
  };

  // Mocked for display layout testing until real time drivers hit accept routes
  const simulateDriverBids = () => {
    setBids([]);
    setTimeout(() => {
      setBids(prev => [...prev, { id: '1', driverName: 'Sipho M.', vehicle: 'Toyota Avanza', rating: '4.8★', price: 'R450' }]);
    }, 1500);
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F8F9FA" />

        {screen === 'taxi_form' && (
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.screenHeader}>New Taxi Inquiry</Text>
            <Text style={styles.screenSub}>Drivers will check details before accepting your route.</Text>

            <Text style={styles.label}>Where are you now? (Origin)</Text>
            <TextInput style={styles.input} placeholder="e.g. Mahikeng" value={origin} onChangeText={setOrigin} />

            <Text style={styles.label}>Where are you going? (Destination)</Text>
            <TextInput style={styles.input} placeholder="e.g. Johannesburg" value={destination} onChangeText={setDestination} />

            <Text style={styles.label}>When are you leaving? (Date)</Text>
            <TextInput style={styles.input} placeholder="e.g. Tomorrow / 15 Sept" value={travelDate} onChangeText={setTravelDate} />

            <Text style={styles.label}>What time?</Text>
            <TextInput style={styles.input} placeholder="e.g. 08:00 AM" value={travelTime} onChangeText={setTravelTime} />

            <TouchableOpacity 
              style={[styles.primaryButton, (!origin || !destination || loading) && styles.disabledButton]} 
              disabled={!origin || !destination || loading}
              onPress={handlePublishTripInquiry}
            >
              {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.buttonText}>Publish Trip Inquiry</Text>}
            </TouchableOpacity>
          </ScrollView>
        )}

        {/* Bidding Lobby & Booked modules remain below here unchanged */}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  content: { padding: 20 },
  screenHeader: { fontSize: 26, fontWeight: '800', color: '#111', marginBottom: 4 },
  screenSub: { fontSize: 13, color: '#666', marginBottom: 20 },
  label: { fontSize: 13, fontWeight: '700', color: '#4A5568', marginBottom: 6, marginTop: 4 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 8, padding: 12, fontSize: 14, marginBottom: 14, color: '#2D3748' },
  
  // Custom vehicle option picker grid buttons
  pickerGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 14 },
  pickerButton: { width: '48%', backgroundColor: '#FFF', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#CBD5E1', alignItems: 'center', marginBottom: 8 },
  pickerActive: { borderColor: '#FF9900', backgroundColor: '#FFFDF9' },
  pickerText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  pickerTextActive: { color: '#D97706' },

  // Membership option components
  planContainer: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, marginBottom: 20 },
  planCard: { width: '48%', backgroundColor: '#FFF', borderRadius: 12, padding: 14, borderWidth: 2, borderColor: 'transparent', position: 'relative', elevation: 1 },
  planActive: { borderColor: '#FF9900', backgroundColor: '#FFFDF9' },
  planTitle: { fontSize: 13, fontWeight: '700', color: '#334155' },
  planPrice: { fontSize: 22, fontWeight: '900', color: '#1E293B', marginVertical: 6 },
  planDuration: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  planNote: { fontSize: 11, color: '#94A3B8' },
  saveBadge: { position: 'absolute', top: -10, right: 10, backgroundColor: '#10B981', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  saveText: { color: '#FFF', fontSize: 8, fontWeight: '800' },

  // Confirmation panel mechanics
  payButton: { backgroundColor: '#FF9900', padding: 15, borderRadius: 10, alignItems: 'center', marginTop: 10 },
  disabledButton: { backgroundColor: '#CBD5E1' },
  payButtonText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 40 },
  successIcon: { fontSize: 50, marginBottom: 12 },
  successTitle: { fontSize: 24, fontWeight: '800', color: '#1E293B', marginBottom: 8 },
  successMessage: { textAlignment: 'center', color: '#64748B', fontSize: 13, textAlign: 'center', marginBottom: 24 },
  receiptBox: { backgroundColor: '#FFF', width: '100%', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 24 },
  receiptHeader: { fontSize: 13, fontWeight: '700', color: '#475569', marginBottom: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9', paddingBottom: 6 },
  receiptLine: { fontSize: 13, color: '#475569', marginBottom: 6 },
  bold: { fontWeight: '700', color: '#0F172A' },
  divider: { height: 1, backgroundColor: '#EDF2F7', marginVertical: 10 },
  statusTextText: { fontSize: 13, fontWeight: '700', color: '#16A34A' },
  doneButton: { backgroundColor: '#1E293B', padding: 14, borderRadius: 8, width: '100%', alignItems: 'center' },
  doneButtonText: { color: '#FFF', fontWeight: '700', fontSize: 14 }
});
