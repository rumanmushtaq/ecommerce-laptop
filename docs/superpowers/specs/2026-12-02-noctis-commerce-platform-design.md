# Noctis Commerce Platform — Design

Date: 2026-12-02
Status: awaiting owner review

Turn the Noctis landing page into a working store: a NestJS API on Neon, an admin panel, a shop page with
filters and search, real cash-on-delivery orders with customer tracking, inventory, suppliers and expenses.

## 1. Decisions (from the owner)

| Topic | Decision |
|---|---|
| Orders | Real orders, cash on delivery, guest checkout (no customer accounts) |
| Currency | PKR (Rs). Money stored as integer **paisa** (Rs 1 = 100) to avoid float errors |
| Database | Neon Postgres, Prisma ORM |
| Images | Cloudinary (signed uploads from the admin) |
| Backend | NestJS REST API, hosted free on Vercel Hobby |
| Frontends | Next.js (App Router) for the website and a separate Next.js admin app |
| Forms | react-hook-form with `Controller` for every field + zod resolver |
| Data fetching | TanStack Query for every API call; TanStack Table for admin tables |
| Long lists | `@tanstack/react-virtual` for admin tables and the shop grid |
| Global state | zustand (web: bag, wishlist, UI panels; admin: auth user, sidebar, table prefs) |
| Icons | lucide-react |
| Admin roles | Owner, Manager, Accountant, Staff |
| Login | Email + password; NestJS issues JWT access + refresh tokens in httpOnly cookies |
| Categories | Two levels: Category → Subcategory; products live in a subcategory |
| Variants | Each product has variants (colour / memory / storage) with own SKU, price, cost, stock, photos |
| Stock | Stock movement ledger (purchase, sale, adjustment, return, cancel) with low-stock alerts; one location |
| Suppliers | Basic supplier list + purchase orders that add stock when received |
| Filters | Category-defined attributes (e.g. Laptops: RAM, CPU, GPU, screen, storage) drive shop filters |
| Tracking | Manual status updates by admin + courier name and tracking number; public `/track` page |
| Notifications | Order emails through Resend free tier (3,000/month) |
| Returns | Return request → admin approves → optional restock → refund recorded |
| Expenses | Categories, receipt photo, payment method, recurring monthly expenses, profit report |
| Extras | Dashboard stats, customers list, discount codes, site content editor |
| Language | English only |
| Table diagram | `prisma-erd-generator` (SVG) + Mermaid ERD in this spec |

## 2. Architecture

```
ecommerce-laptop (one Git repo, npm workspaces + Turborepo)
├── apps/web     Next.js storefront: current 3D landing page + /shop + /product/[slug] + /checkout + /track
├── apps/admin   Next.js admin panel
├── apps/api     NestJS REST API (+ Prisma)
└── packages
    ├── shared   zod schemas, DTO types, enums, money + price helpers (used by all three apps)
    └── db       Prisma schema, migrations, seed script, generated client
```

- **One source of truth for validation.** Each zod schema in `packages/shared` validates the admin form
  (RHF resolver), the request body in NestJS (a `ZodValidationPipe`) and the storefront checkout form.
- **Three Vercel projects from the same repo:** `web` (current domain), `admin` (e.g. `noctis-admin.vercel.app`),
  `api` (e.g. `noctis-api.vercel.app`). Each has its Root Directory set to its app folder.
- **Moving the current site:** the existing Next.js app moves from the repo root into `apps/web`. After that
  move the owner changes the existing Vercel project's Root Directory to `apps/web` (one setting).
- **Cookies across domains.** The admin talks to the API cross-site, so auth cookies are
  `SameSite=None; Secure; HttpOnly`, and the API's CORS allows only the admin and web origins with credentials.
  Admin requests to mutating endpoints also send a CSRF header token.
- **Recurring expenses** are added by a daily Vercel Cron call to `POST /cron/recurring-expenses`
  (protected by a secret header).

### Request flow

```
Browser (web/admin) ──TanStack Query──▶ NestJS controller ──zod pipe──▶ service ──Prisma──▶ Neon
                                               │
                                     guards: JwtAuthGuard + RolesGuard (admin routes only)
Admin image upload: admin asks API for a Cloudinary signature ──▶ uploads file straight to Cloudinary
                    ──▶ saves the returned url + publicId through the API
```

## 3. Modules (NestJS) and screens

