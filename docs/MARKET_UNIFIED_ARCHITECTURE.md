# NexBD — Unified Market Architecture

## Overview

The unified Market platform consolidates shopping, auctions, flash sales, and deals into a single interface, integrating the former Deals module as a dedicated tab within Market.

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                        NexBD App                              │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │                  Market (/market)                      │  │
│  │                                                       │  │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  │  │
│  │  │    Shop     │  │  Wishlist   │  │    Cart     │  │  │
│  │  │             │  │             │  │             │  │  │
│  │  │ • Products  │  │ • Saved     │  │ • Items     │  │  │
│  │  │ • Search    │  │ • Bookmark  │  │ • Quantity  │  │  │
│  │  │ • Categories│  │             │  │ • Checkout  │  │  │
│  │  └─────────────┘  └─────────────┘  └─────────────┘  │  │
│  │                                                       │  │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  │  │
│  │  │   Orders    │  │    Deals    │  │   Seller    │  │  │
│  │  │             │  │             │  │  Dashboard  │  │  │
│  │  │ • History   │  │ • Auctions  │  │ • Products  │  │  │
│  │  │ • Tracking  │  │ • Flash     │  │ • Orders    │  │  │
│  │  │ • Returns   │  │ • Disputes  │  │ • Returns   │  │  │
│  │  │             │  │ • Bids      │  │ • Coupons   │  │  │
│  │  └─────────────┘  └─────────────┘  └─────────────┘  │  │
│  │                                                       │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │              Backend (NestJS)                         │  │
│  │                                                       │  │
│  │  ┌─────────────────────────────────────────────────┐  │  │
│  │  │         MarketplaceController                    │  │  │
│  │  │                                                 │  │  │
│  │  │  • Products    • Cart       • Orders            │  │  │
│  │  │  • Wishlist    • Returns    • Coupons           │  │  │
│  │  │  • Auctions    • Flash      • Disputes          │  │  │
│  │  │  • Storefront  • Bids       • Sellers           │  │  │
│  │  └─────────────────────────────────────────────────┘  │  │
│  │                                                       │  │
│  │  ┌─────────────────────────────────────────────────┐  │  │
│  │  │         MarketplaceService                       │  │  │
│  │  │                                                 │  │  │
│  │  │  Business logic for all marketplace operations  │  │  │
│  │  └─────────────────────────────────────────────────┘  │  │
│  │                                                       │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │           Oracle Database                             │  │
│  │                                                       │  │
│  │  Commerce Tables                                      │  │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  │  │
│  │  │  products   │  │    cart     │  │   orders    │  │  │
│  │  │ categories  │  │ order_items │  │  returns    │  │  │
│  │  │  sellers    │  │  wishlist   │  │  coupons    │  │  │
│  │  │ variants    │  │  reviews    │  │  auctions   │  │  │
│  │  │             │  │             │  │ flash_sales │  │  │
│  │  │             │  │             │  │  disputes   │  │  │
│  │  │             │  │             │  │storefronts  │  │  │
│  │  └─────────────┘  └─────────────┘  └─────────────┘  │  │
│  │                                                       │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## Data Flow

### Product Browsing
```
User → Market Page → Shop Tab → Search/Filter → GET /products/search → Oracle → Display Products
```

### Shopping Cart
```
User → Product Card → Add to Cart → POST /cart/items → Oracle → Update Cart → Display Cart
```

### Checkout
```
User → Cart → Checkout → POST /orders/checkout → Oracle → Create Order → Order Confirmation
```

### Auction Bidding
```
User → Deals Tab → Auctions → Place Bid → POST /auctions/:id/bids → Oracle → Update Bid → Display Result
```

### Flash Sale
```
User → Deals Tab → Flash Sales → View Sale → GET /flash-sales → Oracle → Display Sale
```

### Dispute Creation
```
User → Deals Tab → Disputes → Create Dispute → POST /orders/:id/dispute → Oracle → Create Dispute
```

