# FITNESSO Architecture & Software Engineering Notes

## Functional actors
- Guest: browse menu, view meal details, calculate general calorie estimates, register/login.
- Customer: manage fitness profile, receive ranked meal suggestions, manage cart, place and track orders, log consumed meals, generate weekly meal plan.
- Admin: inspect dashboard, manage meal catalog and order statuses, view customers and transactions.

## Use case diagram
```mermaid
flowchart LR
 Guest([Guest]) --> Browse[Browse restaurant menu]
 Guest --> Auth[Register / Login]
 Customer([Customer]) --> Profile[Manage fitness profile]
 Customer --> Recommend[Get meal recommendations]
 Customer --> Order[Cart and checkout]
 Customer --> Track[Track orders]
 Customer --> Nutrition[Log consumed meals]
 Customer --> Plan[Generate weekly plan]
 Admin([Admin]) --> Catalog[Manage meals]
 Admin --> Orders[Manage orders]
 Admin --> Analytics[View dashboard and transactions]
```

## Core data model
```mermaid
erDiagram
 USER ||--o| FITNESS_PROFILE : has
 USER ||--o| CART : owns
 USER ||--o{ ORDER : places
 USER ||--o{ NUTRITION_LOG : records
 USER ||--o{ MEAL_PLAN : saves
 CATEGORY ||--o{ MEAL : groups
 MEAL ||--o{ CART_ITEM : appears_in
 ORDER ||--o{ ORDER_ITEM : contains
 ORDER ||--o| TRANSACTION : generates
```

## Order sequence
```mermaid
sequenceDiagram
 participant C as Customer
 participant UI as React Client
 participant API as Express API
 participant DB as MongoDB Atlas
 C->>UI: Checkout details
 UI->>API: POST /api/orders (JWT)
 API->>DB: Load customer's cart and meal prices
 API->>API: Recalculate totals on server
 API->>DB: Create order and transaction
 API->>DB: Clear customer's cart
 API-->>UI: Order confirmation
 UI-->>C: Order details and tracking
```

## Activity — personalized meal selection
```mermaid
flowchart TD
 A([Start]) --> B[Load profile and menu]
 B --> C{Profile exists?}
 C -- No --> D[Ask customer to complete profile]
 C -- Yes --> E[Exclude unavailable and restricted meals]
 E --> F[Compare calorie budget and macro goals]
 F --> G[Calculate explainable rule score]
 G --> H[Sort and show actual menu meals]
 H --> I([Customer chooses meal])
```

## Security boundaries
- Passwords are hashed with bcryptjs and excluded from normal User queries.
- JWT-protected routes derive ownership from the verified token, never from a client-supplied user ID.
- Admin routes require the `admin` role on the backend.
- Order totals are calculated from current database meal prices.
- MongoDB URI and JWT secret are server-only environment variables.
