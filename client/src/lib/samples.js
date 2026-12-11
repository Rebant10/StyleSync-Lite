// Illustrative outfits for the landing page and onboarding (not stored in anyone's wardrobe).
const it = (main, sub, color, extra = {}) => ({ category: { main, sub }, color: Array.isArray(color) ? color : [color], pattern: "solid", ...extra });

export const SAMPLE_PEOPLE = {
  male: { gender: "male", avatar: { skinTone: "#b97a56", hairStyle: "quiff", hairColor: "#1e1410", beardStyle: "short-boxed" }, grooming: { faceShape: "oval" } },
  female: { gender: "female", avatar: { skinTone: "#c68a5f", hairStyle: "long-waves", hairColor: "#2a1a12", beardStyle: "none" }, grooming: { faceShape: "oval" } },
};

export const SAMPLE_LOOKS = {
  interview: {
    top: it("top", "formal shirt", "white"),
    bottom: it("bottom", "trousers", "charcoal"),
    outerwear: it("outerwear", "blazer", "navy"),
    footwear: it("footwear", "formal shoes", "brown"),
    watch: it("watch", "dress watch", ["rose gold", "tan"], { watch: { strap: "leather", metal: "rose gold", strapColor: "tan" } }),
    accessories: [it("accessory", "tie", "burgundy")],
  },
  festive: {
    onepiece: it("onepiece", "saree", ["emerald", "gold"], { pattern: "embroidered" }),
    footwear: it("footwear", "juttis", "gold"),
    watch: it("watch", "dress watch", "gold", { watch: { strap: "metal", metal: "gold", strapColor: "gold" } }),
    accessories: [it("accessory", "earrings", "gold")],
  },
  college: {
    top: it("top", "t-shirt", "black"),
    bottom: it("bottom", "jeans", "denim", { pattern: "denim" }),
    outerwear: it("outerwear", "denim jacket", "light denim", { pattern: "denim" }),
    footwear: it("footwear", "sneakers", "white"),
    watch: it("watch", "smartwatch", "black", { watch: { strap: "silicone", metal: "black", strapColor: "black" } }),
  },
  brunch: {
    top: it("top", "blouse", "blush"),
    bottom: it("bottom", "wide-leg pants", "cream"),
    footwear: it("footwear", "flats", "tan"),
    accessories: [it("accessory", "handbag", "camel"), it("accessory", "sunglasses", "black", { name: "round" })],
  },
  wedding: {
    onepiece: it("onepiece", "sherwani", "ivory", { pattern: "embroidered" }),
    footwear: it("footwear", "juttis", ["gold", "tan"], { pattern: "embroidered" }),
  },
};