## Component Structure

### Frontend Components

**MarketPage** (`apps/web/src/app/(app)/market/page.tsx`)
- Main container for unified marketplace
- Manages tabs: Shop, Wishlist, Cart, Orders, Deals, Seller Dashboard
- Lazy loads deals content on tab activation
- Handles all commerce operations

**Tab Components:**
- ShopTab: Product browsing, search, categories
- WishlistTab: Saved products
- CartTab: Shopping cart, checkout
- OrdersTab: Order history, tracking, returns
- DealsTab: Auctions, flash sales, disputes, bids
- SellerTab: Product management, orders, returns, coupons

**Deals Sub-components:**
- AuctionsSection: Active auctions with bidding
- FlashSalesSection: Time-limited deals
- DisputesSection: Order disputes
- MyBidsSection: User's auction bids
- StorefrontSection: Store management

### Backend Modules

**MarketplaceController** (`apps/backend/src/modules/commerce/marketplace.controller.ts`)
- Single controller for all marketplace operations
- Handles products, cart, orders, auctions, flash sales, disputes
- No changes required

**MarketplaceService** (`apps/backend/src/modules/commerce/marketplace.service.ts`)
- Business logic for all marketplace operations
- Database queries and transactions
- No changes required

## State Management

### Frontend State

```typescript
// Tab state
tab: 'shop' | 'wishlist' | 'cart' | 'orders' | 'deals' | 'seller'

// Shop state
categories: Category[]
catId: number | undefined
q: string
products: Product[]
total: number

// Cart state
cart: CartItem[]

// Orders state
orders: Order[]
detail: OrderDetail | null
shipAddr: string
coupon: string

// Wishlist state
wishlist: WishlistItem[]
wishIds: Set<number>

// Returns state
returns: ReturnReq[]
sellerReturns: ReturnReq[]

// Seller state
seller: Seller | null
myProducts: Product[]
sellerOrders: Order[]

// Deals state
auctions: Auction[]
flash: Flash[]
store: Store | null
disputes: Dispute[]
myBids: MyBid[]
dealTab: string
bidAmt: Record<number, string>

// Form state
showAuctionForm: boolean
auctionForm: { productId, title, startPrice, endDate }
showFlashForm: boolean
flashForm: { productId, salePrice, startDate, endDate }
showStoreForm: boolean
storeFormData: { name, slug, description }
showDisputeForm: boolean
disputeFormData: { orderId, reason }
```

### Backend State

**Oracle Database**
- All data stored in relational tables
- Transactions for data integrity
- Pagination for large datasets
- Indexed queries for performance

## API Design

### Unified API Surface

**Product APIs**
```
GET    /categories              - List categories
GET    /products/search         - Search products
GET    /products/:id            - Get product
POST   /products                - Create product
PUT    /products/:id            - Update product
GET    /products/:id/reviews    - Product reviews
POST   /products/:id/reviews    - Add review
GET    /products/:id/variants   - Product variants
POST   /products/:id/variants   - Create variant
PUT    /products/:id/variants/:variantId - Update variant
DELETE /products/:id/variants/:variantId - Delete variant
```

**Cart APIs**
```
GET    /cart                    - Get cart
POST   /cart/items              - Add to cart
PUT    /cart/items/:id          - Update cart item
DELETE /cart/items/:id          - Remove from cart
DELETE /cart                    - Clear cart
```

**Order APIs**
```
POST   /orders/checkout         - Checkout
GET    /orders                  - My orders
GET    /orders/:id              - Order details
GET    /orders/:id/tracking     - Order tracking
POST   /orders/:id/status       - Update order status
POST   /orders/:id/return       - Request return
```

**Wishlist APIs**
```
GET    /wishlist                - My wishlist
POST   /wishlist/:productId     - Toggle wishlist
```

