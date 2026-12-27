/**
 * ResetRequestsSection — "Forgot password" requests from the app.
 *
 * User app me phone number daal kar ek doc `password_reset_requests` me
 * likhta hai (status 'pending'). Admin yahan pending requests dekhta hai,
 * naya password set karta hai (backend se; rider, shopkeeper, buyer,
 * manager), aur WhatsApp par bhej deta hai.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { db } from '@/firebase';
import { collection, doc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import WhatsApp from '@mui/icons-material/WhatsApp';
import Key from '@mui/icons-material/Key';
import { fmtDate } from '@/utils/format';
import { normalizePhone, passwordIssue, resetAccountPassword } from '@/services/sellers';

interface RequestDoc {
  id: string;
  phone?: string;
  status?: string;
  created_at?: unknown;
}

interface UserDoc {
  id: string;
  full_name?: string;
  phone?: string;
  role?: string;
}

interface PendingGroup {
  phone: string;
  ids: string[];
  latest: unknown;
}

const ROLE_LABELS: Record<string, string> = {
  buyer: 'Customer',
  rider: 'Rider',
  shopkeeper: 'Shopkeeper',
  manager: 'Order Manager',
};

const randomPassword = () => `ds${Math.floor(1000 + Math.random() * 9000)}`;

const whatsAppText = (password: string) =>
  `DoorStore: Your new password is ${password}. Use it to log in with your phone number.`;

const ResetRequestsSection: React.FC = () => {
  const [requests, setRequests] = useState<RequestDoc[]>([]);
  const [users, setUsers] = useState<UserDoc[]>([]);
  const [loading, setLoading] = useState(true);

  // Reset dialog
  const [target, setTarget] = useState<PendingGroup | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ phone: string; password: string } | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'password_reset_requests'), where('status', '==', 'pending')),
      (snap) => {
        setRequests(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
        setLoading(false);
      },
      (e) => {
        console.warn('reset requests snapshot error', e);
        setLoading(false);
      }
    );
    return unsub;
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'users'),
      (snap) => setUsers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }))),
      (e) => console.warn('users snapshot error', e)
    );
    return unsub;
  }, []);

  // Ek phone ki kai requests ho to ek row banao — sab docs ek sath done honge.
  const groups = useMemo<PendingGroup[]>(() => {
    const map = new Map<string, PendingGroup>();
    requests.forEach((r) => {
      const phone = normalizePhone(r.phone ?? '');
      if (!phone) return;
      const g = map.get(phone);
      if (g) {
        g.ids.push(r.id);
        g.latest = r.created_at ?? g.latest;
      } else {
        map.set(phone, { phone, ids: [r.id], latest: r.created_at });
      }
    });
    return [...map.values()];
  }, [requests]);

  const findUser = (phone: string) =>
    users.find((u) => normalizePhone(u.phone ?? '') === phone);

  const openReset = (g: PendingGroup) => {
    setTarget(g);
    setNewPassword(randomPassword());
    setError(null);
    setDone(null);
  };

  const closeReset = () => {
    if (!busy) setTarget(null);
  };

  const saveReset = async () => {
    if (!target) return;
    const issue = passwordIssue(newPassword);
    if (issue) {
      setError(issue);
      return;
    }
    const user = findUser(target.phone);
    if (!user) {
      setError('No account found with this phone number.');
      return;
    }
    if (user.role === 'admin') {
      setError('Admin password cannot be reset here.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await resetAccountPassword(user.id, newPassword);
      const doneAt = new Date().toISOString();
      await Promise.all(
        target.ids.map((id) =>
          updateDoc(doc(db, 'password_reset_requests', id), { status: 'done', done_at: doneAt })
        )
      );
      setDone({ phone: target.phone, password: newPassword });
    } catch (e: any) {
      setError(String(e?.message ?? 'Password could not be changed. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ textAlign: 'center', py: 6 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h6" sx={{ mb: 1.5 }}>
        Reset Requests ({groups.length})
      </Typography>

      <TableContainer component={Paper} elevation={2}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Phone</TableCell>
              <TableCell>User</TableCell>
              <TableCell>Requested</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {groups.length === 0 && (
              <TableRow>
                <TableCell colSpan={4}>
                  <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                    No pending reset requests.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {groups.map((g) => {
              const user = findUser(g.phone);
              return (
                <TableRow key={g.phone} hover>
                  <TableCell>{g.phone}</TableCell>
                  <TableCell>
                    {user ? (
                      <>
                        {user.full_name ?? 'Unnamed'}{' '}
                        <Chip
                          size="small"
                          label={ROLE_LABELS[user.role ?? ''] ?? user.role ?? 'Customer'}
                          color={user.role === 'rider' || user.role === 'manager' ? 'info' : 'default'}
                        />
                      </>
                    ) : (
                      <Typography variant="caption" color="text.secondary">
                        No account found
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>{fmtDate(g.latest)}</TableCell>
                  <TableCell align="right">
                    <Button
                      size="small"
                      variant="contained"
                      startIcon={<Key />}
                      onClick={() => openReset(g)}
                    >
                      Reset Password
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={!!target} onClose={closeReset} maxWidth="xs" fullWidth>
        <DialogTitle>Reset Password</DialogTitle>
        <DialogContent dividers>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          {target && !done && (
            <>
              <Typography variant="body2" sx={{ mb: 1.5 }}>
                {findUser(target.phone)?.full_name ?? 'User'} ({target.phone})
              </Typography>
              <TextField
                autoFocus
                fullWidth
                margin="normal"
                label="New password"
                type="text"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                helperText="At least 6 characters. Send this password to the user."
              />
            </>
          )}
          {done && (
            <>
              <Alert severity="success" sx={{ mb: 2 }}>
                Password set. Now send it on WhatsApp.
              </Alert>
              <Typography variant="body2" sx={{ mb: 1 }}>
                Password: <strong>{done.password}</strong>
              </Typography>
              <Button
                fullWidth
                variant="contained"
                color="success"
                startIcon={<WhatsApp />}
                href={`https://wa.me/${done.phone.replace('+', '')}?text=${encodeURIComponent(
                  whatsAppText(done.password)
                )}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Send on WhatsApp
              </Button>
            </>
          )}
        </DialogContent>
        <DialogActions>
          {done ? (
            <Button onClick={closeReset}>Close</Button>
          ) : (
            <>
              <Button onClick={closeReset} disabled={busy}>
                Cancel
              </Button>
              <Button variant="contained" onClick={saveReset} disabled={busy}>
                {busy ? 'Saving…' : 'Reset Password'}
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ResetRequestsSection;