| API module | Admin screens | Website screens |
|---|---|---|
| auth, users | Login, Team (add/disable users, set role) | — |
| catalog (categories, subcategories, attributes, brands) | Category tree with images, attributes per category, brands | Category tiles, filters |
| products (products, variants, images) | Product list (virtualized), product editor with variants + photos | `/shop`, `/product/[slug]`, home sections |
| inventory (stock movements, suppliers, purchase orders) | Stock levels, adjust stock, movement history, suppliers, purchase orders | "Only 3 left" badges |
| orders (checkout, orders, events, returns) | Orders list, order detail with timeline, status changes, invoice print, returns | `/checkout`, `/order/[number]` thank-you, `/track` |
| customers | Customers list, customer detail with orders and total spent | — |
| discounts | Discount codes | Promo code box at checkout |
| expenses | Expenses list, add expense with receipt, categories, recurring expenses | — |
| reports | Dashboard (revenue, orders today, top sellers, low stock), profit & loss by month | — |
| content | Hero text, announcement bar, Deal of the Week, testimonials | Read by the landing page |
| uploads | Cloudinary signature endpoint | — |

### Role permissions

| Area | Owner | Manager | Accountant | Staff |
|---|---|---|---|---|
| Dashboard sales stats | ✔ | ✔ | ✔ | — |
| Products, categories, inventory, suppliers | ✔ | ✔ | view | view |
| Orders, tracking, returns, customers | ✔ | ✔ | view | ✔ |
| Discount codes, site content | ✔ | ✔ | — | — |
| Expenses, profit report, cost prices | ✔ | — | ✔ | — |
| Team and roles | ✔ | — | — | — |

Cost prices and profit numbers are stripped from API responses for roles that cannot see them.

## 4. Key flows

### Checkout (cash on delivery)
1. Bag (zustand, saved in localStorage) holds `variantId` + quantity.
2. Checkout form: name, phone (Pakistani mobile format), email (optional), address, city, province, promo code.
3. `POST /checkout` recalculates every price from the database, validates the promo code, and in **one
   transaction**: locks the variant rows, checks stock, creates or finds the customer by phone, creates the
   order + items (name, SKU, price and cost copied at the time of sale), writes `SALE` stock movements,
   decrements cached stock, increments the code's usage, and adds a `PENDING` order event.
4. Shopper sees `/order/NX-10042` with a tracking link; email sent through Resend if an email was given.
5. Shipping fee: flat fee with a free-shipping threshold, both editable in site content.

### Order tracking
- Admin moves an order through `PENDING → CONFIRMED → PACKED → SHIPPED → OUT_FOR_DELIVERY → DELIVERED`,
  or to `CANCELLED` / `RETURNED`. Only forward moves are allowed, except cancel (before shipping).
- Each change writes an `OrderEvent` with an optional note. Notes marked "visible to customer" show on the
  tracking page. `SHIPPED` requires courier name + tracking number.
- Cancelling writes `CANCEL_RESTOCK` movements so stock returns.
- `/track`: order number + phone → full timeline, items, courier + tracking number. Rate-limited per IP.
- Delivered COD orders are marked paid when the admin confirms cash received.

### Inventory
- Stock on a variant is a cached number; every change goes through `StockMovement`, so history and
  stock always agree. A nightly check compares the cache with the ledger sum.
- Purchase order: draft → ordered → received. Receiving writes `PURCHASE` movements and updates the
  variant's cost price (weighted average).
- Low stock: variant `stock <= lowStockAt` shows on the dashboard and as a badge in the product list.

### Shop page (`/shop`)
- Filters in the URL (shareable): category, subcategory, brand, price range, in stock, rating, and the
  category's filterable attributes. Search box matches name, brand and SKU (Postgres full-text search).
- Sort: newest, price ↑, price ↓, best selling, top rated. Infinite scroll with a virtualized grid.
- First page is server-rendered for SEO; TanStack Query takes over for later pages and filter changes.

### Expenses
- Expense: category, title, amount, date, payment method, vendor, note, receipt photo.
- Recurring expense: amount + day of month; the daily cron creates the month's expense once.
- Profit report per month: revenue from delivered orders − cost of goods sold − returns refunded − expenses.

