import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '@/firebase';
import {
  Container,
  TextField,
  Button,
  Box,
  Typography,
  Alert,
  Paper,
  InputAdornment,
} from '@mui/material';

/**
 * Login works exactly like the mobile app: the user's phone number
 * (+92 XXX XXXXXXX) is mapped to a Firebase Auth "email" and signed in
 * with email/password auth.
 *
 * Mirrors src/auth/screens/LoginScreen/controller.ts in the mobile app.
 */
const PHONE_EMAIL_DOMAIN = 'doorstore-app.com';

const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [phonePart1, setPhonePart1] = useState('');
  const [phonePart2, setPhonePart2] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const fullNumber = `+92${phonePart1}${phonePart2}`;
      const email = `${fullNumber}@${PHONE_EMAIL_DOMAIN}`;
      await signInWithEmailAndPassword(auth, email, password);
      // Role verification happens in ProtectedRoute.
      navigate('/dashboard');
    } catch (err: any) {
      const code = err?.code ?? '';
      if (code === 'auth/user-not-found') {
        setError('This phone number is not registered.');
      } else if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setError('Incorrect password.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many attempts. Please try again later.');
      } else {
        setError(err?.message ?? 'Login failed');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Container maxWidth="xs" sx={{ mt: 8 }}>
      <Paper elevation={3} sx={{ p: 4 }}>
        <Typography variant="h5" component="h1" gutterBottom align="center">
          Admin Login
        </Typography>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <Box component="form" onSubmit={handleLogin} noValidate>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <TextField
              required
              autoFocus
              label="Phone"
              placeholder="300"
              value={phonePart1}
              onChange={(e) => setPhonePart1(e.target.value.replace(/\D/g, '').slice(0, 3))}
              inputProps={{ inputMode: 'numeric', maxLength: 3 }}
              InputProps={{
                startAdornment: <InputAdornment position="start">🇵🇰 +92</InputAdornment>,
              }}
              sx={{ width: 170 }}
            />
            <TextField
              required
              label="Number"
              placeholder="1234567"
              value={phonePart2}
              onChange={(e) => setPhonePart2(e.target.value.replace(/\D/g, '').slice(0, 7))}
              inputProps={{ inputMode: 'numeric', maxLength: 7 }}
              fullWidth
            />
          </Box>
          <TextField
            label="Password"
            type="password"
            fullWidth
            required
            margin="normal"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button
            type="submit"
            variant="contained"
            color="primary"
            fullWidth
            disabled={loading}
            sx={{ mt: 2 }}
          >
            {loading ? 'Signing in…' : 'Sign In'}
          </Button>
        </Box>
      </Paper>
    </Container>
  );
};

export default LoginPage;
