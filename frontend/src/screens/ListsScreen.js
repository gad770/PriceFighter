import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, RefreshControl, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { listsApi } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { theme, formatPrice } from '../theme';

export function ListsScreen({ navigation }) {
  const dynamicTheme = useTheme();
  const [lists, setLists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadLists = useCallback(async () => {
    try {
      const res = await listsApi.list();
      setLists(res.lists || []);
    } catch (err) {
      console.error('Lists error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadLists();
  }, [loadLists]);

  const onRefresh = () => {
    setRefreshing(true);
    loadLists();
  };

  return (
    <View style={[styles.container, { backgroundColor: dynamicTheme.colors?.background }]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>רשימות מוצרים</Text>
        <Text style={styles.headerSubtitle}>עקוב אחר מחירי סל הקניות שלך</Text>
      </View>

      <FlatList
        data={lists}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <MaterialCommunityIcons name="format-list-bulleted" size={48} color={theme.colors.textLight} />
            <Text style={styles.emptyText}>אין רשימות עדיין</Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.listCard}
            onPress={() => navigation.navigate('ListDetail', { id: item.id, name: item.name })}
          >
            <View style={styles.listIcon}>
              <MaterialCommunityIcons name="cart" size={24} color={theme.colors.primary} />
            </View>
            <View style={styles.listInfo}>
              <Text style={styles.listName}>{item.name}</Text>
              {item.description && <Text style={styles.listDesc} numberOfLines={1}>{item.description}</Text>}
              <Text style={styles.listMeta}>{item.productCount} מוצרים</Text>
            </View>
            {item.type === 'OFFICIAL' && (
              <View style={styles.officialBadge}>
                <Text style={styles.officialText}>רשמי</Text>
              </View>
            )}
            <MaterialCommunityIcons name="chevron-left" size={24} color={theme.colors.textLight} />
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: { padding: theme.spacing.lg, backgroundColor: theme.colors.surface, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  headerTitle: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: theme.colors.text },
  headerSubtitle: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: theme.spacing.xs },
  listCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surface, marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm, borderRadius: theme.borderRadius.lg, padding: theme.spacing.md },
  listIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: theme.colors.primaryLight, justifyContent: 'center', alignItems: 'center' },
  listInfo: { flex: 1, marginLeft: theme.spacing.md },
  listName: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  listDesc: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  listMeta: { fontSize: theme.fontSize.xs, color: theme.colors.primary, marginTop: 2 },
  officialBadge: { backgroundColor: theme.colors.gold, borderRadius: 6, paddingHorizontal: theme.spacing.xs, paddingVertical: 2, marginRight: theme.spacing.sm },
  officialText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  empty: { alignItems: 'center', padding: theme.spacing.xl, marginTop: theme.spacing.xl },
  emptyText: { fontSize: theme.fontSize.lg, color: theme.colors.textSecondary, marginTop: theme.spacing.md },
});
