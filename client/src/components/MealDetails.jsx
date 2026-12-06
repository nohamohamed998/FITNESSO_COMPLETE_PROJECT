import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../services/api';
import { useApp } from '../context/AppContext';

const nutritionLabels = {
  calories: ['Calories', 'kcal'], protein: ['Protein', 'g'], carbs: ['Carbohydrates', 'g'],
  fat: ['Fat', 'g'], fiber: ['Fiber', 'g'], sugar: ['Sugar', 'g'], addedSugar: ['Added sugar', 'g'],
  sodium: ['Sodium', 'mg'], saturatedFat: ['Saturated fat', 'g'],
};

export default function MealDetails({ addToCart, money }) {
  const { id } = useParams();
  return <MealDetailPage key={id} id={id} addToCart={addToCart} money={money}/>;
}

function MealDetailPage({ id, addToCart, money }) {
  const { user } = useApp();
  const [meal, setMeal] = useState(null);
  const [message, setMessage] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    api.get(`/meals/${encodeURIComponent(id)}`, { signal: request.signal })
      .then(({ data }) => setMeal(data))
      .catch(error => {
        if (!request.signal.aborted) setMessage(error.response?.status === 404 ? 'Meal not found.' : 'Could not load this meal. Please try again.');
      });
    return () => request.abort();
  }, [id]);

  async function add(event) {
    event.preventDefault();
    if (busy || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) return;
    setBusy(true);
    setMessage('');
    try {
      const added = await addToCart(meal, quantity);
      setMessage(`${meal.name} is in your bag. Quantity in bag: ${added.quantity}.`);
    } catch {
      setMessage('Could not add this meal to your bag.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="page container narrow">
    <Link className="text-link" to="/menu">← Back to menu</Link>
    {meal ? <article className="panel meal-details">
      <div className="meal-photo"><img src={meal.image || '/ingredient-fallback.svg'} alt={meal.name} onError={event => { if (!event.currentTarget.src.endsWith('/ingredient-fallback.svg')) event.currentTarget.src = '/ingredient-fallback.svg'; }}/></div>
      <div className="meal-info">
        {meal.categoryName && <span className="eyebrow">{meal.categoryName}</span>}
        <div className="meal-title-row"><h1>{meal.name}</h1><b>{money(meal.price)}</b></div>
        {meal.description && <p>{meal.description}</p>}
        {meal.servingSize && <p>Serving size · {meal.servingSize}</p>}
        {meal.ingredients?.length > 0 && <section><h2>Ingredients</h2><ul>{meal.ingredients.map((name, index) => <li key={index}>{name}</li>)}</ul></section>}
        {meal.allergens?.length > 0 && <section><h2>Listed allergens</h2><p>{meal.allergens.join(', ')}</p></section>}
        {Object.keys(nutritionLabels).some(key => meal.nutrition?.[key] != null) && <section>
          <h2>Nutrition</h2>
          <div className="macro-row">{Object.entries(nutritionLabels).map(([key, [label, unit]]) => meal.nutrition?.[key] != null && <span key={key}>{label} {meal.nutrition[key]} {unit}</span>)}</div>
        </section>}
        {meal.available === false ? <p>This meal is currently unavailable.</p> : user ? <form className="meal-details-order" onSubmit={add}>
          <label>Quantity <input type="number" min="1" max="20" step="1" required value={quantity || ''} onChange={event => setQuantity(Number(event.target.value))}/></label>
          <button className="btn btn-lime" disabled={busy}>{busy ? 'Adding…' : 'Add to bag'}</button>
          <Link className="text-link" to="/cart">View bag</Link>
        </form> : <Link className="btn btn-lime" to="/login" state={{ returnTo: `/menu/${encodeURIComponent(id)}` }}>Log in to add to bag</Link>}
        {message && <p role="status">{message}</p>}
      </div>
    </article> : <p role="status">{message || 'Loading meal details…'}</p>}
  </main>;
}
