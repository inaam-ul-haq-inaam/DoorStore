/**
 * SectionCard — seller dashboard ka order card (client mockup ke mutabik).
 *
 * Customer ka naam / phone / address kabhi show nahi hota. Sirf section items,
 * price, aur Order Manager actions dikhte hain.
 */
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { colors } from '../theme/colors';
import { formatOrderItemQuantity } from '../utils/itemQuantity';
import { MySection, toDate } from './SellerContext';

export const formatRs = (value: number) =>
  `Rs ${Math.round(Number(value) || 0).toLocaleString('en-PK')}`;

const formatOrderTime = (value: any) => {
  const d = toDate(value);
  if (!d) return '';
  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  let day = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  if (sameDay(d, now)) day = 'Today';
  else if (sameDay(d, yesterday)) day = 'Yesterday';
  const time = d
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    .replace(/\s/g, ' ');
  return `${day}, ${time}`;
};

const PILL: Record<string, { label: string; bg: string; color: string; icon: string }> = {
  forwarded: { label: 'NEW ORDER', bg: '#16A34A', color: '#FFFFFF', icon: 'notifications' },
  accepted: { label: 'ACCEPTED', bg: '#DBEAFE', color: '#1D4ED8', icon: 'checkmark-circle' },
  ready: { label: 'ORDER READY', bg: '#DCFCE7', color: '#166534', icon: 'cube' },
  completed: { label: 'COMPLETED', bg: '#E2E8F0', color: '#334155', icon: 'checkmark-done-circle' },
  new: { label: 'NEW', bg: '#FEF3C7', color: '#92400E', icon: 'time' },
};

interface Props {
  item: MySection;
  busy?: boolean;
  onAccept: () => void;
  onReject: () => void;
  onReady: () => void;
  onSend: () => void;
  onCall: () => void;
}

