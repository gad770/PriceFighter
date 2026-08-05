import React, { createContext, useContext, useState, useEffect } from 'react';
import { Platform } from 'react-native';

let Location = null;
if (Platform.OS !== 'web') {
  Location = require('expo-location');
}

const storage = {
  getItem(key) {
    if (Platform.OS === 'web') {
      try { return localStorage.getItem(key); } catch { return null; }
    }
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    return AsyncStorage.getItem(key);
  },
  setItem(key, value) {
    if (Platform.OS === 'web') {
      try { localStorage.setItem(key, value); } catch { }
      return Promise.resolve();
    }
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    return AsyncStorage.setItem(key, value);
  },
};

const LocationContext = createContext(null);

export function LocationProvider({ children }) {
  const [location, setLocation] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        // Try to load saved location first
        const saved = await storage.getItem('lastLocation');
        if (saved) {
          setLocation(JSON.parse(saved));
        }

        if (Platform.OS === 'web') {
          // Use browser geolocation API on web
          if (navigator?.geolocation) {
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                const newLocation = {
                  lat: pos.coords.latitude,
                  lng: pos.coords.longitude,
                };
                setLocation(newLocation);
                storage.setItem('lastLocation', JSON.stringify(newLocation));
                setLoading(false);
              },
              (err) => {
                setErrorMsg('הרשאת מיקום נדחתה. הזן מיקום ידנית בהגדרות.');
                setLoading(false);
              },
              { enableHighAccuracy: false, timeout: 10000 }
            );
          } else {
            setErrorMsg('דפדפן זה לא תומך במיקום.');
            setLoading(false);
          }
          return;
        }

        // Native: use expo-location
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          setErrorMsg('הרשאת מיקום נדחתה. הזן מיקום ידנית בהגדרות.');
          setLoading(false);
          return;
        }

        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });

        const newLocation = {
          lat: loc.coords.latitude,
          lng: loc.coords.longitude,
        };
        setLocation(newLocation);
        await storage.setItem('lastLocation', JSON.stringify(newLocation));
      } catch (err) {
        setErrorMsg('לא הצלחנו לאתר את מיקומך. ודא ש-GPS מופעל.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const refreshLocation = async () => {
    try {
      setLoading(true);

      if (Platform.OS === 'web') {
        if (navigator?.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              const newLocation = {
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
              };
              setLocation(newLocation);
              storage.setItem('lastLocation', JSON.stringify(newLocation));
              setErrorMsg(null);
              setLoading(false);
            },
            (err) => {
              setErrorMsg('לא הצלחנו לאתר את מיקומך.');
              setLoading(false);
            }
          );
        }
        return;
      }

      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const newLocation = {
        lat: loc.coords.latitude,
        lng: loc.coords.longitude,
      };
      setLocation(newLocation);
      await storage.setItem('lastLocation', JSON.stringify(newLocation));
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg('לא הצלחנו לאתר את מיקומך.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <LocationContext.Provider value={{ location, errorMsg, loading, refreshLocation }}>
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error('useLocation must be used within LocationProvider');
  return ctx;
}
