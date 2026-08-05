import React, { useState, useEffect, useRef } from 'react';
import { Platform, View, Text, StyleSheet, TouchableOpacity, Alert, TextInput, ScrollView, Image } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { theme, formatPrice, formatDistance } from '../theme';

let Camera = null;
let ImagePicker = null;
if (Platform.OS !== 'web') {
  Camera = require('expo-camera').Camera;
  ImagePicker = require('expo-image-picker');
}
import { useAuth } from '../context/AuthContext';
import { useLocation } from '../context/LocationContext';
import { useTheme } from '../context/ThemeContext';
import { chainsApi, pricesApi, navApi, productsApi } from '../api/client';

function platformAlert(title, message) {
  if (Platform.OS === 'web') {
    window.alert(message);
  } else {
    Alert.alert(title, message);
  }
}

export function ScanScreen({ navigation }) {
  const dynamicTheme = useTheme();
  const { user } = useAuth();
  const { location } = useLocation();
  const [hasCamera, setHasCamera] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [manualBarcode, setManualBarcode] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchMode, setSearchMode] = useState('barcode');
  const cameraRef = useRef(null);

  // Upload form state
  const [chains, setChains] = useState([]);
  const [selectedChain, setSelectedChain] = useState(null);
  const [productName, setProductName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [regularPrice, setRegularPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [imageUri, setImageUri] = useState(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') {
      setHasCamera(false);
    } else if (Camera) {
      (async () => {
        const { status } = await Camera.requestCameraPermissionsAsync();
        setHasCamera(status === 'granted');
      })();
    } else {
      setHasCamera(false);
    }
  }, []);

  useEffect(() => {
    if (location) {
      chainsApi.list({ lat: location.lat, lng: location.lng, radius: 25, limit: 50 }).then((res) => {
        setChains(res.chains || []);
      }).catch(() => { });
    }
  }, [location]);

  const handleBarcodeScanned = async ({ data }) => {
    setScanning(false);
    await lookupBarcode(data);
  };

  const lookupBarcode = async (code) => {
    if (!code || code.length < 4) {
      platformAlert('שגיאה', 'ברקוד לא תקין');
      return;
    }
    try {
      const params = {};
      if (location) {
        params.lat = location.lat;
        params.lng = location.lng;
        params.radius = 10;
      }
      const res = await navApi.scan(code, params);
      setScanResult(res);
      if (res.found) {
        setBarcode(code);
        setProductName(res.product.name);
      }
    } catch (err) {
      platformAlert('שגיאה', err.message);
    }
  };

  const handleManualSearch = async () => {
    if (!manualBarcode || manualBarcode.length < 4) {
      platformAlert('שגיאה', 'הזן ברקוד תקין');
      return;
    }
    setSearching(true);
    await lookupBarcode(manualBarcode);
    setSearching(false);
  };

  const handleProductSearch = async () => {
    if (!manualBarcode || manualBarcode.length < 2) {
      platformAlert('שגיאה', 'הזן שם מוצר לחיפוש');
      return;
    }
    setSearching(true);
    try {
      const res = await productsApi.search({ query: manualBarcode });
      if (res.products && res.products.length > 0) {
        const first = res.products[0];
        setScanResult({
          found: true,
          product: { name: first.name, category: first.category },
          prices: first.prices || [],
          cheapest: first.cheapestPrice ? { effectivePrice: first.cheapestPrice, chainName: first.cheapestChain?.name, distance: null } : null,
        });
        setBarcode(first.barcode || '');
        setProductName(first.name);
      } else {
        setScanResult({ found: false, message: 'מוצר לא נמצא', prices: [] });
      }
    } catch (err) {
      platformAlert('שגיאה', err.message);
    }
    setSearching(false);
  };

  const pickImage = async () => {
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

  const takePhoto = async () => {
    if (!cameraRef.current) return;
    const photo = await cameraRef.current.takePictureAsync({ quality: 0.8 });
    setImageUri(photo.uri);
  };

  const handleUpload = async () => {
    if (!user) {
      platformAlert('שגיאה', 'נדרשת התחברות להעלאת מחיר');
      return;
    }
    if (!selectedChain || !productName || !regularPrice || !imageUri) {
      platformAlert('שגיאה', 'נדרשים: רשת, שם מוצר, מחיר ותמונה');
      return;
    }

    setUploading(true);
    try {
      await pricesApi.upload({
        chainId: selectedChain,
        barcode: barcode || null,
        productName,
        regularPrice,
        salePrice: salePrice || null,
        saleType: salePrice ? 'FIXED' : null,
        storeLat: location?.lat,
        storeLng: location?.lng,
      }, imageUri);

      platformAlert('הצלחה', 'המחיר הועלה וממתין לאימות קהילתי (4 אישורים)');
      resetForm();
    } catch (err) {
      platformAlert('שגיאה', err.message);
    } finally {
      setUploading(false);
    }
  };

  const resetForm = () => {
    setShowUploadForm(false);
    setScanResult(null);
    setSelectedChain(null);
    setProductName('');
    setBarcode('');
    setRegularPrice('');
    setSalePrice('');
    setImageUri(null);
  };

  // Scan mode
  if (scanning && hasCamera) {
    return (
      <View style={styles.cameraContainer}>
        <Camera
          ref={cameraRef}
          style={styles.camera}
          onBarCodeScanned={handleBarcodeScanned}
          barCodeScannerSettings={{ barCodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'qr'] }}
        >
          <View style={styles.scanOverlay}>
            <View style={styles.scanFrame} />
            <Text style={styles.scanText}>כוון את המצלמה לברקוד</Text>
          </View>
          <TouchableOpacity style={styles.closeButton} onPress={() => setScanning(false)}>
            <MaterialCommunityIcons name="close" size={28} color="#fff" />
          </TouchableOpacity>
        </Camera>
      </View>
    );
  }

  // Upload form
  if (showUploadForm) {
    return (
      <ScrollView style={[styles.container, { backgroundColor: dynamicTheme.colors?.background }]}>
        <View style={styles.form}>
          <Text style={styles.formTitle}>העלאת מחיר</Text>

          <Text style={styles.label}>רשת *</Text>
          <View style={styles.chainsList}>
            {chains.map((chain) => (
              <TouchableOpacity
                key={chain.id}
                style={[styles.chainChip, selectedChain === chain.id && styles.chainChipActive]}
                onPress={() => setSelectedChain(chain.id)}
              >
                <Text style={[styles.chainChipText, selectedChain === chain.id && styles.chainChipTextActive]}>
                  {chain.name}
                </Text>
              </TouchableOpacity>
            ))}
            {chains.length === 0 && <Text style={styles.emptyText}>טוען רשתות...</Text>}
          </View>

          <Text style={styles.label}>שם המוצר *</Text>
          <TextInput style={styles.input} value={productName} onChangeText={setProductName} textAlign="right" placeholder="לדוגמה: חלב תנובה 1 ליטר" placeholderTextColor={theme.colors.textLight} />

          <Text style={styles.label}>ברקוד (אופציונלי)</Text>
          <TextInput style={styles.input} value={barcode} onChangeText={setBarcode} keyboardType="number-pad" textAlign="right" placeholder="729000001001" placeholderTextColor={theme.colors.textLight} />

          <View style={styles.priceRow}>
            <View style={styles.priceField}>
              <Text style={styles.label}>מחיר רגיל *</Text>
              <TextInput style={styles.input} value={regularPrice} onChangeText={setRegularPrice} keyboardType="decimal-pad" textAlign="center" placeholder="0.00" placeholderTextColor={theme.colors.textLight} />
            </View>
            <View style={styles.priceField}>
              <Text style={styles.label}>מחיר מבצע</Text>
              <TextInput style={styles.input} value={salePrice} onChangeText={setSalePrice} keyboardType="decimal-pad" textAlign="center" placeholder="0.00" placeholderTextColor={theme.colors.textLight} />
            </View>
          </View>

          <Text style={styles.label}>תמונת המוצר / שלט המחיר *</Text>
          <View style={styles.imageActions}>
            <TouchableOpacity style={styles.imageButton} onPress={pickImage}>
              <MaterialCommunityIcons name="image" size={24} color={theme.colors.primary} />
              <Text style={styles.imageButtonText}>גלריה</Text>
            </TouchableOpacity>
            {hasCamera && (
              <TouchableOpacity style={styles.imageButton} onPress={takePhoto}>
                <MaterialCommunityIcons name="camera" size={24} color={theme.colors.primary} />
                <Text style={styles.imageButtonText}>צלם</Text>
              </TouchableOpacity>
            )}
          </View>
          {imageUri && <Image source={{ uri: imageUri }} style={styles.previewImage} />}

          <TouchableOpacity style={styles.submitButton} onPress={handleUpload} disabled={uploading}>
            <Text style={styles.submitButtonText}>{uploading ? 'מעלה...' : 'העלה מחיר'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.cancelButton} onPress={resetForm}>
            <Text style={styles.cancelButtonText}>ביטול</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  // Default — scan or upload choice
  return (
    <View style={[styles.container, { backgroundColor: dynamicTheme.colors?.background }]}>
      <View style={styles.choiceContainer}>
        <Text style={styles.choiceTitle}>סריקת מוצרים</Text>
        <Text style={styles.choiceSubtitle}>סרוק ברקוד להשוואת מחירים מיידית, או העלה מחיר חדש</Text>

        {/* Scan result */}
        {scanResult && (
          <View style={styles.scanResultCard}>
            {scanResult.found ? (
              <>
                <Text style={styles.scanResultTitle}>{scanResult.product.name}</Text>
                <Text style={styles.scanResultCategory}>{scanResult.product.category}</Text>
                {scanResult.prices.length > 0 ? (
                  <>
                    {scanResult.cheapest && (
                      <View style={styles.cheapestHighlight}>
                        <Text style={styles.cheapestLabel}>הכי זול באזורך:</Text>
                        <Text style={styles.cheapestPrice}>{formatPrice(scanResult.cheapest.effectivePrice)}</Text>
                        <Text style={styles.cheapestChain}>{scanResult.cheapest.chainName} • {formatDistance(scanResult.cheapest.distance)}</Text>
                      </View>
                    )}
                    {scanResult.prices.map((p, i) => (
                      <View key={i} style={styles.priceRowItem}>
                        <Text style={styles.priceChainName}>{p.chainName}</Text>
                        <Text style={styles.priceValue}>{formatPrice(p.effectivePrice)}</Text>
                        <Text style={styles.priceDistance}>{formatDistance(p.distance)}</Text>
                      </View>
                    ))}
                  </>
                ) : (
                  <Text style={styles.noPricesText}>אין מחירים מאומתים באזורך עדיין</Text>
                )}
                <TouchableOpacity style={styles.uploadFromScanButton} onPress={() => setShowUploadForm(true)}>
                  <Text style={styles.uploadFromScanText}>העלה מחיר למוצר זה</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.notFoundText}>מוצר לא נמצא במאגר</Text>
                <Text style={styles.notFoundSubtext}>{scanResult.message}</Text>
                <TouchableOpacity style={styles.uploadFromScanButton} onPress={() => { setShowUploadForm(true); }}>
                  <Text style={styles.uploadFromScanText}>הוסף מחיר ידנית</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        )}

        {/* Camera scan button — only on native */}
        {hasCamera && (
          <TouchableOpacity
            style={styles.scanButton}
            onPress={() => setScanning(true)}
          >
            <MaterialCommunityIcons name="barcode-scan" size={48} color="#fff" />
            <Text style={styles.scanButtonText}>סרוק ברקוד</Text>
            <Text style={styles.scanButtonSubtext}>השוואת מחירים מיידית</Text>
          </TouchableOpacity>
        )}

        {/* Manual search — barcode or product name (web fallback + always available) */}
        <View style={styles.manualSearchContainer}>
          <View style={styles.searchModeTabs}>
            <TouchableOpacity
              style={[styles.searchModeTab, searchMode === 'barcode' && styles.searchModeTabActive]}
              onPress={() => setSearchMode('barcode')}
            >
              <Text style={[styles.searchModeText, searchMode === 'barcode' && styles.searchModeTextActive]}>חיפוש לפי ברקוד</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.searchModeTab, searchMode === 'name' && styles.searchModeTabActive]}
              onPress={() => setSearchMode('name')}
            >
              <Text style={[styles.searchModeText, searchMode === 'name' && styles.searchModeTextActive]}>חיפוש לפי שם</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.manualSearchRow}>
            <TextInput
              style={styles.manualInput}
              placeholder={searchMode === 'barcode' ? 'הזן ברקוד... (לדוגמה: 7290000901374)' : 'הזן שם מוצר... (לדוגמה: חלב)'}
              placeholderTextColor={theme.colors.textLight}
              value={manualBarcode}
              onChangeText={setManualBarcode}
              textAlign="right"
              keyboardType={searchMode === 'barcode' ? 'number-pad' : 'default'}
            />
            <TouchableOpacity
              style={styles.searchBtn}
              onPress={searchMode === 'barcode' ? handleManualSearch : handleProductSearch}
              disabled={searching}
            >
              {searching ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <MaterialCommunityIcons name="magnify" size={24} color="#fff" />
              )}
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity
          style={styles.uploadButton}
          onPress={() => setShowUploadForm(true)}
        >
          <MaterialCommunityIcons name="currency-usd" size={32} color={theme.colors.primary} />
          <Text style={styles.uploadButtonText}>העלה מחיר חדש</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  cameraContainer: { flex: 1 },
  camera: { flex: 1 },
  scanOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scanFrame: { width: 250, height: 150, borderWidth: 2, borderColor: '#fff', borderRadius: 10, backgroundColor: 'transparent' },
  scanText: { color: '#fff', fontSize: theme.fontSize.md, marginTop: theme.spacing.md },
  closeButton: { position: 'absolute', top: 50, right: 20, zIndex: 10 },
  choiceContainer: { flex: 1, padding: theme.spacing.lg, alignItems: 'center' },
  choiceTitle: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: theme.colors.text, marginTop: theme.spacing.xl },
  choiceSubtitle: { fontSize: theme.fontSize.md, color: theme.colors.textSecondary, textAlign: 'center', marginTop: theme.spacing.sm },
  scanButton: { backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.xl, padding: theme.spacing.xl, alignItems: 'center', width: '100%', marginTop: theme.spacing.xl, elevation: 3 },
  scanButtonText: { fontSize: theme.fontSize.xl, fontWeight: 'bold', color: '#fff', marginTop: theme.spacing.md },
  scanButtonSubtext: { fontSize: theme.fontSize.sm, color: theme.colors.primaryLight, marginTop: theme.spacing.xs },
  uploadButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm, marginTop: theme.spacing.lg, padding: theme.spacing.md, borderWidth: 2, borderColor: theme.colors.primary, borderRadius: theme.borderRadius.lg, width: '100%' },
  uploadButtonText: { fontSize: theme.fontSize.lg, color: theme.colors.primary, fontWeight: 'bold' },
  manualSearchContainer: { width: '100%', marginTop: theme.spacing.lg },
  searchModeTabs: { flexDirection: 'row', marginBottom: theme.spacing.sm, borderRadius: theme.borderRadius.md, overflow: 'hidden', borderWidth: 1, borderColor: theme.colors.border },
  searchModeTab: { flex: 1, paddingVertical: theme.spacing.sm, alignItems: 'center', backgroundColor: theme.colors.surface },
  searchModeTabActive: { backgroundColor: theme.colors.primary },
  searchModeText: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary },
  searchModeTextActive: { color: '#fff', fontWeight: 'bold' },
  manualSearchRow: { flexDirection: 'row', gap: theme.spacing.sm },
  manualInput: { flex: 1, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, fontSize: theme.fontSize.md, color: theme.colors.text, backgroundColor: theme.colors.surface },
  searchBtn: { backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md, paddingHorizontal: theme.spacing.md, justifyContent: 'center', alignItems: 'center' },
  scanResultCard: { backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.lg, padding: theme.spacing.lg, width: '100%', marginTop: theme.spacing.lg },
  scanResultTitle: { fontSize: theme.fontSize.lg, fontWeight: 'bold', color: theme.colors.text },
  scanResultCategory: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  cheapestHighlight: { backgroundColor: theme.colors.successLight, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, marginTop: theme.spacing.md },
  cheapestLabel: { fontSize: theme.fontSize.xs, color: theme.colors.success, fontWeight: 'bold' },
  cheapestPrice: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: theme.colors.success },
  cheapestChain: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary },
  priceRowItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: theme.spacing.sm, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  priceChainName: { fontSize: theme.fontSize.sm, color: theme.colors.text, flex: 1 },
  priceValue: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  priceDistance: { fontSize: theme.fontSize.xs, color: theme.colors.textLight, marginLeft: theme.spacing.sm },
  noPricesText: { fontSize: theme.fontSize.md, color: theme.colors.textSecondary, textAlign: 'center', padding: theme.spacing.md },
  notFoundText: { fontSize: theme.fontSize.lg, color: theme.colors.text, textAlign: 'center', fontWeight: 'bold' },
  notFoundSubtext: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, textAlign: 'center', marginTop: theme.spacing.xs },
  uploadFromScanButton: { backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, alignItems: 'center', marginTop: theme.spacing.md },
  uploadFromScanText: { color: '#fff', fontWeight: 'bold' },
  form: { padding: theme.spacing.lg },
  formTitle: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.lg },
  label: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.xs, marginTop: theme.spacing.md },
  input: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, fontSize: theme.fontSize.md, color: theme.colors.text, backgroundColor: theme.colors.surface },
  chainsList: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
  chainChip: { paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm, borderRadius: 20, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border },
  chainChipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  chainChipText: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary },
  chainChipTextActive: { color: '#fff', fontWeight: 'bold' },
  emptyText: { color: theme.colors.textSecondary },
  priceRow: { flexDirection: 'row', gap: theme.spacing.md },
  priceField: { flex: 1 },
  imageActions: { flexDirection: 'row', gap: theme.spacing.md, marginTop: theme.spacing.sm },
  imageButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs, padding: theme.spacing.md, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surface },
  imageButtonText: { color: theme.colors.primary, fontSize: theme.fontSize.sm },
  previewImage: { width: '100%', height: 150, borderRadius: theme.borderRadius.md, marginTop: theme.spacing.sm },
  submitButton: { backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md, padding: theme.spacing.lg, alignItems: 'center', marginTop: theme.spacing.lg },
  submitButtonText: { color: '#fff', fontSize: theme.fontSize.lg, fontWeight: 'bold' },
  cancelButton: { alignItems: 'center', padding: theme.spacing.md, marginTop: theme.spacing.sm },
  cancelButtonText: { color: theme.colors.textSecondary, fontSize: theme.fontSize.md },
});
