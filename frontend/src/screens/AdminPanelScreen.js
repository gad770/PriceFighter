import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, RefreshControl, TouchableOpacity, TextInput, Alert, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { adminApi } from '../api/client';
import { theme as staticTheme } from '../theme';

const ROLES = ['REGISTERED', 'VERIFIER', 'MODERATOR', 'ADMIN'];
const ROLE_LABELS = {
  GUEST: 'אורח',
  REGISTERED: 'רשום',
  VERIFIER: 'מאמת',
  MODERATOR: 'מנהל',
  ADMIN: 'מנהל ראשי',
};

export function AdminPanelScreen({ navigation }) {
  const dynamicTheme = useTheme();
  const { canAdmin } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  const loadUsers = useCallback(async () => {
    try {
      const params = { limit: 100 };
      if (search) params.search = search;
      if (roleFilter) params.role = roleFilter;
      const res = await adminApi.listUsers(params);
      setUsers(res.users || []);
    } catch (err) {
      console.error('Admin users error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, roleFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const onRefresh = () => {
    setRefreshing(true);
    loadUsers();
  };

  const handleSuspend = (user) => {
    Alert.prompt('השעיה', `כמה ימים להשעות את ${user.displayName}?`, [
      { text: 'ביטול' },
      { text: 'השעה', onPress: async (days) => {
        try {
          await adminApi.suspendUser(user.id, parseInt(days) || 7);
          Alert.alert('הושעה', `${user.displayName} הושעה ל-${days || 7} ימים`);
          loadUsers();
        } catch (err) { Alert.alert('שגיאה', err.message); }
      }},
    ]);
  };

  const handleBan = (user) => {
    Alert.alert('חסימה', `האם לחסום את ${user.displayName} לצמיתות?`, [
      { text: 'ביטול' },
      { text: 'חסום', style: 'destructive', onPress: async () => {
        try {
          await adminApi.banUser(user.id);
          Alert.alert('נחסם', `${user.displayName} נחסם`);
          loadUsers();
        } catch (err) { Alert.alert('שגיאה', err.message); }
      }},
    ]);
  };

  const handleRoleChange = (user) => {
    Alert.alert(
      'שינוי תפקיד',
      `תפקיד נוכחי: ${ROLE_LABELS[user.role] || user.role}`,
      ROLES.map((role) => ({
        text: ROLE_LABELS[role],
        onPress: async () => {
          try {
            await adminApi.changeRole(user.id, role);
            Alert.alert('עודכן', `תפקיד שונה ל-${ROLE_LABELS[role]}`);
            loadUsers();
          } catch (err) { Alert.alert('שגיאה', err.message); }
        },
      })),
      { cancelable: true }
    );
  };

  if (!canAdmin) {
    return (
      <View style={[styles.center, { backgroundColor: dynamicTheme.colors?.background }]}>
        <MaterialCommunityIcons name="lock" size={48} color={staticTheme.colors.textLight} />
        <Text style={styles.noAccessText}>אין הרשאה לדף זה</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: dynamicTheme.colors?.background }]}>
        <ActivityIndicator size="large" color={staticTheme.colors.primary} />
      </View>
    );
  }

  const renderUser = ({ item }) => (
    <View style={styles.userCard}>
      <View style={styles.userHeader}>
        <View style={styles.userAvatar}>
          <Text style={styles.userAvatarText}>{item.displayName?.charAt(0) || '?'}</Text>
        </View>
        <View style={styles.userInfo}>
          <Text style={styles.userName}>{item.displayName}</Text>
          <Text style={styles.userPhone}>{item.phone}</Text>
        </View>
        <TouchableOpacity style={styles.roleBadge} onPress={() => handleRoleChange(item)}>
          <Text style={styles.roleBadgeText}>{ROLE_LABELS[item.role] || item.role}</Text>
          <MaterialCommunityIcons name="chevron-down" size={14} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.userStats}>
        <Text style={styles.statText}>מחירים: {item._count?.prices || 0}</Text>
        <Text style={styles.statText}>אימותים: {item._count?.verifications || 0}</Text>
        <Text style={styles.statText}>מוניטין: {item.reputation}</Text>
      </View>

      {item.isBanned && (
        <View style={styles.bannedBadge}>
          <MaterialCommunityIcons name="block-helper" size={14} color="#fff" />
          <Text style={styles.bannedText}>חשבון חסום</Text>
        </View>
      )}
      {item.isSuspended && (
        <View style={styles.suspendedBadge}>
          <MaterialCommunityIcons name="pause" size={14} color="#fff" />
          <Text style={styles.suspendedText}>מושעה עד {item.suspendedUntil ? new Date(item.suspendedUntil).toLocaleDateString('he-IL') : '?'}</Text>
        </View>
      )}

      <View style={styles.actionsRow}>
        <TouchableOpacity style={styles.actionBtn} onPress={() => handleSuspend(item)}>
          <MaterialCommunityIcons name="pause" size={16} color={staticTheme.colors.warning} />
          <Text style={[styles.actionText, { color: staticTheme.colors.warning }]}>השעה</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionBtn} onPress={() => handleBan(item)}>
          <MaterialCommunityIcons name="block-helper" size={16} color={staticTheme.colors.danger} />
          <Text style={[styles.actionText, { color: staticTheme.colors.danger }]}>חסום</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionBtn} onPress={() => handleRoleChange(item)}>
          <MaterialCommunityIcons name="shield-account" size={16} color={staticTheme.colors.primary} />
          <Text style={[styles.actionText, { color: staticTheme.colors.primary }]}>תפקיד</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: dynamicTheme.colors?.background }]}>
      <View style={styles.searchBar}>
        <MaterialCommunityIcons name="magnify" size={20} color={staticTheme.colors.textLight} />
        <TextInput
          style={styles.searchInput}
          placeholder="חפש משתמש..."
          placeholderTextColor={staticTheme.colors.textLight}
          value={search}
          onChangeText={setSearch}
          textAlign="right"
        />
      </View>

      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[styles.filterChip, !roleFilter && styles.filterChipActive]}
          onPress={() => setRoleFilter('')}
        >
          <Text style={[styles.filterText, !roleFilter && styles.filterTextActive]}>הכל</Text>
        </TouchableOpacity>
        {ROLES.map((role) => (
          <TouchableOpacity
            key={role}
            style={[styles.filterChip, roleFilter === role && styles.filterChipActive]}
            onPress={() => setRoleFilter(role)}
          >
            <Text style={[styles.filterText, roleFilter === role && styles.filterTextActive]}>
              {ROLE_LABELS[role]}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={users}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        renderItem={renderUser}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>אין משתמשים</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: staticTheme.colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  noAccessText: { fontSize: staticTheme.fontSize.lg, color: staticTheme.colors.textLight, marginTop: staticTheme.spacing.md },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: staticTheme.colors.surface, margin: staticTheme.spacing.md, paddingHorizontal: staticTheme.spacing.md, borderRadius: 12, borderWidth: 1, borderColor: staticTheme.colors.border },
  searchInput: { flex: 1, padding: staticTheme.spacing.md, fontSize: staticTheme.fontSize.md, color: staticTheme.colors.text },
  filterRow: { flexDirection: 'row', paddingHorizontal: staticTheme.spacing.md, marginBottom: staticTheme.spacing.sm, gap: staticTheme.spacing.xs, flexWrap: 'wrap' },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: staticTheme.colors.surface, borderWidth: 1, borderColor: staticTheme.colors.border },
  filterChipActive: { backgroundColor: staticTheme.colors.primary, borderColor: staticTheme.colors.primary },
  filterText: { fontSize: 12, color: staticTheme.colors.textSecondary },
  filterTextActive: { color: '#fff', fontWeight: 'bold' },
  userCard: { backgroundColor: staticTheme.colors.surface, marginHorizontal: staticTheme.spacing.md, marginBottom: staticTheme.spacing.sm, borderRadius: 16, padding: staticTheme.spacing.md, elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4 },
  userHeader: { flexDirection: 'row', alignItems: 'center' },
  userAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: staticTheme.colors.primaryLight, justifyContent: 'center', alignItems: 'center' },
  userAvatarText: { fontSize: 18, fontWeight: 'bold', color: staticTheme.colors.primary },
  userInfo: { flex: 1, marginLeft: staticTheme.spacing.md },
  userName: { fontSize: staticTheme.fontSize.md, fontWeight: 'bold', color: staticTheme.colors.text },
  userPhone: { fontSize: staticTheme.fontSize.xs, color: staticTheme.colors.textSecondary, marginTop: 2 },
  roleBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: staticTheme.colors.primary, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  roleBadgeText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  userStats: { flexDirection: 'row', gap: staticTheme.spacing.md, marginTop: staticTheme.spacing.sm },
  statText: { fontSize: staticTheme.fontSize.xs, color: staticTheme.colors.textSecondary },
  bannedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: staticTheme.spacing.sm, backgroundColor: staticTheme.colors.danger, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  bannedText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  suspendedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: staticTheme.spacing.sm, backgroundColor: staticTheme.colors.warning, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  suspendedText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  actionsRow: { flexDirection: 'row', gap: staticTheme.spacing.md, marginTop: staticTheme.spacing.md, paddingTop: staticTheme.spacing.sm, borderTopWidth: 1, borderTopColor: staticTheme.colors.border },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionText: { fontSize: staticTheme.fontSize.sm, fontWeight: '600' },
  empty: { alignItems: 'center', padding: staticTheme.spacing.xl, marginTop: staticTheme.spacing.xl },
  emptyText: { fontSize: staticTheme.fontSize.lg, color: staticTheme.colors.textLight },
});
