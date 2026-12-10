/** Flat garment drawings, dyed with the recommended color. Viewbox 100 x 120, grounded on simple tailoring shapes. */
const D: Record<string, { body: string; lines?: string }> = {
  shirt: { body: "M36 14 50 22 64 14 84 24 97 86 85 89 76 50V108H24V50L15 89 3 86 16 24Z", lines: "M36 14 50 30 64 14M50 30V108M58 46H69V58H58Z" },
  tshirt: { body: "M36 16C40 26 60 26 64 16L86 26 96 50 80 57 76 48V106H24V48L20 57 4 50 14 26Z", lines: "M33 18C38 31 62 31 67 18" },
  polo: { body: "M36 14 50 20 64 14 86 25 95 50 80 56 76 47V106H24V47L20 56 5 50 14 25Z", lines: "M36 14 46 28 50 21 54 28 64 14M50 21V44M46 44H54" },
  kurta: { body: "M38 8H62L82 18 95 82 83 85 75 44 80 114H20L25 44 17 85 5 82 18 18Z", lines: "M38 8C40 15 60 15 62 8M50 13V46M46 46H54M25 84 22 114M75 84 78 114" },
  sweatshirt: { body: "M36 16C42 24 58 24 64 16L85 26 95 74 82 78 76 50V104H24V50L18 78 5 74 15 26Z", lines: "M33 18C40 29 60 29 67 18M24 97H76M6 70 19 73M94 70 81 73" },
  jacket: { body: "M36 12 50 20 64 12 85 23 96 88 84 91 76 48V104H24V48L16 91 4 88 15 23Z", lines: "M50 20V104M36 12 43 28 50 20 57 28 64 12M30 70 40 76M70 70 60 76M24 96H76" },
  blazer: { body: "M37 10 50 18 63 10 84 22 96 90 84 93 76 48 80 108H54L50 100 46 108H20L24 48 16 93 4 90 16 22Z", lines: "M37 10 32 30 50 62 68 30 63 10M50 62V100M60 76H72M28 76H40M62 42H70" },
  waistcoat: { body: "M34 12 50 48 66 12 76 18C72 34 76 44 80 50V100L64 108 50 98 36 108 20 100V50C24 44 28 34 24 18Z", lines: "M50 48V98M28 78H38M62 78H72" },
  dress: { body: "M36 8C40 20 60 20 64 8L74 12 70 44 92 112H8L30 44 26 12Z", lines: "M30 44C42 50 58 50 70 44M40 52 32 112M60 52 68 112" },
  saree: { body: "M34 10 66 8 74 40 70 56 84 114H16L30 56 26 34Z", lines: "M66 8C56 34 38 46 28 60M70 18C62 42 44 54 30 68M44 66 40 114M52 66V114M60 64 64 114" },
  trousers: { body: "M28 8H72L80 114H56L50 42 44 114H20Z", lines: "M28 16H72M50 16V42M34 24 30 112M66 24 70 112" },
  joggers: { body: "M28 8H72L80 88 72 112H57L50 44 43 112H28L20 88Z", lines: "M28 17H72M27 102H45M55 102H73M46 17 44 30M54 17 56 30" },
  shorts: { body: "M24 24H76L86 88H54L50 58 46 88H14Z", lines: "M24 33H76M50 33V58" },
  skirt: { body: "M32 16H68L88 106H12Z", lines: "M31 24H69M42 26 34 106M58 26 66 106M50 26V106" },
  sneakers: { body: "M6 80V54C18 60 26 56 32 46L46 48C56 62 72 66 88 70 95 72 96 78 95 84H6Z", lines: "M6 76H95M40 58 50 54M46 63 56 58M53 67 62 63" },
  loafers: { body: "M6 82V60C16 64 24 60 30 54 46 56 60 64 80 68 92 71 96 76 95 82Z", lines: "M6 77H95M36 64C46 58 54 62 60 70M42 66 52 64" },
  boots: { body: "M18 14H52V56C62 66 78 68 88 74 94 78 95 84 95 92H18Z", lines: "M18 86H95M52 28H42M52 40H42M54 52 44 54" },
  sandals: { body: "M6 78C26 70 70 70 94 78 96 84 92 88 86 88H14C8 88 4 84 6 78Z", lines: "M18 76C26 50 40 50 48 73M44 72C56 48 74 54 80 74" },
  heels: { body: "M8 46C18 62 30 54 38 56 54 60 66 84 88 86 94 87 95 92 92 94H64C46 92 34 72 20 70L16 96H10Z" },
  watch: { body: "M38 6H62L65 34A28 28 0 0 1 65 86L62 114H38L35 86A28 28 0 0 1 35 34Z", lines: "M50 38A22 22 0 1 0 50 82 22 22 0 1 0 50 38M50 46V60L60 66M79 57V63" },
  belt: { body: "M4 50H62V46H84V50H96V70H84V74H62V70H4Z", lines: "M66 50H80V70H66ZM73 60H90M12 60H14M22 60H24M32 60H34" },
  sunglasses: { body: "M6 46H42C46 46 46 50 50 50S54 46 58 46H94V54C94 74 86 80 76 80S58 72 56 58C54 54 46 54 44 58 42 72 34 80 24 80S6 74 6 54Z" },
  bracelet: { body: "M50 30C78 30 94 44 94 60S78 90 50 90 6 76 6 60 22 30 50 30ZM50 42C30 42 18 50 18 60S30 78 50 78 82 70 82 60 70 42 50 42Z" },
  wallet: { body: "M10 34H90V88H10Z", lines: "M10 44H90M62 56H90V70H62ZM70 63H71" },
  bag: { body: "M14 44H86L92 106H8Z", lines: "M32 56V34C32 10 68 10 68 34V56M11 72H89" },
  jewellery: { body: "M50 74 62 88 50 108 38 88Z", lines: "M14 12C16 48 34 68 50 74 66 68 84 48 86 12" },
  scarf: { body: "M34 8H66L70 34 58 44 64 112H42L44 44 30 34Z", lines: "M30 34C42 40 58 40 70 34M43 102H63" },
  tie: { body: "M40 8H60L56 24 66 92 50 112 34 92 44 24Z", lines: "M44 24H56M39 56 62 70M37 74 64 88" },
  perfume: { body: "M40 8H60V24H56V34H74C80 34 82 38 82 42V104C82 108 80 110 76 110H24C20 110 18 108 18 104V42C18 38 20 34 26 34H44V24H40Z", lines: "M30 58H70V88H30Z" },
  other: { body: "M50 20C56 20 59 25 56 30L52 36 92 72V82H8V72L48 36", lines: "M50 36V40" },
};
const ALIAS: Record<string, string> = { blouse: "tshirt", sweater: "sweatshirt", hoodie: "sweatshirt", jeans: "trousers", chinos: "trousers", traditional_bottom: "joggers", formal_shoes: "loafers" };

export function Garment({ type, hex, className = "" }: { type: string; hex: string; className?: string }) {
  const g = D[ALIAS[type] ?? type] ?? D.other;
  const light = [1, 3, 5].reduce((s, i, n) => s + parseInt(hex.slice(i, i + 2), 16) * [0.299, 0.587, 0.114][n], 0) > 105;
  return (
    <svg viewBox="0 0 100 120" className={className} aria-hidden strokeLinejoin="round" strokeLinecap="round">
      <path d={g.body} fill={hex} fillRule="evenodd" stroke="rgb(0 0 0 / 0.5)" strokeWidth="0.8" />
      {g.lines && <path d={g.lines} fill="none" stroke={light ? "rgb(0 0 0 / 0.42)" : "rgb(255 255 255 / 0.45)"} strokeWidth="1.1" />}
    </svg>
  );
}
