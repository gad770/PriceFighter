import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ActivityIndicator, Linking, Image, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { useLocation } from '../context/LocationContext';
import { useTheme } from '../context/ThemeContext';
import { productsApi, navApi } from '../api/client';
import { theme, formatPrice, formatDistance } from '../theme';

const CATEGORY_LABELS = {
  Dairy: 'דברי חלב', Eggs: 'ביצים', Meat: 'בשר ועוף', Fish: 'דגים',
  Bakery: 'מאפים', Vegetables: 'ירקות', Fruits: 'פירות',
  Beverages: 'משקאות', Pantry: 'מזווה', Snacks: 'חטיפים',
  Cereal: 'דגנים', Frozen: 'קפואים', Health: 'בריאות',
  PersonalCare: 'טיפוח וקוסמטיקה',
  Cleaning: 'ניקוי', Baby: 'תינוקות', Pets: 'חיות מחמד', Other: 'אחר',
};

const CATEGORY_ICONS = {
  Dairy: 'cup-water', Eggs: 'egg', Meat: 'food-drumstick', Fish: 'fish',
  Bakery: 'bread-slice', Vegetables: 'carrot', Fruits: 'fruit-cherries',
  Beverages: 'bottle-soda', Pantry: 'package-variant', Snacks: 'cookie',
  Cereal: 'bowl-mix', Frozen: 'snowflake', Health: 'medical-bag',
  PersonalCare: 'lipstick',
  Cleaning: 'spray-bottle', Baby: 'baby-carriage', Pets: 'paw', Other: 'package-variant-closed',
};

