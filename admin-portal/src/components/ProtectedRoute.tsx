import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { auth, db } from '@/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { Box, CircularProgress } from '@mui/material';

/**
 * Roles that can access the admin portal — same as the mobile app's
 * AdminNavigator (admin OR shopkeeper). The role lives in the Firestore
 * users/{uid} document, not in custom claims.
 */
const ADMIN_ROLES = ['admin', 'shopkeeper'];

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user: User | null) => {
      if (!user) {
        setAllowed(false);
        setChecking(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        const role = snap.exists() ? snap.data().role : null;
        setAllowed(ADMIN_ROLES.includes(role));
      } catch (e) {
        console.warn('Failed to load user role', e);
        setAllowed(false);
      } finally {
        setChecking(false);
      }
    });
    return () => unsubscribe();
  }, []);

  if (checking) {
    return (
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '50vh',
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  return allowed ? <>{children}</> : <Navigate to="/login" replace />;
};

export default ProtectedRoute;