**Seller APIs**
```
POST   /sellers/register        - Register seller
GET    /sellers/me              - My seller profile
GET    /sellers                 - List sellers
GET    /sellers/:id             - Get seller
GET    /products/mine           - My products
GET    /seller/orders           - Seller orders
GET    /seller/returns          - Seller returns
POST   /returns/:id/review      - Review return
GET    /coupons                 - List coupons
POST   /coupons                 - Create coupon
PUT    /coupons/:id             - Update coupon
```

**Deals APIs**
```
GET    /auctions                - List auctions
GET    /auctions/:id            - Get auction
POST   /auctions                - Create auction
POST   /auctions/:id/bids       - Place bid
GET    /auctions/me/bids        - My bids
POST   /auctions/:id/settle     - Settle auction
GET    /flash-sales             - List flash sales
POST   /flash-sales             - Create flash sale
POST   /orders/:id/dispute      - Create dispute
GET    /disputes/mine           - My disputes
POST   /disputes/:id/review     - Review dispute
GET    /store/:slug             - Get storefront
GET    /storefront/me           - My storefront
POST   /storefront              - Create/update storefront
```

## Routing

### Frontend Routes

| Route | Component | Description |
|-------|-----------|-------------|
| `/market` | MarketPage | Unified marketplace |
| `/market?tab=deals` | MarketPage | Deals section |
| `/deals` | DealsRedirect | Redirects to `/market?tab=deals` |

### Navigation

**Market Section:**
- Market → `/market`
- Food → `/food`
- Services → `/services`
- Rides → `/rides`
- Travel → `/travel`
- Business → `/business`

**Removed:**
- Deals → `/deals` (now redirects to Market)

## Performance Optimization

### Lazy Loading
- Deals content loads only when Deals tab activated
- Reduces initial page load time
- Improves perceived performance

### Pagination
- Product search: limit 30 per page
- Orders: limit 20 per page
- Auctions: limit 20 per page
- Flash sales: limit 20 per page
- Reviews: limit 20 per page

### Caching
- No client-side caching (relies on Oracle query optimization)
- Browser caching for static assets
- CDN for product images

### Bundle Size
- Market page: +3.2 kB
- No new dependencies
- Reuses existing components

## Security

### Authentication
- JWT-based authentication (existing)
- All API endpoints require valid token
- User ID extracted from JWT

### Authorization
- Product ownership: seller_id check
- Order ownership: user_id check
- Auction ownership: seller_id check
- Dispute ownership: user_id check
- Admin roles for moderation

### Data Validation
- File type validation (images)
- File size limits
- SQL injection prevention (parameterized queries)
- XSS prevention (input sanitization)
- Price validation (positive numbers)
- Quantity validation (positive integers)

### Privacy
- Product visibility: ACTIVE, PAUSED, DRAFT
- Order privacy: user-specific
- Seller privacy: public profile
- Auction privacy: public listings

## Scalability

### Database
- Oracle Database with connection pooling
- Indexed queries for performance
- Pagination for large datasets
- Partitioning ready (future)

### API
- NestJS with dependency injection
- Stateless architecture
- Horizontal scaling ready
- Load balancing compatible

### Frontend
- Next.js with code splitting
- Lazy loading for heavy components
- Optimized bundle size
- CDN for static assets

## Monitoring

### Metrics
- API response times
- Database query performance
- Error rates
- User engagement (cart adds, orders, bids)
- Conversion rates
- Auction participation

### Logging
- NestJS structured logging
- Error tracking
- Audit logs for transactions
- Performance monitoring

## Future Enhancements

### Phase 2
- Real-time auction updates (WebSocket)
- Flash sale countdown timers
- Automated auction settlement
- Advanced search filters
- Product recommendations
- Seller analytics dashboard

### Phase 3
- AI-powered product recommendations
- Automated pricing optimization
- Multi-currency support
- International shipping
- Advanced fraud detection
- Loyalty program integration
