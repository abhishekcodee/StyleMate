export type Swatch = { name: string; hex: string };
export type SwatchNote = Swatch & { why: string };
export type UsageKind = "analysis" | "outfits" | "chat" | "wardrobe_ai" | "tryon" | "visual" | "report";
export type Usage = Record<UsageKind, { label: string; used: number; limit: number }>;

export type PlanLimits = Record<UsageKind | "wardrobe_items" | "outfit_options", number> & {
  advanced_color: boolean; shopping: boolean; effort: "low" | "medium" | "high";
};
export type Plan = { code: string; name: string; tagline: string; price_inr: number; features: string[]; limits: PlanLimits };

export type Profile = {
  age_range: string | null; clothing_category: string | null; height_cm: number | null;
  measurements: Partial<Record<"chest" | "waist" | "hips" | "inseam" | "shoulder", number>>;
  country: string | null; city: string | null; styles: string[]; favorite_colors: string[]; occasions: string[];
  fashion_notes: string | null; budget_range: string | null;
};
export type Me = {
  id: string; name: string; email: string; is_admin: boolean; onboarded: boolean; profile: Profile;
  completion: number; missing: string[]; privacy: { photo_retention_days: number; training_consent: boolean };
  plan: { code: string; name: string; limits: PlanLimits; ends_at: string | null }; usage: Usage;
};

export type Category = { slug: string; label: string };
export type Site = {
  landing: { headline: string; subtitle: string; faqs: { question: string; answer: string }[] } | null;
  plans: Plan[]; testimonials: { display_name: string; quote: string }[];
  categories: Record<"occasion" | "product" | "style", Category[]>;
  notice: string; registrations_open: boolean; features: { ai: boolean; tryon: boolean; payments: boolean };
};

export type Photo = { id: string; width: number; height: number; expires_at: string; created_at: string };
export type Analysis = {
  id: string; photo_id: string | null; undertone: string; season: string; created_at: string;
  report: {
    image_quality: { issues: string[]; lighting_note: string }; visible_skin_color: string; visible_skin_hex: string;
    undertone: string; undertone_confidence: string; undertone_reasoning: string; contrast: string; harmony: string;
    season: string; season_note: string; face_shape: string | null; hairstyles: { name: string; why: string }[];
    best_colors: SwatchNote[]; neutrals: SwatchNote[]; accents: SwatchNote[]; less_flattering: SwatchNote[];
    combinations: { name: string; colors: Swatch[]; how_to_wear: string }[]; styling_tips: string[];
  };
};
export type Palette = { id: string; name: string; colors: Swatch[]; source: string; created_at: string };
export type GuideSeason = {
  season: string; undertone: "warm" | "cool" | "neutral"; title: string; summary: string; best: Swatch[];
  neutrals: Swatch[]; accents: Swatch[]; careful: Swatch[]; combinations: { name: string; colors: Swatch[] }[];
};

export type Piece = {
  slot: "top" | "bottom" | "one_piece" | "outerwear" | "footwear" | "accessory"; garment_type: string; name: string;
  color: Swatch; detail: string; wardrobe_item_id: string | null;
};
export type Outfit = {
  id: string; title: string; style_category: string; saved: boolean;
  visual_status: "processing" | "completed" | "failed" | null;
  details: {
    why_it_works: string; occasion_fit: string; recommended_colors: Swatch[]; pieces: Piece[]; alternatives: string[];
    fragrance: string | null; budget_note: string | null;
  };
};
export type Recommendation = {
  id: string; occasion: string; source: "ai" | "wardrobe_ai" | "wardrobe_rules" | "chat"; created_at: string;
  outfits: Outfit[];
};
export type SavedOutfit = {
  id: string; note: string | null; created_at: string; occasion: string; source: Recommendation["source"]; outfit: Outfit;
};

export type WardrobeItem = {
  id: string; name: string; category: string; garment_type: string; color_name: string | null; color_hex: string | null;
  pattern: string | null; brand: string | null; notes: string | null; has_image: boolean; updated_at: string;
  matches: {
    summary: string;
    pairings: { garment_type: string; name: string; color: Swatch; why: string; wardrobe_item_id: string | null }[];
  } | null;
};
export type TryOn = {
  id: string; photo_id: string | null; garment_category: string; description: string | null;
  status: "garment" | "tryon" | "completed" | "failed"; error: string | null; has_garment: boolean; created_at: string;
};
export type Product = {
  id: string; source: string; external_id?: string; name: string; brand: string; description: string; category: string;
  gender: string | null; style: string | null; color_name: string | null; color_hex: string | null; sizes: string[];
  price: number; price_checked_at: string; image_url: string; product_url: string; is_active: boolean;
  palette_match: string | null;
};
export type ChatMessage = {
  id: string; role: "user" | "assistant"; content: string; recommendation: Recommendation | null; products: Product[];
};
export type Conversation = { id: string; title: string; updated_at: string; messages: ChatMessage[] };
