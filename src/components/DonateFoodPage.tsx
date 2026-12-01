import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Upload, CheckCircle2, AlertCircle, LocateFixed } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { FoodCategory, UserRole, type UserProfile } from '../types';
import type { PageView } from './Navbar';

interface DonateFoodPageProps {
  user: UserProfile | null;
  onNavigate: (page: PageView) => void;
  onSuccessRefresh: () => void;
}

function defaultDateTimeLocal(offsetHours: number): string {
  const d = new Date(Date.now() + offsetHours * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function DonateFoodPage({ user, onNavigate, onSuccessRefresh }: DonateFoodPageProps) {
  const [foodName, setFoodName] = useState('');
  const [category, setCategory] = useState<FoodCategory>(FoodCategory.CookedMeals);
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('');
  const [servings, setServings] = useState('25');
  const [preparedAt, setPreparedAt] = useState(defaultDateTimeLocal(-1));
  const [expiresAt, setExpiresAt] = useState(defaultDateTimeLocal(6));
  const [pickupLocation, setPickupLocation] = useState(user?.address || '');
  const [pickupCoords, setPickupCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locatingPickup, setLocatingPickup] = useState(false);
  const [donorContact, setDonorContact] = useState(user?.phone || '');
  const [safetyNotes, setSafetyNotes] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const canDonate = user && (user.role === UserRole.Donor || user.role === UserRole.Admin);

  const handleImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Image size must be under 5 MB.');
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (new Date(expiresAt).getTime() <= Date.now()) {
      setError('Safe consumption expiry time must be in the future.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('food_name', foodName);
      formData.append('category', category);
      formData.append('description', description);
      formData.append('quantity', quantity);
      formData.append('servings', servings);
      formData.append('prepared_at', new Date(preparedAt).toISOString());
      formData.append('expires_at', new Date(expiresAt).toISOString());
      formData.append('pickup_location', pickupLocation);
      if (pickupCoords) {
        formData.append('latitude', String(pickupCoords.latitude));
        formData.append('longitude', String(pickupCoords.longitude));
      }
      formData.append('donor_contact', donorContact);
      formData.append('safety_notes', safetyNotes);
      if (imageFile) {
        formData.append('image', imageFile);
      }

      await apiRequest('/api/donations', {
        method: 'POST',
        body: formData,
      });

      setSuccessMsg('Surplus food listing published! Verified NGOs can now view and request it.');
      setFoodName('');
      setDescription('');
      setQuantity('');
      setSafetyNotes('');
      setPickupCoords(null);
      setImageFile(null);
      setImagePreview('');
      onSuccessRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit food donation.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!canDonate) {
    return (
      <div className="max-w-2xl mx-auto px-6 py-16">
        <div className="bg-white border border-emerald-950/10 rounded-xl p-8 text-center">
          <h1 className="font-display text-2xl font-bold text-[#0F2419] mb-3">
            Donor Account Required
          </h1>
          <p className="text-sm sm:text-base text-[#3B5246] mb-6 leading-relaxed">
            {user
              ? `You are currently signed in as ${user.role.toUpperCase()}. Please register or sign in with a Food Donor account to publish surplus food donations.`
              : 'Sign in or create a free Food Donor account (for restaurants, hotels, caterers, or individuals) to list surplus food.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
            >
              {user ? 'Switch Account' : 'Sign In / Register as Donor'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('available')}
              className="px-5 py-2.5 text-sm font-semibold text-[#0F2419] border border-emerald-950/15 hover:bg-emerald-50 rounded-lg cursor-pointer"
            >
              Browse Available Food
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold text-[#0F2419] tracking-tight mb-2">
          Donate Surplus Food
        </h1>
        <p className="text-sm sm:text-base text-[#3B5246]">
          Provide accurate quantity, preparation, and safe expiry details so NGOs and volunteers can coordinate collection safely.
        </p>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-lg bg-red-50 border border-red-700/20 text-red-900 text-sm flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="mb-6 p-4 rounded-lg bg-emerald-50 border border-emerald-700/20 text-emerald-900 text-sm flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="text-xs font-semibold text-emerald-800 underline whitespace-nowrap cursor-pointer"
          >
            Go to Dashboard
          </button>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-emerald-950/10 rounded-xl p-6 sm:p-8 space-y-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
              Food Name
            </label>
            <input
              type="text"
              required
              value={foodName}
              onChange={(e) => setFoodName(e.target.value)}
              placeholder="E.g., Vegetable Biryani & Raita Trays"
              className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
              Food Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as FoodCategory)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
            >
              {Object.values(FoodCategory).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
            Food Description
          </label>
          <textarea
            rows={3}
            required
            minLength={10}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe ingredients, dietary type (veg/non-veg), and how the food is packed."
            className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
              Food Quantity
            </label>
            <input
              type="text"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="E.g., 15 kg or 5 sealed trays"
              className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
              Number of People It Can Serve
            </label>
            <input
              type="number"
              required
              min={1}
              max={10000}
              value={servings}
              onChange={(e) => setServings(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono-num border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
              Food Preparation Date & Time
            </label>
            <input
              type="datetime-local"
              required
              value={preparedAt}
              onChange={(e) => setPreparedAt(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono-num border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
              Safe Consumption Expiry Time
            </label>
            <input
              type="datetime-local"
              required
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono-num border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-semibold text-[#0F2419]">
                Pickup Location
              </label>
              <button
                type="button"
                disabled={locatingPickup}
                onClick={() => {
                  if (!navigator.geolocation) {
                    setError('Browser geolocation is unavailable; address matching will be used.');
                    return;
                  }
                  setLocatingPickup(true);
                  navigator.geolocation.getCurrentPosition(
                    (pos) => {
                      setPickupCoords({
                        latitude: Number(pos.coords.latitude.toFixed(5)),
                        longitude: Number(pos.coords.longitude.toFixed(5)),
                      });
                      setLocatingPickup(false);
                    },
                    () => {
                      setLocatingPickup(false);
                      setError('Location permission denied. Your typed address will still be used for distance matching.');
                    },
                    { enableHighAccuracy: false, timeout: 6000 }
                  );
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 hover:text-emerald-950 cursor-pointer disabled:opacity-60"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{locatingPickup ? 'Locating...' : pickupCoords ? 'GPS Pin Captured' : 'Pin GPS Coordinates'}</span>
              </button>
            </div>
            <input
              type="text"
              required
              value={pickupLocation}
              onChange={(e) => {
                setPickupLocation(e.target.value);
                if (pickupCoords) setPickupCoords(null);
              }}
              placeholder="Full pickup street address & gate/dock"
              className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
            />
            {pickupCoords && (
              <p className="mt-1 text-[11px] font-mono-num text-emerald-800">
                Coordinates: {pickupCoords.latitude}, {pickupCoords.longitude}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
              Donor Contact Details
            </label>
            <input
              type="text"
              required
              value={donorContact}
              onChange={(e) => setDonorContact(e.target.value)}
              placeholder="Phone number for courier coordination"
              className="w-full px-3.5 py-2.5 text-sm font-mono-num border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
            Food Safety & Allergen Notes (Optional)
          </label>
          <input
            type="text"
            value={safetyNotes}
            onChange={(e) => setSafetyNotes(e.target.value)}
            placeholder="E.g., Kept refrigerated at 4°C. Contains dairy, nut-free."
            className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
            Food Photo Upload (JPG, PNG, WebP — max 5 MB)
          </label>
          <label className="flex flex-col sm:flex-row items-center gap-4 p-4 border border-dashed border-emerald-950/25 rounded-lg bg-[#F8FAF9] cursor-pointer hover:border-emerald-700 transition-colors">
            <Upload className="w-5 h-5 text-emerald-700 shrink-0" />
            <div className="text-sm text-[#3B5246] flex-1 text-center sm:text-left">
              {imageFile ? (
                <span className="font-medium text-[#0F2419]">{imageFile.name}</span>
              ) : (
                <span>Click to select a photo of the packed food (optional — category photo used if omitted)</span>
              )}
            </div>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleImageChange}
              className="sr-only"
            />
          </label>
          {imagePreview && (
            <div className="mt-3 w-40 aspect-[4/3] rounded-lg overflow-hidden border border-emerald-950/10">
              <img src={imagePreview} alt="Upload preview" className="w-full h-full object-cover" />
            </div>
          )}
        </div>

        <div className="pt-2 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onNavigate('available')}
            className="px-5 py-2.5 text-sm font-medium text-[#3B5246] hover:text-[#0F2419] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 rounded-lg cursor-pointer"
          >
            {submitting ? 'Publishing Donation...' : 'Publish Food Donation'}
          </button>
        </div>
      </form>
    </div>
  );
}