### Existing 3D landing page
- Stays as the home page. Featured products, Deal of the Week and testimonials come from the API.
- The 31 current products are seeded into the database. They keep their 3D model link (`model3d`,
  `variant3d`) and render images. New products from the admin show their Cloudinary photos instead.

## 5. Database (Prisma)

Money fields are `Int` in paisa. IDs are `cuid()`. Every table has `createdAt`; editable ones have `updatedAt`.

```prisma
generator client {
  provider = "prisma-client-js"
}

generator erd {
  provider = "prisma-erd-generator"
  output   = "../../docs/erd.svg"
}

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}

enum Role {
  OWNER
  MANAGER
  ACCOUNTANT
  STAFF
}

enum ProductStatus {
  DRAFT
  ACTIVE
  ARCHIVED
}

enum AttributeType {
  TEXT
  NUMBER
  SELECT
  BOOLEAN
}

enum StockMovementType {
  PURCHASE
  SALE
  ADJUSTMENT
  RETURN
  CANCEL_RESTOCK
}

enum PurchaseOrderStatus {
  DRAFT
  ORDERED
  RECEIVED
  CANCELLED
}

enum OrderStatus {
  PENDING
  CONFIRMED
  PACKED
  SHIPPED
  OUT_FOR_DELIVERY
  DELIVERED
  CANCELLED
  RETURNED
}

enum PaymentStatus {
  UNPAID
  PAID
  REFUNDED
}

enum ReturnStatus {
  REQUESTED
  APPROVED
  REJECTED
  RECEIVED
  REFUNDED
}

enum DiscountType {
  PERCENT
  FIXED
}

enum PaymentMethod {
  CASH
  BANK_TRANSFER
  CARD
  JAZZCASH
  EASYPAISA
  OTHER
}

// ---------- Admin users ----------

model User {
  id           String         @id @default(cuid())
  name         String
  email        String         @unique
  passwordHash String
  role         Role           @default(STAFF)
  active       Boolean        @default(true)
  lastLoginAt  DateTime?
  createdAt    DateTime       @default(now())
  updatedAt    DateTime       @updatedAt
  sessions     RefreshToken[]
  orderEvents  OrderEvent[]
  movements    StockMovement[]
  expenses     Expense[]
  auditLogs    AuditLog[]
}

model RefreshToken {
  id        String    @id @default(cuid())
  userId    String
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  tokenHash String    @unique
  expiresAt DateTime
  revokedAt DateTime?
  createdAt DateTime  @default(now())

  @@index([userId])
}

model AuditLog {
  id        String   @id @default(cuid())
  userId    String?
  user      User?    @relation(fields: [userId], references: [id], onDelete: SetNull)
  action    String
  entity    String
  entityId  String
  data      Json?
  createdAt DateTime @default(now())

  @@index([entity, entityId])
}

// ---------- Catalog ----------

model Category {
  id            String        @id @default(cuid())
  name          String
  slug          String        @unique
  description   String?
  imageUrl      String?
  imagePublicId String?
  sortOrder     Int           @default(0)
  active        Boolean       @default(true)
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt
  subcategories Subcategory[]
  attributes    Attribute[]
}

model Subcategory {
  id            String    @id @default(cuid())
  categoryId    String
  category      Category  @relation(fields: [categoryId], references: [id], onDelete: Restrict)
  name          String
  slug          String
  imageUrl      String?
  imagePublicId String?
  sortOrder     Int       @default(0)
  active        Boolean   @default(true)
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  products      Product[]

  @@unique([categoryId, slug])
}

/// Filterable spec defined per category, e.g. Laptops → RAM (SELECT: 16GB, 32GB, 64GB)
model Attribute {
  id         String                  @id @default(cuid())
  categoryId String
  category   Category                @relation(fields: [categoryId], references: [id], onDelete: Cascade)
  name       String
  key        String
  type       AttributeType
  unit       String?
  options    String[]
  filterable Boolean                 @default(true)
  sortOrder  Int                     @default(0)
  values     ProductAttributeValue[]

  @@unique([categoryId, key])
}

model Brand {
  id        String    @id @default(cuid())
  name      String    @unique
  slug      String    @unique
  logoUrl   String?
  createdAt DateTime  @default(now())
  products  Product[]
}

model Product {
  id            String                  @id @default(cuid())
  subcategoryId String
  subcategory   Subcategory             @relation(fields: [subcategoryId], references: [id], onDelete: Restrict)
  brandId       String
  brand         Brand                   @relation(fields: [brandId], references: [id], onDelete: Restrict)
  name          String
  slug          String                  @unique
  blurb         String
  description   String?
  status        ProductStatus           @default(DRAFT)
  featured      Boolean                 @default(false)
  badge         String?
  rating        Float                   @default(0)
  reviewCount   Int                     @default(0)
  /// Link to the landing page's procedural 3D model, only for seeded products
  model3d       String?
  variant3d     String?
  createdAt     DateTime                @default(now())
  updatedAt     DateTime                @updatedAt
  variants      Variant[]
  images        ProductImage[]
  attributes    ProductAttributeValue[]

  @@index([subcategoryId, status])
  @@index([brandId])
}

model ProductAttributeValue {
  id          String    @id @default(cuid())
  productId   String
  product     Product   @relation(fields: [productId], references: [id], onDelete: Cascade)
  attributeId String
  attribute   Attribute @relation(fields: [attributeId], references: [id], onDelete: Cascade)
  value       String
  numberValue Float?

  @@unique([productId, attributeId])
  @@index([attributeId, value])
}

model Variant {
  id             String              @id @default(cuid())
  productId      String
  product        Product             @relation(fields: [productId], references: [id], onDelete: Cascade)
  sku            String              @unique
  name           String
  /// e.g. { "color": "Obsidian", "memory": "32GB", "storage": "1TB" }
  options        Json
  price          Int
  compareAtPrice Int?
  costPrice      Int                 @default(0)
  stock          Int                 @default(0)
  lowStockAt     Int                 @default(3)
  active         Boolean             @default(true)
  sortOrder      Int                 @default(0)
  createdAt      DateTime            @default(now())
  updatedAt      DateTime            @updatedAt
  images         ProductImage[]
  movements      StockMovement[]
  orderItems     OrderItem[]
  purchaseItems  PurchaseOrderItem[]

  @@index([productId])
}

model ProductImage {
  id        String   @id @default(cuid())
  productId String
  product   Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
  variantId String?
  variant   Variant? @relation(fields: [variantId], references: [id], onDelete: SetNull)
  url       String
  publicId  String?
  alt       String?
  sortOrder Int      @default(0)

  @@index([productId])
}

// ---------- Inventory ----------

model StockMovement {
  id          String            @id @default(cuid())
  variantId   String
  variant     Variant           @relation(fields: [variantId], references: [id], onDelete: Restrict)
  type        StockMovementType
  /// Signed: +20 for a purchase, -1 for a sale
  quantity    Int
  unitCost    Int?
  orderId     String?
  purchaseId  String?
  returnId    String?
  note        String?
  userId      String?
  user        User?             @relation(fields: [userId], references: [id], onDelete: SetNull)
  createdAt   DateTime          @default(now())

  @@index([variantId, createdAt])
}

model Supplier {
  id          String          @id @default(cuid())
  name        String
  contactName String?
  phone       String?
  email       String?
  address     String?
  notes       String?
  createdAt   DateTime        @default(now())
  updatedAt   DateTime        @updatedAt
  purchases   PurchaseOrder[]
}

model PurchaseOrder {
  id         String              @id @default(cuid())
  number     String              @unique
  supplierId String
  supplier   Supplier            @relation(fields: [supplierId], references: [id], onDelete: Restrict)
  status     PurchaseOrderStatus @default(DRAFT)
  total      Int                 @default(0)
  notes      String?
  orderedAt  DateTime?
  receivedAt DateTime?
  createdAt  DateTime            @default(now())
  updatedAt  DateTime            @updatedAt
  items      PurchaseOrderItem[]
}

model PurchaseOrderItem {
  id         String        @id @default(cuid())
  purchaseId String
  purchase   PurchaseOrder @relation(fields: [purchaseId], references: [id], onDelete: Cascade)
  variantId  String
  variant    Variant       @relation(fields: [variantId], references: [id], onDelete: Restrict)
  quantity   Int
  unitCost   Int
}

// ---------- Customers and orders ----------

model Customer {
  id        String   @id @default(cuid())
  name      String
  phone     String   @unique
  email     String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  orders    Order[]
}

model Order {
  id             String        @id @default(cuid())
  number         String        @unique
  customerId     String
  customer       Customer      @relation(fields: [customerId], references: [id], onDelete: Restrict)
  status         OrderStatus   @default(PENDING)
  paymentStatus  PaymentStatus @default(UNPAID)
  subtotal       Int
  discountTotal  Int           @default(0)
  shippingFee    Int           @default(0)
  total          Int
  discountCodeId String?
  discountCode   DiscountCode? @relation(fields: [discountCodeId], references: [id], onDelete: SetNull)
  shipName       String
  shipPhone      String
  shipEmail      String?
  shipAddress    String
  shipCity       String
  shipProvince   String
  shipPostalCode String?
  customerNote   String?
  courier        String?
  trackingNumber String?
  createdAt      DateTime      @default(now())
  updatedAt      DateTime      @updatedAt
  items          OrderItem[]
  events         OrderEvent[]
  returns        ReturnRequest[]

  @@index([status, createdAt])
  @@index([customerId])
}

model OrderItem {
  id          String       @id @default(cuid())
  orderId     String
  order       Order        @relation(fields: [orderId], references: [id], onDelete: Cascade)
  variantId   String
  variant     Variant      @relation(fields: [variantId], references: [id], onDelete: Restrict)
  /// Copied at the time of sale so later edits never change old orders
  productName String
  variantName String
  sku         String
  imageUrl    String?
  unitPrice   Int
  unitCost    Int
  quantity    Int
  lineTotal   Int
  returnItems ReturnItem[]
}

model OrderEvent {
  id                String      @id @default(cuid())
  orderId           String
  order             Order       @relation(fields: [orderId], references: [id], onDelete: Cascade)
  status            OrderStatus
  note              String?
  visibleToCustomer Boolean     @default(true)
  userId            String?
  user              User?       @relation(fields: [userId], references: [id], onDelete: SetNull)
  createdAt         DateTime    @default(now())

  @@index([orderId, createdAt])
}

model ReturnRequest {
  id           String       @id @default(cuid())
  orderId      String
  order        Order        @relation(fields: [orderId], references: [id], onDelete: Cascade)
  status       ReturnStatus @default(REQUESTED)
  reason       String
  refundAmount Int          @default(0)
  createdAt    DateTime     @default(now())
  resolvedAt   DateTime?
  items        ReturnItem[]
}

model ReturnItem {
  id          String        @id @default(cuid())
  returnId    String
  return      ReturnRequest @relation(fields: [returnId], references: [id], onDelete: Cascade)
  orderItemId String
  orderItem   OrderItem     @relation(fields: [orderItemId], references: [id], onDelete: Restrict)
  quantity    Int
  restock     Boolean       @default(true)
}

model DiscountCode {
  id          String       @id @default(cuid())
  code        String       @unique
  type        DiscountType
  /// Percent (1–100) or fixed amount in paisa
  value       Int
  minSubtotal Int          @default(0)
  maxUses     Int?
  usedCount   Int          @default(0)
  startsAt    DateTime?
  endsAt      DateTime?
  active      Boolean      @default(true)
  createdAt   DateTime     @default(now())
  orders      Order[]
}

// ---------- Expenses ----------

model ExpenseCategory {
  id        String             @id @default(cuid())
  name      String             @unique
  color     String             @default("#ff7a1a")
  expenses  Expense[]
  recurring RecurringExpense[]
}

model Expense {
  id              String            @id @default(cuid())
  categoryId      String
  category        ExpenseCategory   @relation(fields: [categoryId], references: [id], onDelete: Restrict)
  title           String
  amount          Int
  date            DateTime          @db.Date
  paymentMethod   PaymentMethod
  vendor          String?
  note            String?
  receiptUrl      String?
  receiptPublicId String?
  recurringId     String?
  recurring       RecurringExpense? @relation(fields: [recurringId], references: [id], onDelete: SetNull)
  createdById     String?
  createdBy       User?             @relation(fields: [createdById], references: [id], onDelete: SetNull)
  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt

  @@index([date])
  @@index([categoryId])
}

model RecurringExpense {
  id            String          @id @default(cuid())
  categoryId    String
  category      ExpenseCategory @relation(fields: [categoryId], references: [id], onDelete: Restrict)
  title         String
  amount        Int
  dayOfMonth    Int
  paymentMethod PaymentMethod
  active        Boolean         @default(true)
  lastRunOn     DateTime?       @db.Date
  createdAt     DateTime        @default(now())
  expenses      Expense[]
}

// ---------- Site content ----------

/// Key-value content blocks: "hero", "announcement", "dealOfWeek", "testimonials", "shipping"
model SiteContent {
  key       String   @id
  value     Json
  updatedAt DateTime @updatedAt
}
```

