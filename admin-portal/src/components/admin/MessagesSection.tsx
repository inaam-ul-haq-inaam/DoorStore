import React, { useEffect, useRef, useState } from 'react';
import { db } from '@/firebase';
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  addDoc,
  query,
  orderBy,
  where,
} from 'firebase/firestore';
import {
  Box,
  Paper,
  Typography,
  Avatar,
  Badge,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  TextField,
  IconButton,
  Button,
} from '@mui/material';
import Send from '@mui/icons-material/Send';
import { useStoreScope } from '@/hooks/useStoreScope';

interface ChatDoc {
  id: string;
  customerName?: string;
  lastMessage?: string;
  lastMessageAt?: unknown;
  unreadByAdmin?: boolean;
}

interface MessageDoc {
  id: string;
  text?: string;
  createdAt?: unknown;
  isAdmin?: boolean;
  senderName?: string;
}

/**
 * MessagesSection — mirrors the mobile app's InboxScreen + AdminChatScreen:
 * live chat list ordered by lastMessageAt, unread badges, and a chat
 * dialog that reads/writes chats/{customerId}/messages with the exact
 * same document shape the app uses.
 */
const MessagesSection: React.FC = () => {
  const [chats, setChats] = useState<ChatDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<ChatDoc | null>(null);
  const [messages, setMessages] = useState<MessageDoc[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  // Per-store threads — Lahore admin Peshawar ki chats na dekhe.
  const { storeId, ready: scopeReady } = useStoreScope();

  useEffect(() => {
    if (!scopeReady) return undefined;
    const chatsQuery = storeId
      ? query(
          collection(db, 'chats'),
          where('store_id', '==', storeId),
          orderBy('lastMessageAt', 'desc'),
        )
      : query(collection(db, 'chats'), orderBy('lastMessageAt', 'desc'));
    const unsub = onSnapshot(
      chatsQuery,
      (snap) => {
        setChats(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
        setLoading(false);
      },
      (e) => {
        console.warn('chats snapshot error', e);
        setLoading(false);
      }
    );
    return unsub;
  }, [storeId, scopeReady]);

  useEffect(() => {
    if (!active) {
      setMessages([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'chats', active.id, 'messages'), orderBy('createdAt', 'asc')),
      (snap) => {
        setMessages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
      },
      (e) => console.warn('messages snapshot error', e)
    );
    // Clear the unread flag on open, same as the app.
    setDoc(doc(db, 'chats', active.id), { unreadByAdmin: false }, { merge: true }).catch((e) =>
      console.warn('clear unread failed', e)
    );
    return unsub;
  }, [active?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = async () => {
    if (!active || !input.trim()) return;
    setSending(true);
    const text = input.trim();
    setInput('');
    try {
      await addDoc(collection(db, 'chats', active.id, 'messages'), {
        text,
        senderId: 'admin',
        senderName: 'Shop',
        createdAt: new Date().toISOString(),
        isAdmin: true,
      });
      await setDoc(
        doc(db, 'chats', active.id),
        {
          unreadByAdmin: false,
          lastMessage: text,
          lastMessageAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (e) {
      console.warn('send failed', e);
      setInput(text);
    } finally {
      setSending(false);
    }
  };

  const fmtTime = (value: any) => {
    if (!value) return '';
    const d = typeof value?.toDate === 'function' ? value.toDate() : new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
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
      <Typography variant="h6" gutterBottom>
        Messages ({chats.length})
      </Typography>

      {chats.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
          No customer chats yet.
        </Typography>
      ) : (
        chats.map((c) => (
          <Paper
            key={c.id}
            elevation={2}
            onClick={() => setActive(c)}
            sx={{
              p: 1.5,
              mb: 1,
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
              cursor: 'pointer',
              '&:hover': { boxShadow: 6 },
            }}
          >
            <Badge color="error" variant="dot" invisible={!c.unreadByAdmin}>
              <Avatar sx={{ width: 40, height: 40 }}>
                {(c.customerName ?? '?').charAt(0).toUpperCase()}
              </Avatar>
            </Badge>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="subtitle2">{c.customerName ?? 'Customer'}</Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {c.lastMessage ?? '—'}
              </Typography>
            </Box>
            <Typography variant="caption" color="text.secondary">
              {fmtTime(c.lastMessageAt)}
            </Typography>
          </Paper>
        ))
      )}

      {/* Chat dialog */}
      <Dialog
        open={!!active}
        onClose={() => setActive(null)}
        maxWidth="sm"
        fullWidth
        PaperProps={{ sx: { height: '70vh', display: 'flex', flexDirection: 'column' } }}
      >
        <DialogTitle>
          {active?.customerName ?? 'Chat'}
        </DialogTitle>
        <DialogContent dividers sx={{ flex: 1, overflowY: 'auto', bgcolor: 'grey.50' }}>
          {messages.map((m) => (
            <Box
              key={m.id}
              sx={{
                display: 'flex',
                justifyContent: m.isAdmin ? 'flex-end' : 'flex-start',
                mb: 1,
              }}
            >
              <Paper
                sx={{
                  px: 1.5,
                  py: 1,
                  maxWidth: '75%',
                  bgcolor: m.isAdmin ? 'primary.main' : 'background.paper',
                  color: m.isAdmin ? 'primary.contrastText' : 'text.primary',
                }}
              >
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                  {m.text}
                </Typography>
                <Typography variant="caption" sx={{ opacity: 0.7 }}>
                  {fmtTime(m.createdAt)}
                </Typography>
              </Paper>
            </Box>
          ))}
          <div ref={bottomRef} />
        </DialogContent>
        <Box sx={{ display: 'flex', gap: 1, p: 1.5 }}>
          <TextField
            size="small"
            fullWidth
            placeholder="Type a message…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <IconButton color="primary" onClick={send} disabled={sending || !input.trim()}>
            <Send />
          </IconButton>
        </Box>
      </Dialog>
    </Box>
  );
};

export default MessagesSection;