export const SectionCard = ({
  item,
  busy,
  onAccept,
  onReject,
  onReady,
  onSend,
  onCall,
}: Props) => {
  const { order, section } = item;
  const pill = PILL[section.status] || PILL.new;
  const orderStatus = order?.status || '';
  const closed = orderStatus === 'cancelled' || orderStatus === 'rejected' || orderStatus === 'completed';
  const shortId = String(order.id).slice(0, 8).toUpperCase();
  const timeText = formatOrderTime(order.created_at);

  const canAccept = section.status === 'forwarded' && !closed;
  const acceptedDone = ['accepted', 'ready', 'completed'].includes(section.status);
  const canReject = (section.status === 'forwarded' || section.status === 'accepted') && !closed;
  const readyDone = section.status === 'ready' || section.status === 'completed';
  const canReady = !readyDone && !closed;
  // Order Manager ko bhejne ke baad bhi button chalta rehta hai (dobara bhejne ke liye).
  const canSend = item.allSectionsReady && !closed;

  const confirmReject = () => {
    Alert.alert(
      'Reject Order',
      'Do you want to reject this order? It will go back to the Order Manager.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Reject', style: 'destructive', onPress: onReject },
      ],
    );
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={[styles.pill, { backgroundColor: pill.bg }]}>
          <Icon name={pill.icon as any} size={13} color={pill.color} />
          <Text style={[styles.pillText, { color: pill.color }]}>{pill.label}</Text>
        </View>
        <View style={styles.orderMeta}>
          <Text style={styles.orderId}>Order #{shortId}</Text>
          {!!timeText && (
            <Text style={styles.orderTime}>
              <Text style={styles.dot}>• </Text>
              {timeText}
            </Text>
          )}
        </View>
      </View>

      <View style={styles.itemsHeader}>
        <Text style={styles.itemsTitle}>Items List</Text>
        {!!section.label && <Text style={styles.sectionTag}>{section.label}</Text>}
      </View>

      {(section.items || []).map((it: any, idx: number) => {
        const image = it?.image || it?.image_url || '';
        const formattedQty = formatOrderItemQuantity(it);
        const qtyText = formattedQty.startsWith('x') ? formattedQty.slice(1) : formattedQty;
        const lineTotal = (Number(it.price) || 0) * (Number(it.quantity) || 0);
        return (
          <View key={idx} style={styles.itemRow}>
            {image ? (
              <Image source={{ uri: image }} style={styles.itemImage} />
            ) : (
              <View style={[styles.itemImage, styles.itemImageFallback]}>
                <Icon name="leaf-outline" size={22} color="#16A34A" />
              </View>
            )}
            <View style={styles.itemInfo}>
              <Text style={styles.itemName} numberOfLines={1}>
                {it.name || 'Item'}
              </Text>
              <Text style={styles.itemQty}>
                {Number(it.quantity ?? 0)} {it.unit || ''}
              </Text>
            </View>
            <View style={styles.itemRight}>
              <Text style={styles.itemQtySmall}>x {qtyText}</Text>
              <Text style={styles.itemPrice}>{formatRs(lineTotal)}</Text>
            </View>
          </View>
        );
      })}

      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>Section total</Text>
        <Text style={styles.totalValue}>{formatRs(section.subtotal)}</Text>
      </View>

      <View style={styles.hiddenNote}>
        <Icon name="eye-off-outline" size={15} color="#DC2626" />
        <Text style={styles.hiddenNoteText}>
          Customer Details Hidden - Only Order Manager Can See.
        </Text>
      </View>

      <View style={styles.actionGrid}>
        {canAccept ? (
          <TouchableOpacity
            style={[styles.actionBtn, styles.acceptBtn, busy && styles.disabled]}
            disabled={busy}
            onPress={onAccept}
            activeOpacity={0.85}
          >
            <Icon name="checkmark-circle" size={17} color="#FFFFFF" />
            <Text style={styles.actionText}>Accept Order</Text>
          </TouchableOpacity>
        ) : acceptedDone ? (
          <View style={[styles.actionBtn, styles.doneBtn]}>
            <Icon name="checkmark-done-circle" size={17} color="#166534" />
            <Text style={[styles.actionText, styles.doneText]}>Accepted</Text>
          </View>
        ) : (
          <View style={[styles.actionBtn, styles.disabledBtn]}>
            <Icon name="checkmark-circle" size={17} color="#94A3B8" />
            <Text style={[styles.actionText, styles.disabledText]}>Accept Order</Text>
          </View>
        )}

        <TouchableOpacity
          style={[
            styles.actionBtn,
            styles.rejectBtn,
            !canReject && styles.disabledBtn,
            busy && styles.disabled,
          ]}
          disabled={!canReject || busy}
          onPress={confirmReject}
          activeOpacity={0.85}
        >
          <Icon name="close-circle" size={17} color={canReject ? '#FFFFFF' : '#94A3B8'} />
          <Text style={[styles.actionText, !canReject && styles.disabledText]}>Reject Order</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.actionBtn,
            readyDone ? styles.doneBtn : styles.readyBtn,
            !canReady && !readyDone && styles.disabledBtn,
            busy && styles.disabled,
          ]}
          disabled={!canReady || busy}
          onPress={onReady}
          activeOpacity={0.85}
        >
          {busy ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Icon
                name={readyDone ? 'checkmark-done-circle' : 'cube'}
                size={readyDone ? 17 : 16}
                color={readyDone ? '#166534' : canReady ? '#FFFFFF' : '#94A3B8'}
              />
              <Text
                style={[
                  styles.actionText,
                  readyDone && styles.doneText,
                  !canReady && !readyDone && styles.disabledText,
                ]}
              >
                {readyDone ? 'Order Ready ✓' : 'Order Ready'}
              </Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.actionBtn,
            styles.sendBtn,
            !canSend && styles.disabledBtn,
            busy && styles.disabled,
          ]}
          disabled={!canSend || busy}
          onPress={onSend}
          activeOpacity={0.85}
        >
          <Icon
            name={item.sentToManager ? 'checkmark-done-circle' : 'send'}
            size={item.sentToManager ? 17 : 15}
            color={canSend ? '#FFFFFF' : '#94A3B8'}
          />
          <Text
            style={[styles.actionText, !canSend && styles.disabledText]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {item.sentToManager ? 'Sent to Order Manager' : 'Send to Order Manager'}
          </Text>
        </TouchableOpacity>
      </View>

      {!closed && !canSend && (
        <Text style={styles.sendHint}>
          Mark Order Ready first, then tap Send to Order Manager.
        </Text>
      )}
      {!closed && item.sentToManager && (
        <Text style={styles.sentHint}>
          Sent to Order Manager. Tap the button again to resend.
        </Text>
      )}

      <TouchableOpacity style={styles.callBtn} onPress={onCall} activeOpacity={0.85}>
        <View style={styles.callIconCircle}>
          <Icon name="call" size={18} color="#FFFFFF" />
        </View>
        <Text style={styles.callBtnText}>Call to Order Manager</Text>
      </TouchableOpacity>
      <Text style={styles.callNote}>Call goes to Order Manager, NOT to Customer.</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 5,
  },
  pillText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
  orderMeta: { alignItems: 'flex-end', flexShrink: 1, marginLeft: 8 },
  orderId: { fontSize: 17, fontWeight: '800', color: colors.textMain },
  orderTime: { fontSize: 11, color: colors.textMuted, marginTop: 3 },
  dot: { color: '#16A34A' },
  itemsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 12,
    marginBottom: 6,
  },
  itemsTitle: { fontSize: 14, fontWeight: '700', color: colors.textMain },
  sectionTag: {
    fontSize: 11,
    fontWeight: '700',
    color: '#166534',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: 'hidden',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  itemImage: { width: 44, height: 44, borderRadius: 10, backgroundColor: '#F1F5F9' },
  itemImageFallback: { alignItems: 'center', justifyContent: 'center' },
  itemInfo: { flex: 1, marginLeft: 12 },
  itemName: { fontSize: 15, fontWeight: '700', color: colors.textMain },
  itemQty: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  itemRight: { alignItems: 'flex-end' },
  itemQtySmall: { fontSize: 11, color: colors.textMuted, marginBottom: 2 },
  itemPrice: { fontSize: 15, fontWeight: '800', color: colors.textMain },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    marginTop: 2,
  },
  totalLabel: { fontSize: 14, fontWeight: '700', color: colors.textMain },
  totalValue: { fontSize: 16, fontWeight: '800', color: '#16A34A' },
  hiddenNote: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginTop: 10,
    gap: 6,
  },
  hiddenNoteText: { flex: 1, fontSize: 11, fontWeight: '600', color: '#B91C1C' },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  actionBtn: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: 10,
    marginBottom: 9,
    gap: 6,
  },
  acceptBtn: { backgroundColor: '#16A34A' },
  rejectBtn: { backgroundColor: '#EF4444' },
  readyBtn: { backgroundColor: '#F59E0B' },
  sendBtn: { backgroundColor: '#0D9488' },
  actionText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  disabled: { opacity: 0.4 },
  disabledBtn: { backgroundColor: '#E2E8F0' },
  disabledText: { color: '#94A3B8' },
  doneBtn: { backgroundColor: '#DCFCE7' },
  doneText: { color: '#166534' },
  sendHint: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 2,
    marginBottom: 2,
  },
  sentHint: {
    fontSize: 11,
    color: '#0F766E',
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 2,
    marginBottom: 2,
  },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2563EB',
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 2,
  },
  callIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  callBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  callNote: {
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 7,
  },
});