## 6. Table diagram

Full diagram with every column: `docs/erd.png` / `docs/erd.svg` (source `docs/erd.mmd`). Once the code exists,
`prisma generate` regenerates `docs/erd.svg` from the real schema. Relationship overview (renders on GitHub):

```mermaid
erDiagram
  User ||--o{ RefreshToken : has
  User ||--o{ AuditLog : writes
  User ||--o{ OrderEvent : records
  User ||--o{ StockMovement : makes
  User ||--o{ Expense : adds

  Category ||--o{ Subcategory : contains
  Category ||--o{ Attribute : defines
  Subcategory ||--o{ Product : holds
  Brand ||--o{ Product : makes
  Product ||--o{ Variant : "sold as"
  Product ||--o{ ProductImage : shows
  Product ||--o{ ProductAttributeValue : "has spec"
  Attribute ||--o{ ProductAttributeValue : "valued by"
  Variant ||--o{ ProductImage : shows

  Variant ||--o{ StockMovement : "stock ledger"
  Supplier ||--o{ PurchaseOrder : receives
  PurchaseOrder ||--o{ PurchaseOrderItem : lists
  Variant ||--o{ PurchaseOrderItem : restocks

  Customer ||--o{ Order : places
  Order ||--o{ OrderItem : contains
  Variant ||--o{ OrderItem : "sold in"
  Order ||--o{ OrderEvent : "tracking timeline"
  Order ||--o{ ReturnRequest : "may have"
  ReturnRequest ||--o{ ReturnItem : lists
  OrderItem ||--o{ ReturnItem : "returned as"
  DiscountCode |o--o{ Order : "applied to"

  ExpenseCategory ||--o{ Expense : groups
  ExpenseCategory ||--o{ RecurringExpense : groups
  RecurringExpense |o--o{ Expense : creates
```

