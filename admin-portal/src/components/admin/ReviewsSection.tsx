import React, { useEffect, useMemo, useState } from 'react';
import { db } from '@/firebase';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  Box,
  Paper,
  Typography,
  Rating,
  CircularProgress,
  Grid,
  Chip,
} from '@mui/material';
import { fmtDate } from '@/utils/format';
import { useStoreScope } from '@/hooks/useStoreScope';

interface ReviewOrder {
  id: string;
  customer_name?: string;
  rating?: number;
  review_text?: string;
  created_at?: unknown;
}

/**
 * ReviewsSection — mirrors the mobile app's AdminReviewsScreen:
 * live list of rated orders (is_rated == true) with stars + review text.
 * Read-only, same as the app.
 */
const ReviewsSection: React.FC = () => {
  const [reviews, setReviews] = useState<ReviewOrder[]>([]);
  const [loading, setLoading] = useState(true);
  // Reviews bhi order ke store tak scoped.
  const { storeId, ready: scopeReady } = useStoreScope();

  useEffect(() => {
    if (!scopeReady) return undefined;
    const filters = [where('is_rated', '==', true)];
    if (storeId) filters.push(where('store_id', '==', storeId));
    const unsub = onSnapshot(
      query(collection(db, 'orders'), ...filters),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as ReviewOrder[];
        list.sort((a, b) => {
          const ta = (a.created_at as any)?.toDate?.() ?? new Date(0);
          const tb = (b.created_at as any)?.toDate?.() ?? new Date(0);
          return tb.getTime() - ta.getTime();
        });
        setReviews(list);
        setLoading(false);
      },
      (e) => {
        console.warn('reviews snapshot error', e);
        setLoading(false);
      }
    );
    return unsub;
  }, [storeId, scopeReady]);

  const avg = useMemo(() => {
    const rated = reviews.filter((r) => typeof r.rating === 'number');
    if (!rated.length) return 0;
    return rated.reduce((s, r) => s + Number(r.rating), 0) / rated.length;
  }, [reviews]);

  if (loading) {
    return (
      <Box sx={{ textAlign: 'center', py: 6 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <Typography variant="h6">Customer Reviews ({reviews.length})</Typography>
        <Chip size="small" label={avg > 0 ? `${avg.toFixed(1)} / 5.0` : 'No ratings yet'} />
      </Box>

      {reviews.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
          No reviews yet.
        </Typography>
      ) : (
        <Grid container spacing={2}>
          {reviews.map((r) => (
            <Grid item xs={12} sm={6} md={4} key={r.id}>
              <Paper elevation={2} sx={{ p: 2, height: '100%' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                  <Typography variant="subtitle2">{r.customer_name ?? 'Customer'}</Typography>
                  <Rating value={Number(r.rating ?? 0)} readOnly size="small" />
                </Box>
                <Typography variant="body2" sx={{ minHeight: 36 }}>
                  {r.review_text ? `"${r.review_text}"` : '—'}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Order #{r.id.slice(0, 8).toUpperCase()} • {fmtDate(r.created_at)}
                </Typography>
              </Paper>
            </Grid>
          ))}
        </Grid>
      )}
    </Box>
  );
};

export default ReviewsSection;
