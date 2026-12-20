// One entry per mart. The admin controls on/off and the minimum order; those come from the server (docs/rules.md 6.7).
export const MARTS = {
  tmt: { name: "TMT Mart", unit: "kg" },
};

// Where a customer goes to add more TMT
export const TMT_SHOP_PATH = "/categories?cat=Steel";
