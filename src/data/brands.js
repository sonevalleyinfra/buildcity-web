// Brands on the home page. Logos come from each brand's own website; square, drawn inside a circle.
// A brand without a logo here is shown by name. match: how vendors and the catalogue write the brand, in lower case.
// search: what finds its products.
export const BRANDS = [
  { name: "Prism", category: "Cement", logo: "/brands/prism.webp", match: ["prism", "prism cement", "prism johnson"] },
  { name: "Rungta Steel", category: "Steel", logo: "/brands/rungta.webp", match: ["rungta", "rungta steel"], search: "Rungta" },
  { name: "Balmukund", category: "Steel", logo: "/brands/balmukund.webp", match: ["balmukund", "bal mukund", "balmukund tmt"] },
  { name: "Rashmi Metaliks", category: "Steel", logo: "/brands/rashmi.webp", match: ["rashmi", "rashmi metaliks", "rashmi group"], search: "Rashmi" },
  { name: "Saluja Gold", category: "Steel", logo: "/brands/saluja-gold.webp", match: ["saluja", "saluja gold"], search: "Saluja" },
  { name: "Radhe TMX", category: "Steel", logo: "/brands/radhe.webp", match: ["radhe", "radhe tmx", "radhe tmt"], search: "Radhe" },
  { name: "Jindal Steel Tubes", category: "Steel", logo: "/brands/jstl.webp", match: ["jstl", "jindal steel tubes", "jindal steel tubes limited", "jindal steel tubes ltd"] },
  { name: "JK Cement", category: "Cement", logo: null, match: ["jk cement", "jk super", "jk super cement"], search: "JK Super" },
  { name: "Birla White", category: "Cement", logo: null, match: ["birla white", "birla white cement"] },
  { name: "UltraTech", category: "Cement", logo: "/brands/ultratech.webp", match: ["ultratech", "ultratech cement"] },
  { name: "Tata Tiscon", category: "Steel", logo: "/brands/tata-tiscon.webp", match: ["tata tiscon", "tiscon"] },
  { name: "Asian Paints", category: "Paints", logo: "/brands/asian-paints.webp", match: ["asian paints", "asianpaints"] },
  { name: "Kajaria", category: "Tiles", logo: "/brands/kajaria.svg", match: ["kajaria", "kajaria ceramics"] },
  { name: "Somany", category: "Tiles", logo: "/brands/somany.svg", match: ["somany", "somany ceramics"] },
  { name: "Johnson", category: "Tiles", logo: "/brands/johnson.webp", match: ["johnson", "johnson tiles", "h & r johnson"] },
  { name: "Cera", category: "Sanitary", logo: "/brands/cera.webp", match: ["cera"] },
];
