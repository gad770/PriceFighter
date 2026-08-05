import React, { useState } from 'react';
import { Platform, View, Text, TextInput, Button, StyleSheet, Alert } from 'react-native';
import { authApi } from '../../api/client';
import { theme } from '../../theme';

function showAlert(title, message) {
  if (Platform.OS === 'web') {
    window.alert(title + ': ' + message);
  } else {
    Alert.alert(title, message);
  }
}

export function LoginScreen({ navigation }) {
  const [phone, setPhone] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSendOtp = async () => {
    if (!phone || phone.length < 9) {
      showAlert('שגיאה', 'הזן מספר טלפון תקין');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await authApi.register(phone, displayName);
      navigation.navigate('Otp', { phone, displayName, devCode: res.devCode });
    } catch (err) {
      // If user exists, try login
      try {
        const res = await authApi.login(phone);
        navigation.navigate('Otp', { phone, devCode: res.devCode });
      } catch (err2) {
        setError(err2.message || 'שגיאה בשליחת הקוד');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.logoContainer}>
        <Text style={styles.logo}>PriceFighter</Text>
        <Text style={styles.slogan}>יחד ננצח את יוקר המחיה</Text>
      </View>

      <View style={styles.form}>
        <TextInput
          style={styles.input}
          placeholder="מספר טלפון"
          placeholderTextColor={theme.colors.textLight}
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          textAlign="right"
        />
        <TextInput
          style={styles.input}
          placeholder="שם תצוגה (אופציונלי)"
          placeholderTextColor={theme.colors.textLight}
          value={displayName}
          onChangeText={setDisplayName}
          textAlign="right"
        />
        {error ? (
          <Text style={{ color: 'red', marginBottom: 10, textAlign: 'center' }}>{error}</Text>
        ) : null}
        <Button
          title={loading ? 'שולח...' : 'שלח קוד אימות'}
          onPress={handleSendOtp}
          disabled={loading}
          color={theme.colors.primary}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: theme.spacing.xl * 2,
  },
  logo: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#fff',
  },
  slogan: {
    fontSize: theme.fontSize.md,
    color: theme.colors.primaryLight,
    marginTop: theme.spacing.sm,
  },
  form: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.lg,
  },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
    fontSize: theme.fontSize.md,
    color: theme.colors.text,
  },
});
