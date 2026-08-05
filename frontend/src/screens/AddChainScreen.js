import React, { useState } from 'react';
import { Platform, View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ScrollView, Image } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { useAuth } from '../context/AuthContext';
import { useLocation } from '../context/LocationContext';
import { chainsApi } from '../api/client';
import { theme } from '../theme';

let ImagePicker = null;
if (Platform.OS !== 'web') {
  ImagePicker = require('expo-image-picker');
}

export function AddChainScreen({ navigation }) {
  const { user } = useAuth();
  const { location } = useLocation();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [category, setCategory] = useState('FOOD');
  const [imageUri, setImageUri] = useState(null);
  const [loading, setLoading] = useState(false);

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('שגיאה', 'נדרשת הרשאת גלריה');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });
    if (!result.canceled) {
      setImageUri(result.assets[0].uri);
    }
  };

  const handleSubmit = async () => {
    if (!name) {
      Alert.alert('שגיאה', 'נדרש שם רשת');
      return;
    }
    if (!user) {
      Alert.alert('שגיאה', 'נדרשת התחברות');
      return;
    }

    setLoading(true);
    try {
      const data = {
        name,
        description,
        category,
        address,
        lat: location?.lat,
        lng: location?.lng,
      };
      const res = await chainsApi.create(data);

      if (imageUri) {
        try {
          await chainsApi.uploadImage(res.chain.id, imageUri);
        } catch (imgErr) {
          console.error('Image upload error:', imgErr);
        }
      }

      Alert.alert('הצלחה', 'הרשת נוספה וממתינה לאימות', [
        { text: 'אישור', onPress: () => navigation.goBack() },
      ]);
    } catch (err) {
      Alert.alert('שגיאה', err.message);
    } finally {
      setLoading(false);
    }
  };

  const categories = [
    { label: 'מזון', value: 'FOOD' },
    { label: 'פארם', value: 'PHARMACY' },
    { label: 'אלקטרוניקה', value: 'ELECTRONICS' },
    { label: 'כללי', value: 'GENERAL' },
    { label: 'אחר', value: 'OTHER' },
  ];

  return (
    <ScrollView style={styles.container}>
      <View style={styles.form}>
        <Text style={styles.label}>שם הרשת *</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} textAlign="right" placeholder="לדוגמה: רמי לוי" placeholderTextColor={theme.colors.textLight} />

        <Text style={styles.label}>תיאור</Text>
        <TextInput style={[styles.input, styles.textArea]} value={description} onChangeText={setDescription} textAlign="right" multiline numberOfLines={3} placeholder="תיאור קצר של הרשת" placeholderTextColor={theme.colors.textLight} />

        <Text style={styles.label}>כתובת</Text>
        <TextInput style={styles.input} value={address} onChangeText={setAddress} textAlign="right" placeholder="כתובת הסניף" placeholderTextColor={theme.colors.textLight} />

        <Text style={styles.label}>קטגוריה</Text>
        <View style={styles.categoriesRow}>
          {categories.map((cat) => (
            <TouchableOpacity
              key={cat.value}
              style={[styles.categoryChip, category === cat.value && styles.categoryChipActive]}
              onPress={() => setCategory(cat.value)}
            >
              <Text style={[styles.categoryText, category === cat.value && styles.categoryTextActive]}>
                {cat.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>תמונת הרשת</Text>
        <TouchableOpacity style={styles.imagePicker} onPress={pickImage}>
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={styles.previewImage} />
          ) : (
            <View style={styles.imagePlaceholder}>
              <MaterialCommunityIcons name="camera" size={32} color={theme.colors.textLight} />
              <Text style={styles.imagePlaceholderText}>הוסף תמונה</Text>
            </View>
          )}
        </TouchableOpacity>

        {location && (
          <Text style={styles.locationHint}>📍 המיקום הנוכחי שלך ישויך לרשת</Text>
        )}

        <TouchableOpacity style={styles.submitButton} onPress={handleSubmit} disabled={loading}>
          <Text style={styles.submitButtonText}>{loading ? 'שולח...' : 'הוסף רשת'}</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  form: { padding: theme.spacing.lg },
  label: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.xs, marginTop: theme.spacing.md },
  input: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, fontSize: theme.fontSize.md, color: theme.colors.text, backgroundColor: theme.colors.surface },
  textArea: { minHeight: 80 },
  categoriesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
  categoryChip: { paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm, borderRadius: 20, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border },
  categoryChipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  categoryText: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary },
  categoryTextActive: { color: '#fff', fontWeight: 'bold' },
  imagePicker: { marginTop: theme.spacing.sm },
  imagePlaceholder: { height: 150, borderWidth: 2, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md, justifyContent: 'center', alignItems: 'center', borderStyle: 'dashed' },
  imagePlaceholderText: { color: theme.colors.textLight, marginTop: theme.spacing.xs },
  previewImage: { width: '100%', height: 150, borderRadius: theme.borderRadius.md },
  locationHint: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: theme.spacing.sm },
  submitButton: { backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md, padding: theme.spacing.lg, alignItems: 'center', marginTop: theme.spacing.lg },
  submitButtonText: { color: '#fff', fontSize: theme.fontSize.lg, fontWeight: 'bold' },
});
