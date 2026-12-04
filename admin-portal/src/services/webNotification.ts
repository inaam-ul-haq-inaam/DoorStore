/**
 * Browser notification helpers for the admin portal.
 *
 * New-order alerts: jab portal khula hai aur koi nayi `incoming` order aati
 * hai, browser ki native Notification API se alert dikhaya jata hai
 * (desktop par system notification, mobile browser par in-app banner) —
 * sound ke saath. Ye FCM web service-worker ki zaroorat ke baghair kaam
 * karta hai jab tak tab/site khuli hai.
 */

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!isNotificationSupported()) return false;
  try {
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    const result = await Notification.requestPermission();
    return result === 'granted';
  } catch (e) {
    console.warn('[web-notify] permission request failed', e);
    return false;
  }
}

let audioCtx: AudioContext | null = null;

/** Chhota "ding" — WebAudio oscillator (koi file download nahi chahiye). */
function playDing(): void {
  try {
    audioCtx = audioCtx ?? new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, audioCtx.currentTime);
    osc.frequency.setValueAtTime(1320, audioCtx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.25, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.5);
  } catch (e) {
    console.warn('[web-notify] sound failed', e);
  }
}

/**
 * Fire-and-forget browser notification + sound. Sirf tab khule hon par
 * kaam karta hai — is liye in-app bell badge bhi saath chalta hai.
 */
export function showNewOrderAlert(title: string, body: string, orderId?: string): void {
  playDing();
  if (!isNotificationSupported() || Notification.permission !== 'granted') return;
  try {
    const n = new Notification(title, {
      body,
      icon: undefined,
      tag: orderId ? `order-${orderId}` : undefined,
    });
    n.onclick = () => {
      window.focus();
      n.close();
      window.dispatchEvent(new CustomEvent('goto-orders', { detail: { orderId } }));
    };
  } catch (e) {
    console.warn('[web-notify] display failed', e);
  }
}
