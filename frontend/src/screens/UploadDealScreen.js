import React, { useState, useEffect, useCallback } from 'react';
import { Platform, View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ScrollView, Image, FlatList, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { useAuth } from '../context/AuthContext';
import { useLocation } from '../context/LocationContext';
import { dealsApi } from '../api/client';
import { theme } from '../theme';

let ImagePicker = null;
let Location = null;
let BarCodeScanner = null;
if (Platform.OS !== 'web') {
  ImagePicker = require('expo-image-picker');
  Location = require('expo-location');
  BarCodeScanner = require('expo-barcode-scanner');
}

export function UploadDealScreen({ navigation }) {
  const { user } = useAuth();
  const { location } = useLocation();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [businessPhone, setBusinessPhone] = useState('');
  const [regularPrice, setRegularPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [discountPercent, setDiscountPercent] = useState('');
  const [endDate, setEndDate] = useState('');
  const [dealType, setDealType] = useState('SALE');
  const [category, setCategory] = useState('general');
  const [photos, setPhotos] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [businessSearch, setBusinessSearch] = useState('');
  const [businessResults, setBusinessResults] = useState([]);
  const [searchingBusiness, setSearchingBusiness] = useState(false);
  const [selectedBusiness, setSelectedBusiness] = useState(null);
  const [barcode, setBarcode] = useState('');
  const [productName, setProductName] = useState('');
  const [productBrand, setProductBrand] = useState('');
  const [productUnit, setProductUnit] = useState('');
  const [scanning, setScanning] = useState(false);
  const [hasPermission, setHasPermission] = useState(null);
  const [barcodeLookup, setBarcodeLookup] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  // Auto-complete business search
  useEffect(() => {
    if (businessSearch.length < 2) {
      setBusinessResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingBusiness(true);
      try {
        const res = await dealsApi.searchBusinesses(
          businessSearch,
          location?.lat,
          location?.lng
        );
        setBusinessResults(res.businesses || []);
      } catch (err) {
        console.error('Business search error:', err);
      } finally {
        setSearchingBusiness(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [businessSearch, location]);

  // Barcode scanner permission
  useEffect(() => {
    (async () => {
      const { status } = await BarCodeScanner.requestPermissionsAsync();
      setHasPermission(status === 'granted');
    })();
  }, []);

  // Lookup barcode when scanned
  const handleBarcodeScanned = async (scannedBarcode) => {
    setScanning(false);
    setBarcode(scannedBarcode);
    setLookupLoading(true);
    setBarcodeLookup(null);
    try {
      const res = await dealsApi.lookupBarcode(
        scannedBarcode,
        location?.lat,
        location?.lng
      );
      setBarcodeLookup(res);
      // Auto-fill product name if found
      if (res.results?.length > 0) {
        const first = res.results[0];
        if (first.productName) setProductName(first.productName);
        if (first.productBrand) setProductBrand(first.productBrand);
      }
    } catch (err) {
      console.error('Barcode lookup error:', err);
    } finally {
      setLookupLoading(false);
    }
  };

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
      allowsMultipleSelection: true,
    });
    if (!result.canceled) {
      setPhotos((prev) => [...prev, ...result.assets.map((a) => a.uri)]);
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('שגיאה', 'נדרשת הרשאת מצלמה');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });
    if (!result.canceled) {
      setPhotos((prev) => [...prev, result.assets[0].uri]);
    }
  };

  const selectBusiness = (business) => {
    setSelectedBusiness(business);
    setBusinessName(business.name);
    setBusinessAddress(business.address || '');
    setBusinessPhone(business.phone || '');
    setBusinessSearch(business.name);
    setBusinessResults([]);
  };

  const handleUpload = async () => {
    if (!user) {
      Alert.alert('שגיאה', 'נדרשת התחברות להעלאת מבצע');
      return;
    }
    if (!title || !businessName) {
      Alert.alert('שגיאה', 'נדרשים: כותרת המבצע ושם העסק');
      return;
    }
    if (photos.length === 0) {
      Alert.alert('שגיאה', 'נדרשת לפחות תמונה אחת של המבצע');
      return;
    }

    setUploading(true);
    try {
      const data = {
        title,
        description,
        dealType,
        category,
        businessName,
        businessAddress: businessAddress || null,
        businessLat: selectedBusiness?.lat || location?.lat || null,
        businessLng: selectedBusiness?.lng || location?.lng || null,
        businessPhone: businessPhone || null,
        regularPrice: regularPrice || null,
        salePrice: salePrice || null,
        discountPercent: discountPercent || null,
        endDate: endDate || null,
        barcode: barcode || null,
        productName: productName || null,
        productBrand: productBrand || null,
        productUnit: productUnit || null,
      };

      const res = await dealsApi.upload(data, photos);

      if (res.isDuplicate) {
        Alert.alert(
          'מבצע קיים!',
          `${res.message}\nכעת יש ${res.reportCount} דיווחים על מבצע זה.`,
          [{ text: 'צפה במבצע', onPress: () => navigation.replace('DealDetail', { id: res.dealId }) }]
        );
      } else {
        Alert.alert('הצלחה!', res.message, [
          { text: 'צפה במבצע', onPress: () => navigation.replace('DealDetail', { id: res.dealId }) },
          { text: 'העלה עוד מבצע', onPress: () => resetForm() },
        ]);
      }
    } catch (err) {
      Alert.alert('שגיאה', err.message);
    } finally {
      setUploading(false);
    }
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setBusinessName('');
    setBusinessAddress('');
    setBusinessPhone('');
    setRegularPrice('');
    setSalePrice('');
    setDiscountPercent('');
    setEndDate('');
    setPhotos([]);
    setSelectedBusiness(null);
    setBusinessSearch('');
    setBarcode('');
    setProductName('');
    setProductBrand('');
    setProductUnit('');
    setBarcodeLookup(null);
  };

  const dealTypes = [
    { label: 'מבצע', value: 'SALE' },
    { label: '1+1', value: 'ONE_PLUS_ONE' },
    { label: 'סגירה', value: 'CLEARANCE' },
    { label: 'מבצע בזק', value: 'FLASH_SALE' },
    { label: 'מחיר מועדון', value: 'CLUB_PRICE' },
    { label: 'כמות', value: 'BULK_DISCOUNT' },
    { label: 'עונתי', value: 'SEASONAL' },
    { label: 'אחר', value: 'OTHER' },
  ];

  const categories = [
    { label: 'כללי', value: 'general' },
    { label: 'מזון', value: 'food' },
    { label: 'אלקטרוניקה', value: 'electronics' },
    { label: 'ביגוד', value: 'clothing' },
    { label: 'בית ומטבח', value: 'home' },
    { label: 'פארם', value: 'pharmacy' },
    { label: 'תינוקות', value: 'baby' },
    { label: 'ספורט', value: 'sports' },
  ];

  return (
    <ScrollView style={styles.container}>
      <View style={styles.form}>
        <Text style={styles.formTitle}>העלאת מבצע</Text>
        <Text style={styles.formSubtitle}>מצאת מבצע? שתף עם הקהילה!</Text>

        {/* Business name with auto-complete */}
        <Text style={styles.label}>שם העסק *</Text>
        <TextInput
          style={styles.input}
          value={businessSearch}
          onChangeText={(text) => {
            setBusinessSearch(text);
            setBusinessName(text);
            setSelectedBusiness(null);
          }}
          textAlign="right"
          placeholder="לדוגמה: רמי לוי, שופרסל..."
          placeholderTextColor={theme.colors.textLight}
        />
        {searchingBusiness && <ActivityIndicator size="small" color={theme.colors.primary} style={{ marginTop: 4 }} />}
        {businessResults.length > 0 && !selectedBusiness && (
          <View style={styles.searchResults}>
            {businessResults.map((biz) => (
              <TouchableOpacity
                key={biz.id}
                style={styles.searchResultItem}
                onPress={() => selectBusiness(biz)}
              >
                <View>
                  <Text style={styles.searchResultName}>{biz.name}</Text>
                  <Text style={styles.searchResultAddress}>{biz.address || 'כתובת לא ידועה'}</Text>
                </View>
                {biz.distance !== null && (
                  <Text style={styles.searchResultDist}>{biz.distance} ק"מ</Text>
                )}
                {biz.activeDeals > 0 && (
                  <Text style={styles.searchResultDeals}>{biz.activeDeals} מבצעים</Text>
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}
        {selectedBusiness && (
          <View style={styles.selectedBusiness}>
            <MaterialCommunityIcons name="check-circle" size={20} color={theme.colors.success} />
            <Text style={styles.selectedBusinessText}>עסק זוהה: {selectedBusiness.name}</Text>
            <TouchableOpacity onPress={() => { setSelectedBusiness(null); setBusinessSearch(''); }}>
              <MaterialCommunityIcons name="close" size={18} color={theme.colors.textLight} />
            </TouchableOpacity>
          </View>
        )}

        {/* Address */}
        <Text style={styles.label}>כתובת</Text>
        <TextInput
          style={styles.input}
          value={businessAddress}
          onChangeText={setBusinessAddress}
          textAlign="right"
          placeholder="כתובת העסק"
          placeholderTextColor={theme.colors.textLight}
        />
        {location && !selectedBusiness && (
          <Text style={styles.hint}>📍 המיקום הנוכחי שלך ישמש אם לא תזין כתובת</Text>
        )}

        {/* Phone */}
        <Text style={styles.label}>טלפון</Text>
        <TextInput
          style={styles.input}
          value={businessPhone}
          onChangeText={setBusinessPhone}
          textAlign="right"
          keyboardType="phone-pad"
          placeholder="מספר טלפון של העסק"
          placeholderTextColor={theme.colors.textLight}
        />

        {/* Barcode scan */}
        <Text style={styles.label}>ברקוד מוצר (סריקה)</Text>
        <View style={styles.barcodeRow}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            value={barcode}
            onChangeText={setBarcode}
            textAlign="center"
            placeholder="הזן או סרוק ברקוד"
            placeholderTextColor={theme.colors.textLight}
            keyboardType="number-pad"
          />
          <TouchableOpacity
            style={styles.scanButton}
            onPress={() => setScanning(true)}
          >
            <MaterialCommunityIcons name="barcode-scan" size={24} color="#fff" />
            <Text style={styles.scanButtonText}>סרוק</Text>
          </TouchableOpacity>
        </View>
        {lookupLoading && <ActivityIndicator size="small" color={theme.colors.primary} style={{ marginTop: 4 }} />}
        {barcodeLookup && barcodeLookup.count > 0 && (
          <View style={styles.barcodeResults}>
            <Text style={styles.barcodeResultsTitle}>
              נמצאו {barcodeLookup.count} מחירים לברקוד זה:
            </Text>
            {barcodeLookup.results.slice(0, 3).map((r, i) => (
              <View key={i} style={styles.barcodeResultRow}>
                <Text style={styles.barcodeResultChain}>{r.chainName || r.businessName}</Text>
                <Text style={styles.barcodeResultPrice}>
                  {r.salePrice ? `₪${r.salePrice}` : r.regularPrice ? `₪${r.regularPrice}` : '-'}
                </Text>
                {r.isOnSale && <Text style={styles.barcodeResultSale}>מבצע!</Text>}
              </View>
            ))}
          </View>
        )}

        {/* Product info (auto-filled from barcode or manual) */}
        {barcode && (
          <>
            <Text style={styles.label}>שם מוצר</Text>
            <TextInput
              style={styles.input}
              value={productName}
              onChangeText={setProductName}
              textAlign="right"
              placeholder="שם המוצר"
              placeholderTextColor={theme.colors.textLight}
            />
            <View style={styles.priceRow}>
              <View style={styles.priceField}>
                <Text style={styles.label}>מותג</Text>
                <TextInput
                  style={styles.input}
                  value={productBrand}
                  onChangeText={setProductBrand}
                  textAlign="right"
                  placeholder="מותג"
                  placeholderTextColor={theme.colors.textLight}
                />
              </View>
              <View style={styles.priceField}>
                <Text style={styles.label}>יחידה</Text>
                <TextInput
                  style={styles.input}
                  value={productUnit}
                  onChangeText={setProductUnit}
                  textAlign="right"
                  placeholder="לדוגמה: 1 ליטר"
                  placeholderTextColor={theme.colors.textLight}
                />
              </View>
            </View>
          </>
        )}

        {/* Barcode scanner modal */}
        {scanning && (
          <View style={styles.scannerOverlay}>
            <View style={styles.scannerContainer}>
              <Text style={styles.scannerTitle}>סרוק את הברקוד של המוצר</Text>
              {hasPermission === null ? (
                <ActivityIndicator size="large" color={theme.colors.primary} />
              ) : hasPermission ? (
                <BarCodeScanner.BarCodeScanner
                  style={styles.scanner}
                  onBarCodeScanned={handleBarcodeScanned}
                  barCodeTypes={[BarCodeScanner.BarCodeType.ean13, BarCodeScanner.BarCodeType.ean8, BarCodeScanner.BarCodeType.upc_a, BarCodeScanner.BarCodeType.code128]}
                />
              ) : (
                <Text style={styles.scannerError}>נדרשת הרשאת מצלמה</Text>
              )}
              <TouchableOpacity
                style={styles.scannerClose}
                onPress={() => setScanning(false)}
              >
                <Text style={styles.scannerCloseText}>סגור</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Deal title */}
        <Text style={styles.label}>כותרת המבצע *</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          textAlign="right"
          placeholder="לדוגמה: חלב תנובה 1 ליטר ב-3.90₪"
          placeholderTextColor={theme.colors.textLight}
        />

        {/* Description */}
        <Text style={styles.label}>תיאור המבצע</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={description}
          onChangeText={setDescription}
          textAlign="right"
          multiline
          numberOfLines={4}
          placeholder="פרט את המבצע: מה, כמה, עד מתי, תנאים..."
          placeholderTextColor={theme.colors.textLight}
        />

        {/* Deal type */}
        <Text style={styles.label}>סוג מבצע</Text>
        <View style={styles.chipsRow}>
          {dealTypes.map((dt) => (
            <TouchableOpacity
              key={dt.value}
              style={[styles.chip, dealType === dt.value && styles.chipActive]}
              onPress={() => setDealType(dt.value)}
            >
              <Text style={[styles.chipText, dealType === dt.value && styles.chipTextActive]}>
                {dt.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Category */}
        <Text style={styles.label}>קטגוריה</Text>
        <View style={styles.chipsRow}>
          {categories.map((cat) => (
            <TouchableOpacity
              key={cat.value}
              style={[styles.chip, category === cat.value && styles.chipActive]}
              onPress={() => setCategory(cat.value)}
            >
              <Text style={[styles.chipText, category === cat.value && styles.chipTextActive]}>
                {cat.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Prices */}
        <View style={styles.priceRow}>
          <View style={styles.priceField}>
            <Text style={styles.label}>מחיר רגיל</Text>
            <TextInput
              style={styles.input}
              value={regularPrice}
              onChangeText={setRegularPrice}
              keyboardType="decimal-pad"
              textAlign="center"
              placeholder="0.00"
              placeholderTextColor={theme.colors.textLight}
            />
          </View>
          <View style={styles.priceField}>
            <Text style={styles.label}>מחיר מבצע</Text>
            <TextInput
              style={styles.input}
              value={salePrice}
              onChangeText={setSalePrice}
              keyboardType="decimal-pad"
              textAlign="center"
              placeholder="0.00"
              placeholderTextColor={theme.colors.textLight}
            />
          </View>
          <View style={styles.priceField}>
            <Text style={styles.label}>% הנחה</Text>
            <TextInput
              style={styles.input}
              value={discountPercent}
              onChangeText={setDiscountPercent}
              keyboardType="number-pad"
              textAlign="center"
              placeholder="0"
              placeholderTextColor={theme.colors.textLight}
            />
          </View>
        </View>

        {/* End date */}
        <Text style={styles.label}>תאריך סיום המבצע</Text>
        <TextInput
          style={styles.input}
          value={endDate}
          onChangeText={setEndDate}
          textAlign="right"
          placeholder="YYYY-MM-DD"
          placeholderTextColor={theme.colors.textLight}
        />

        {/* Photos */}
        <Text style={styles.label}>תמונות המבצע * (לפחות אחת)</Text>
        <View style={styles.photoActions}>
          <TouchableOpacity style={styles.photoButton} onPress={takePhoto}>
            <MaterialCommunityIcons name="camera" size={24} color={theme.colors.primary} />
            <Text style={styles.photoButtonText}>צלם</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.photoButton} onPress={pickImage}>
            <MaterialCommunityIcons name="image-multiple" size={24} color={theme.colors.primary} />
            <Text style={styles.photoButtonText}>גלריה</Text>
          </TouchableOpacity>
        </View>

        {photos.length > 0 && (
          <ScrollView horizontal style={styles.photosPreview} showsHorizontalScrollIndicator={false}>
            {photos.map((uri, i) => (
              <View key={i} style={styles.photoPreviewItem}>
                <Image source={{ uri }} style={styles.photoPreviewImage} />
                <TouchableOpacity
                  style={styles.photoRemove}
                  onPress={() => setPhotos(photos.filter((_, idx) => idx !== i))}
                >
                  <MaterialCommunityIcons name="close-circle" size={20} color={theme.colors.danger} />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        )}

        {/* Submit */}
        <TouchableOpacity style={styles.submitButton} onPress={handleUpload} disabled={uploading}>
          {uploading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitButtonText}>פרסם מבצע</Text>
          )}
        </TouchableOpacity>

        <Text style={styles.disclaimer}>
          המערכת תאחד אוטומטית מבצעים כפולים. אם מישהו כבר דיווח על אותו מבצע, הדיווח שלך יתווסף אליו.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  form: { padding: theme.spacing.lg },
  formTitle: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: theme.colors.text },
  formSubtitle: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: theme.spacing.xs, marginBottom: theme.spacing.lg },
  label: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.xs, marginTop: theme.spacing.md },
  input: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, fontSize: theme.fontSize.md, color: theme.colors.text, backgroundColor: theme.colors.surface },
  textArea: { minHeight: 100 },
  hint: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: theme.spacing.xs },
  searchResults: { backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.md, borderWidth: 1, borderColor: theme.colors.border, marginTop: theme.spacing.xs, maxHeight: 200 },
  searchResultItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: theme.spacing.md, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  searchResultName: { fontSize: theme.fontSize.md, color: theme.colors.text, fontWeight: '500' },
  searchResultAddress: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  searchResultDist: { fontSize: theme.fontSize.xs, color: theme.colors.primary },
  searchResultDeals: { fontSize: theme.fontSize.xs, color: theme.colors.success, marginLeft: theme.spacing.sm },
  selectedBusiness: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, backgroundColor: theme.colors.successLight, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, marginTop: theme.spacing.sm },
  selectedBusinessText: { flex: 1, fontSize: theme.fontSize.sm, color: theme.colors.success, fontWeight: '500' },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
  chip: { paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm, borderRadius: 20, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border },
  chipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  chipText: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary },
  chipTextActive: { color: '#fff', fontWeight: 'bold' },
  priceRow: { flexDirection: 'row', gap: theme.spacing.md },
  priceField: { flex: 1 },
  photoActions: { flexDirection: 'row', gap: theme.spacing.md, marginTop: theme.spacing.sm },
  photoButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs, padding: theme.spacing.md, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surface },
  photoButtonText: { color: theme.colors.primary, fontSize: theme.fontSize.sm },
  photosPreview: { marginTop: theme.spacing.sm },
  photoPreviewItem: { marginRight: theme.spacing.sm, position: 'relative' },
  photoPreviewImage: { width: 100, height: 100, borderRadius: theme.borderRadius.sm },
  photoRemove: { position: 'absolute', top: -5, right: -5, backgroundColor: '#fff', borderRadius: 10 },
  submitButton: { backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md, padding: theme.spacing.lg, alignItems: 'center', marginTop: theme.spacing.xl },
  submitButtonText: { color: '#fff', fontSize: theme.fontSize.lg, fontWeight: 'bold' },
  disclaimer: { fontSize: theme.fontSize.xs, color: theme.colors.textLight, textAlign: 'center', marginTop: theme.spacing.md, lineHeight: 18 },
  barcodeRow: { flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'center' },
  scanButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.md },
  scanButtonText: { color: '#fff', fontSize: theme.fontSize.sm, fontWeight: 'bold' },
  barcodeResults: { backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, marginTop: theme.spacing.sm, borderWidth: 1, borderColor: theme.colors.border },
  barcodeResultsTitle: { fontSize: theme.fontSize.sm, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.xs },
  barcodeResultRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: theme.spacing.xs },
  barcodeResultChain: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, flex: 1 },
  barcodeResultPrice: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  barcodeResultSale: { fontSize: theme.fontSize.xs, color: theme.colors.success, fontWeight: 'bold', marginLeft: theme.spacing.xs },
  scannerOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
  scannerContainer: { backgroundColor: '#fff', borderRadius: theme.borderRadius.lg, padding: theme.spacing.lg, width: '90%', alignItems: 'center' },
  scannerTitle: { fontSize: theme.fontSize.lg, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.md },
  scanner: { width: '100%', height: 300 },
  scannerError: { fontSize: theme.fontSize.md, color: theme.colors.danger, padding: theme.spacing.lg },
  scannerClose: { marginTop: theme.spacing.md, backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md, paddingHorizontal: theme.spacing.xl, paddingVertical: theme.spacing.md },
  scannerCloseText: { color: '#fff', fontSize: theme.fontSize.md, fontWeight: 'bold' },
});
