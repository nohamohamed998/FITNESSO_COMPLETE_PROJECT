# REST API Reference
All endpoints are prefixed with `/api`. Protected endpoints require `Authorization: Bearer <JWT>`.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public | Create customer account |
| POST | `/auth/login` | Public | Login and issue JWT |
| GET | `/auth/me` | Customer/Admin | Current account |
| GET | `/categories` | Public | List food categories |
| GET | `/meals` | Public | Search/filter available meals |
| GET | `/meals/:id` | Public | Meal detail by ID or slug |
| POST/GET | `/fitness-profile` | Customer | Create/update or read profile |
| POST | `/nutrition/calculate` | Public | Adult calorie and macro estimate |
| GET | `/recommendations` | Customer | Explainable meal ranking |
| GET | `/cart` | Customer | Read own cart |
| POST | `/cart/items` | Customer | Add meal to own cart |
| PATCH/DELETE | `/cart/items/:mealId` | Customer | Change quantity/remove item |
| POST | `/orders` | Customer | Server-priced checkout |
| GET | `/orders` | Customer | Own order history |
| GET | `/orders/:id` | Owner/Admin | Order details |
| GET/POST | `/nutrition/logs` | Customer | Read/add consumed meals |
| DELETE | `/nutrition/logs/:id` | Customer | Delete own nutrition log |
| GET/POST | `/meal-plans` and `/meal-plans/generate` | Customer | Saved plans / generate seven days |
| GET | `/admin/overview` | Admin | Database-backed metrics |
| GET | `/admin/orders` | Admin | All orders |
| PATCH | `/admin/orders/:id` | Admin | Update order status |
| POST/PATCH/DELETE | `/admin/meals` | Admin | Create/update/delete meals |
| GET | `/admin/customers` | Admin | Customer directory |
| GET | `/admin/transactions` | Admin | Transaction records |
| GET | `/health` | Public | API and database status |

Validation errors return 4xx JSON responses. Authentication failures return 401; insufficient role returns 403; unknown routes return 404.
