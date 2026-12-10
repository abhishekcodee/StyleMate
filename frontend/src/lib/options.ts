export const AGE = { under_18: "Under 18", "18_24": "18 to 24", "25_34": "25 to 34", "35_44": "35 to 44", "45_54": "45 to 54", "55_plus": "55 or over" };
export const CLOTHING = { menswear: "Menswear", womenswear: "Womenswear", both: "Both", unisex: "Unisex" };
export const BUDGET = { under_500: "Under ₹500", "500_1000": "₹500 to ₹1,000", "1000_2000": "₹1,000 to ₹2,000", "2000_5000": "₹2,000 to ₹5,000", above_5000: "Above ₹5,000" };
export const BUDGET_RANGE: Record<string, [number?, number?]> = {
  under_500: [undefined, 500], "500_1000": [500, 1000], "1000_2000": [1000, 2000], "2000_5000": [2000, 5000], above_5000: [5000],
};
export const WARDROBE = {
  shirts: "Shirts", tshirts: "T-Shirts", jeans: "Jeans", trousers: "Trousers", formal_pants: "Formal Pants",
  jackets: "Jackets", hoodies: "Hoodies", kurtas: "Kurtas", shoes: "Shoes", sneakers: "Sneakers", watches: "Watches",
  belts: "Belts", sunglasses: "Sunglasses", accessories: "Accessories", other: "Other Clothing",
};
export const GARMENTS: Record<string, Record<string, string>> = {
  shirts: { shirt: "Shirt", blouse: "Blouse", dress: "Dress", saree: "Saree" },
  tshirts: { tshirt: "T-shirt", polo: "Polo", sweatshirt: "Sweatshirt", sweater: "Sweater" },
  jeans: { jeans: "Jeans" },
  trousers: { chinos: "Chinos", trousers: "Trousers", joggers: "Joggers", shorts: "Shorts", skirt: "Skirt", traditional_bottom: "Traditional bottoms" },
  formal_pants: { trousers: "Formal trousers" },
  jackets: { jacket: "Jacket", blazer: "Blazer", waistcoat: "Waistcoat" },
  hoodies: { hoodie: "Hoodie", sweatshirt: "Sweatshirt" },
  kurtas: { kurta: "Kurta", traditional_bottom: "Pyjama or churidar" },
  shoes: { formal_shoes: "Formal shoes", loafers: "Loafers", boots: "Boots", sandals: "Sandals", heels: "Heels", sneakers: "Sneakers" },
  sneakers: { sneakers: "Sneakers" },
  watches: { watch: "Watch" },
  belts: { belt: "Belt" },
  sunglasses: { sunglasses: "Sunglasses" },
  accessories: { bracelet: "Bracelet", wallet: "Wallet", bag: "Bag", jewellery: "Jewellery", scarf: "Scarf", tie: "Tie", perfume: "Perfume", belt: "Belt", sunglasses: "Sunglasses", other: "Other" },
  other: { other: "Other", shorts: "Shorts", dress: "Dress", saree: "Saree", sweater: "Sweater", joggers: "Joggers" },
};
/** What each kind of piece is called on an outfit board. */
export const KIND_LABEL: Record<string, string> = {
  top: "Top", one_piece: "Outfit", outerwear: "Layer", bottom: "Pants", footwear: "Shoes", watch: "Watch",
  belt: "Belt", sunglasses: "Sunglasses", accessory: "Accessory",
};
export const FABRICS = [
  { name: "Black", hex: "#1b1b1c" }, { name: "White", hex: "#f8f8f5" }, { name: "Grey", hex: "#8d8f92" },
  { name: "Navy", hex: "#1f2d4d" }, { name: "Blue", hex: "#3f6fb0" }, { name: "Teal", hex: "#1f6a6c" },
  { name: "Green", hex: "#2f6b48" }, { name: "Olive", hex: "#6b6a34" }, { name: "Beige", hex: "#d8c4a0" },
  { name: "Brown", hex: "#6b4228" }, { name: "Mustard", hex: "#c8932b" }, { name: "Orange", hex: "#d2662a" },
  { name: "Red", hex: "#b3202c" }, { name: "Maroon", hex: "#641e2c" }, { name: "Pink", hex: "#dd8ea3" },
  { name: "Purple", hex: "#5e3f83" },
];
export const ACTIVITY: Record<string, string> = {
  photo_added: "Added a photo", palette_saved: "Saved a palette", wardrobe_added: "Added to your wardrobe",
  wardrobe_match: "Matched your wardrobe by color", outfit_saved: "Saved a look", analysis: "Had your colors analysed",
  outfits: "Got outfit ideas", chat: "Asked the assistant", wardrobe_ai: "Got wardrobe suggestions",
  tryon: "Tried on an outfit", visual: "Made an outfit picture", report: "Wrote your style report",
  wardrobe_analysed: "Analysed your wardrobe", wardrobe_combos: "Made outfits from your wardrobe",
  photo_matched: "Matched a photo to your wardrobe",
};
export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
export const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
