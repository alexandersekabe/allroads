import axios from 'axios';
import { API_BASE_URL } from './config';

const http = axios.create({ baseURL: API_BASE_URL, timeout: 8000 });

export const allRoadsAPI = {
  getCountries: async () => (await http.get('/countries')).data,

  getAreas: async (iso2, parentId) =>
    (await http.get(`/countries/${iso2}/areas`, { params: parentId ? { parent_id: parentId } : {} })).data,

  searchAreas: async (q, country, type, limit) =>
    (await http.get('/areas/search', { params: { q, country, type, limit } })).data,

  publishTrip: async (tripData) => (await http.post('/trips/new', tripData)).data,

  getBusSchedules: async (origin, destination) =>
    (await http.get('/bus/schedules', { params: { origin, destination } })).data,

  getBakkies: async (location) =>
    (await http.get('/bakkies/directory', { params: { location } })).data,

  searchPublishedTrips: async (params) => (await http.get('/published-trips', { params })).data,

  createBooking: async (body) => (await http.post('/bookings', body)).data,

  createRideRequest: async (body) => (await http.post('/ride-requests', body)).data,
};
