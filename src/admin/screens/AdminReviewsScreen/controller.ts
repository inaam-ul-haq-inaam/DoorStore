import { useState, useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import { AdminDrawerNavigationProp } from '../../../navigation/types';
import { firebaseDb } from '../../../services/firebase';
import { useAdminStore } from '../../../hooks/useAdminStore';

export interface ReviewOrder {
  id: string;
  customer_name: string;
  created_at: string;
  rating: number;
  review_text?: string;
}

export const useAdminReviewsController = () => {
  const navigation = useNavigation<AdminDrawerNavigationProp>();
  // Reviews bhi order ke store tak scoped — Lahore admin Peshawar ki reviews
  // apni rating me include nahi karta.
  const { storeId } = useAdminStore();
  const [reviews, setReviews] = useState<ReviewOrder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const query = storeId
      ? firebaseDb.collection('orders').where('store_id', '==', storeId).where('is_rated', '==', true)
      : firebaseDb.collection('orders').where('is_rated', '==', true);

    const unsubscribe = query
      .onSnapshot(snapshot => {
        const fetched: ReviewOrder[] = [];
        snapshot.forEach(doc => {
          const data = doc.data();
          fetched.push({
            id: doc.id,
            customer_name: data.customer_name || 'Unknown Customer',
            created_at: data.created_at || new Date().toISOString(),
            rating: data.rating || 0,
            review_text: data.review_text || '',
          });
        });

        fetched.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

        setReviews(fetched);
        setLoading(false);
      }, (error) => {
        console.error('Error fetching reviews:', error);
        setLoading(false);
      });

    return () => unsubscribe();
  }, [storeId]);

  const handleGoBack = () => {
    navigation.goBack();
  };

  return { reviews, loading, handleGoBack };
};