export function ProductSearchScreen({ route }) {
  const dynamicTheme = useTheme();
  const { location } = useLocation();
  const initialCategory = route.params?.category || null;
  const [query, setQuery] = useState(route.params?.query || '');
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [results, setResults] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showCategoryFilter, setShowCategoryFilter] = useState(false);

  const search = useCallback(async (searchQuery, category) => {
    const cat = category ?? selectedCategory;
    if ((!searchQuery || searchQuery.length < 2) && !cat) return;
    setLoading(true);
    try {
      if (cat && (!searchQuery || searchQuery.length < 2)) {
        // Category-only browse: use server-side endpoint
        const res = await productsApi.byCategory(cat, 1, 50);
        setResults(res.products || []);
      } else {
        const params = { query: searchQuery };
        if (location) {
          params.lat = location.lat;
          params.lng = location.lng;
          params.radius = 10;
        }
        const res = await productsApi.search(params);
        let products = res.products || [];
        if (cat) products = products.filter((p) => p.category === cat);
        setResults(products);
      }
    } catch (err) {
      console.error('Search error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [location, selectedCategory]);

  // Load categories on mount
  useEffect(() => {
    productsApi.categories()
      .then((res) => setCategories(res.categories || []))
      .catch(() => { });
  }, []);

  // Handle route params
  useEffect(() => {
    if (route.params?.query) {
      setQuery(route.params.query);
    }
    if (route.params?.category) {
      setSelectedCategory(route.params.category);
      search(route.params?.query || '', route.params.category);
    } else if (route.params?.query) {
      search(route.params.query, null);
    }
  }, [route.params?.query, route.params?.category]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (query.length >= 2 || selectedCategory) {
        search(query, selectedCategory);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [query, selectedCategory, search]);

  const handleCategorySelect = (cat) => {
    setSelectedCategory(cat);
    setShowCategoryFilter(false);
    search(query, cat);
  };

  return (
    <View style={[styles.container, { backgroundColor: dynamicTheme.colors?.background }]}>
      {/* Search Bar */}
      <View style={styles.searchBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-right" size={24} color={theme.colors.primary} />
        </TouchableOpacity>
        <MaterialCommunityIcons name="magnify" size={20} color={theme.colors.textLight} />
        <TextInput
          style={styles.searchInput}
          placeholder="חפש מוצר..."
          placeholderTextColor={theme.colors.textLight}
          value={query}
          onChangeText={setQuery}
          textAlign="right"
          autoFocus={!route.params?.category}
        />
        <TouchableOpacity onPress={() => setShowCategoryFilter(!showCategoryFilter)}>
          <MaterialCommunityIcons
            name="filter-variant"
            size={22}
            color={selectedCategory ? theme.colors.primary : theme.colors.textLight}
          />
        </TouchableOpacity>
        {query.length > 0 && (
          <TouchableOpacity onPress={() => { setQuery(''); setResults([]); }}>
            <MaterialCommunityIcons name="close-circle" size={20} color={theme.colors.textLight} />
          </TouchableOpacity>
        )}
      </View>

      {/* Category Filter Chips */}
      {showCategoryFilter && (
        <ScrollView horizontal style={styles.categoryFilterBar} showsHorizontalScrollIndicator={false}>
          <TouchableOpacity
            style={[styles.categoryChip, !selectedCategory && styles.categoryChipActive]}
            onPress={() => handleCategorySelect(null)}
          >
            <Text style={[styles.categoryChipText, !selectedCategory && styles.categoryChipTextActive]}>הכל</Text>
          </TouchableOpacity>
          {categories.map((cat) => (
            <TouchableOpacity
              key={cat.name}
              style={[styles.categoryChip, selectedCategory === cat.name && styles.categoryChipActive]}
              onPress={() => handleCategorySelect(cat.name)}
            >
              <MaterialCommunityIcons name={CATEGORY_ICONS[cat.name] || 'package-variant'} size={14} color={selectedCategory === cat.name ? '#fff' : theme.colors.textSecondary} />
              <Text style={[styles.categoryChipText, selectedCategory === cat.name && styles.categoryChipTextActive]}>
                {CATEGORY_LABELS[cat.name] || cat.name} ({cat.count})
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Active Category Badge */}
      {selectedCategory && !showCategoryFilter && (
        <View style={styles.activeCategoryBar}>
          <View style={styles.activeCategoryBadge}>
            <MaterialCommunityIcons name={CATEGORY_ICONS[selectedCategory] || 'package-variant'} size={16} color="#fff" />
            <Text style={styles.activeCategoryText}>{CATEGORY_LABELS[selectedCategory] || selectedCategory}</Text>
          </View>
          <TouchableOpacity onPress={() => handleCategorySelect(null)}>
            <MaterialCommunityIcons name="close" size={20} color={theme.colors.textSecondary} />
          </TouchableOpacity>
        </View>
      )}

      {/* Results */}
      {loading ? (
        <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: theme.spacing.xl }} />
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }}>
          {results.length === 0 && (
            <View style={styles.empty}>
              <MaterialCommunityIcons name="package-variant-closed" size={48} color={theme.colors.textLight} />
              <Text style={styles.emptyText}>לא נמצאו מוצרים</Text>
              <Text style={styles.emptySubtext}>נסה חיפוש אחר או שנה קטגוריה</Text>
            </View>
          )}
          {results.map((item) => (
            <View key={item.id} style={styles.productCard}>
              <View style={styles.productHeader}>
                <View style={styles.productImageWrap}>
                  {item.imageUrl ? (
                    <Image source={{ uri: item.imageUrl }} style={styles.productImage} resizeMode="contain" />
                  ) : (
                    <View style={styles.productImagePlaceholder}>
                      <MaterialCommunityIcons name={CATEGORY_ICONS[item.category] || 'package-variant'} size={28} color={theme.colors.textLight} />
                    </View>
                  )}
                </View>
                <View style={styles.productInfo}>
                  <Text style={styles.productName}>{item.name}</Text>
                  {item.brand && <Text style={styles.productBrand}>{item.brand}</Text>}
                  <View style={styles.productMetaRow}>
                    {item.category && (
                      <View style={styles.categoryTag}>
                        <Text style={styles.categoryTagText}>{CATEGORY_LABELS[item.category] || item.category}</Text>
                      </View>
                    )}
                    {item.unitSize && <Text style={styles.productUnit}>{item.unitSize}</Text>}
                  </View>
                </View>
                {item.cheapestPrice != null && (
                  <View style={styles.cheapestBadge}>
                    <Text style={styles.cheapestBadgeText}>הכי זול</Text>
                    <Text style={styles.cheapestPrice}>{formatPrice(item.cheapestPrice)}</Text>
                  </View>
                )}
              </View>

              {item.prices?.length > 0 && (
                <View style={styles.pricesContainer}>
                  {item.prices.map((p, i) => (
                    <View key={i} style={styles.priceRow}>
                      <View style={styles.priceChainInfo}>
                        <Text style={styles.priceChainName}>{p.chainName}</Text>
                        {p.distance != null && <Text style={styles.priceDistance}>{formatDistance(p.distance)}</Text>}
                      </View>
                      <View style={styles.priceValues}>
                        {p.salePrice ? (
                          <>
                            <Text style={styles.oldPrice}>{formatPrice(p.regularPrice)}</Text>
                            <Text style={styles.salePrice}>{formatPrice(p.salePrice)}</Text>
                          </>
                        ) : (
                          <Text style={styles.regularPrice}>{formatPrice(p.regularPrice)}</Text>
                        )}
                      </View>
                      {p.chainId && location && (
                        <TouchableOpacity
                          style={styles.navBtn}
                          onPress={() => Linking.openURL(`https://waze.com/ul?ll=${p.chainLat || ''},${p.chainLng || ''}&navigate=yes`)}
                        >
                          <MaterialCommunityIcons name="navigation-variant" size={14} color="#fff" />
                        </TouchableOpacity>
                      )}
                    </View>
                  ))}
                </View>
              )}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surface, margin: theme.spacing.md, paddingHorizontal: theme.spacing.md, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4 },
  searchInput: { flex: 1, padding: theme.spacing.md, fontSize: theme.fontSize.md, color: theme.colors.text },

  // Category filter
  categoryFilterBar: { paddingHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm },
  categoryChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, marginRight: 6 },
  categoryChipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  categoryChipText: { fontSize: 12, color: theme.colors.textSecondary },
  categoryChipTextActive: { color: '#fff', fontWeight: 'bold' },

  activeCategoryBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: theme.spacing.md, marginBottom: theme.spacing.xs },
  activeCategoryBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.colors.primary, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 4 },
  activeCategoryText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },

  // Product card
  productCard: { backgroundColor: theme.colors.surface, marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm, borderRadius: 16, padding: theme.spacing.md, elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4 },
  productHeader: { flexDirection: 'row', alignItems: 'flex-start' },
  productImageWrap: { width: 60, height: 60, borderRadius: 12, marginRight: theme.spacing.md, overflow: 'hidden' },
  productImage: { width: '100%', height: '100%' },
  productImagePlaceholder: { width: '100%', height: '100%', backgroundColor: theme.colors.background, justifyContent: 'center', alignItems: 'center' },
  productInfo: { flex: 1 },
  productName: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  productBrand: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  productMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' },
  categoryTag: { backgroundColor: theme.colors.primaryLight, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  categoryTagText: { fontSize: 10, color: theme.colors.primary, fontWeight: 'bold' },
  productUnit: { fontSize: 10, color: theme.colors.textLight },
  cheapestBadge: { backgroundColor: theme.colors.successLight, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, alignItems: 'center' },
  cheapestBadgeText: { fontSize: 10, color: theme.colors.success, fontWeight: 'bold' },
  cheapestPrice: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.success, marginTop: 2 },

  // Prices
  pricesContainer: { marginTop: theme.spacing.md, borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: theme.spacing.sm },
  priceRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: theme.spacing.sm, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  priceChainInfo: { flex: 1 },
  priceChainName: { fontSize: theme.fontSize.sm, color: theme.colors.text, fontWeight: '500' },
  priceDistance: { fontSize: theme.fontSize.xs, color: theme.colors.textLight, marginTop: 2 },
  priceValues: { alignItems: 'flex-end', flexDirection: 'row', gap: theme.spacing.xs },
  oldPrice: { fontSize: theme.fontSize.xs, color: theme.colors.textLight, textDecorationLine: 'line-through' },
  salePrice: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.success },
  regularPrice: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  navBtn: { backgroundColor: theme.colors.primary, borderRadius: 6, padding: theme.spacing.xs, marginLeft: theme.spacing.sm },

  // Empty
  empty: { alignItems: 'center', padding: theme.spacing.xl, marginTop: theme.spacing.xl },
  emptyText: { fontSize: theme.fontSize.lg, color: theme.colors.text, marginTop: theme.spacing.md },
  emptySubtext: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: theme.spacing.xs },
  backBtn: { paddingRight: theme.spacing.sm },
});
