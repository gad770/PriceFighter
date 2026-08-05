import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, RefreshControl, TouchableOpacity, ScrollView, Image } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { useLocation } from '../context/LocationContext';
import { chainsApi } from '../api/client';
import { theme, formatPrice, formatDistance } from '../theme';
import { WebBackHeader } from '../components/WebBackHeader';

export function ChainDetailScreen({ route, navigation }) {
  const { id } = route.params;
  const { location } = useLocation();
  const [chain, setChain] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const params = {};
      if (location) {
        params.lat = location.lat;
        params.lng = location.lng;
      }
      const [chainRes, productsRes] = await Promise.all([
        chainsApi.get(id, params),
        chainsApi.products(id, { sort: 'price' }),
      ]);
      setChain(chainRes);
      setProducts(productsRes.products || []);
    } catch (err) {
      console.error('ChainDetail error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id, location]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <WebBackHeader navigation={navigation} title={route.params?.name || 'רשת'} />
        <View style={styles.center}><Text style={styles.loadingText}>טוען...</Text></View>
      </View>
    );
  }

  if (!chain) {
    return (
      <View style={styles.container}>
        <WebBackHeader navigation={navigation} title={route.params?.name || 'רשת'} />
        <View style={styles.center}><Text>רשת לא נמצאה</Text></View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <WebBackHeader navigation={navigation} title={chain.name} />
      <ScrollView
        style={{ flex: 1 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Chain header */}
        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <MaterialCommunityIcons name="store" size={40} color="#fff" />
          </View>
          <Text style={styles.chainName}>{chain.name}</Text>
          {chain.description && <Text style={styles.chainDesc}>{chain.description}</Text>}
          <View style={styles.headerMeta}>
            {chain.distance !== null && (
              <View style={styles.metaItem}>
                <MaterialCommunityIcons name="map-marker" size={16} color={theme.colors.primaryLight} />
                <Text style={styles.metaText}>{formatDistance(chain.distance)} ממך</Text>
              </View>
            )}
            <View style={styles.metaItem}>
              <MaterialCommunityIcons name="package-variant" size={16} color={theme.colors.primaryLight} />
              <Text style={styles.metaText}>{chain.productCount} מוצרים</Text>
            </View>
          </View>
          {chain.address && (
            <Text style={styles.chainAddress}>📍 {chain.address}</Text>
          )}
        </View>

        {/* Navigation button */}
        {chain.lat && chain.lng && (
          <TouchableOpacity
            style={styles.navButton}
            onPress={() => {
              const url = `https://waze.com/ul?ll=${chain.lat},${chain.lng}&navigate=yes`;
              // Linking.openURL(url)
            }}
          >
            <MaterialCommunityIcons name="navigation-variant" size={20} color="#fff" />
            <Text style={styles.navButtonText}>ניווט לרשת</Text>
          </TouchableOpacity>
        )}

        {/* Images */}
        {chain.images?.length > 0 && (
          <ScrollView horizontal style={styles.imagesContainer} showsHorizontalScrollIndicator={false}>
            {chain.images.map((img) => (
              <Image
                key={img.id}
                source={{ uri: img.url }}
                style={styles.chainImage}
                resizeMode="cover"
              />
            ))}
          </ScrollView>
        )}

        {/* Products */}
        <Text style={styles.sectionTitle}>מוצרים ברשת ({products.length})</Text>
        {products.length === 0 ? (
          <Text style={styles.emptyText}>אין עדיין מוצרים מאומתים ברשת זו</Text>
        ) : (
          products.map((item) => (
            <View key={item.priceId} style={styles.productCard}>
              <View style={styles.productInfo}>
                <Text style={styles.productName}>{item.productName}</Text>
                {item.unitSize && <Text style={styles.productUnit}>{item.unitSize}</Text>}
              </View>
              <View style={styles.priceInfo}>
                {item.salePrice ? (
                  <>
                    <Text style={styles.oldPrice}>{formatPrice(item.regularPrice)}</Text>
                    <Text style={styles.salePrice}>{formatPrice(item.salePrice)}</Text>
                  </>
                ) : (
                  <Text style={styles.regularPrice}>{formatPrice(item.regularPrice)}</Text>
                )}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { fontSize: theme.fontSize.lg, color: theme.colors.textSecondary },
  header: { backgroundColor: theme.colors.primary, padding: theme.spacing.lg, alignItems: 'center' },
  headerIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center', marginBottom: theme.spacing.md },
  chainName: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: '#fff' },
  chainDesc: { fontSize: theme.fontSize.sm, color: theme.colors.primaryLight, marginTop: theme.spacing.xs, textAlign: 'center' },
  headerMeta: { flexDirection: 'row', gap: theme.spacing.lg, marginTop: theme.spacing.md },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  metaText: { fontSize: theme.fontSize.sm, color: theme.colors.primaryLight },
  chainAddress: { fontSize: theme.fontSize.xs, color: theme.colors.primaryLight, marginTop: theme.spacing.sm },
  navButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    margin: theme.spacing.md,
    backgroundColor: theme.colors.primaryDark,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  navButtonText: { color: '#fff', fontSize: theme.fontSize.md, fontWeight: 'bold' },
  imagesContainer: { paddingHorizontal: theme.spacing.md, marginBottom: theme.spacing.md },
  chainImage: { width: 200, height: 120, borderRadius: theme.borderRadius.md, marginRight: theme.spacing.sm },
  sectionTitle: { fontSize: theme.fontSize.lg, fontWeight: 'bold', color: theme.colors.text, paddingHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm },
  productCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
  },
  productInfo: { flex: 1 },
  productName: { fontSize: theme.fontSize.md, color: theme.colors.text, fontWeight: '500' },
  productUnit: { fontSize: theme.fontSize.xs, color: theme.colors.textLight, marginTop: 2 },
  priceInfo: { alignItems: 'flex-end' },
  oldPrice: { fontSize: theme.fontSize.xs, color: theme.colors.textLight, textDecorationLine: 'line-through' },
  salePrice: { fontSize: theme.fontSize.lg, fontWeight: 'bold', color: theme.colors.success },
  regularPrice: { fontSize: theme.fontSize.lg, fontWeight: 'bold', color: theme.colors.text },
  emptyText: { padding: theme.spacing.lg, textAlign: 'center', color: theme.colors.textSecondary },
});
