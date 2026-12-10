import axios from 'axios';

// Replace with your computer's local IP (e.g., 192.168.x.x) or your Express server address
// const API_BASE_URL = 'http://192.168.8'; 
const API_BASE_URL = 'http://92.4.135';

export const allRoadsAPI = {
  // 🚗 Standard Taxi Calls
  publishTrip: async (tripData) => {
    const response = await axios.post(`${API_BASE_URL}/trips/new`, tripData);
    return response.data;
  },
  
  // 🚌 Commercial Bus Calls
  getBusSchedules: async (origin, destination) => {
    const response = await axios.get(`${API_BASE_URL}/bus/schedules`, {
      params: { origin, destination }
    });
    return response.data;
  },

  // 🛻 Bakkie Directory Calls
  getBakkies: async (location) => {
    const response = await axios.get(`${API_BASE_URL}/bakkies/directory`, {
      params: { location }
    });
    return response.data;
  }
};
