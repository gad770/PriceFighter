import React, { useState, useEffect, useCallback } from 'react';
import { Platform, View, Text, FlatList, StyleSheet, RefreshControl, TouchableOpacity, TextInput, Modal, Alert, ActivityIndicator, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { useAuth } from '../context/AuthContext';
import { useLocation } from '../context/LocationContext';
import { useTheme } from '../context/ThemeContext';
import { compareApi } from '../api/client';
import { theme, formatPrice, formatDistance } from '../theme';

let BarCodeScanner = null;
if (Platform.OS !== 'web') {
  BarCodeScanner = require('expo-barcode-scanner');
}

export function CompareScreen({ navigation }) {
  const dynamicTheme = useTheme();
  const { user } = useAuth();
  const { location } = useLocation();
  const [baskets, setBaskets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newBasketName, setNewBasketName] = useState('');
  const [scanning, setScanning] = useState(false);
  const [hasPermission, setHasPermission] = useState(null);
  const [activeBasket, setActiveBasket] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [comparing, setComparing] = useState(false);
  const [showAddItem, setShowAddItem] = useState(false);
  const [itemBarcode, setItemBarcode] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemScanning, setItemScanning] = useState(false);

  const loadBaskets = useCallback(async () => {
    try {
      const res = await compareApi.listBaskets();
      setBaskets(res.baskets || []);
    } catch (err) {
      console.error('Baskets error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadBaskets();
  }, [loadBaskets]);

  useEffect(() => {
    (async () => {
      const { status } = await BarCodeScanner.requestPermissionsAsync();
      setHasPermission(status === 'granted');
    })();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadBaskets();
  };

  const handleCreateBasket = async () => {
    if (!newBasketName) return;
    try {
      const res = await compareApi.createBasket(newBasketName);
      setShowCreate(false);
      setNewBasketName('');
      loadBaskets();
      openBasket(res.basket.id);
    } catch (err) {
      Alert.alert('שגיאה', err.message);
    }
  };

  const openBasket = async (basketId) => {
    try {
      const res = await compareApi.getBasket(basketId);
      setActiveBasket(res);
      runComparison(basketId);
    } catch (err) {
      console.error('Open basket error:', err);
    }
  };

  const runComparison = async (basketId) => {
    setComparing(true);
    try {
      const res = await compareApi.compareBasket(
        basketId,
        location?.lat,
        location?.lng
      );
      setComparison(res);
    } catch (err) {
      console.error('Comparison error:', err);
    } finally {
      setComparing(false);
    }
  };

  const handleAddItem = async () => {
    if (!itemBarcode || !itemName || !activeBasket) return;
    try {
      await compareApi.addItem(activeBasket.id, itemBarcode, itemName);
      setShowAddItem(false);
      setItemBarcode('');
      setItemName('');
      openBasket(activeBasket.id);
    } catch (err) {
      Alert.alert('שגיאה', err.message);
    }
  };

  const handleRemoveItem = async (itemId) => {
    try {
      await compareApi.removeItem(activeBasket.id, itemId);
      openBasket(activeBasket.id);
    } catch (err) {
      Alert.alert('שגיאה', err.message);
    }
  };

  const handleItemBarcodeScanned = (data) => {
    setItemScanning(false);
    setItemBarcode(data);
  };

  // ===== Basket detail view =====
  if (activeBasket) {
    return (
      <View style={[styles.container, { backgroundColor: dynamicTheme.colors?.background }]}>
        <View style={styles.basketHeader}>
          <TouchableOpacity onPress={() => { setActiveBasket(null); setComparison(null); }}>
            <MaterialCommunityIcons name="arrow-right" size={24} color={theme.colors.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.basketName}>{activeBasket.name}</Text>
            <Text style={styles.basketItemCount}>{activeBasket.items.length} פריטים</Text>
          </View>
          <TouchableOpacity onPress={() => runComparison(activeBasket.id)}>
            <MaterialCommunityIcons name="refresh" size={24} color={theme.colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Items list */}
        <View style={styles.itemsSection}>
          <Text style={styles.sectionTitle}>פריטים בסל</Text>
          {activeBasket.items.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{item.productName}</Text>
                <Text style={styles.itemBarcode}>{item.barcode} × {item.quantity}</Text>
              </View>
              {comparison?.bestPrices?.[item.barcode] && (
                <Text style={styles.itemBestPrice}>
                  הכי זול: {formatPrice(comparison.bestPrices[item.barcode].price)}
                </Text>
              )}
              <TouchableOpacity onPress={() => handleRemoveItem(item.id)}>
                <MaterialCommunityIcons name="close" size={18} color={theme.colors.danger} />
              </TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity style={styles.addItemBtn} onPress={() => setShowAddItem(true)}>
            <MaterialCommunityIcons name="plus" size={20} color={theme.colors.primary} />
            <Text style={styles.addItemText}>הוסף פריט</Text>
          </TouchableOpacity>
        </View>

        {/* Comparison results */}
        {comparing ? (
          <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: theme.spacing.xl }} />
        ) : comparison ? (
          <View style={styles.comparisonSection}>
            <Text style={styles.sectionTitle}>השוואת מחירים</Text>

            {comparison.summary && (
              <View style={styles.summaryCard}>
                <Text style={styles.summaryText}>
                  חסכון פוטנציאלי: ₪{comparison.summary.potentialSavings}
                </Text>
                {comparison.cheapestChain && (
                  <Text style={styles.cheapestText}>
                    הכי זול: {comparison.cheapestChain.chainName} — {formatPrice(comparison.cheapestChain.totalSale)}
                  </Text>
                )}
              </View>
            )}

            <FlatList
              data={comparison.results || []}
              keyExtractor={(item) => item.chainId}
              renderItem={({ item, index }) => (
                <View style={[styles.chainCard, index === 0 && styles.bestChainCard]}>
                  {index === 0 && (
                    <View style={styles.bestBadge}>
                      <Text style={styles.bestBadgeText}>הכי זול!</Text>
                    </View>
                  )}
                  <View style={styles.chainHeader}>
                    <View>
                      <Text style={styles.chainName}>{item.chainName}</Text>
                      <Text style={styles.chainSource}>
                        {item.source === 'online' ? '🌐 אונליין' : '👥 קהילתי'}
                        {item.isOfficial && ' • רשמי'}
                      </Text>
                    </View>
                    <View style={styles.chainPrice}>
                      <Text style={styles.chainTotal}>{formatPrice(item.totalSale)}</Text>
                      {item.totalSavings > 0 && (
                        <Text style={styles.chainSavings}>חיסכון ₪{item.totalSavings}</Text>
                      )}
                    </View>
                  </View>

                  <View style={styles.chainItemsFound}>
                    <Text style={styles.itemsFoundText}>
                      {item.itemsFound}/{item.totalItems} פריטים נמצאו
                    </Text>
                    {item.distance !== null && (
                      <Text style={styles.chainDistance}>{formatDistance(item.distance)}</Text>
                    )}
                  </View>

                  {item.missing?.length > 0 && (
                    <Text style={styles.missingText}>
                      חסרים: {item.missing.map((m) => m.productName).join(', ')}
                    </Text>
                  )}
                </View>
              )}
            />
          </View>
        ) : null}

        {/* Add item modal */}
        <Modal visible={showAddItem} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>הוסף פריט לסל</Text>

              <Text style={styles.label}>ברקוד</Text>
              <View style={styles.barcodeRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={itemBarcode}
                  onChangeText={setItemBarcode}
                  textAlign="center"
                  placeholder="הזן ברקוד"
                  keyboardType="number-pad"
                />
                <TouchableOpacity style={styles.scanBtn} onPress={() => setItemScanning(true)}>
                  <MaterialCommunityIcons name="barcode-scan" size={20} color="#fff" />
                </TouchableOpacity>
              </View>

              <Text style={styles.label}>שם מוצר</Text>
              <TextInput
                style={styles.input}
                value={itemName}
                onChangeText={setItemName}
                textAlign="right"
                placeholder="שם המוצר"
              />

              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowAddItem(false)}>
                  <Text style={styles.cancelText}>ביטול</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.confirmBtn} onPress={handleAddItem}>
                  <Text style={styles.confirmText}>הוסף</Text>
                </TouchableOpacity>
              </View>

              {itemScanning && hasPermission && (
                <BarCodeScanner.BarCodeScanner
                  style={styles.itemScanner}
                  onBarCodeScanned={handleItemBarcodeScanned}
                  barCodeTypes={[BarCodeScanner.BarCodeType.ean13, BarCodeScanner.BarCodeType.ean8]}
                />
              )}
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  // ===== Baskets list view =====
  return (
    <View style={[styles.container, { backgroundColor: dynamicTheme.colors?.background }]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>השוואת מחירים</Text>
        <Text style={styles.headerSubtitle}>השווה סל מוצרים בין כל הרשתות</Text>
      </View>

      <TouchableOpacity style={styles.createBtn} onPress={() => setShowCreate(true)}>
        <MaterialCommunityIcons name="plus" size={24} color="#fff" />
        <Text style={styles.createBtnText}>צור סל חדש</Text>
      </TouchableOpacity>

      <FlatList
        data={baskets}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: 40 }} />
          ) : (
            <View style={styles.empty}>
              <MaterialCommunityIcons name="basket" size={48} color={theme.colors.textLight} />
              <Text style={styles.emptyText}>אין סלים עדיין</Text>
              <Text style={styles.emptySubtext}>צור סל מוצרים כדי להשוות מחירים</Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.basketCard} onPress={() => openBasket(item.id)}>
            <View style={styles.basketIcon}>
              <MaterialCommunityIcons name="basket" size={24} color={theme.colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.basketCardName}>{item.name}</Text>
              <Text style={styles.basketCardMeta}>{item.itemCount} פריטים</Text>
            </View>
            {item.isMine && (
              <View style={styles.mineBadge}>
                <Text style={styles.mineText}>שלי</Text>
              </View>
            )}
            <MaterialCommunityIcons name="chevron-left" size={24} color={theme.colors.textLight} />
          </TouchableOpacity>
        )}
      />

      {/* Create basket modal */}
      <Modal visible={showCreate} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>סל חדש</Text>
            <TextInput
              style={styles.input}
              value={newBasketName}
              onChangeText={setNewBasketName}
              textAlign="right"
              placeholder="שם הסל (לדוגמה: קניות שבועיות)"
              autoFocus
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowCreate(false)}>
                <Text style={styles.cancelText}>ביטול</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={handleCreateBasket}>
                <Text style={styles.confirmText}>צור</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: { padding: theme.spacing.lg, backgroundColor: theme.colors.surface, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  headerTitle: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: theme.colors.text },
  headerSubtitle: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: theme.spacing.xs },
  createBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm, margin: theme.spacing.md, backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md, padding: theme.spacing.md },
  createBtnText: { color: '#fff', fontSize: theme.fontSize.md, fontWeight: 'bold' },
  empty: { alignItems: 'center', padding: theme.spacing.xl, marginTop: theme.spacing.xl },
  emptyText: { fontSize: theme.fontSize.lg, color: theme.colors.text, marginTop: theme.spacing.md },
  emptySubtext: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: theme.spacing.xs, textAlign: 'center' },
  basketCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surface, marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm, borderRadius: theme.borderRadius.lg, padding: theme.spacing.md },
  basketIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: theme.colors.primaryLight, justifyContent: 'center', alignItems: 'center' },
  basketCardName: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  basketCardMeta: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  mineBadge: { backgroundColor: theme.colors.primary, borderRadius: 6, paddingHorizontal: theme.spacing.sm, paddingVertical: 2, marginRight: theme.spacing.sm },
  mineText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  // Basket detail
  basketHeader: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surface, padding: theme.spacing.md, borderBottomWidth: 1, borderBottomColor: theme.colors.border, gap: theme.spacing.md },
  basketName: { fontSize: theme.fontSize.lg, fontWeight: 'bold', color: theme.colors.text },
  basketItemCount: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary },
  itemsSection: { padding: theme.spacing.md },
  sectionTitle: { fontSize: theme.fontSize.lg, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.sm },
  itemRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.sm, padding: theme.spacing.md, marginBottom: theme.spacing.xs, gap: theme.spacing.sm },
  itemName: { fontSize: theme.fontSize.md, color: theme.colors.text },
  itemBarcode: { fontSize: theme.fontSize.xs, color: theme.colors.textLight, marginTop: 2 },
  itemBestPrice: { fontSize: theme.fontSize.xs, color: theme.colors.success, fontWeight: 'bold' },
  addItemBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs, padding: theme.spacing.md, borderWidth: 1, borderColor: theme.colors.primary, borderRadius: theme.borderRadius.md, borderStyle: 'dashed', marginTop: theme.spacing.sm },
  addItemText: { color: theme.colors.primary, fontSize: theme.fontSize.sm, fontWeight: 'bold' },
  // Comparison
  comparisonSection: { padding: theme.spacing.md, flex: 1 },
  summaryCard: { backgroundColor: theme.colors.successLight, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, marginBottom: theme.spacing.md },
  summaryText: { fontSize: theme.fontSize.md, color: theme.colors.success, fontWeight: 'bold' },
  cheapestText: { fontSize: theme.fontSize.sm, color: theme.colors.success, marginTop: theme.spacing.xs },
  chainCard: { backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.lg, padding: theme.spacing.md, marginBottom: theme.spacing.sm, position: 'relative' },
  bestChainCard: { backgroundColor: theme.colors.successLight, borderWidth: 2, borderColor: theme.colors.success },
  bestBadge: { position: 'absolute', top: -8, right: theme.spacing.md, backgroundColor: theme.colors.success, borderRadius: 6, paddingHorizontal: theme.spacing.sm, paddingVertical: 2 },
  bestBadgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  chainHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  chainName: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  chainSource: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  chainPrice: { alignItems: 'flex-end' },
  chainTotal: { fontSize: theme.fontSize.xl, fontWeight: 'bold', color: theme.colors.success },
  chainSavings: { fontSize: theme.fontSize.xs, color: theme.colors.success, marginTop: 2 },
  chainItemsFound: { flexDirection: 'row', justifyContent: 'space-between', marginTop: theme.spacing.sm },
  itemsFoundText: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary },
  chainDistance: { fontSize: theme.fontSize.xs, color: theme.colors.primary },
  missingText: { fontSize: theme.fontSize.xs, color: theme.colors.danger, marginTop: theme.spacing.xs },
  // Modal
  modalOverlay: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)', padding: theme.spacing.lg },
  modalContent: { backgroundColor: '#fff', borderRadius: theme.borderRadius.lg, padding: theme.spacing.lg },
  modalTitle: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.md },
  label: { fontSize: theme.fontSize.sm, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.xs, marginTop: theme.spacing.md },
  input: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, fontSize: theme.fontSize.md, color: theme.colors.text, backgroundColor: theme.colors.surface },
  barcodeRow: { flexDirection: 'row', gap: theme.spacing.sm },
  scanBtn: { backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md, paddingHorizontal: theme.spacing.md, justifyContent: 'center', alignItems: 'center' },
  modalActions: { flexDirection: 'row', gap: theme.spacing.md, marginTop: theme.spacing.lg },
  cancelBtn: { flex: 1, alignItems: 'center', padding: theme.spacing.md, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md },
  cancelText: { color: theme.colors.textSecondary, fontSize: theme.fontSize.md },
  confirmBtn: { flex: 1, alignItems: 'center', padding: theme.spacing.md, backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md },
  confirmText: { color: '#fff', fontSize: theme.fontSize.md, fontWeight: 'bold' },
  itemScanner: { width: '100%', height: 200, marginTop: theme.spacing.md, borderRadius: theme.borderRadius.md },
});