## 7. Error handling and security

- A global NestJS exception filter returns `{ statusCode, code, message, fields? }`. The admin maps `fields`
  back onto form inputs with RHF `setError`; other errors show as toasts.
- Passwords hashed with argon2. Access token 15 minutes, refresh token 30 days, rotated on every refresh,
  stored hashed so a database leak cannot reuse them.
- Rate limits (`@nestjs/throttler`): login, checkout and `/track`.
- Checkout never trusts client prices, totals or stock.
- Cloudinary uploads are signed per request and limited to images under 5 MB.
- Every admin write is recorded in `AuditLog`.
- Real secrets go in each app's `.env` (git-ignored). `.env.example` holds placeholder names only.

## 8. Testing

- **API unit tests (Jest):** price + discount maths, order status transitions, stock ledger, permission map.
- **API e2e tests (Jest + supertest)** against a Neon branch database: checkout, cancel restock,
  purchase order receive, role guards.
- **Playwright:** place a COD order on the website → change status in the admin → check `/track` shows it;
  create category → subcategory → product with photo → see it on `/shop` with filters.

## 9. Build phases

Each phase ends with tests passing and a live deploy.

1. **Foundation:** monorepo move, Prisma schema + migration on Neon, seed (31 products, categories, owner
   account), NestJS auth + roles, admin login and layout.
2. **Catalog and inventory:** categories with images, subcategories, attributes, brands, products with
   variants and Cloudinary photos, stock movements, suppliers, purchase orders.
3. **Storefront:** `/shop` with filters, search and virtualized grid; `/product/[slug]`; landing page reads
   from the API; zustand bag.
4. **Orders and tracking:** checkout, order emails, admin orders with timeline, returns, customers, `/track`.
5. **Money and content:** expenses, recurring expenses, dashboard, profit report, discount codes, site content.

## 10. What the owner provides

- Neon: free account + project → `DATABASE_URL` (pooled) and `DIRECT_URL` (direct).
- Cloudinary: free account → cloud name, API key, API secret.
- Resend: free account → API key (emails send from Resend's test domain until a domain is added).
- Vercel: create the `admin` and `api` projects from the repo when phase 1 is ready (guided step by step),
  and change the existing project's Root Directory to `apps/web`.
- First owner login email for the seed.
