import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, RefreshControl, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { useLocation } from '../context/LocationContext';
import { nearmeApi } from '../api/client';
import { theme, formatPrice, formatDistance, formatTimeAgo } from '../theme';

export function OneTapFindScreen({ navigation }) {
  const { location } = useLocation();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [radius, setRadius] = useState(5);
  const [sort, setSort] = useState('smart');
  const [salesOnly, setSalesOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const loadData = useCallback(async () => {
    if (!location) return;
    try {
      const res = await nearmeApi.cheapest({
        lat: location.lat,
        lng: location.lng,
        radius,
        sort,
        salesOnly: salesOnly ? 'true' : 'false',
        limit: 30,
      });
      setData(res.products || []);
    } catch (err) {
      console.error('OneTapFind error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [location, radius, sort, salesOnly]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const filteredData = searchQuery
    ? data.filter((p) => p.productName.includes(searchQuery))
    : data;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={styles.loadingText}>מחפש את הזול ביותר באזורך...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Search bar */}
      <View style={styles.searchBar}>
        <MaterialCommunityIcons name="magnify" size={20} color={theme.colors.textLight} />
        <TextInput
          style={styles.searchInput}
          placeholder="חפש מוצר..."
          placeholderTextColor={theme.colors.textLight}
          value={searchQuery}
          onChangeText={setSearchQuery}
          textAlign="right"
        />
      </View>

      {/* Filters */}
      <View style={styles.filtersRow}>
        {[
          { label: '1 ק"מ', value: 1 },
          { label: '3 ק"מ', value: 3 },
          { label: '5 ק"מ', value: 5 },
          { label: '10 ק"מ', value: 10 },
          { label: '25 ק"מ', value: 25 },
        ].map((r) => (
          <TouchableOpacity
            key={r.value}
            style={[styles.filterChip, radius === r.value && styles.filterChipActive]}
            onPress={() => setRadius(r.value)}
          >
            <Text style={[styles.filterChipText, radius === r.value && styles.filterChipTextActive]}>
              {r.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.filtersRow}>
        {[
          { label: 'כדאי ביותר', value: 'smart' },
          { label: 'מחיר', value: 'price' },
          { label: 'מרחק', value: 'distance' },
          { label: 'חדש', value: 'recent' },
        ].map((s) => (
          <TouchableOpacity
            key={s.value}
            style={[styles.filterChip, sort === s.value && styles.filterChipActive]}
            onPress={() => setSort(s.value)}
          >
            <Text style={[styles.filterChipText, sort === s.value && styles.filterChipTextActive]}>
              {s.label}
            </Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          style={[styles.filterChip, salesOnly && styles.filterChipActive]}
          onPress={() => setSalesOnly(!salesOnly)}
        >
          <Text style={[styles.filterChipText, salesOnly && styles.filterChipTextActive]}>
            מבצעים
          </Text>
        </TouchableOpacity>
      </View>

      {/* Results */}
      <FlatList
        data={filteredData}
        keyExtractor={(item) => item.priceId}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <MaterialCommunityIcons name="store-search" size={48} color={theme.colors.textLight} />
            <Text style={styles.emptyText}>לא נמצאו מוצרים באזורך</Text>
            <Text style={styles.emptySubtext}>נסה להרחיב את הרדיוס או היה הראשון לדווח!</Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.productCard}
            onPress={() => navigation.navigate('ProductSearch', { query: item.productName })}
          >
            <View style={styles.productHeader}>
              <Text style={styles.productName} numberOfLines={2}>{item.productName}</Text>
              {item.salePrice && (
                <View style={styles.saleBadge}>
                  <Text style={styles.saleBadgeText}>מבצע</Text>
                </View>
              )}
            </View>

            {item.brand && <Text style={styles.productBrand}>{item.brand}</Text>}
            {item.unitSize && <Text style={styles.productUnit}>{item.unitSize}</Text>}

            <View style={styles.priceRow}>
              {item.salePrice ? (
                <>
                  <Text style={styles.oldPrice}>{formatPrice(item.regularPrice)}</Text>
                  <Text style={styles.salePrice}>{formatPrice(item.salePrice)}</Text>
                </>
              ) : (
                <Text style={styles.regularPrice}>{formatPrice(item.regularPrice)}</Text>
              )}
              {item.unitPrice && (
                <Text style={styles.unitPrice}>{item.unitPrice.price.toFixed(2)} {item.unitPrice.label}</Text>
              )}
            </View>

            <View style={styles.chainRow}>
              <View style={styles.chainInfo}>
                <MaterialCommunityIcons name="store" size={16} color={theme.colors.primary} />
                <Text style={styles.chainName}>{item.chainName}</Text>
              </View>
              <Text style={styles.distance}>{formatDistance(item.distance)}</Text>
            </View>

            {item.smartScore && (
              <View style={styles.smartScoreRow}>
                <Text style={styles.smartScoreLabel}>ציון כדאיות: {item.smartScore}₪</Text>
                <Text style={styles.smartScoreHint}>(כולל עלות נסיעה)</Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.navButton}
              onPress={() => {
                const url = `https://waze.com/ul?ll=${item.chainLat},${item.chainLng}&navigate=yes`;
                // Linking.openURL(url) — would open Waze
              }}
            >
              <MaterialCommunityIcons name="navigation-variant" size={16} color="#fff" />
              <Text style={styles.navButtonText}>ניווט</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: theme.spacing.md, color: theme.colors.textSecondary },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    margin: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  searchInput: { flex: 1, padding: theme.spacing.md, fontSize: theme.fontSize.md, color: theme.colors.text },
  filtersRow: { flexDirection: 'row', paddingHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm, gap: theme.spacing.xs },
  filterChip: { paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs, borderRadius: 20, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border },
  filterChipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  filterChipText: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary },
  filterChipTextActive: { color: '#fff', fontWeight: 'bold' },
  emptyContainer: { alignItems: 'center', padding: theme.spacing.xl, marginTop: theme.spacing.xl },
  emptyText: { fontSize: theme.fontSize.lg, color: theme.colors.text, marginTop: theme.spacing.md },
  emptySubtext: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: theme.spacing.xs, textAlign: 'center' },
  productCard: {
    backgroundColor: theme.colors.surface,
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.md,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  productHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  productName: { flex: 1, fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  saleBadge: { backgroundColor: theme.colors.danger, borderRadius: 6, paddingHorizontal: theme.spacing.xs, paddingVertical: 2, marginLeft: theme.spacing.sm },
  saleBadgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  productBrand: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  productUnit: { fontSize: theme.fontSize.xs, color: theme.colors.textLight },
  priceRow: { flexDirection: 'row', alignItems: 'center', marginTop: theme.spacing.sm, gap: theme.spacing.sm },
  oldPrice: { fontSize: theme.fontSize.sm, color: theme.colors.textLight, textDecorationLine: 'line-through' },
  salePrice: { fontSize: theme.fontSize.xl, fontWeight: 'bold', color: theme.colors.success },
  regularPrice: { fontSize: theme.fontSize.xl, fontWeight: 'bold', color: theme.colors.text },
  unitPrice: { fontSize: theme.fontSize.xs, color: theme.colors.textLight },
  chainRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: theme.spacing.sm },
  chainInfo: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  chainName: { fontSize: theme.fontSize.sm, color: theme.colors.primary, fontWeight: '600' },
  distance: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary },
  smartScoreRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, marginTop: theme.spacing.xs },
  smartScoreLabel: { fontSize: theme.fontSize.xs, color: theme.colors.warning, fontWeight: '600' },
  smartScoreHint: { fontSize: 10, color: theme.colors.textLight },
  navButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.sm,
    paddingVertical: theme.spacing.sm,
    marginTop: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  navButtonText: { color: '#fff', fontSize: theme.fontSize.sm, fontWeight: 'bold' },
});
