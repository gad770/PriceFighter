import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { Provider as PaperProvider } from 'react-native-paper';
import { View, Text, ActivityIndicator, Platform } from 'react-native';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LocationProvider } from './context/LocationContext';
import { ThemeProvider } from './context/ThemeContext';
import { AppNavigator } from './navigation/AppNavigator';
import { AuthNavigator } from './navigation/AuthNavigator';
import { theme } from './theme';

if (Platform.OS === 'web') {
  const style = document.createElement('style');
  style.textContent = `
    html, body { margin: 0; padding: 0; height: 100vh; overflow: hidden; }
    #root { height: 100vh; overflow: hidden; }
  `;
  document.head.appendChild(style);
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('App Error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return React.createElement('div', { style: { padding: 20, fontFamily: 'monospace', fontSize: 14 } },
        React.createElement('h2', { style: { color: 'red' } }, 'App Error'),
        React.createElement('pre', { style: { whiteSpace: 'pre-wrap', color: 'red' } }, String(this.state.error)),
        React.createElement('pre', { style: { whiteSpace: 'pre-wrap', fontSize: 12 } }, String(this.state.errorInfo?.componentStack || '')),
        React.createElement('button', { onClick: () => this.setState({ hasError: false, error: null, errorInfo: null }) }, 'Retry')
      );
    }
    return this.props.children;
  }
}

function RootNavigator() {
  const { user, loading } = useAuth();

  if (loading) {
    return React.createElement(View, { style: { flex: 1, justifyContent: 'center', alignItems: 'center' } },
      React.createElement(ActivityIndicator, { size: 'large', color: '#2563EB' }),
      React.createElement(Text, { style: { marginTop: 10 } }, 'Loading...')
    );
  }

  return user ? <AppNavigator /> : <AuthNavigator />;
}

export default function App() {
  const wrapperStyle = Platform.OS === 'web' ? { height: '100vh' } : { flex: 1 };
  return (
    <View style={wrapperStyle}>
      <ErrorBoundary>
        <PaperProvider>
          <ThemeProvider>
            <AuthProvider>
              <LocationProvider>
                <NavigationContainer>
                  <StatusBar style="light" />
                  <RootNavigator />
                </NavigationContainer>
              </LocationProvider>
            </AuthProvider>
          </ThemeProvider>
        </PaperProvider>
      </ErrorBoundary>
    </View>
  );
}
