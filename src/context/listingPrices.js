// How a listing is shown when it is priced by size: TMT, sand and paint take their unit and headline price from their rates
import { cheapestGrade, offeredGrades, readGradeRates } from "../utils/gradePricing";
import { cheapestTin, offeredTins, readPaintRates, tinLabel } from "../utils/paintPricing";
import { lowestSize, resolveTmt, unitWord } from "../utils/steelPricing";

const withGrades = (item, masterCustomPacks, listingCustomPacks) => {
  const offered = offeredGrades({ customPacks: masterCustomPacks || listingCustomPacks });
  const grades = offered.length > 0 ? offered : item.grades;
  const gradeRates = readGradeRates(listingCustomPacks) || item.gradeRates;
  const cheapest = cheapestGrade(gradeRates);
  if (!cheapest) return grades ? { ...item, grades } : item;
  return {
    ...item,
    grades,
    gradeRates,
    price: cheapest.price,
    mrp: cheapest.mrp,
    customPacks: null,
    bulkEnabled: false,
    mmPricingEnabled: false,
    mmRates: null,
  };
};

// Paint listing: the tins it comes in and, once the shop has set them, its price for each (docs/rules.md section 8)
const withPaint = (item, masterCustomPacks, listingCustomPacks) => {
  const offered = offeredTins({ customPacks: masterCustomPacks || listingCustomPacks, unit: item.unit });
  const tins = offered.length > 0 ? offered : item.tins;
  const paint = readPaintRates(listingCustomPacks) || item.paint;
  const cheapest = cheapestTin(paint);
  if (!cheapest) return tins ? { ...item, tins } : withGrades(item, masterCustomPacks, listingCustomPacks);
  return {
    ...item,
    tins,
    paint,
    unit: tinLabel(cheapest.ml),
    price: cheapest.price,
    mrp: cheapest.mrp,
    customPacks: null,
    bulkEnabled: false,
    mmPricingEnabled: false,
    mmRates: null,
  };
};

// TMT listing: attach the resolved sizes and rates, and let unit and headline price follow them (docs/rules.md section 6)
export const withRates = (item, listingId, masterCustomPacks, listingCustomPacks) => {
  const tmt = resolveTmt(masterCustomPacks, listingCustomPacks);
  if (!tmt) return withPaint(item, masterCustomPacks, listingCustomPacks);
  const lowest = lowestSize(tmt);
  return {
    ...item,
    id: listingId,
    tmt,
    unit: unitWord(tmt.sellBy),
    customPacks: null,
    bulkEnabled: false,
    mmPricingEnabled: false,
    mmRates: null,
    ...(lowest ? { price: lowest.rate, mrp: lowest.mrp } : {}),
  };
};
