import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { auth } from '@/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';

/**
 * ProtectedRoute renders its children only when the user is authenticated
 * **and** has the admin custom claim (`admin:true`). Otherwise it redirects
 * to the login page.
 */
const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user: User | null) => {
      if (!user) {
        setIsAdmin(false);
        setChecking(false);
        return;
      }
      try {
        const idTokenResult = await user.getIdTokenResult();
        setIsAdmin(!!idTokenResult.claims.admin);
      } catch (e) {
        console.warn('Failed to get token claims', e);
        setIsAdmin(false);
      } finally {
        setChecking(false);
      }
    });
    return () => unsubscribe();
  }, []);

  if (checking) {
    // Show nothing or a tiny loader while we verify the auth state
    return null;
  }

  return isAdmin ? <>{children}</> : <Navigate to="/login" replace />;
};

export default ProtectedRoute;
