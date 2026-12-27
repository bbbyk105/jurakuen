// types/products.ts
export interface Image {
  url: string;
  alt: string;
  width: number;
  height: number;
}

export interface Product {
  id: number;
  name: string;
  description: string;
  price: number; // Price in AUD (e.g., 88 = $88.00 AUD)
  originalPrice?: number | null;
  category: string;
  image: Image;
  details: {
    weight?: string; // for matcha
  };
  stock?: number;
  /** false のときカート追加・決済不可（未指定は販売可） */
  availableForPurchase?: boolean;
  stripeProductId?: string;
  stripePriceId?: string;
  colorClass?: string; // for legacy compatibility
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface CartContextType {
  cartItems: CartItem[];
  addToCart: (product: Product, quantity?: number) => void;
  removeFromCart: (productId: number) => void;
  updateQuantity: (productId: number, quantity: number) => void;
  clearCart: () => void;
  /** 支払い済みの注文の分をカートから引く（注文につき一度だけ） */
  completeOrder: (session: {
    id: string;
    payment_status: string;
    metadata?: Record<string, string> | null;
  }) => void;
  getTotalPrice: () => number;
  getTotalQuantity: () => number;
}
