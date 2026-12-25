/**
 * Order Manager demo data — Phase 1.
 *
 * Firestore me abhi `sellers` / `riders` collection nahi hai, is liye demo
 * ke liye ye file. Order ka shape bilkul wahi hai jo app likhti hai, plus
 * Phase 1 ke naye fields (payment_type, order_categories).
 */

export interface DemoOrderItem {
  id: string;
  name: string;
  category: string;
  price: number;
  quantity: number;
  unit?: string;
}

export interface DemoOrder {
  id: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  delivery_area: string;
  items: DemoOrderItem[];
  total_amount: number;
  delivery_fee: number | 'Pending';
  distance_km: number;
  status: string;
  payment_type: 'cod' | 'advance';
  order_categories: string[];
  created_at: string;
}

export interface DemoSeller {
  id: string;
  name: string;
  shop_name: string;
  category: 'vegetables' | 'fruits' | 'meat';
  area: string;
  phone: string;
}

export interface DemoRider {
  id: string;
  name: string;
  phone: string;
  area: string;
}

export const DEMO_SELLERS: DemoSeller[] = [
  { id: 'sel-1', name: 'Haji Karim', shop_name: 'Tehkal Sabzi Shop', category: 'vegetables', area: 'Tehkal', phone: '0300-1111111' },
  { id: 'sel-2', name: 'Naeem', shop_name: 'Board Bazaar Sabzi', category: 'vegetables', area: 'Board Bazaar', phone: '0300-2222222' },
  { id: 'sel-3', name: 'Asif', shop_name: 'Fresh Fruit Center', category: 'fruits', area: 'Tehkal', phone: '0300-3333333' },
  { id: 'sel-4', name: 'Bilal', shop_name: 'Bilal Fruit Corner', category: 'fruits', area: 'University Road', phone: '0300-4444444' },
  { id: 'sel-5', name: 'Bismillah Meat', shop_name: 'Bismillah Meat Shop', category: 'meat', area: 'Tehkal', phone: '0300-5555555' },
  { id: 'sel-6', name: 'Gul Khan', shop_name: 'Gul Meat House', category: 'meat', area: 'Hayatabad', phone: '0300-6666666' },
];

export const DEMO_RIDERS: DemoRider[] = [
  { id: 'rid-1', name: 'Shahid', phone: '0301-1111111', area: 'Tehkal' },
  { id: 'rid-2', name: 'Waqas', phone: '0301-2222222', area: 'Tehkal' },
  { id: 'rid-3', name: 'Imran', phone: '0301-3333333', area: 'University Road' },
  { id: 'rid-4', name: 'Faisal', phone: '0301-4444444', area: 'Hayatabad' },
];

export const DEMO_ORDERS: DemoOrder[] = [
  {
    id: 'demo-1042',
    customer_name: 'Ali Khan',
    customer_phone: '0345-1234567',
    delivery_address: 'House 12, Street 4, Tehkal Payan, Peshawar',
    delivery_area: 'Tehkal',
    items: [
      { id: 'p-aloo', name: 'Aloo', category: 'Vegetables', price: 80, quantity: 2, unit: 'Kg' },
      { id: 'p-seb', name: 'Seb', category: 'Fruits', price: 250, quantity: 1, unit: 'Kg' },
      { id: 'p-chicken', name: 'Chicken', category: 'Meat', price: 520, quantity: 1, unit: 'Kg' },
    ],
    total_amount: 1010,
    delivery_fee: 150,
    distance_km: 3.5,
    status: 'incoming',
    payment_type: 'cod',
    order_categories: ['vegetables', 'fruits', 'meat'],
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-1043',
    customer_name: 'Sara Bibi',
    customer_phone: '0333-7654321',
    delivery_address: 'Flat 3, University Road, Peshawar',
    delivery_area: 'University Road',
    items: [
      { id: 'p-piyaz', name: 'Piyaz', category: 'Vegetables', price: 120, quantity: 1, unit: 'Kg' },
      { id: 'p-tamatar', name: 'Tamatar', category: 'Vegetables', price: 100, quantity: 2, unit: 'Kg' },
    ],
    total_amount: 470,
    delivery_fee: 120,
    distance_km: 2,
    status: 'incoming',
    payment_type: 'cod',
    order_categories: ['vegetables'],
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-1044',
    customer_name: 'Hameed Ullah',
    customer_phone: '0300-9988776',
    delivery_address: 'Phase 2, Hayatabad, Peshawar',
    delivery_area: 'Hayatabad',
    items: [
      { id: 'p-mutton', name: 'Mutton', category: 'Meat', price: 1400, quantity: 1, unit: 'Kg' },
      { id: 'p-anaar', name: 'Anaar', category: 'Fruits', price: 350, quantity: 1, unit: 'Kg' },
    ],
    total_amount: 1900,
    delivery_fee: 200,
    distance_km: 5,
    status: 'incoming',
    payment_type: 'advance',
    order_categories: ['fruits', 'meat'],
    created_at: new Date().toISOString(),
  },
];
