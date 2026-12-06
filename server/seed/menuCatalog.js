const groups = {
  'Balanced Meals': ['Chicken Pesto Bowl', 'Healthy Beef Burrito Bowl'],
  'Fresh Juices': ['Fresh Orange Juice', 'Watermelon Mint Juice'],
  'Fresh Salads': ['Chicken Caesar Salad', 'Tuna Quinoa Salad', 'Mediterranean Chickpea Salad'],
  'Healthy Breakfast': ['Egg White Breakfast Bowl', 'Protein Oatmeal', 'Cottage Cheese Breakfast Bowl', 'Protein Pancakes', 'Avocado Egg Toast', 'Spinach Feta Omelette', 'Apple Cinnamon Overnight Oats'],
  'Healthy Desserts': ['Dark Chocolate Chia Pudding', 'Greek Yogurt Protein Bowl'],
  'Healthy Dinner': ['Healthy Chicken Pasta', 'Grilled Salmon Avocado Bowl', 'Turkey Meatball Marinara', 'Herb Lemon Cod Plate'],
  'Healthy Lunch': ['Turkey Avocado Wrap', 'Grilled Chicken Sandwich', 'Tuna Avocado Sandwich', 'Healthy Beef Burger', 'Healthy Chichen Burger'],
  'Healthy Snacks': ['Crispy Chickpea Snack Box'],
  'High Protein Meals': ['Grilled Chicken Protein Bowl', 'Shrimp Protein Bowl'],
  'Muscle Gain Meals': ['Lean Beef Power Bowl', 'Turkey Rice Meal Prep'],
  'Post-Workout Meals': ['Salmon Brown Rice Bowl', 'Grilled Chicken Sweet Potato', 'Teriyaki Chicken Rice Bowl'],
  'Protein Smoothies': ['Banana Peanut Butter Protein Shake', 'Mango Protein Smoothie', 'Berry Protein Smoothie', 'Strawberry Protein Smoothie', 'Pineapple Green Smoothie'],
  'Vegetarian Meals': ['Tofu Sesame Noodle Bowl', 'Roasted Veggie Couscous', 'Quinoa Vegetable Bowl', 'Lentil Power Bowl'],
  'Weight Management Meals': ['Chicken Fajita Bowl'],
};

export const menuCategoryNames = Object.keys(groups);
export const menuCategoryByName = new Map(Object.entries(groups).flatMap(([category, names]) => names.map(name => [name, category])));
export const slugifyMenuName = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
export const menuPhoto = name => `/menu-food/${slugifyMenuName(name)}.jpg`;

export const freshJuices = [
  { name: 'Fresh Orange Juice', price: 95, description: 'Freshly squeezed oranges, served chilled.', ingredients: ['Orange'], aliases: ['عصير برتقال', 'عصير البرتقال'] },
  { name: 'Watermelon Mint Juice', price: 105, description: 'Chilled watermelon blended with fresh mint.', ingredients: ['Watermelon', 'Mint'], aliases: ['عصير بطيخ بالنعناع', 'عصير بطيخ', 'بطيخ بالنعناع'] },
];

export const mangoMenuFields = {
  aliases: ['مانجو بروتين سموثي', 'سموثي مانجو بروتين', 'سموذي مانجو', 'سموثي مانجو', 'بروتين مانجو', 'mango protine smoothiee', 'mango smoothie', 'mango protein shake'],
  description: 'A cold, creamy mango smoothie blended with milk and protein powder.',
  ingredients: ['Mango', 'Milk', 'Protein powder'],
  allergens: ['Milk'],
};
