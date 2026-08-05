import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Image, Alert, Linking, ActivityIndicator, FlatList, Share } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { useAuth } from '../context/AuthContext';
import { dealsApi } from '../api/client';
import { theme, formatPrice, formatDistance, formatTimeAgo } from '../theme';
import { WebBackHeader } from '../components/WebBackHeader';

export function DealDetailScreen({ route, navigation }) {
  const { id } = route.params;
  const { user } = useAuth();
  const [deal, setDeal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reporting, setReporting] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  const loadDeal = useCallback(async () => {
    try {
      const res = await dealsApi.get(id);
      setDeal(res);
    } catch (err) {
      console.error('Deal detail error:', err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDeal();
  }, [loadDeal]);

  const handleReport = async () => {
    if (!user) {
      Alert.alert('נדרשת התחברות', 'התחבר כדי לדווח "ראיתי גם"');
      return;
    }
    setReporting(true);
    try {
      const res = await dealsApi.report(id);
      Alert.alert('תודה!', `${res.message}\nכעת יש ${res.reportCount} דיווחים.`);
      loadDeal();
    } catch (err) {
      Alert.alert('שגיאה', err.message);
    } finally {
      setReporting(false);
    }
  };

  const handleLike = async () => {
    if (!user) return;
    try {
      await dealsApi.like(id);
      loadDeal();
    } catch (err) {
      console.error('Like error:', err);
    }
  };

  const handleNavigate = () => {
    if (deal?.business?.lat && deal?.business?.lng) {
      const url = `https://waze.com/ul?ll=${deal.business.lat},${deal.business.lng}&navigate=yes`;
      Linking.openURL(url);
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `${deal.title} — ${deal.business.name}\n${deal.business.address || ''}\n\nדרך PriceFighter`,
      });
    } catch (err) {
      console.error('Share error:', err);
    }
  };

  const handleExpire = () => {
    Alert.alert('סימון כפג תוקף', 'האם המבצע כבר לא רלוונטי?', [
      { text: 'ביטול' },
      {
        text: 'כן, פג תוקף',
        onPress: async () => {
          try {
            await dealsApi.expire(id);
            Alert.alert('עודכן', 'המבצע סומן כפג תוקף');
            navigation.goBack();
          } catch (err) {
            Alert.alert('שגיאה', err.message);
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <WebBackHeader navigation={navigation} title="פרטי מבצע" />
        <View style={styles.center}><ActivityIndicator size="large" color={theme.colors.primary} /></View>
      </View>
    );
  }

  if (!deal) {
    return (
      <View style={styles.container}>
        <WebBackHeader navigation={navigation} title="פרטי מבצע" />
        <View style={styles.center}><Text>מבצע לא נמצא</Text></View>
      </View>
    );
  }

  const photos = deal.photos || [];
  const reporters = deal.reporters || [];
  const business = deal.business || {};

  return (
    <View style={styles.container}>
      <WebBackHeader navigation={navigation} title="פרטי מבצע" />
      <ScrollView style={{ flex: 1 }}>
        {/* Photos gallery */}
        {photos.length > 0 && (
          <View>
            <Image
              source={{ uri: photos[activePhotoIndex]?.url }}
              style={styles.mainPhoto}
              resizeMode="cover"
            />
            {photos.length > 1 && (
              <ScrollView horizontal style={styles.thumbnails} showsHorizontalScrollIndicator={false}>
                {photos.map((photo, i) => (
                  <TouchableOpacity
                    key={photo.id}
                    onPress={() => setActivePhotoIndex(i)}
                    style={[
                      styles.thumbnail,
                      activePhotoIndex === i && styles.thumbnailActive,
                    ]}
                  >
                    <Image source={{ uri: photo.url }} style={styles.thumbnailImage} resizeMode="cover" />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
        )}

        {/* Content */}
        <View style={styles.content}>
          {/* Title + badges */}
          <View style={styles.titleRow}>
            <Text style={styles.title}>{deal.title}</Text>
            {deal.isHot && <Text style={styles.hotIcon}>🔥</Text>}
          </View>

          <View style={styles.tagsRow}>
            <View style={styles.dealTypeBadge}>
              <Text style={styles.dealTypeText}>{deal.dealType}</Text>
            </View>
            {deal.isVerified && (
              <View style={styles.verifiedBadge}>
                <MaterialCommunityIcons name="check-decagram" size={14} color={theme.colors.success} />
                <Text style={styles.verifiedText}>מאומת ({deal.reportCount} דיווחים)</Text>
              </View>
            )}
            {deal.source === 'FACEBOOK' && (
              <View style={styles.fbBadge}>
                <MaterialCommunityIcons name="facebook" size={14} color="#1877F2" />
                <Text style={styles.fbText}>מפייסבוק</Text>
              </View>
            )}
          </View>

          {/* Business info */}
          <View style={styles.businessCard}>
            <View style={styles.businessHeader}>
              <MaterialCommunityIcons name="store" size={24} color={theme.colors.primary} />
              <Text style={styles.businessName}>{business.name}</Text>
            </View>
            {business.address && (
              <View style={styles.infoRow}>
                <MaterialCommunityIcons name="map-marker" size={16} color={theme.colors.textSecondary} />
                <Text style={styles.infoText}>{business.address}</Text>
              </View>
            )}
            {business.phone && (
              <TouchableOpacity
                style={styles.infoRow}
                onPress={() => Linking.openURL(`tel:${business.phone}`)}
              >
                <MaterialCommunityIcons name="phone" size={16} color={theme.colors.textSecondary} />
                <Text style={styles.infoText}>{business.phone}</Text>
              </TouchableOpacity>
            )}
            {business.website && (
              <TouchableOpacity
                style={styles.infoRow}
                onPress={() => Linking.openURL(business.website)}
              >
                <MaterialCommunityIcons name="web" size={16} color={theme.colors.textSecondary} />
                <Text style={styles.infoText}>אתר העסק</Text>
              </TouchableOpacity>
            )}
            {business.openingHours && (
              <View style={styles.infoRow}>
                <MaterialCommunityIcons name="clock-outline" size={16} color={theme.colors.textSecondary} />
                <Text style={styles.infoText}>שעות פתיחה זמינות</Text>
              </View>
            )}

            {/* Navigation button */}
            {business.lat && business.lng && (
              <TouchableOpacity style={styles.navButton} onPress={handleNavigate}>
                <MaterialCommunityIcons name="navigation-variant" size={20} color="#fff" />
                <Text style={styles.navButtonText}>ניווט לעסק</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Price info */}
          {(deal.salePrice || deal.regularPrice || deal.discountPercent) && (
            <View style={styles.priceCard}>
              {deal.discountPercent && (
                <View style={styles.discountBadge}>
                  <Text style={styles.discountText}>-{deal.discountPercent}% הנחה</Text>
                </View>
              )}
              <View style={styles.priceRow}>
                {deal.regularPrice && (
                  <View style={styles.priceItem}>
                    <Text style={styles.priceLabel}>מחיר רגיל</Text>
                    <Text style={styles.oldPrice}>{formatPrice(deal.regularPrice)}</Text>
                  </View>
                )}
                {deal.salePrice && (
                  <View style={styles.priceItem}>
                    <Text style={styles.priceLabel}>מחיר מבצע</Text>
                    <Text style={styles.salePrice}>{formatPrice(deal.salePrice)}</Text>
                  </View>
                )}
              </View>
              {deal.endDate && (
                <Text style={styles.endDate}>בתוקף עד: {new Date(deal.endDate).toLocaleDateString('he-IL')}</Text>
              )}
            </View>
          )}

          {/* Description */}
          {deal.description && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>תיאור המבצע</Text>
              <Text style={styles.description}>{deal.description}</Text>
            </View>
          )}

          {/* Reporters */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              דיווחים ({reporters.length})
            </Text>
            {reporters.length > 0 ? (
              reporters.map((reporter, i) => (
                <View key={i} style={styles.reporterRow}>
                  <View style={styles.reporterAvatar}>
                    <Text style={styles.reporterAvatarText}>
                      {reporter.displayName?.charAt(0) || '?'}
                    </Text>
                  </View>
                  <View style={styles.reporterInfo}>
                    <Text style={styles.reporterName}>{reporter.displayName}</Text>
                    {reporter.comment && <Text style={styles.reporterComment}>{reporter.comment}</Text>}
                    <Text style={styles.reporterTime}>{formatTimeAgo(reporter.createdAt)}</Text>
                  </View>
                </View>
              ))
            ) : (
              <Text style={styles.emptyText}>רק דיווח אחד עד כה</Text>
            )}
          </View>

          {/* Stats */}
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <MaterialCommunityIcons name="eye" size={20} color={theme.colors.textLight} />
              <Text style={styles.statText}>{deal.viewCount} צפיות</Text>
            </View>
            <View style={styles.statItem}>
              <MaterialCommunityIcons name="thumb-up-outline" size={20} color={theme.colors.textLight} />
              <Text style={styles.statText}>{deal.likeCount} לייקים</Text>
            </View>
            <View style={styles.statItem}>
              <MaterialCommunityIcons name="account-group" size={20} color={theme.colors.textLight} />
              <Text style={styles.statText}>{deal.reportCount} דיווחו</Text>
            </View>
          </View>

          {/* Action buttons */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.reportButton}
              onPress={handleReport}
              disabled={reporting}
            >
              {reporting ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <MaterialCommunityIcons name="check-circle-outline" size={20} color="#fff" />
                  <Text style={styles.actionButtonText}>ראיתי גם!</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={styles.likeButton} onPress={handleLike}>
              <MaterialCommunityIcons name="heart-outline" size={20} color={theme.colors.danger} />
              <Text style={styles.likeText}>אהבתי</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.shareButton} onPress={handleShare}>
              <MaterialCommunityIcons name="share-variant" size={20} color={theme.colors.primary} />
              <Text style={styles.shareText}>שתף</Text>
            </TouchableOpacity>
          </View>

          {/* Expire button (uploader or mod) */}
          {user && (deal.uploadedBy === user.displayName || ['MODERATOR', 'ADMIN'].includes(user.role)) && (
            <TouchableOpacity style={styles.expireButton} onPress={handleExpire}>
              <MaterialCommunityIcons name="clock-alert-outline" size={18} color={theme.colors.textSecondary} />
              <Text style={styles.expireText}>סמן כפג תוקף</Text>
            </TouchableOpacity>
          )}

          {/* Upload info */}
          <Text style={styles.uploadInfo}>
            הועלה על ידי {deal.uploadedBy} • {formatTimeAgo(deal.createdAt)}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  mainPhoto: { width: '100%', height: 280 },
  thumbnails: { padding: theme.spacing.sm, backgroundColor: theme.colors.surface },
  thumbnail: { width: 60, height: 60, marginRight: theme.spacing.xs, borderRadius: 8, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent' },
  thumbnailActive: { borderColor: theme.colors.primary },
  thumbnailImage: { width: '100%', height: '100%' },
  content: { padding: theme.spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  title: { flex: 1, fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: theme.colors.text },
  hotIcon: { fontSize: 24 },
  tagsRow: { flexDirection: 'row', gap: theme.spacing.xs, marginTop: theme.spacing.sm, flexWrap: 'wrap' },
  dealTypeBadge: { backgroundColor: theme.colors.primaryLight, borderRadius: 6, paddingHorizontal: theme.spacing.sm, paddingVertical: 4 },
  dealTypeText: { fontSize: theme.fontSize.xs, color: theme.colors.primary, fontWeight: '600' },
  verifiedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.colors.successLight, borderRadius: 6, paddingHorizontal: theme.spacing.sm, paddingVertical: 4 },
  verifiedText: { fontSize: theme.fontSize.xs, color: theme.colors.success, fontWeight: '600' },
  fbBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#E7F0FF', borderRadius: 6, paddingHorizontal: theme.spacing.sm, paddingVertical: 4 },
  fbText: { fontSize: theme.fontSize.xs, color: '#1877F2' },
  businessCard: { backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.lg, padding: theme.spacing.md, marginTop: theme.spacing.md },
  businessHeader: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginBottom: theme.spacing.sm },
  businessName: { fontSize: theme.fontSize.lg, fontWeight: 'bold', color: theme.colors.text },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingVertical: theme.spacing.xs },
  infoText: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary },
  navButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm, backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, marginTop: theme.spacing.md },
  navButtonText: { color: '#fff', fontSize: theme.fontSize.md, fontWeight: 'bold' },
  priceCard: { backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.lg, padding: theme.spacing.md, marginTop: theme.spacing.md },
  discountBadge: { alignSelf: 'flex-start', backgroundColor: theme.colors.danger, borderRadius: 8, paddingHorizontal: theme.spacing.md, paddingVertical: 4, marginBottom: theme.spacing.sm },
  discountText: { color: '#fff', fontSize: theme.fontSize.md, fontWeight: 'bold' },
  priceRow: { flexDirection: 'row', gap: theme.spacing.lg },
  priceItem: { flex: 1 },
  priceLabel: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary },
  oldPrice: { fontSize: theme.fontSize.lg, color: theme.colors.textLight, textDecorationLine: 'line-through', marginTop: 2 },
  salePrice: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: theme.colors.success, marginTop: 2 },
  endDate: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: theme.spacing.sm },
  section: { marginTop: theme.spacing.lg },
  sectionTitle: { fontSize: theme.fontSize.lg, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.sm },
  description: { fontSize: theme.fontSize.md, color: theme.colors.text, lineHeight: 24, backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.md, padding: theme.spacing.md },
  reporterRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, marginBottom: theme.spacing.xs },
  reporterAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.colors.primaryLight, justifyContent: 'center', alignItems: 'center' },
  reporterAvatarText: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.primary },
  reporterInfo: { flex: 1 },
  reporterName: { fontSize: theme.fontSize.sm, color: theme.colors.text, fontWeight: '500' },
  reporterComment: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  reporterTime: { fontSize: 10, color: theme.colors.textLight, marginTop: 2 },
  emptyText: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, padding: theme.spacing.md },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: theme.spacing.lg, paddingVertical: theme.spacing.md, backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.md },
  statItem: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  statText: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary },
  actionsRow: { flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.lg },
  reportButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs, backgroundColor: theme.colors.success, borderRadius: theme.borderRadius.md, padding: theme.spacing.md },
  actionButtonText: { color: '#fff', fontSize: theme.fontSize.sm, fontWeight: 'bold' },
  likeButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs, backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, borderWidth: 1, borderColor: theme.colors.border },
  likeText: { color: theme.colors.danger, fontSize: theme.fontSize.sm, fontWeight: 'bold' },
  shareButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs, backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, borderWidth: 1, borderColor: theme.colors.border },
  shareText: { color: theme.colors.primary, fontSize: theme.fontSize.sm, fontWeight: 'bold' },
  expireButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs, marginTop: theme.spacing.md, padding: theme.spacing.md },
  expireText: { color: theme.colors.textSecondary, fontSize: theme.fontSize.sm },
  uploadInfo: { fontSize: theme.fontSize.xs, color: theme.colors.textLight, textAlign: 'center', marginTop: theme.spacing.md, paddingBottom: theme.spacing.xl },
});
